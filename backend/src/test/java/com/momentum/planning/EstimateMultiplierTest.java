package com.momentum.planning;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Personal planning-fallacy correction: median of actual / estimate, only with enough data, clamped. */
class EstimateMultiplierTest {

    @Test
    void needsAtLeastThreeSamples() {
        assertThat(PlanService.multiplier(List.of(1.5, 2.0))).isNull();
    }

    @Test
    void usesTheMedianSoOneOutlierDoesNotDominate() {
        assertThat(PlanService.multiplier(List.of(1.2, 1.5, 9.0))).isEqualTo(1.5);
        assertThat(PlanService.multiplier(List.of(1.0, 1.2, 1.4, 1.6))).isEqualTo(1.3);
    }

    @Test
    void isClamped() {
        assertThat(PlanService.multiplier(List.of(5.0, 6.0, 7.0))).isEqualTo(3.0);
        assertThat(PlanService.multiplier(List.of(0.1, 0.2, 0.3))).isEqualTo(0.5);
    }
}
