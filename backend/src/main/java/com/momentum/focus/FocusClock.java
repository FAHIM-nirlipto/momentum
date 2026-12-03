package com.momentum.focus;

import java.time.Duration;
import java.time.Instant;

/**
 * Timestamp-based session timing. Nothing ever decrements a counter, so a sleeping tab, a suspended laptop or a
 * browser refresh cannot make the timer drift: elapsed time is always recomputed from stored instants.
 *
 * <pre>
 * elapsed = (end ?: now) - started - pausedSeconds - (pausedAt != null ? (end ?: now) - pausedAt : 0)
 * </pre>
 */
public final class FocusClock {

    private FocusClock() {
    }

    public static long elapsedSeconds(Instant startedAt, long pausedSeconds, Instant pausedAt, Instant endedAt, Instant now) {
        Instant end = endedAt != null ? endedAt : now;
        long total = Duration.between(startedAt, end).getSeconds() - pausedSeconds;
        if (pausedAt != null) {
            total -= Math.max(0, Duration.between(pausedAt, end).getSeconds());
        }
        return Math.max(0, total);
    }

    /** Remaining seconds for a TIMER session (never negative); null for OPEN sessions. */
    public static Long remainingSeconds(Integer plannedSeconds, long elapsed) {
        return plannedSeconds == null ? null : Math.max(0, plannedSeconds - elapsed);
    }

    /**
     * Time credited to a finished session: a TIMER session never counts more than it was planned for (a laptop left
     * asleep for hours must not turn into hours of "focus"); OPEN sessions are capped at 8 hours.
     */
    public static long creditedSeconds(Integer plannedSeconds, long elapsed) {
        long cap = plannedSeconds != null ? plannedSeconds : 8 * 3600;
        return Math.min(elapsed, cap);
    }

    /** The wall-clock instant at which a running TIMER session ends (null when OPEN or paused). */
    public static Instant endsAt(Integer plannedSeconds, long elapsed, boolean paused, Instant now) {
        if (plannedSeconds == null || paused) {
            return null;
        }
        return now.plusSeconds(Math.max(0, plannedSeconds - elapsed));
    }
}
