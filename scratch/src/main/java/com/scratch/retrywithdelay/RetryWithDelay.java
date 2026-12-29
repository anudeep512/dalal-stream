package com.scratch.retrywithdelay;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ScheduledExecutorService;
import java.util.function.Supplier;

/** The problem statement is in roadmap/problems/retry-with-delay.html. */
public class RetryWithDelay {

    /** {@code retries} counts the attempts after the first one. */
    static <T> CompletableFuture<T> retryWithDelay(
            Supplier<CompletableFuture<T>> operation,
            int retries,
            Duration delay,
            ScheduledExecutorService timer) {
        throw new UnsupportedOperationException("TODO: implement retryWithDelay");
    }
}
