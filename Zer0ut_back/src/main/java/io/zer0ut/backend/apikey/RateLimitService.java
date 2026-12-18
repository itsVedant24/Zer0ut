package io.zer0ut.backend.apikey;

import org.springframework.stereotype.Service;

import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
public class RateLimitService {

    public record RateLimitDecision(boolean allowed, int limit, int remaining, long resetEpochSec) {}

    private final ConcurrentHashMap<String, Deque<Long>> windows = new ConcurrentHashMap<>();

    public RateLimitDecision checkAndConsume(String bucketKey, int limitPerMin) {
        int safeLimit = Math.max(1, limitPerMin);
        long nowMs = System.currentTimeMillis();
        long windowStartMs = nowMs - 60_000L;

        Deque<Long> timestamps = windows.computeIfAbsent(bucketKey, k -> new ConcurrentLinkedDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst() < windowStartMs) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= safeLimit) {
                long oldest = timestamps.peekFirst() != null ? timestamps.peekFirst() : nowMs;
                return new RateLimitDecision(false, safeLimit, 0, (oldest + 60_000L) / 1000L);
            }
            timestamps.addLast(nowMs);
            int remaining = Math.max(0, safeLimit - timestamps.size());
            return new RateLimitDecision(true, safeLimit, remaining, (nowMs + 60_000L) / 1000L);
        }
    }
}
