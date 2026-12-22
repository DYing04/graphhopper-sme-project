# P4: Changed test results after the HPPC upgrade

HPPC 0.8.1 was upgraded to 0.13.0 in P3 (#20). This note lists every test or route that gave a different result, why it changed and what we decided.

## Results

| # | Test or route | HPPC 0.8.1 | `hppc-trial` (no fix) | `p3-hppc` (with P3's fix) | Cause | Decision |
|---|---|---|---|---|---|---|
| 1 | `GraphHopperTest.testMonacoDifferentAlgorithms` (dijkstrabi, CH): visited nodes | 45 | 43 | 45 | CH neighbour order | Keep 45. Same route: 3,587.57 m, 105 points |
| 2 | `GraphHopperTest.testMonacoDifferentAlgorithms` (astarbi, CH): visited nodes | 43 | 41 | 43 | CH neighbour order | Keep 43. Same route as row 1 |
| 3 | `AlternativeRouteEdgeCHTest.testCalcOtherAlternatives`: paths found | 2 (40 km shortest + 58 km) | 3 (40 km shortest + 50 km and 90 km) | 2 | CH neighbour order | Keep the original. The shortest path is the same and both sets are within the test's limit |
| 4 | `EdgeBasedNodeContractorTest.testNodeContraction_duplicateEdge_severalLoops`: shortcuts | 11 shortcuts | Same 11 shortcuts, different order, 2 skip-edge IDs swapped | Same as 0.8.1 | `BridgePathFinder` map order | Keep the original. Only internal IDs changed |
| 5 | `RestrictionSetterTest.artificialEdgeSnapping_twoVirtualNodes`: virtual node IDs | 8/7/9 | 9/7/8 | 8/7/9 | `QueryOverlayBuilder` map order | Keep the original. Only internal IDs changed |
| 6 | P2 route `foot-station-port-ch` (#21): turn instructions | 18 | 17 | 18 | CH neighbour order picks the other of 2 equal footpaths | Keep 18. Same distance (719.466 m), time, weight and 65 points |

**Conclusion:** none of the 6 changes was a wrong route. Each one came from the new hash map loop order in HPPC 0.13.0. With P3's fix all 6 go back to their original values, so no expected value in the tests had to change.

## Why the order matters

Since HPPC 0.9, hash sets and hash maps loop through their items in a different order. Three places in GraphHopper depend on this order:

1. `PrepareContractionHierarchies` updates some neighbour nodes at random (`Random(123)`) in the order they come out of a hash set. A different order gives a different node order and different shortcuts (rows 1, 2, 3 and 6).
2. `BridgePathFinder` returns its results in a hash map. A different order gives the same shortcuts different IDs (row 4).
3. `QueryOverlayBuilder` creates virtual nodes by looping through a hash map. A different order gives them different IDs (row 5).

## How to run the tests

```
mvn -B -pl core -am install -DskipTests
mvn -B -pl core test "-Dtest=GraphHopperTest#testMonacoDifferentAlgorithms,EdgeBasedNodeContractorTest,RestrictionSetterTest,AlternativeRouteEdgeCHTest" "-Dsurefire.failIfNoSpecifiedTests=false"
```

- On `hppc-trial`: 113 tests, 5 failures.
- On `p3-hppc`: 113 tests, 0 failures.
- Full core tests on `p3-hppc` with P2's route test, 2 runs: 3,359 tests, 0 failures, 20 skipped.
