package com.dalalstream.jobs;

import java.util.List;

import org.apache.flink.streaming.api.datastream.DataStream;
import org.apache.flink.streaming.api.environment.StreamExecutionEnvironment;

/** Minimal Flink DataStream job to verify the Gradle build and local execution. */
public final class SmokeJob {

    private SmokeJob() {}

    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
        env.setParallelism(1);

        DataStream<String> ticks =
                env.fromData(List.of("NSE:RELIANCE", "NSE:INFY", "BSE:SENSEX"));

        ticks.map(String::toUpperCase).print();

        env.execute("dalal-stream-smoke");
    }
}
