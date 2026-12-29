package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import com.scratch.typeextractor.TypeHint;
import com.scratch.typeextractor.cases.Stage4Pojos.Order;
import com.scratch.typeextractor.cases.Stage6ClassHierarchy.ToList;
import java.util.List;
import java.util.Map;

/** Stage 9: the caller supplies the type. Use getMapReturnType(FUNCTION, hint) for every hint. */
public class Stage9TypeHints {

    /** Throws without a hint (stage 8). */
    public static final MapFunction<?, ?> FUNCTION = new ToList<String>();

    public static final Map<TypeHint<?>, String> EXPECTED = Map.of(
            new TypeHint<String>() {}, "String",
            new TypeHint<List<String>>() {}, "LIST<String>",
            new TypeHint<Map<String, Order[]>>() {},
            "MAP<String, ARRAY<POJO<Order>{lots: int, tick: POJO<Tick>{levels: LIST<Integer>, price: double, side: ENUM<Side>, symbol: String}}>>");

    /** Must throw InvalidTypesException: T is still unknown inside this hint. */
    public static final TypeHint<?> BROKEN_HINT = brokenHint();

    private static <T> TypeHint<List<T>> brokenHint() {
        return new TypeHint<List<T>>() {};
    }
}
