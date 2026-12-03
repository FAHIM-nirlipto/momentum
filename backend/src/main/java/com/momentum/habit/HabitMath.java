package com.momentum.habit;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Pure habit statistics. Success is measured by CONSISTENCY (share of scheduled days kept over a window) and
 * RECOVERY (how often a missed day is followed by getting back on track the next scheduled day) - not by an
 * all-or-nothing streak. A missed day never erases history.
 *
 * <ul>
 *   <li>DONE = 1, PARTIAL = 0.5 (the minimum version counts), SKIPPED = planned rest (not scheduled),
 *       RESCHEDULED = moved (not counted on that day), MISSED / SLIP / no log on a past scheduled day = 0.</li>
 *   <li>REDUCE habits: DONE means "stayed within my plan"; SLIP means it happened.</li>
 *   <li>WEEKLY_TIMES habits are judged per week: kept = min(done, target) / target.</li>
 * </ul>
 */
public final class HabitMath {

    private HabitMath() {
    }

    public record Schedule(String schedule, int daysMask, Integer timesPerWeek, LocalDate startDate) {
    }

    public record Stats(int windowDays, int scheduled, double kept, int consistency, int recoveries, int misses,
                        Integer recoveryRate, int currentRun, int bestRun, int totalDone) {
    }

    public static boolean scheduledOn(Schedule s, LocalDate d) {
        if (d.isBefore(s.startDate())) {
            return false;
        }
        return switch (s.schedule()) {
            case "SPECIFIC_DAYS" -> (s.daysMask() & (1 << (d.getDayOfWeek().getValue() - 1))) != 0;
            case "WEEKLY_TIMES" -> true; // any day may count; judged per week
            default -> true;
        };
    }

    static double value(String status) {
        if (status == null) {
            return 0;
        }
        return switch (status) {
            case "DONE" -> 1;
            case "PARTIAL" -> 0.5;
            default -> 0;
        };
    }

    /** Is the habit due today? WEEKLY_TIMES: due until this week's target is reached. Rescheduled-to days are due too. */
    public static boolean dueOn(Schedule s, LocalDate day, Map<LocalDate, String> logs, List<LocalDate> rescheduledTo) {
        if (rescheduledTo.contains(day)) {
            return true;
        }
        if (!scheduledOn(s, day)) {
            return false;
        }
        if ("WEEKLY_TIMES".equals(s.schedule())) {
            LocalDate monday = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            long done = logs.entrySet().stream().filter(e -> !e.getKey().isBefore(monday) && e.getKey().isBefore(day)
                    && value(e.getValue()) > 0).count();
            return done < s.timesPerWeek();
        }
        return true;
    }

    /**
     * Stats over the last {@code window} days ending {@code today}. Today itself only counts once it has a log
     * (an unlogged today is "still open", not a miss).
     */
    public static Stats stats(Schedule s, Map<LocalDate, String> logs, LocalDate today, int window) {
        LocalDate from = today.minusDays(window - 1L);
        int scheduled = 0;
        double kept = 0;
        if ("WEEKLY_TIMES".equals(s.schedule())) {
            LocalDate monday = from.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            for (LocalDate w = monday; !w.isAfter(today); w = w.plusWeeks(1)) {
                LocalDate wEnd = w.plusDays(6);
                if (wEnd.isBefore(s.startDate())) {
                    continue;
                }
                boolean complete = wEnd.isBefore(today);
                double done = 0;
                for (LocalDate d = w; !d.isAfter(wEnd) && !d.isAfter(today); d = d.plusDays(1)) {
                    done += value(logs.get(d));
                }
                if (complete || done >= s.timesPerWeek()) {
                    scheduled += s.timesPerWeek();
                    kept += Math.min(done, s.timesPerWeek());
                }
            }
        } else {
            for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) {
                String st = logs.get(d);
                if (!scheduledOn(s, d) || "SKIPPED".equals(st) || "RESCHEDULED".equals(st)) {
                    continue;
                }
                if (d.equals(today) && st == null) {
                    continue;
                }
                scheduled++;
                kept += value(st);
            }
        }
        // recovery: a miss on a scheduled day, followed by a kept next scheduled day
        int misses = 0;
        int recoveries = 0;
        List<LocalDate> days = scheduledDays(s, logs, from, today);
        for (int i = 0; i < days.size(); i++) {
            if (value(logs.get(days.get(i))) == 0 && !(days.get(i).equals(today))) {
                misses++;
                if (i + 1 < days.size() && value(logs.get(days.get(i + 1))) > 0) {
                    recoveries++;
                }
            }
        }
        // runs over the whole history (kept scheduled days in a row; planned rest doesn't break a run)
        List<LocalDate> all = scheduledDays(s, logs, s.startDate(), today);
        int run = 0;
        int best = 0;
        for (LocalDate d : all) {
            if (value(logs.get(d)) > 0) {
                run++;
                best = Math.max(best, run);
            } else if (!d.equals(today)) {
                run = 0;
            }
        }
        int totalDone = (int) logs.values().stream().filter(v -> "DONE".equals(v)).count();
        int consistency = scheduled == 0 ? 0 : (int) Math.round(100.0 * kept / scheduled);
        Integer recoveryRate = misses == 0 ? null : (int) Math.round(100.0 * recoveries / misses);
        return new Stats(window, scheduled, kept, consistency, recoveries, misses, recoveryRate, run, best, totalDone);
    }

    /** Scheduled, not skipped/rescheduled days in [from, to] (daily-type schedules; WEEKLY_TIMES = days with a log). */
    static List<LocalDate> scheduledDays(Schedule s, Map<LocalDate, String> logs, LocalDate from, LocalDate to) {
        List<LocalDate> out = new ArrayList<>();
        LocalDate start = from.isBefore(s.startDate()) ? s.startDate() : from;
        if (ChronoUnit.DAYS.between(start, to) > 3660) {
            start = to.minusDays(3660);
        }
        for (LocalDate d = start; !d.isAfter(to); d = d.plusDays(1)) {
            String st = logs.get(d);
            if ("SKIPPED".equals(st) || "RESCHEDULED".equals(st)) {
                continue;
            }
            if ("WEEKLY_TIMES".equals(s.schedule())) {
                if (st != null) {
                    out.add(d);
                }
            } else if (scheduledOn(s, d)) {
                out.add(d);
            }
        }
        return out;
    }
}
