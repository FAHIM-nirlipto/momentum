package com.momentum.goal;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Pure goal arithmetic (no database), so it is easy to test and explain to the user.
 *
 * <p>Progress: a manual value wins; COMPLETED is 100; otherwise the average of the components that exist -
 * milestone completion ratio, task completion ratio and the average progress of child goals. A goal with none of
 * those has progress 0 (we never invent progress).
 *
 * <p>Pace: compares actual progress with the share of the planned period already elapsed.
 */
public final class GoalMath {

    private GoalMath() {
    }

    public record Components(int milestonesDone, int milestonesTotal, int tasksDone, int tasksTotal, List<Integer> childProgress) {
    }

    public static int progress(String status, Integer manual, Components c) {
        if ("COMPLETED".equals(status)) {
            return 100;
        }
        if (manual != null) {
            return Math.max(0, Math.min(100, manual));
        }
        List<Double> parts = new ArrayList<>();
        if (c.milestonesTotal() > 0) {
            parts.add(100.0 * c.milestonesDone() / c.milestonesTotal());
        }
        if (c.tasksTotal() > 0) {
            parts.add(100.0 * c.tasksDone() / c.tasksTotal());
        }
        if (c.childProgress() != null && !c.childProgress().isEmpty()) {
            parts.add(c.childProgress().stream().mapToInt(Integer::intValue).average().orElse(0));
        }
        if (parts.isEmpty()) {
            return 0;
        }
        return (int) Math.round(parts.stream().mapToDouble(Double::doubleValue).average().orElse(0));
    }

    public enum Pace { NO_DEADLINE, AHEAD, ON_TRACK, BEHIND, OVERDUE, DONE }

    /**
     * ON_TRACK when progress is within 10 points of the time elapsed; AHEAD/BEHIND outside that band; OVERDUE after
     * the target date. Without a start date the creation date is used.
     */
    public static Pace pace(String status, int progress, LocalDate start, LocalDate target, LocalDate today) {
        if ("COMPLETED".equals(status)) {
            return Pace.DONE;
        }
        if (target == null) {
            return Pace.NO_DEADLINE;
        }
        if (today.isAfter(target)) {
            return Pace.OVERDUE;
        }
        if (start == null || !start.isBefore(target)) {
            return progress >= 100 ? Pace.AHEAD : Pace.ON_TRACK;
        }
        double total = ChronoUnit.DAYS.between(start, target);
        double elapsed = Math.max(0, ChronoUnit.DAYS.between(start, today));
        double expected = 100.0 * Math.min(1.0, elapsed / total);
        if (progress >= expected + 10) {
            return Pace.AHEAD;
        }
        if (progress <= expected - 10) {
            return Pace.BEHIND;
        }
        return Pace.ON_TRACK;
    }

    public static Long daysLeft(LocalDate target, LocalDate today) {
        return target == null ? null : ChronoUnit.DAYS.between(today, target);
    }

    /** The allowed parent level for each level (VISION has no parent). Skipping levels is allowed downward. */
    public static int rank(String level) {
        return switch (level) {
            case "VISION" -> 0;
            case "LONG_TERM" -> 1;
            case "YEARLY" -> 2;
            case "QUARTERLY" -> 3;
            case "MONTHLY" -> 4;
            case "WEEKLY" -> 5;
            default -> throw new IllegalArgumentException(level);
        };
    }
}
