package com.momentum.goal;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class GoalMathTest {

    @Test
    void progressAveragesTheComponentsThatExist() {
        assertThat(GoalMath.progress("ACTIVE", null, new GoalMath.Components(1, 4, 0, 0, List.of()))).isEqualTo(25);
        assertThat(GoalMath.progress("ACTIVE", null, new GoalMath.Components(1, 2, 3, 3, List.of()))).isEqualTo(75);
        assertThat(GoalMath.progress("ACTIVE", null, new GoalMath.Components(0, 0, 0, 0, List.of(100, 0)))).isEqualTo(50);
    }

    @Test
    void noComponentsMeansNoInventedProgress() {
        assertThat(GoalMath.progress("ACTIVE", null, new GoalMath.Components(0, 0, 0, 0, List.of()))).isZero();
    }

    @Test
    void manualProgressWinsAndCompletedIsHundred() {
        assertThat(GoalMath.progress("ACTIVE", 40, new GoalMath.Components(4, 4, 0, 0, List.of()))).isEqualTo(40);
        assertThat(GoalMath.progress("COMPLETED", 10, new GoalMath.Components(0, 4, 0, 0, List.of()))).isEqualTo(100);
    }

    @Test
    void paceComparesProgressWithElapsedTime() {
        LocalDate start = LocalDate.of(2026, 1, 1);
        LocalDate halfway = start.plusDays(50);
        assertThat(GoalMath.pace("ACTIVE", 50, start, start.plusDays(100), halfway)).isEqualTo(GoalMath.Pace.ON_TRACK);
        assertThat(GoalMath.pace("ACTIVE", 20, start, start.plusDays(100), halfway)).isEqualTo(GoalMath.Pace.BEHIND);
        assertThat(GoalMath.pace("ACTIVE", 80, start, start.plusDays(100), halfway)).isEqualTo(GoalMath.Pace.AHEAD);
        assertThat(GoalMath.pace("ACTIVE", 80, start, start.plusDays(100), start.plusDays(101))).isEqualTo(GoalMath.Pace.OVERDUE);
        assertThat(GoalMath.pace("ACTIVE", 10, start, null, halfway)).isEqualTo(GoalMath.Pace.NO_DEADLINE);
        assertThat(GoalMath.pace("COMPLETED", 10, start, start.plusDays(1), halfway)).isEqualTo(GoalMath.Pace.DONE);
    }

    @Test
    void daysLeftCanBeNegative() {
        assertThat(GoalMath.daysLeft(LocalDate.of(2026, 1, 10), LocalDate.of(2026, 1, 12))).isEqualTo(-2);
        assertThat(GoalMath.daysLeft(null, LocalDate.of(2026, 1, 12))).isNull();
    }

    @Test
    void hierarchyRanksGoFromVisionToWeekly() {
        assertThat(GoalMath.rank("VISION")).isLessThan(GoalMath.rank("LONG_TERM"));
        assertThat(GoalMath.rank("QUARTERLY")).isLessThan(GoalMath.rank("WEEKLY"));
    }
}
