package com.momentum.reflection;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.support.IntegrationTestBase;
import com.momentum.user.domain.Role;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SelfRatingIntegrationTest extends IntegrationTestBase {

    @Test
    void weeklySelfRatingIsSavedAndOnlyShownToAdminsAsAnAggregateOfFiveOrMore() throws Exception {
        TestUser admin = registerWithRole(Role.ADMIN);
        TestUser first = register("rate");
        JsonNode saved = data(doPut(API + "/reviews/weekly/2026-12-14", first, Map.of("wins", "kept going", "selfRating", 4)));
        assertThat(saved.get("review").get("selfRating").asInt()).isEqualTo(4);
        assertThat(status(doPut(API + "/reviews/weekly/2026-12-14", first, Map.of("selfRating", 9)))).isEqualTo(400);

        JsonNode few = data(doGet(API + "/admin/dashboard", admin)).get("userReportedImprovement");
        assertThat(few.get("raters30d").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(few.get("average").isNull()).isTrue();
        assertThat(few.get("feelingBetterPct").isNull()).isTrue();

        for (int rating : new int[]{5, 3, 2, 4}) {
            doPut(API + "/reviews/weekly/2026-12-14", register("rate"), Map.of("selfRating", rating));
        }
        JsonNode enough = data(doGet(API + "/admin/dashboard", admin)).get("userReportedImprovement");
        assertThat(enough.get("raters30d").asInt()).isGreaterThanOrEqualTo(5);
        assertThat(enough.get("average").asDouble()).isBetween(1.0, 5.0);
        assertThat(enough.get("feelingBetterPct").asInt()).isBetween(0, 100);
    }
}
