# Build a tiny TypeExtractor

## The problem

A Dalal Stream job turns lines of text into ticks:

```java
ticks = lines.map(new ParseTick());   // ParseTick implements MapFunction<String, Tick>
```

Flink must send each `Tick` to other machines, so it needs a serializer for `Tick`. It has to choose one **before any data flows**, when all it has is the `ParseTick` object. So it asks:

> Given this function object, what type does it produce?

Java erases generics from running code, but class files keep the generic types that were *declared*. Your extractor reads those declarations and answers the question.

## What you build

One method. Everything else is a private helper.

```java
public static String getMapReturnType(MapFunction<?, ?> function)
```

```java
getMapReturnType(new ParseTick())
// "POJO<Tick>{levels: LIST<Integer>, price: double, side: ENUM<Side>, symbol: String}"
```

- Start from `function.getClass()`. You need no paths, class names or class loader.
- Describe only the output type (`OUT`). Ignore the input type and the methods of the class.
- Do not call `map()`. Do not use Flink's own classes.

## How the stages work

There are 9 stages. Each adds one ability to the **same method**, and all earlier examples must keep working. After stage 2 you will have the two helpers that the rest builds on:

| Helper | Question it answers | Grows in stages |
| --- | --- | --- |
| `findOutputType(Class<?>)` returns `Type` | Which type was given for `OUT`? | 1, 6, 8 |
| `describe(Type)` returns `String` | How do I print this type? | 1, 2, 3, 4, 5, 7, 8 |

The cases are in `src/test/java/com/scratch/typeextractor/cases`, one file per stage. Each has an `EXPECTED` map from function object to result. Stage 8 also lists the functions that must throw, and stage 9 maps hints to results.

---

## Stage 1: a simple output type

Find the `MapFunction<IN, OUT>` that the class implements, and print its second type argument.

```java
class Upper  implements MapFunction<String, String>
class Length implements Comparable<Length>, MapFunction<String, Integer>
```

| Function | Result |
| --- | --- |
| `Upper` | `String` |
| `Length` | `Integer` |

- `String` and the boxed types (`Integer`, `Long`, `Double`, ...) print their simple name.
- `Length` is there because `MapFunction` is not always the first interface.

**You need:** `Class.getGenericInterfaces()`, `ParameterizedType.getRawType()`, `ParameterizedType.getActualTypeArguments()`

## Stage 2: lists and maps

The output type can contain other types, to any depth. This is where `describe` becomes recursive.

```java
class Split implements MapFunction<String, List<String>>
class Count implements MapFunction<String, Map<String, Long>>
class Group implements MapFunction<String, Map<String, List<Map<String, Long>>>>
```

| Function | Result |
| --- | --- |
| `Split` | `LIST<String>` |
| `Count` | `MAP<String, Long>` |
| `Group` | `MAP<String, LIST<MAP<String, Long>>>` |

**Think about:** why must `describe` take a `Type` and not a `Class<?>`?

## Stage 3: arrays, enums and everything else

```java
class ToSide  implements MapFunction<String, Side>              // enum Side { BUY, SELL }
class Words   implements MapFunction<String, String[]>
class Volumes implements MapFunction<String, int[]>
class Buckets implements MapFunction<String, List<String>[]>
class Maybe   implements MapFunction<String, Optional<String>>
class RawList implements MapFunction<String, List>              // no type argument
```

| Function | Result |
| --- | --- |
| `ToSide` | `ENUM<Side>` |
| `Words` | `ARRAY<String>` |
| `Volumes` | `ARRAY<int>` |
| `Buckets` | `ARRAY<LIST<String>>` |
| `Maybe` | `GENERIC<Optional>` |
| `RawList` | `GENERIC<List>` |

- Primitives keep their own name: `int`, not `Integer`.
- `GENERIC<Name>` means "I have no rule for this". In Flink these types go to the slower Kryo serializer.

**You need:** `Class.getComponentType()`, `GenericArrayType`

**Think about:** why is `String[]` a `Class`, but `List<String>[]` is not?

## Stage 4: POJOs

A plain data class is described field by field, using `describe` again for each field.

```java
public class Tick {
    public String symbol;
    public double price;
    public Side side;
    public List<Integer> levels;
    public static int seen;
    public transient int cached;
}

public class Order {
    public Tick tick;
    public int lots;
}

class ParseTick  implements MapFunction<String, Tick>
class ParseTicks implements MapFunction<String, List<Tick>>
class ParseOrder implements MapFunction<String, Order>
```

| Function | Result |
| --- | --- |
| `ParseTick` | `POJO<Tick>{levels: LIST<Integer>, price: double, side: ENUM<Side>, symbol: String}` |
| `ParseTicks` | `LIST<` the `Tick` text above `>` |
| `ParseOrder` | `POJO<Order>{lots: int, tick:` the `Tick` text above `}` |

- Skip `static`, `transient` and synthetic fields.
- Sort the fields by name. Java does not promise an order for `getDeclaredFields()`, and Flink sorts them too.

If `describe` was built well in stage 2, `ParseTicks` works without extra code.

## Stage 5: when is a class a POJO?

A class is a POJO only if **all** of these hold. Otherwise the whole class prints `GENERIC<Name>`.

1. The class is public.
2. It has a public no-argument constructor.
3. It has at least one field that is not skipped.
4. Each of those fields is public, or has a public `getX()` and `setX(...)`.

Two more rules:

- Fields inherited from superclasses count.
- A class met again **inside itself** prints `GENERIC<Name>`. Without this, `Node` never ends.

| Output class | Result |
| --- | --- |
| `Bean`: private `int volume`, with getter and setter | `POJO<Bean>{volume: int}` |
| `NoSetter`: private `int volume`, getter only | `GENERIC<NoSetter>` |
| `NoDefaultConstructor`: only constructor takes a `String` | `GENERIC<NoDefaultConstructor>` |
| `NotPublic`: class is not public | `GENERIC<NotPublic>` |
| `Trade extends Bean`: adds public `String symbol` | `POJO<Trade>{symbol: String, volume: int}` |
| `Node`: public `int value`, public `Node next` | `POJO<Node>{next: GENERIC<Node>, value: int}` |
| `Pair`: public `Bean first`, public `Bean second` | `POJO<Pair>{first: POJO<Bean>{volume: int}, second: POJO<Bean>{volume: int}}` |

**Think about:** `Node` and `Pair` both meet a class twice. What is different?

## Stage 6: climb the class hierarchy

So far every function implemented `MapFunction` directly. Now the types are spread over several classes. This is the heart of the real `TypeExtractor`.

```java
class LoudUpper extends Upper

class ToList<T> implements MapFunction<T, List<T>>
class StringToList extends ToList<String>

interface Reversed<A, B> extends MapFunction<B, A>
abstract class Middle<X, Y> implements Reversed<List<X>, Y>
class Swapped extends Middle<Integer, String>
```

| Function | Result |
| --- | --- |
| `LoudUpper` | `String` |
| `StringToList` | `LIST<String>` |
| `Swapped` | `LIST<Integer>` |

- Climb through superclasses **and** superinterfaces until you reach `MapFunction`.
- On the way, remember what each type variable stands for. Do `Swapped` on paper first:

```
Swapped    X = Integer      Y = String
Middle     A = List<X>      B = Y
Reversed   IN = B           OUT = A
                            OUT = A = List<X> = List<Integer>
```

**You need:** `Class.getGenericSuperclass()`, `Class.getTypeParameters()`, `TypeVariable`, and a `Map<TypeVariable<?>, Type>`

**Think about:** why is the variable's name (`"T"`) a bad key for that map?

## Stage 7: generic POJOs

Type variables also appear in fields. Use the same map from stage 6.

```java
public class Box<T> { public T value; }
public class NamedBox extends Box<Long> { public String name; }

class BoxString  implements MapFunction<String, Box<String>>
class ToNamedBox implements MapFunction<String, NamedBox>

class ToBox<T> implements MapFunction<T, Box<List<T>>>
class IntToBox extends ToBox<Integer>
```

| Function | Result |
| --- | --- |
| `BoxString` | `POJO<Box>{value: String}` |
| `ToNamedBox` | `POJO<NamedBox>{name: String, value: Long}` |
| `IntToBox` | `POJO<Box>{value: LIST<Integer>}` |

`IntToBox` has two different variables that are both named `T`. It fails if you used names as keys.

## Stage 8: admit when the type is gone

Sometimes nothing in the class files says what the type is. Throw your own `InvalidTypesException` (a `RuntimeException`) instead of guessing. The message must name the variable and the function class, and suggest a fix.

| Function | Variable that is unknown |
| --- | --- |
| `new Identity<String>()`, where `Identity<T> implements MapFunction<T, T>` | `T` |
| `new ToList<String>()` | `T` |
| `RawFn implements MapFunction` (no type arguments) | `OUT` |
| the lambda `s -> s.length()` | `OUT` |

**Think about:** `new ToList<String>()` fails, but `new ToList<String>() {}` works. Why do two braces make the difference?

## Stage 9: let the caller help

This is what `.returns(...)` does in Flink.

```java
public static String getMapReturnType(MapFunction<?, ?> function, TypeHint<?> hint)
```

```java
getMapReturnType(new ToList<String>(), new TypeHint<List<String>>() {})   // "LIST<String>"
```

- The hint replaces extraction, so it also works for lambdas.
- A hint can be broken too. This one must throw, because `T` is still unknown:

```java
static <T> TypeHint<List<T>> hint() { return new TypeHint<List<T>>() {}; }
```

If stage 6 can climb to *any* target class and not only `MapFunction`, this stage is a few lines.

---

## You are done when

- All examples from all 9 stages pass together.
- There is **one** `describe` and **one** climbing method, with no copy for hints or fields.
- You can explain, without running it, what `Swapped` prints and why the lambda fails.

## Then read the real one

Open Flink's `TypeExtractor` and find the code that does your stage 4 (`analyzePojo`), stage 5 (`isValidPojoField`, `countTypeInHierarchy`) and stage 6 (`materializeTypeVariable`).

Your version differs from Flink 2.4.0 on purpose, to keep the rules simple:

| Case | Yours | Flink 2.4.0 |
| --- | --- | --- |
| `int` field | `int` | the same type as `Integer` |
| `Group`, `StringToList`, `Swapped` | full nested type | `GenericType<Map>` or `GenericType<List>`: its list and map support needs plain classes as elements |
| `new ToList<String>()` | throws | `GenericType<List>`, no error |
| the lambda `s -> s.length()` | throws | `Integer`, which it reads from the serialized lambda |
| a lambda returning `List<String>` | throws | throws |
| `new Identity<String>()` | throws | works if you pass it the input type |

**Extra challenge:** add `getMapReturnType(function, inputType)`, so that `Identity` works when the caller says the input is `String`.
