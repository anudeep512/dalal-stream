package com.scratch.typeextractor;

/** Stand-in for Flink's MapFunction. */
public interface MapFunction<IN, OUT> {
    OUT map(IN value) throws Exception;
}
