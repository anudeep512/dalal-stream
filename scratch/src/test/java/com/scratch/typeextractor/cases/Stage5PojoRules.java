package com.scratch.typeextractor.cases;

import com.scratch.typeextractor.MapFunction;
import java.util.Map;

/** Stage 5: which classes count as a POJO, inherited fields, and classes that contain themselves. */
public class Stage5PojoRules {

    public static class Bean {
        private int volume;

        public int getVolume() {
            return volume;
        }

        public void setVolume(int volume) {
            this.volume = volume;
        }
    }

    public static class NoSetter {
        private int volume;

        public int getVolume() {
            return volume;
        }
    }

    public static class NoDefaultConstructor {
        public String symbol;

        public NoDefaultConstructor(String symbol) {
            this.symbol = symbol;
        }
    }

    static class NotPublic {
        public String symbol;

        public NotPublic() {
        }
    }

    public static class Trade extends Bean {
        public String symbol;
    }

    public static class Node {
        public int value;
        public Node next;
    }

    public static class Pair {
        public Bean first;
        public Bean second;
    }

    public static class ToBean implements MapFunction<String, Bean> {
        @Override
        public Bean map(String line) {
            return new Bean();
        }
    }

    public static class ToNoSetter implements MapFunction<String, NoSetter> {
        @Override
        public NoSetter map(String line) {
            return new NoSetter();
        }
    }

    public static class ToNoDefaultConstructor implements MapFunction<String, NoDefaultConstructor> {
        @Override
        public NoDefaultConstructor map(String line) {
            return new NoDefaultConstructor(line);
        }
    }

    public static class ToNotPublic implements MapFunction<String, NotPublic> {
        @Override
        public NotPublic map(String line) {
            return new NotPublic();
        }
    }

    public static class ToTrade implements MapFunction<String, Trade> {
        @Override
        public Trade map(String line) {
            return new Trade();
        }
    }

    public static class ToNode implements MapFunction<String, Node> {
        @Override
        public Node map(String line) {
            return new Node();
        }
    }

    public static class ToPair implements MapFunction<String, Pair> {
        @Override
        public Pair map(String line) {
            return new Pair();
        }
    }

    public static final Map<MapFunction<?, ?>, String> EXPECTED = Map.of(
            new ToBean(), "POJO<Bean>{volume: int}",
            new ToNoSetter(), "GENERIC<NoSetter>",
            new ToNoDefaultConstructor(), "GENERIC<NoDefaultConstructor>",
            new ToNotPublic(), "GENERIC<NotPublic>",
            new ToTrade(), "POJO<Trade>{symbol: String, volume: int}",
            new ToNode(), "POJO<Node>{next: GENERIC<Node>, value: int}",
            new ToPair(), "POJO<Pair>{first: POJO<Bean>{volume: int}, second: POJO<Bean>{volume: int}}");
}
