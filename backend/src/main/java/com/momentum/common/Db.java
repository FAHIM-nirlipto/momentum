package com.momentum.common;

import com.momentum.common.error.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Small helpers for the JdbcTemplate-based modules. Rows are returned as maps with camelCase keys (SQL aliases) and
 * normalised to java.time types so JSON is always ISO-8601 ("2026-12-03", "2026-12-03T08:00:00Z").
 */
public final class Db {

    private Db() {
    }

    public static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }

    public static Date date(LocalDate d) {
        return d == null ? null : Date.valueOf(d);
    }

    public static Object normalize(Object v) {
        if (v instanceof Timestamp t) {
            return t.toInstant();
        }
        if (v instanceof Date d) {
            return d.toLocalDate();
        }
        if (v != null && v.getClass().getSimpleName().equals("PGobject")) {
            return v.toString();
        }
        return v;
    }

    public static Map<String, Object> row(Map<String, Object> raw) {
        Map<String, Object> out = new LinkedHashMap<>();
        raw.forEach((k, v) -> out.put(k, normalize(v)));
        return out;
    }

    public static List<Map<String, Object>> rows(List<Map<String, Object>> raw) {
        List<Map<String, Object>> out = new ArrayList<>(raw.size());
        raw.forEach(r -> out.add(row(r)));
        return out;
    }

    public static List<Map<String, Object>> list(JdbcTemplate jdbc, String sql, Object... args) {
        return rows(jdbc.queryForList(sql, bind(args)));
    }

    public static Optional<Map<String, Object>> one(JdbcTemplate jdbc, String sql, Object... args) {
        List<Map<String, Object>> r = jdbc.queryForList(sql, bind(args));
        return r.isEmpty() ? Optional.empty() : Optional.of(row(r.get(0)));
    }

    public static long count(JdbcTemplate jdbc, String sql, Object... args) {
        Number n = jdbc.queryForObject(sql, Number.class, bind(args));
        return n == null ? 0 : n.longValue();
    }

    public static int update(JdbcTemplate jdbc, String sql, Object... args) {
        return jdbc.update(sql, bind(args));
    }

    /** Throws 404 unless {@code id} exists in {@code table} and belongs to {@code userId} (no existence leak). */
    public static void requireOwned(JdbcTemplate jdbc, String table, String id, String userId, String what) {
        if (id == null || !Ids.isValid(id)
                || count(jdbc, "SELECT count(*) FROM " + table + " WHERE id = ? AND user_id = ?", id, userId) == 0) {
            throw ApiException.notFound(what);
        }
    }

    /** Like {@link #requireOwned} but allows null (optional foreign keys). */
    public static void requireOwnedOrNull(JdbcTemplate jdbc, String table, String id, String userId, String what) {
        if (id != null) {
            requireOwned(jdbc, table, id, userId, what);
        }
    }

    private static Object[] bind(Object[] args) {
        Object[] a = new Object[args.length];
        for (int i = 0; i < args.length; i++) {
            Object v = args[i];
            a[i] = v instanceof LocalDate d ? Date.valueOf(d) : v instanceof Instant t ? Timestamp.from(t) : v;
        }
        return a;
    }

    public static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    public static int intVal(Object o) {
        return o == null ? 0 : ((Number) o).intValue();
    }

    public static long longVal(Object o) {
        return o == null ? 0 : ((Number) o).longValue();
    }
}
