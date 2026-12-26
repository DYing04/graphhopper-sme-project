# Migrating to HPPC 0.13.0

GraphHopper now uses HPPC 0.13.0 instead of 0.8.1. This matters only if your Java code
calls GraphHopper's collection classes or HPPC directly. The HTTP API is not changed by this upgrade.

## Removed GraphHopper constructors
The constructor `(int capacity, double loadFactor, HashOrderMixingStrategy hashOrderMixer)` was removed from
`GHIntHashSet`, `GHIntLongHashMap`, `GHIntObjectHashMap`, `GHLongHashSet`,
`GHLongLongHashMap`, `GHLongObjectHashMap` and `GHObjectIntHashMap`.
Use `(int capacity, double loadFactor)` instead.

## HPPC API changes
- `HashOrderMixing` and `HashOrderMixingStrategy` are no longer available.
- The `*Scatter*` classes (for example `LongScatterSet`) are no longer available. Use the `*Hash*` equivalents.
- On array lists such as `IntArrayList`, replace `remove(index)` with `removeAt(index)`.
- Replace `IndirectComparator` with an `IntBinaryOperator` in the indirect-sort API.

The two-argument constructor uses a fixed iteration seed, so iteration order stays the same between runs. If your code supplied a custom mixer, check any logic that depends on iteration order.