package com.scratch.retrywithdelay;

import static com.scratch.retrywithdelay.RetryWithDelay.retryWithDelay;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/** Work through the stages in order. Earlier stages must keep passing. */
@Timeout(value = 5, threadMode = Timeout.ThreadMode.SEPARATE_THREAD) // a blocked test fails instead of hanging
class RetryWithDelayTest {

    static final Duration NO_DELAY = Duration.ZERO;

    final RecordingTimer timer = new RecordingTimer();
    final ExecutorService network = Executors.newSingleThreadExecutor(r -> new Thread(r, "network"));

    @AfterEach
    void stopThreads() {
        timer.shutdownNow();
        network.shutdownNow();
    }

    @Nested
    @DisplayName("Stage 1: retry with no delay")
    class Stage1 {

        @Test
        @DisplayName("table row 1: succeeds at once, retries 3 -> 1 attempt")
        void succeedsAtOnce() throws Exception {
            FlakyOperation op = new FlakyOperation(0);
            assertEquals("ok", retryWithDelay(op, 3, NO_DELAY, timer).get());
            assertEquals(1, op.attempts());
        }

        @Test
        @DisplayName("table row 2: fails twice then succeeds, retries 3 -> 3 attempts")
        void failsTwiceThenSucceeds() throws Exception {
            FlakyOperation op = new FlakyOperation(2);
            assertEquals("ok", retryWithDelay(op, 3, NO_DELAY, timer).get());
            assertEquals(3, op.attempts());
        }

        @Test
        @DisplayName("table row 3: always fails, retries 3 -> 4 attempts, cause is the last error")
        void alwaysFails() {
            FlakyOperation op = new FlakyOperation(Integer.MAX_VALUE);
            assertFailsWithLastError(op, retryWithDelay(op, 3, NO_DELAY, timer));
            assertEquals(4, op.attempts());
        }

        @Test
        @DisplayName("table row 4: always fails, retries 0 -> 1 attempt")
        void zeroRetries() {
            FlakyOperation op = new FlakyOperation(Integer.MAX_VALUE);
            assertFailsWithLastError(op, retryWithDelay(op, 0, NO_DELAY, timer));
            assertEquals(1, op.attempts());
        }

        @Test
        @DisplayName("succeeds on the very last allowed attempt")
        void succeedsOnLastAttempt() throws Exception {
            FlakyOperation op = new FlakyOperation(3);
            assertEquals("ok", retryWithDelay(op, 3, NO_DELAY, timer).get());
            assertEquals(4, op.attempts());
        }

        @Test
        @DisplayName("works when each attempt finishes later on another thread")
        void asyncOperation() throws Exception {
            FlakyOperation op = new FlakyOperation(2);
            Supplier<CompletableFuture<String>> async =
                    () -> CompletableFuture.supplyAsync(() -> op.get().join(), network);
            assertEquals("ok", retryWithDelay(async, 3, NO_DELAY, timer).get());
            assertEquals(3, op.attempts());
        }

        @Test
        @DisplayName("returns before the attempt finishes, and does not start a second one meanwhile")
        void doesNotWaitForTheAttempt() throws Exception {
            PendingOperation op = new PendingOperation();
            // If you call join() or get() inside, this line never returns.
            CompletableFuture<String> result = retryWithDelay(op, 3, NO_DELAY, timer);
            Thread.sleep(100);
            assertFalse(result.isDone());
            assertEquals(1, op.started.size());

            op.started.get(0).complete("ok");
            assertEquals("ok", result.get());
            assertEquals(1, op.started.size());
        }
    }

    @Nested
    @DisplayName("Stage 2: add the delay")
    class Stage2 {

        @Test
        @DisplayName("100 ms delay, two failures -> third attempt at least 200 ms after the first")
        void waitsBetweenAttempts() throws Exception {
            FlakyOperation op = new FlakyOperation(2);
            assertEquals("ok", retryWithDelay(op, 3, Duration.ofMillis(100), timer).get());
            assertEquals(3, op.attempts());
            assertTrue(op.millisBetween(0, 1) >= 100, "attempt 2 came after " + op.millisBetween(0, 1) + " ms");
            assertTrue(op.millisBetween(0, 2) >= 200, "attempt 3 came after " + op.millisBetween(0, 2) + " ms");
        }

        @Test
        @DisplayName("every wait is scheduled on the given timer")
        void usesTheTimer() throws Exception {
            FlakyOperation op = new FlakyOperation(2);
            retryWithDelay(op, 3, Duration.ofMillis(50), timer).get();
            assertEquals(List.of(50L, 50L), timer.delaysMillis);
        }

        @Test
        @DisplayName("the delay starts when the attempt fails, not when it starts")
        void delayCountsFromTheFailure() throws Exception {
            PendingOperation op = new PendingOperation();
            retryWithDelay(op, 1, Duration.ofMillis(200), timer);
            Thread.sleep(300); // a slow first attempt, longer than the delay
            assertEquals(1, op.started.size());
            op.started.get(0).completeExceptionally(new RuntimeException("slow failure"));
            Thread.sleep(50);
            assertEquals(1, op.started.size(), "retried without waiting for the delay");
            waitUntil(() -> op.started.size() == 2);
        }

        @Test
        @DisplayName("the first attempt and the final result are not delayed")
        void noPointlessWaiting() throws Exception {
            Duration minute = Duration.ofMinutes(1); // the 5 s test timeout catches any wait
            assertEquals("ok", retryWithDelay(new FlakyOperation(0), 3, minute, timer).get());

            FlakyOperation failing = new FlakyOperation(Integer.MAX_VALUE);
            assertFailsWithLastError(failing, retryWithDelay(failing, 0, minute, timer));
        }

        @Test
        @DisplayName("neither the caller nor the timer thread is blocked during the wait")
        void blocksNobody() throws Exception {
            FlakyOperation op = new FlakyOperation(Integer.MAX_VALUE);
            // A Thread.sleep() on either thread makes this test hit the 5 s timeout.
            CompletableFuture<String> result = retryWithDelay(op, 3, Duration.ofMinutes(1), timer);
            assertFalse(result.isDone());
            assertEquals("free", timer.submit(() -> "free").get()); // the timer has only one thread
            assertEquals(1, op.attempts());
        }
    }

    @Nested
    @DisplayName("Stage 3: cancellation")
    class Stage3 {

        @Test
        @DisplayName("cancel while a retry is waiting -> no further attempt")
        void cancelDuringTheWait() throws Exception {
            FlakyOperation op = new FlakyOperation(Integer.MAX_VALUE);
            CompletableFuture<String> result = retryWithDelay(op, 3, Duration.ofMillis(200), timer);
            waitUntil(() -> op.attempts() == 1);
            assertTrue(result.cancel(false));
            Thread.sleep(500);
            assertEquals(1, op.attempts());
            assertTrue(result.isCancelled());
        }

        @Test
        @DisplayName("cancel while an attempt is running, then it fails -> no further attempt")
        void cancelDuringAnAttempt() throws Exception {
            PendingOperation op = new PendingOperation();
            CompletableFuture<String> result = retryWithDelay(op, 3, Duration.ofMillis(50), timer);
            assertTrue(result.cancel(false));
            op.started.get(0).completeExceptionally(new RuntimeException("failed after cancel"));
            Thread.sleep(250);
            assertEquals(1, op.started.size());
        }
    }

    @Nested
    @DisplayName("Done when: an operation that throws counts as a failed attempt")
    class ThrowingOperation {

        @Test
        @DisplayName("throws twice, then succeeds -> 3 attempts")
        void throwsThenSucceeds() throws Exception {
            FlakyOperation op = new FlakyOperation(2);
            assertEquals("ok", retryWithDelay(op.throwing(), 3, Duration.ofMillis(10), timer).get());
            assertEquals(3, op.attempts());
        }

        @Test
        @DisplayName("always throws -> the returned future fails with the last error")
        void alwaysThrows() {
            FlakyOperation op = new FlakyOperation(Integer.MAX_VALUE);
            // The exception must arrive in the future, not fly out of this call.
            assertFailsWithLastError(op, retryWithDelay(op.throwing(), 2, Duration.ofMillis(10), timer));
            assertEquals(3, op.attempts());
        }
    }

    /** Prints rather than checks: run it several times and write down what changes, and why. */
    @Nested
    @DisplayName("Stage 4: know your threads")
    class Stage4 {

        @Test
        void printThreads() throws Exception {
            FlakyOperation op = new FlakyOperation(1);
            Supplier<CompletableFuture<String>> logging = () -> {
                log("operation");
                return CompletableFuture.supplyAsync(() -> op.get().join(), network);
            };
            ExecutorService caller = Executors.newSingleThreadExecutor(r -> new Thread(r, "caller-executor"));
            try {
                CompletableFuture<String> result = retryWithDelay(logging, 3, Duration.ofMillis(20), timer);
                CompletableFuture<String> sync = result.thenApply(v -> log("thenApply"));
                CompletableFuture<String> async = result.thenApplyAsync(v -> log("thenApplyAsync"), caller);
                sync.get();
                assertEquals("caller-executor", async.get()); // the only one you can rely on
            } finally {
                caller.shutdownNow();
            }
        }

        private String log(String where) {
            String thread = Thread.currentThread().getName();
            System.out.println(where + " runs on " + thread);
            return thread;
        }
    }

    // ---- helpers ----

    /** The caller must see exactly the exception of the last attempt, not an earlier one or a wrapper. */
    static void assertFailsWithLastError(FlakyOperation op, CompletableFuture<String> result) {
        ExecutionException e = assertThrows(ExecutionException.class, result::get);
        assertSame(op.errors.get(op.errors.size() - 1), e.getCause());
    }

    static void waitUntil(Callable<Boolean> condition) throws Exception {
        while (!condition.call()) { // the test timeout ends this if it never happens
            Thread.sleep(5);
        }
    }

    /** Fails the first {@code failures} attempts, each with its own exception, then returns "ok". */
    static class FlakyOperation implements Supplier<CompletableFuture<String>> {
        final int failures;
        final List<Long> startNanos = new CopyOnWriteArrayList<>();
        final List<RuntimeException> errors = new CopyOnWriteArrayList<>();

        FlakyOperation(int failures) {
            this.failures = failures;
        }

        @Override
        public CompletableFuture<String> get() {
            startNanos.add(System.nanoTime());
            if (startNanos.size() > failures) {
                return CompletableFuture.completedFuture("ok");
            }
            RuntimeException error = new RuntimeException("attempt " + startNanos.size() + " failed");
            errors.add(error);
            return CompletableFuture.failedFuture(error);
        }

        /** The same operation, but it throws instead of returning a failed future. */
        Supplier<CompletableFuture<String>> throwing() {
            return () -> {
                CompletableFuture<String> future = get();
                if (future.isCompletedExceptionally()) {
                    throw errors.get(errors.size() - 1);
                }
                return future;
            };
        }

        int attempts() {
            return startNanos.size();
        }

        long millisBetween(int first, int second) {
            return TimeUnit.NANOSECONDS.toMillis(startNanos.get(second) - startNanos.get(first));
        }
    }

    /** Every attempt stays open until the test completes its future. */
    static class PendingOperation implements Supplier<CompletableFuture<String>> {
        final List<CompletableFuture<String>> started = new CopyOnWriteArrayList<>();

        @Override
        public CompletableFuture<String> get() {
            CompletableFuture<String> future = new CompletableFuture<>();
            started.add(future);
            return future;
        }
    }

    /** A real one-thread timer that remembers the delays it was asked for. */
    static class RecordingTimer extends ScheduledThreadPoolExecutor {
        final List<Long> delaysMillis = new CopyOnWriteArrayList<>();

        RecordingTimer() {
            super(1, r -> new Thread(r, "timer"));
        }

        @Override
        public ScheduledFuture<?> schedule(Runnable command, long delay, TimeUnit unit) {
            delaysMillis.add(unit.toMillis(delay));
            return super.schedule(command, delay, unit);
        }

        @Override
        public <V> ScheduledFuture<V> schedule(Callable<V> callable, long delay, TimeUnit unit) {
            delaysMillis.add(unit.toMillis(delay));
            return super.schedule(callable, delay, unit);
        }
    }
}
