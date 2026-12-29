package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import com.scratch.typeextractor.cases.Stage3ArraysEnumsGeneric.Side;
import java.util.List;
import java.util.Map;

/** Stage 4: plain data classes, described field by field with the fields sorted by name. */
public class Stage4Pojos {

    public static class Tick {
        public String symbol;
        public double price;
        public Side side;
        public List<Integer> levels;
        public static int seen;         // skipped
        public transient int cached;    // skipped
    }

    public static class Order {
        public Tick tick;
        public int lots;
    }

    public static class ParseTick implements MapFunction<String, Tick> {
        @Override
        public Tick map(String line) {
            return new Tick();
        }
    }

    public static class ParseTicks implements MapFunction<String, List<Tick>> {
        @Override
        public List<Tick> map(String line) {
            return List.of(new Tick());
        }
    }

    public static class ParseOrder implements MapFunction<String, Order> {
        @Override
        public Order map(String line) {
            return new Order();
        }
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new ParseTick(),
            "POJO<Tick>{symbol: String, price: double, side: ENUM<Side>, levels: List<Integer>}",
            new ParseTicks(),
            "List<POJO<Tick>{symbol: String, price: double, side: ENUM<Side>, levels: List<Integer>}>",
            new ParseOrder(),
            "POJO<Order>{tick: POJO<Tick>{symbol: String, price: double, side: ENUM<Side>, levels: List<Integer>}, lots: int}");
}
