package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Stage 3: arrays, enums, and GENERIC for every type without a rule. */
public class Stage3ArraysEnumsGeneric {

    public enum Side { BUY, SELL }

    public static class ToSide implements MapFunction<String, Side> {
        @Override
        public Side map(String line) {
            return Side.valueOf(line);
        }
    }

    public static class Words implements MapFunction<String, String[]> {
        @Override
        public String[] map(String line) {
            return line.split(" ");
        }
    }

    public static class Volumes implements MapFunction<String, int[]> {
        @Override
        public int[] map(String line) {
            return new int[] {line.length()};
        }
    }

    public static class Buckets implements MapFunction<String, List<String>[]> {
        @Override
        public List<String>[] map(String line) {
            return null;
        }
    }

    public static class Maybe implements MapFunction<String, Optional<String>> {
        @Override
        public Optional<String> map(String line) {
            return Optional.of(line);
        }
    }

    @SuppressWarnings("rawtypes")
    public static class RawList implements MapFunction<String, List> {
        @Override
        public List map(String line) {
            return List.of(line);
        }
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new ToSide(), "ENUM<Side>",
            new Words(), "ARRAY<String>",
            new Volumes(), "ARRAY<int>",
            new Buckets(), "ARRAY<List<String>>",
            new Maybe(), "Optional<String>",
            new RawList(), "GENERIC<List>");
}
