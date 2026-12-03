package com.momentum.coach;

import com.momentum.academy.AcademyService;
import com.momentum.behavior.BehaviorService;
import com.momentum.growth.XpService;
import com.momentum.support.MutableClock;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/** AI safety nets and deterministic rules - no database needed. */
class CoachUnitTest {

    static LlmClient failing(AtomicInteger calls) {
        return new LlmClient() {
            public String provider() {
                return "TEST";
            }

            public String model() {
                return "broken";
            }

            public String chat(List<Map<String, String>> messages, double temperature) {
                calls.incrementAndGet();
                throw new IllegalStateException("connection refused");
            }
        };
    }

    @Test
    void providerOffMeansNoCallsAndNoErrors() {
        AiGateway off = new AiGateway((LlmClient) null, new MutableClock());
        assertThat(off.configured()).isFalse();
        assertThat(off.chat("s", List.of(), "hi", 0.2)).isEmpty();
        assertThat(off.status().get("provider")).isEqualTo("OFF");
    }

    @Test
    void unavailableProviderFallsBackAndCoolsDown() {
        AtomicInteger calls = new AtomicInteger();
        MutableClock clock = new MutableClock();
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        AiGateway gw = new AiGateway(failing(calls), clock);
        assertThat(gw.chat("s", List.of(), "hi", 0.2)).isEmpty();
        assertThat(gw.available()).isFalse();
        assertThat(gw.chat("s", List.of(), "hi again", 0.2)).isEmpty();
        assertThat(calls.get()).isEqualTo(1); // second call skipped during cool-down
        clock.advance(Duration.ofSeconds(AiGateway.COOLDOWN_SECONDS + 1));
        assertThat(gw.available()).isTrue();
    }

    @Test
    void invalidQuizOutputIsRejected() {
        assertThat(AcademyService.parseQuiz("Sure! Here are some questions...")).isEmpty();
        assertThat(AcademyService.parseQuiz("{\"questions\": \"nope\"}")).isEmpty();
        assertThat(AcademyService.parseQuiz("{\"questions\":[{\"question\":\"x\",\"answer\":\"y\"}]}")).isEmpty();
        assertThat(AcademyService.parseQuiz("```json\n{\"questions\":[{\"question\":\"What is a JWT made of?\",\"answer\":\"Header, payload, signature\"},"
                + "{\"question\":\"Why sign a token?\",\"answer\":\"To detect tampering\"}]}\n```")).hasSize(2);
    }

    @Test
    void distressIsDetectedAndAnsweredWithSupportNotAdvice() {
        assertThat(BehaviorService.distressSignal("I can't stop and it's ruining my life")).isTrue();
        assertThat(BehaviorService.distressSignal("I watch too much YouTube")).isFalse();
        assertThat(RulesCoach.intent("I feel hopeless, there is no way out")).isEqualTo("SUPPORT");
    }

    @Test
    void intentsMatchTheTypicalQuestions() {
        assertThat(RulesCoach.intent("I cannot focus on coding for more than 10 minutes")).isEqualTo("FOCUS");
        assertThat(RulesCoach.intent("I waste too much time on social media")).isEqualTo("DISTRACTION");
        assertThat(RulesCoach.intent("I want to become a skilled Java developer")).isEqualTo("LEARNING");
        assertThat(RulesCoach.intent("Help me plan tomorrow")).isEqualTo("PLAN");
    }

    @Test
    void experimentDirectionDependsOnTheMetric() {
        assertThat(CoachService.improved("FOCUS_MINUTES", new BigDecimal("30"), new BigDecimal("45"))).isTrue();
        assertThat(CoachService.improved("INTERRUPTIONS", new BigDecimal("5"), new BigDecimal("3"))).isTrue();
        assertThat(CoachService.improved("ENTERTAINMENT_MINUTES", new BigDecimal("60"), new BigDecimal("90"))).isFalse();
    }

    @Test
    void masteryNeedsAssessmentAndProjectEvidence() {
        assertThat(AcademyService.rubricScore(List.of(2, 2, 1, 1))).isEqualTo(75);
        assertThat(AcademyService.mastered(90, 1, 0)).isFalse();
        assertThat(AcademyService.mastered(90, 1, 1)).isTrue();
        assertThat(AcademyService.mastered(70, 0, 0)).isFalse();
        // level only rises when every module up to it is mastered
        assertThat(AcademyService.pathLevel(List.of(new int[]{1, 1}, new int[]{1, 1}, new int[]{2, 0}))).isEqualTo(1);
        assertThat(AcademyService.pathLevel(List.of(new int[]{1, 0}, new int[]{2, 1}))).isZero();
        assertThat(AcademyService.pathLevel(List.of(new int[]{1, 1}, new int[]{2, 1}, new int[]{3, 1}))).isEqualTo(3);
    }

    @Test
    void xpIsBoundedAndLevelsAreMonotonic() {
        assertThat(XpService.focusXp(25 * 60)).isEqualTo(10);
        assertThat(XpService.focusXp(8 * 3600)).isEqualTo(30);
        assertThat(XpService.level(0)).isEqualTo(1);
        assertThat(XpService.level(100)).isEqualTo(2);
        assertThat(XpService.level(299)).isEqualTo(2);
        assertThat(XpService.level(300)).isEqualTo(3);
    }
}
