\# P4: Changed test results after the HPPC upgrade



HPPC 0.8.1 was upgraded to 0.13.0 in P3 (#20). This note lists every test or route that gave a different result.



| # | Test or route | HPPC 0.8.1 | `hppc-trial` (no fix) | `p3-hppc` (with P3's fix) | Cause | Decision |

|---|---|---|---|---|---|---|

| 1 | `GraphHopperTest.testMonacoDifferentAlgorithms` (dijkstrabi, CH): visited nodes | 45 | 43 | 45 | To check | Pending |

| 2 | `GraphHopperTest.testMonacoDifferentAlgorithms` (astarbi, CH): visited nodes | 43 | 41 | 43 | To check | Pending |

| 3 | `AlternativeRouteEdgeCHTest.testCalcOtherAlternatives`: number of paths | 2 | 3 | 2 | To check | Pending |

| 4 | `EdgeBasedNodeContractorTest.testNodeContraction\\\_duplicateEdge\\\_severalLoops`: shortcuts | 11 shortcuts | Same 11 shortcuts, different order, 2 `skipEdge2` values swapped | Same as 0.8.1 | To check | Pending |

| 5 | `RestrictionSetterTest.artificialEdgeSnapping\\\_twoVirtualNodes`: edge ID | 8 | 9 | 8 | To check | Pending |

| 6 | P2 route `foot-station-port-ch`: turn instructions (found in #21) | 18 | 17 | 18 | To check | Pending |



\## How to run the tests



&#x20;   mvn -B -pl core -am install -DskipTests

&#x20;   mvn -B -pl core test "-Dtest=GraphHopperTest#testMonacoDifferentAlgorithms,EdgeBasedNodeContractorTest,RestrictionSetterTest,AlternativeRouteEdgeCHTest" "-Dsurefire.failIfNoSpecifiedTests=false"

