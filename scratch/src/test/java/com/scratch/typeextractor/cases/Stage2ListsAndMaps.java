package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import java.util.List;
import java.util.Map;

/** Stage 2: lists and maps, nested to any depth. */
public class Stage2ListsAndMaps {

    public static class Split implements MapFunction<String, List<String>> {
        @Override
        public List<String> map(String line) {
            return List.of(line.split(","));
        }
    }

    public static class Count implements MapFunction<String, Map<String, Long>> {
        @Override
        public Map<String, Long> map(String line) {
            return Map.of(line, 1L);
        }
    }

    public static class Group implements MapFunction<String, Map<String, List<Map<String, Long>>>> {
        @Override
        public Map<String, List<Map<String, Long>>> map(String line) {
            return Map.of(line, List.of(Map.of(line, 1L)));
        }
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new Split(), "List<String>",
            new Count(), "Map<String,Long>",
            new Group(), "Map<String,List<Map<String,Long>>>");
}
