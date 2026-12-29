package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import java.util.List;
import java.util.Map;

/** Stage 7: type variables inside POJO fields. */
public class Stage7GenericPojos {

    public static class Box<T> {
        public T value;
    }

    public static class NamedBox extends Box<Long> {
        public String name;
    }

    public static class BoxString implements MapFunction<String, Box<String>> {
        @Override
        public Box<String> map(String line) {
            return new Box<>();
        }
    }

    public static class ToNamedBox implements MapFunction<String, NamedBox> {
        @Override
        public NamedBox map(String line) {
            return new NamedBox();
        }
    }

    // This T and the T of Box are different variables with the same name.
    public static class ToBox<T> implements MapFunction<T, Box<List<T>>> {
        @Override
        public Box<List<T>> map(T value) {
            return new Box<>();
        }
    }

    public static class IntToBox extends ToBox<Integer> {
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new BoxString(), "POJO<Box>{value: String}",
            new ToNamedBox(), "POJO<NamedBox>{name: String, value: Long}",
            new IntToBox(), "POJO<Box>{value: LIST<Integer>}");
}
