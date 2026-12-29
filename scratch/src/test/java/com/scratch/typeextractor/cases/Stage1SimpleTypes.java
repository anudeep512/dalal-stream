package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import java.util.Map;

/** Stage 1: the output is String or a boxed type. */
public class Stage1SimpleTypes {

    public static class Upper implements MapFunction<String, String> {
        @Override
        public String map(String line) {
            return line.toUpperCase();
        }
    }

    // MapFunction is not the first interface here.
    public static class Length implements Comparable<Length>, MapFunction<String, Integer> {
        @Override
        public Integer map(String line) {
            return line.length();
        }

        @Override
        public int compareTo(Length other) {
            return 0;
        }
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new Upper(), "String",
            new Length(), "Integer");
}
