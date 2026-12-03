package com.momentum.security;

import java.time.Clock;
import java.util.concurrent.ConcurrentHashMap;

/** Thread-safe continuous-refill token bucket keyed by arbitrary string (route|ip). */
public class RateLimiter {

    private static final long WINDOW_NANOS = 60_000_000_000L;

    private final Clock clock;
    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    public RateLimiter(Clock clock) {
        this.clock = clock;
    }

    public boolean tryAcquire(String key, int perMinute) {
        long now = nowNanos();
        Bucket bucket = buckets.computeIfAbsent(key, k -> new Bucket(perMinute, now));
        return bucket.tryTake(perMinute, now);
    }

    /** Drops buckets that are full again (idle for a full window) so memory stays bounded. */
    public void evictIdle() {
        long now = nowNanos();
        buckets.entrySet().removeIf(e -> now - e.getValue().lastRefill > WINDOW_NANOS);
    }

    public int size() {
        return buckets.size();
    }

    private long nowNanos() {
        return clock.millis() * 1_000_000L;
    }

    private static final class Bucket {
        private double tokens;
        private long lastRefill;

        Bucket(int capacity, long now) {
            this.tokens = capacity;
            this.lastRefill = now;
        }

        synchronized boolean tryTake(int capacity, long now) {
            long elapsed = Math.max(0, now - lastRefill);
            tokens = Math.min(capacity, tokens + (double) elapsed * capacity / WINDOW_NANOS);
            lastRefill = now;
            if (tokens >= 1.0) {
                tokens -= 1.0;
                return true;
            }
            return false;
        }
    }
}
