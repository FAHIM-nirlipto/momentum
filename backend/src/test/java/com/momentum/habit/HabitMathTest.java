package com.momentum.habit;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class HabitMathTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3); // Thursday
    private static final HabitMath.Schedule DAILY = new HabitMath.Schedule("DAILY", 127, null, TODAY.minusDays(30));

    private static Map<LocalDate, String> logs(Object... pairs) {
        Map<LocalDate, String> m = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            m.put(TODAY.minusDays((Integer) pairs[i]), (String) pairs[i + 1]);
        }
        return m;
    }

    @Test
    void consistencyCountsPartialAsHalfAndIgnoresAnUnloggedToday() {
        Map<LocalDate, String> l = logs(1, "DONE", 2, "PARTIAL", 3, "MISSED", 4, "DONE");
        HabitMath.Stats s = HabitMath.stats(DAILY, l, TODAY, 4);
        // window = today-3 .. today; today unlogged is not a miss
        assertThat(s.scheduled()).isEqualTo(3);
        assertThat(s.kept()).isEqualTo(1.5);
        assertThat(s.consistency()).isEqualTo(50);
    }

    @Test
    void skippedAndRescheduledDaysAreNotScheduled() {
        Map<LocalDate, String> l = logs(1, "SKIPPED", 2, "RESCHEDULED", 3, "DONE");
        HabitMath.Stats s = HabitMath.stats(DAILY, l, TODAY, 4);
        assertThat(s.scheduled()).isEqualTo(1);
        assertThat(s.consistency()).isEqualTo(100);
    }

    @Test
    void aMissedDayDoesNotEraseHistoryAndRecoveryIsMeasured() {
        Map<LocalDate, String> l = logs(10, "DONE", 9, "DONE", 8, "DONE", 7, "MISSED", 6, "DONE", 5, "DONE", 4, "MISSED", 3, "MISSED", 2, "DONE", 1, "DONE");
        HabitMath.Stats s = HabitMath.stats(DAILY, l, TODAY, 11);
        assertThat(s.totalDone()).isEqualTo(7);
        assertThat(s.bestRun()).isEqualTo(3);
        assertThat(s.currentRun()).isEqualTo(2);
        assertThat(s.misses()).isEqualTo(3);
        assertThat(s.recoveries()).isEqualTo(2); // 7->6 recovered, 4->3 not, 3->2 recovered
        assertThat(s.recoveryRate()).isEqualTo(67);
    }

    @Test
    void specificDaysOnlyCountsScheduledWeekdays() {
        // Monday, Wednesday, Friday = bits 0, 2, 4
        HabitMath.Schedule mwf = new HabitMath.Schedule("SPECIFIC_DAYS", 0b10101, null, TODAY.minusDays(30));
        assertThat(HabitMath.scheduledOn(mwf, LocalDate.of(2026, 11, 30))).isTrue();  // Monday
        assertThat(HabitMath.scheduledOn(mwf, LocalDate.of(2026, 12, 1))).isFalse(); // Tuesday
        assertThat(HabitMath.dueOn(mwf, TODAY, Map.of(), List.of())).isFalse();     // Thursday
        assertThat(HabitMath.dueOn(mwf, TODAY, Map.of(), List.of(TODAY))).isTrue();  // rescheduled to today
    }

    @Test
    void weeklyTimesIsDueUntilTheWeeklyTargetIsReached() {
        HabitMath.Schedule three = new HabitMath.Schedule("WEEKLY_TIMES", 127, 3, TODAY.minusDays(60));
        Map<LocalDate, String> l = new HashMap<>();
        l.put(LocalDate.of(2026, 11, 30), "DONE");
        l.put(LocalDate.of(2026, 12, 1), "DONE");
        assertThat(HabitMath.dueOn(three, TODAY, l, List.of())).isTrue();
        l.put(LocalDate.of(2026, 12, 2), "DONE");
        assertThat(HabitMath.dueOn(three, TODAY, l, List.of())).isFalse();
    }

    @Test
    void weeklyTimesConsistencyUsesCompletedWeeks() {
        HabitMath.Schedule twice = new HabitMath.Schedule("WEEKLY_TIMES", 127, 2, LocalDate.of(2026, 11, 1));
        Map<LocalDate, String> l = new HashMap<>();
        l.put(LocalDate.of(2026, 11, 24), "DONE"); // last full week: 1 of 2
        HabitMath.Stats s = HabitMath.stats(twice, l, TODAY, 10);
        assertThat(s.scheduled()).isEqualTo(2);
        assertThat(s.consistency()).isEqualTo(50);
    }

    @Test
    void daysBeforeTheStartDateDoNotCount() {
        HabitMath.Schedule fresh = new HabitMath.Schedule("DAILY", 127, null, TODAY.minusDays(1));
        HabitMath.Stats s = HabitMath.stats(fresh, logs(1, "DONE"), TODAY, 30);
        assertThat(s.scheduled()).isEqualTo(1);
        assertThat(s.consistency()).isEqualTo(100);
    }

    @Test
    void messagesNeverShame() {
        assertThat(HabitService.message("MISSED", false, null)).contains("doesn't erase");
        assertThat(HabitService.message("SLIP", true, "go for a walk")).contains("go for a walk");
        assertThat(HabitService.message("PARTIAL", false, null)).contains("counts");
    }
}
