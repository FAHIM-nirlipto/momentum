package com.momentum.common;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** Small helpers for "minutes after local midnight" arithmetic used by settings, planner and reminders. */
public final class TimeMath {

    private TimeMath() {
    }

    public static int minuteOfDay(Instant instant, ZoneId zone) {
        ZonedDateTime z = instant.atZone(zone);
        return z.getHour() * 60 + z.getMinute();
    }

    public static LocalDate localDate(Instant instant, ZoneId zone) {
        return instant.atZone(zone).toLocalDate();
    }

    /** True when {@code minute} is inside [start, end); the window may wrap past midnight (start > end). */
    public static boolean inWindow(int minute, int start, int end) {
        if (start == end) {
            return false;
        }
        return start < end ? minute >= start && minute < end : minute >= start || minute < end;
    }
}
