package com.dalalstream.jobs;

import org.apache.flink.api.common.functions.FlatMapFunction;
import org.apache.flink.api.common.functions.JoinFunction;
import org.apache.flink.api.common.functions.MapFunction;
import org.apache.flink.api.common.functions.Partitioner;
import org.apache.flink.api.common.functions.RichMapFunction;
import org.apache.flink.api.common.typeinfo.TypeInfo;
import org.apache.flink.api.common.typeinfo.TypeInfoFactory;
import org.apache.flink.api.common.typeinfo.TypeInformation;
import org.apache.flink.api.common.typeinfo.Types;
import org.apache.flink.api.java.typeutils.ResultTypeQueryable;
import org.apache.flink.api.java.functions.KeySelector;
import org.apache.flink.api.java.tuple.Tuple;
import org.apache.flink.api.java.tuple.Tuple0;
import org.apache.flink.api.java.tuple.Tuple2;
import org.apache.flink.api.java.tuple.Tuple3;
import org.apache.flink.api.java.typeutils.TypeExtractor;
import org.apache.flink.types.IntValue;
import org.apache.flink.types.Row;
import org.apache.flink.types.bitmap.Bitmap;
import org.apache.flink.types.variant.Variant;

import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Type;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Manual probe for TypeExtractor. Run main() in IntelliJ with breakpoints set in
 * TypeExtractor.java.
 *
 * Every section exercises a distinct branch of TypeExtractor so a single debug session shows
 * which privateGetForClass / createTypeInfoWithTypeHierarchy / analyzePojo / getUnaryOperatorReturnType
 * branch was taken.
 */
public class TypeExtractorProbe {

    // ------------------------------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------------------------------

    private static void section(String title) {
        System.out.println();
        System.out.println("=== " + title + " ===");
    }

//    FlatMapFunction<String, String> flatMapLambda = (s, out) -> out.collect(s);
//    show("FlatMap lambda", () -> TypeExtractor.getFlatMapReturnTypes(flatMapLambda, Types.STRING));

    private static void show(String label, Supplier<? extends TypeInformation<?>> supplier) {
        try {
            TypeInformation<?> ti = supplier.get();
            String typeClassName;
            try {
                typeClassName = ti == null || ti.getTypeClass() == null
                        ? "null"
                        : ti.getTypeClass().getSimpleName();
            } catch (Throwable t) {
                // MissingTypeInfo.getTypeClass() intentionally throws
                typeClassName = "<throws " + t.getClass().getSimpleName() + ">";
            }
            System.out.printf(
                    "%-45s -> %-22s typeClass=%-20s %s%n",
                    label,
                    ti == null ? "null" : ti.getClass().getSimpleName(),
                    typeClassName,
                    ti);
        } catch (Throwable t) {
            System.out.printf(
                    "%-45s -> EXCEPTION %s: %s%n",
                    label, t.getClass().getSimpleName(), t.getMessage());
        }
    }

    private static void expectException(String label, Runnable action) {
        try {
            action.run();
            System.out.printf("%-45s -> NO EXCEPTION (unexpected)%n", label);
        } catch (Throwable t) {
            System.out.printf(
                    "%-45s -> EXCEPTION %s: %s%n",
                    label, t.getClass().getSimpleName(), t.getMessage());
        }
    }

    private static Type genericFieldType(Class<?> owner, String fieldName) {
        try {
            Field f = owner.getDeclaredField(fieldName);
            return f.getGenericType();
        } catch (NoSuchFieldException e) {
            throw new RuntimeException(e);
        }
    }

    // ------------------------------------------------------------------------------------------
    // POJO / type fixtures
    // ------------------------------------------------------------------------------------------

    public static class PublicFieldsPojo {
        public String symbol;
        public long price;
        public int volume;

        public PublicFieldsPojo() {}
    }

    public static class BeanPojo {
        private String symbol;
        private long price;

        public BeanPojo() {}

        public String getSymbol() {
            return symbol;
        }

        public void setSymbol(String symbol) {
            this.symbol = symbol;
        }

        public long getPrice() {
            return price;
        }

        public void setPrice(long price) {
            this.price = price;
        }
    }

    static class PackagePrivatePojo {
        public String symbol;

        public PackagePrivatePojo() {}
    }

    public static class EmptyPojo {
        public EmptyPojo() {}
    }

    public static class BadFieldPojo {
        private String hidden;

        public BadFieldPojo() {}
    }

    public static class NoDefaultCtorPojo {
        public String symbol;

        public NoDefaultCtorPojo(String symbol) {
            this.symbol = symbol;
        }
    }

    public static class PrivateCtorPojo {
        public String symbol;

        private PrivateCtorPojo() {}
    }

    public static class CustomSerializationPojo {
        public String symbol;

        public CustomSerializationPojo() {}

        private void writeObject(ObjectOutputStream out) throws IOException {
            out.defaultWriteObject();
        }

        private void readObject(ObjectInputStream in) throws IOException, ClassNotFoundException {
            in.defaultReadObject();
        }
    }

    public record TickRecord(String symbol, long price, int volume) {}

    public static class Node {
        public String name;
        public Node next;

        public Node() {}
    }

    public static class TimeFieldPojo {
        public LocalDate tradingDate;
        public String symbol;

        public TimeFieldPojo() {}
    }

    public static class NestedPojo {
        public String symbol;
        public BeanPojo details;

        public NestedPojo() {}
    }

    public static class CollectionPojo {
        public List<String> listOfString;
        public Set<Integer> setOfInt;
        public Map<String, Double> mapStrDouble;
        public List rawList;
        public List<?> wildcardList;
        public LinkedList<String> linkedList;
        public List<String>[] arrayOfList;

        public CollectionPojo() {}
    }

    public static class GenericHolder<T> {
        public T value;

        public GenericHolder() {}
    }

    public static class GenericHolderWrapper {
        public GenericHolder<String> holder;

        public GenericHolderWrapper() {}
    }

    public static class GenericArrayHolder<T> {
        public T[] items;

        public GenericArrayHolder() {}
    }

    public static class GenericArrayWrapper {
        public GenericArrayHolder<String> holder;

        public GenericArrayWrapper() {}
    }

    public static class PairBox<A, B> {
        public A first;
        public B second;

        public PairBox() {}
    }

    public static class PairBoxWrapper {
        public PairBox<String, Integer> pair;

        public PairBoxWrapper() {}
    }

    public enum Exchange {
        NSE,
        BSE
    }

    public interface Shape {
        double area();
    }

    public static class NamedTuple extends Tuple2<String, Integer> {
        public String label;
    }

    // --- @TypeInfo factories ---------------------------------------------------------------

    public static class PointFactory extends TypeInfoFactory<Point> {
        @Override
        public TypeInformation<Point> createTypeInfo(
                Type t, Map<String, TypeInformation<?>> genericParameters) {
            System.out.println("  [PointFactory] invoked for t=" + t + " params=" + genericParameters);
            return Types.GENERIC(Point.class);
        }
    }

    @TypeInfo(PointFactory.class)
    public static class Point {
        public int x;
        public int y;

        public Point() {}
    }

    public static class FieldFactoryPojo {
        @TypeInfo(PointFactory.class)
        public Point point;
    }

    public static class RegisteredQuote {
        public String symbol;
        public long price;
    }

    public static class RegisteredQuoteFactory extends TypeInfoFactory<RegisteredQuote> {
        @Override
        public TypeInformation<RegisteredQuote> createTypeInfo(
                Type t, Map<String, TypeInformation<?>> genericParameters) {
            System.out.println(
                    "  [RegisteredQuoteFactory] invoked for t=" + t + " params=" + genericParameters);
            return Types.GENERIC(RegisteredQuote.class);
        }
    }

    // --- Function fixtures ------------------------------------------------------------------

    public static class TickParser extends RichMapFunction<String, PublicFieldsPojo> {
        @Override
        public PublicFieldsPojo map(String value) {
            PublicFieldsPojo p = new PublicFieldsPojo();
            p.symbol = value;
            return p;
        }
    }

    public static class ExplicitStringMapper
            implements MapFunction<String, String>, org.apache.flink.api.java.typeutils.ResultTypeQueryable<String> {
        @Override
        public String map(String value) {
            return value;
        }

        @Override
        public TypeInformation<String> getProducedType() {
            return Types.STRING;
        }
    }

    public static class GenericIdentityMapper<T> implements MapFunction<T, T> {
        @Override
        public T map(T value) {
            return value;
        }
    }

    public static class StringIdentityMapper extends GenericIdentityMapper<String> {}

    @SuppressWarnings("rawtypes")
    public static class ErasedIdentityMapper extends GenericIdentityMapper {}

    // ------------------------------------------------------------------------------------------
    // Main
    // ------------------------------------------------------------------------------------------

    public static void main(String[] args) throws Exception {

        section("1. BasicTypeInfo / primitives / boxed / misc basic");
        show("String", () -> TypeExtractor.getForClass(String.class));
        show("int.class", () -> TypeExtractor.createTypeInfo(int.class));
        show("Integer.class", () -> TypeExtractor.createTypeInfo(Integer.class));
        show("Long", () -> TypeExtractor.createTypeInfo(Long.class));
        show("Double", () -> TypeExtractor.createTypeInfo(Double.class));
        show("Boolean", () -> TypeExtractor.createTypeInfo(Boolean.class));
        show("Character", () -> TypeExtractor.createTypeInfo(Character.class));
        show("Void", () -> TypeExtractor.createTypeInfo(Void.class));
        show("BigInteger", () -> TypeExtractor.createTypeInfo(BigInteger.class));
        show("BigDecimal", () -> TypeExtractor.createTypeInfo(BigDecimal.class));
        show("UUID", () -> TypeExtractor.createTypeInfo(UUID.class));
        show("Instant", () -> TypeExtractor.createTypeInfo(Instant.class));

        section("2. SqlTimeTypeInfo");
        show("java.sql.Date", () -> TypeExtractor.createTypeInfo(java.sql.Date.class));
        show("java.sql.Time", () -> TypeExtractor.createTypeInfo(java.sql.Time.class));
        show("java.sql.Timestamp", () -> TypeExtractor.createTypeInfo(Timestamp.class));

        section("3. Arrays (primitive / basic / object / nested)");
        show("int[]", () -> TypeExtractor.createTypeInfo(int[].class));
        show("byte[]", () -> TypeExtractor.createTypeInfo(byte[].class));
        show("int[][]", () -> TypeExtractor.createTypeInfo(int[][].class));
        show("String[]", () -> TypeExtractor.createTypeInfo(String[].class));
        show("Integer[]", () -> TypeExtractor.createTypeInfo(Integer[].class));
        show("Double[]", () -> TypeExtractor.createTypeInfo(Double[].class));
        show("PublicFieldsPojo[]", () -> TypeExtractor.createTypeInfo(PublicFieldsPojo[].class));
        show("PublicFieldsPojo[][]", () -> TypeExtractor.createTypeInfo(PublicFieldsPojo[][].class));

        section("4. Object.class / Class.class / interface / generic fallbacks");
        show("Object.class", () -> TypeExtractor.createTypeInfo(Object.class));
        show("Class.class", () -> TypeExtractor.createTypeInfo(Class.class));
        show("Shape (interface)", () -> TypeExtractor.createTypeInfo(Shape.class));
        show("java.time.LocalDate", () -> TypeExtractor.createTypeInfo(LocalDate.class));
        show("List (raw)", () -> TypeExtractor.createTypeInfo(List.class));
        show("LinkedList (raw)", () -> TypeExtractor.createTypeInfo(LinkedList.class));

        section("5. Value / Enum / Variant / Bitmap / Tuple");
        show("IntValue (Value)", () -> TypeExtractor.createTypeInfo(IntValue.class));
        show("Exchange enum", () -> TypeExtractor.createTypeInfo(Exchange.class));
        show("Variant", () -> TypeExtractor.createTypeInfo(Variant.class));
        show("Bitmap", () -> TypeExtractor.createTypeInfo(Bitmap.class));
        show("Tuple0", () -> TypeExtractor.createTypeInfo(Tuple0.class));
        expectException("Tuple2<class> raw (no generics)",
                () -> TypeExtractor.createTypeInfo(Tuple2.class));
        expectException("Tuple3<class> raw (no generics)",
                () -> TypeExtractor.createTypeInfo(Tuple3.class));

        section("6. Tuples via POJO field (real parameterized Tuple types)");
        show("TuplePojo.t2 (Tuple2<String,Integer>)",
                () -> TypeExtractor.createTypeInfo(genericFieldType(TuplePojo.class, "t2")));
        show("TuplePojo.t3 (Tuple3<PublicFieldsPojo,String,Integer>)",
                () -> TypeExtractor.createTypeInfo(genericFieldType(TuplePojo.class, "t3")));
        show("TuplePojo.nested (Tuple2<Tuple2<String,Integer>,Long>)",
                () -> TypeExtractor.createTypeInfo(genericFieldType(TuplePojo.class, "nested")));
        show("TuplePojo.rawTuple (Tuple2 raw)",
                () -> TypeExtractor.createTypeInfo(genericFieldType(TuplePojo.class, "rawTuple")));
        show("TuplePojo.bareTuple (Tuple)",
                () -> TypeExtractor.createTypeInfo(genericFieldType(TuplePojo.class, "bareTuple")));
        show("TuplePojo.namedTuple (NamedTuple)",
                () -> TypeExtractor.createTypeInfo(genericFieldType(TuplePojo.class, "namedTuple")));
        expectException("Tuple.class raw", () -> TypeExtractor.createTypeInfo(Tuple.class));
        expectException("Tuple2.class raw", () -> TypeExtractor.createTypeInfo(Tuple2.class));
        expectException("Tuple3.class raw", () -> TypeExtractor.createTypeInfo(Tuple3.class));

        section("7. POJO success cases");
        show("PublicFieldsPojo", () -> TypeExtractor.createTypeInfo(PublicFieldsPojo.class));
        show("BeanPojo (getters/setters)", () -> TypeExtractor.createTypeInfo(BeanPojo.class));
        show("NestedPojo", () -> TypeExtractor.createTypeInfo(NestedPojo.class));
        show("TickRecord (Java record)", () -> TypeExtractor.createTypeInfo(TickRecord.class));
        show("TimeFieldPojo (LocalDate -> generic field)",
                () -> TypeExtractor.createTypeInfo(TimeFieldPojo.class));
        show("Row.class", () -> TypeExtractor.createTypeInfo(Row.class));

        section("8. POJO failure cases -> GenericTypeInfo");
        show("PackagePrivatePojo", () -> TypeExtractor.createTypeInfo(PackagePrivatePojo.class));
        show("EmptyPojo (no fields)", () -> TypeExtractor.createTypeInfo(EmptyPojo.class));
        show("BadFieldPojo (private, no accessors)",
                () -> TypeExtractor.createTypeInfo(BadFieldPojo.class));
        show("NoDefaultCtorPojo", () -> TypeExtractor.createTypeInfo(NoDefaultCtorPojo.class));
        show("PrivateCtorPojo", () -> TypeExtractor.createTypeInfo(PrivateCtorPojo.class));
        show("CustomSerializationPojo (writeObject/readObject)",
                () -> TypeExtractor.createTypeInfo(CustomSerializationPojo.class));
        show("Node (recursive self-reference)",
                () -> TypeExtractor.createTypeInfo(Node.class));

        section("9. Collections (parameterized field types)");
        show("CollectionPojo as a whole",
                () -> TypeExtractor.createTypeInfo(CollectionPojo.class));
        show("List<String>",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "listOfString")));
        show("Set<Integer>",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "setOfInt")));
        show("Map<String,Double>",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "mapStrDouble")));
        show("List raw",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "rawList")));
        show("List<?> wildcard",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "wildcardList")));
        show("LinkedList<String>",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "linkedList")));
        show("List<String>[] generic array",
                () -> TypeExtractor.createTypeInfo(genericFieldType(CollectionPojo.class, "arrayOfList")));

        section("10. Generics: type variable materialization / generic arrays / generic POJO");
        show("GenericHolder.class raw", () -> TypeExtractor.createTypeInfo(GenericHolder.class));
        show("GenericHolderWrapper (Holder<String>)",
                () -> TypeExtractor.createTypeInfo(GenericHolderWrapper.class));
        show("GenericArrayWrapper (T[] with T=String)",
                () -> TypeExtractor.createTypeInfo(GenericArrayWrapper.class));
        show("PairBox.class raw", () -> TypeExtractor.createTypeInfo(PairBox.class));
        show("PairBoxWrapper (PairBox<String,Integer>)",
                () -> TypeExtractor.createTypeInfo(PairBoxWrapper.class));

        section("11. @TypeInfo factories (annotated class, annotated field, registered)");
        show("Point (@TypeInfo on class)", () -> TypeExtractor.createTypeInfo(Point.class));
        show("FieldFactoryPojo (@TypeInfo on field)",
                () -> TypeExtractor.createTypeInfo(FieldFactoryPojo.class));
        TypeExtractor.registerFactory(RegisteredQuote.class, RegisteredQuoteFactory.class);
        show("RegisteredQuote (registerFactory)",
                () -> TypeExtractor.createTypeInfo(RegisteredQuote.class));
        show("getForObject(new Point())", () -> TypeExtractor.getForObject(new Point()));

        section("12. getForObject: tuples / Row / pojo / arrays");
        show("getForObject(String)", () -> TypeExtractor.getForObject("NSE:RELIANCE"));
        show("getForObject(Tuple2<String,Integer>)",
                () -> TypeExtractor.getForObject(new Tuple2<>("NSE", 1)));
        expectException("getForObject(Tuple2 with null)",
                () -> TypeExtractor.getForObject(new Tuple2<String, Integer>("NSE", null)));
        Row row = new Row(3);
        row.setField(0, "NSE");
        row.setField(1, 100L);
        row.setField(2, true);
        show("getForObject(Row no nulls)", () -> TypeExtractor.getForObject(row));
        Row rowWithNull = new Row(2);
        rowWithNull.setField(0, "NSE");
        show("getForObject(Row with null)", () -> TypeExtractor.getForObject(rowWithNull));
        show("getForObject(PublicFieldsPojo)",
                () -> TypeExtractor.getForObject(new PublicFieldsPojo()));
        show("getForObject(int[])", () -> TypeExtractor.getForObject(new int[] {1, 2, 3}));
        NamedTuple namedTuple = new NamedTuple();
        namedTuple.f0 = "NSE";
        namedTuple.f1 = 1;
        namedTuple.label = "extra";
        show("getForObject(NamedTuple extra field)", () -> TypeExtractor.getForObject(namedTuple));
        expectException("getForObject(null)", () -> TypeExtractor.getForObject(null));

        section("13. Unary functions: lambdas, method refs, closures, anonymous classes, generics");
        MapFunction<String, Integer> methodRef = String::length;
        show("lambda method ref String::length",
                () -> TypeExtractor.getMapReturnTypes(methodRef, Types.STRING));

        final String suffix = "!";
        MapFunction<String, String> closureLambda = s -> s + suffix;
        show("lambda with captured variable",
                () -> TypeExtractor.getMapReturnTypes(closureLambda, Types.STRING));

        MapFunction<String, Tuple2<String, Integer>> tupleLambda =
                s -> new Tuple2<>(s, s.length());
        show("lambda returning Tuple2<String,Integer>",
                () -> TypeExtractor.getMapReturnTypes(tupleLambda, Types.STRING));

        MapFunction<String, List<String>> listLambda = s -> List.of(s);
        show("lambda returning List<String>",
                () -> TypeExtractor.getMapReturnTypes(listLambda, Types.STRING));

        MapFunction<String, PublicFieldsPojo> pojoLambda =
                s -> {
                    PublicFieldsPojo p = new PublicFieldsPojo();
                    p.symbol = s;
                    return p;
                };
        show("lambda returning PublicFieldsPojo",
                () -> TypeExtractor.getMapReturnTypes(pojoLambda, Types.STRING));

        FlatMapFunction<String, String> flatMapLambda = (s, out) -> out.collect(s);
        show("FlatMap lambda", () -> TypeExtractor.getFlatMapReturnTypes(flatMapLambda, Types.STRING));

        MapFunction<String, Tuple2<String, Integer>> anonymousTupleMapper =
                new MapFunction<String, Tuple2<String, Integer>>() {
                    @Override
                    public Tuple2<String, Integer> map(String value) {
                        return new Tuple2<>(value, value.length());
                    }
                };
        show("anonymous MapFunction returning Tuple2",
                () -> TypeExtractor.getMapReturnTypes(anonymousTupleMapper, Types.STRING));

        MapFunction<String, List<String>> anonymousListMapper =
                new MapFunction<String, List<String>>() {
                    @Override
                    public List<String> map(String value) {
                        return List.of(value);
                    }
                };
        show("anonymous MapFunction returning List<String>",
                () -> TypeExtractor.getMapReturnTypes(anonymousListMapper, Types.STRING));

        FlatMapFunction<String, String> anonymousFlatMap =
                new FlatMapFunction<String, String>() {
                    @Override
                    public void flatMap(String value, org.apache.flink.util.Collector<String> out) {
                        out.collect(value);
                    }
                };
        show("anonymous FlatMapFunction<String,String>",
                () -> TypeExtractor.getFlatMapReturnTypes(anonymousFlatMap, Types.STRING));

        KeySelector<String, Integer> keySelectorLambda = s -> s.length();
        show("KeySelector lambda",
                () -> TypeExtractor.getKeySelectorTypes(keySelectorLambda, Types.STRING));

        Partitioner<String> partitionerLambda =
                (key, numPartitions) -> Math.abs(key.hashCode()) % numPartitions;
        show("Partitioner lambda", () -> TypeExtractor.getPartitionerTypes(partitionerLambda));

        MapFunction<String, Integer> anonymousMapper =
                new MapFunction<String, Integer>() {
                    @Override
                    public Integer map(String value) {
                        return value.length();
                    }
                };
        show("anonymous MapFunction class",
                () -> TypeExtractor.getMapReturnTypes(anonymousMapper, Types.STRING));

        show("RichMapFunction<TickParser>",
                () -> TypeExtractor.getMapReturnTypes(new TickParser(), Types.STRING));

        show("StringIdentityMapper (generic hierarchy)",
                () -> TypeExtractor.getMapReturnTypes(new StringIdentityMapper(), Types.STRING));

        show("ErasedIdentityMapper (input inference)",
                () -> TypeExtractor.getMapReturnTypes(new ErasedIdentityMapper(), Types.STRING));
        show("ErasedIdentityMapper with POJO input type",
                () -> TypeExtractor.getMapReturnTypes(
                        new ErasedIdentityMapper(),
                        TypeExtractor.createTypeInfo(PublicFieldsPojo.class)));
        show("ErasedIdentityMapper with Tuple input type",
                () -> TypeExtractor.getMapReturnTypes(
                        new ErasedIdentityMapper(),
                        TypeExtractor.getForObject(new Tuple2<>("NSE", 1))));

        show("ExplicitStringMapper (ResultTypeQueryable)",
                () -> TypeExtractor.getMapReturnTypes(new ExplicitStringMapper(), Types.STRING));

        JoinFunction<String, Integer, String> joinLambda = (left, right) -> left + right;
        show("Join lambda (getBinaryOperatorReturnType)",
                () -> TypeExtractor.getBinaryOperatorReturnType(
                        joinLambda,
                        JoinFunction.class,
                        0,
                        1,
                        2,
                        TypeExtractor.NO_INDEX,
                        Types.STRING,
                        Types.INT,
                        "joinFn",
                        false));

        @SuppressWarnings("rawtypes")
        MapFunction rawMap =
                new MapFunction() {
                    @Override
                    public Object map(Object value) {
                        return value;
                    }
                };
        show("raw anonymous MapFunction allowMissing=true",
                () -> TypeExtractor.getMapReturnTypes(rawMap, Types.STRING, "rawMap", true));
        expectException("raw anonymous MapFunction allowMissing=false",
                () -> TypeExtractor.getMapReturnTypes(rawMap, Types.STRING, "rawMap", false));

        System.out.println();
        System.out.println("Done. Set breakpoints in TypeExtractor and rerun individual sections.");
    }

    // Tuple fixtures used via reflection so the field generic type reaches TypeExtractor directly.
    public static class TuplePojo {
        public Tuple2<String, Integer> t2;
        public Tuple3<PublicFieldsPojo, String, Integer> t3;
        public Tuple2<Tuple2<String, Integer>, Long> nested;
        @SuppressWarnings("rawtypes")
        public Tuple2 rawTuple;
        public Tuple bareTuple;
        public NamedTuple namedTuple;
    }
}
