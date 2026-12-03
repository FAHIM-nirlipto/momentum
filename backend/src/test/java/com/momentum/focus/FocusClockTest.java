package com.momentum.focus;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

/** Timing is derived from timestamps only, so sleeping tabs / suspended devices / refreshes cannot cause drift. */
class FocusClockTest {

    private static final Instant T0 = Instant.parse("2026-12-01T09:00:00Z");

    @Test
    void elapsedIsWallClockMinusPauses() {
        assertThat(FocusClock.elapsedSeconds(T0, 0, null, null, T0.plusSeconds(600))).isEqualTo(600);
        assertThat(FocusClock.elapsedSeconds(T0, 120, null, null, T0.plusSeconds(600))).isEqualTo(480);
    }

    @Test
    void anOpenPauseStopsTheClock() {
        Instant pausedAt = T0.plusSeconds(300);
        assertThat(FocusClock.elapsedSeconds(T0, 0, pausedAt, null, T0.plusSeconds(900))).isEqualTo(300);
        assertThat(FocusClock.elapsedSeconds(T0, 0, pausedAt, null, T0.plusSeconds(5000))).isEqualTo(300);
    }

    @Test
    void endedSessionsIgnoreNow() {
        assertThat(FocusClock.elapsedSeconds(T0, 60, null, T0.plusSeconds(1500), T0.plusSeconds(99999))).isEqualTo(1440);
    }

    @Test
    void deviceSleepDoesNotInflateATimerSession() {
        // 25-minute timer, laptop asleep for 3 hours, user completes on wake-up
        long elapsed = FocusClock.elapsedSeconds(T0, 0, null, null, T0.plusSeconds(3 * 3600 + 25 * 60));
        assertThat(FocusClock.creditedSeconds(1500, elapsed)).isEqualTo(1500);
        assertThat(FocusClock.remainingSeconds(1500, elapsed)).isZero();
    }

    @Test
    void openSessionsAreCappedAtEightHours() {
        assertThat(FocusClock.creditedSeconds(null, 10 * 3600)).isEqualTo(8 * 3600);
        assertThat(FocusClock.creditedSeconds(null, 3600)).isEqualTo(3600);
    }

    @Test
    void endsAtIsNullWhilePausedOrOpen() {
        Instant now = T0.plusSeconds(600);
        assertThat(FocusClock.endsAt(1500, 600, false, now)).isEqualTo(now.plusSeconds(900));
        assertThat(FocusClock.endsAt(1500, 600, true, now)).isNull();
        assertThat(FocusClock.endsAt(null, 600, false, now)).isNull();
    }
}
