package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import com.scratch.typeextractor.cases.Stage1SimpleTypes.Upper;
import java.util.List;
import java.util.Map;

/** Stage 6: the types are spread over superclasses and superinterfaces. */
public class Stage6ClassHierarchy {

    public static class LoudUpper extends Upper {
    }

    public static class ToList<T> implements MapFunction<T, List<T>> {
        @Override
        public List<T> map(T value) {
            return List.of(value);
        }
    }

    public static class StringToList extends ToList<String> {
    }

    public interface Reversed<A, B> extends MapFunction<B, A> {
    }

    public abstract static class Middle<X, Y> implements Reversed<List<X>, Y> {
    }

    public static class Swapped extends Middle<Integer, String> {
        @Override
        public List<Integer> map(String line) {
            return List.of(line.length());
        }
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new LoudUpper(), "String",
            new StringToList(), "LIST<String>",
            new Swapped(), "LIST<Integer>");
}
