package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import com.scratch.typeextractor.cases.Stage6ClassHierarchy.ToList;
import java.util.Map;

/** Stage 8: the output type is not written in any class file, so the extractor must throw. */
public class Stage8ErasedTypes {

    public static class Identity<T> implements MapFunction<T, T> {
        @Override
        public T map(T value) {
            return value;
        }
    }

    @SuppressWarnings("rawtypes")
    public static class RawFn implements MapFunction {
        @Override
        public Object map(Object value) {
            return value;
        }
    }

    public static final MapFunction<String, Integer> LAMBDA = line -> line.length();

    /** These work: the braces create a subclass, and it records String. */
    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new ToList<String>() {}, "LIST<String>",
            new Identity<String>() {}, "String");

    /**
     * Each of these must throw InvalidTypesException. The value is the name of the unknown
     * variable, which the message must contain, together with the function's class name.
     */
    public static final Map<MapFunction<?, ?>, String> EXPECTED_UNKNOWN_VARIABLE = Map.of(
            new Identity<String>(), "T",
            new ToList<String>(), "T",
            new RawFn(), "OUT",
            LAMBDA, "OUT");
}
