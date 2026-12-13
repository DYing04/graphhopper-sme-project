# Assignment 2: Impact analysis of turn-instruction generation (call graph)

**Student:** Dennis Heng Shu Yi (23005009) · **Branch:** `assignment2_DennisHengShuYi` · **Graph type:** Call graph · **Code analysed:** fork `master` at commit `caccee576`

This PR adds documentation only. No GraphHopper code is changed.

## 1. Addressed component

**Turn-instruction generation** in the `core` module. It takes a calculated path, decides what the driver should be told at each junction, and returns a list of instructions such as "turn left onto Main Street".

| Class (`core/src/main/java/com/graphhopper/routing/`) | Job |
|---|---|
| `InstructionsFromEdges` | Walks along the path and creates the instructions. Its method `getTurn()` (line 452) makes the turn decision. |
| `InstructionsOutgoingEdges` | Looks at the other roads at the junction. |
| `InstructionsHelper` | Compares road names and calculates turn angles. |

**Change analysed:** the rules inside `getTurn()` are modified, for example to announce "keep left" at more forks. `getTurn()` is the **Starting Impact Set (SIS)**, so it has the thick border in both figures.

## 2. Call graph

This is a directed graph. Each box is a method, or a small group of related methods, and an arrow from A to B means **A calls B**.

### Figure 1: the whole system

This shows every route from the web services and command-line tools to `getTurn()`, and the code that reads the result. The label L0 to L7 is the shortest number of calls to `getTurn()`.

![Figure 1: system call graph](https://github.com/DYing04/graphhopper-sme-project/blob/assignment2_DennisHengShuYi/docs/assignment2/23005009/01-system-call-graph.png?raw=true)

### Figure 2: inside the component

This shows every method of the three classes and the calls between them.

![Figure 2: component call graph](https://github.com/DYing04/graphhopper-sme-project/blob/assignment2_DennisHengShuYi/docs/assignment2/23005009/02-component-call-graph.png?raw=true)

**How to read both figures**
- **Solid arrow:** a direct call. **Dashed arrow:** an indirect call, through a callback or the Jackson JSON library.
- **Dot:** one caller makes several calls. Lines that cross without a dot are not connected.
- **Dotted frame:** the component (Figure 1) or one class (Figure 2).

### Completeness

I compiled the fork and read the calls from the bytecode with `javap -c`, then checked the drawn arrows against that list.

- **Figure 1:** 58 production methods in 7 of the 10 modules can reach `getTurn()`. They are all listed in [`raw/callers-of-getTurn.txt`](https://github.com/DYing04/graphhopper-sme-project/blob/assignment2_DennisHengShuYi/docs/assignment2/23005009/raw/callers-of-getTurn.txt). To keep the figure readable, the example and tool programs share one box, and so do the three public-transport routers.
- **Figure 2:** all calls between the three classes are drawn, except overloads that only forward to another version of the same method. The full list is in [`raw/calls-made-by-component.txt`](https://github.com/DYing04/graphhopper-sme-project/blob/assignment2_DennisHengShuYi/docs/assignment2/23005009/raw/calls-made-by-component.txt).
- **Not drawn:** calls to basic data classes such as `PointList`, `EdgeIteratorState` and `NodeAccess`, and test code.
- **Dashed arrows** come from reading the source, because the bytecode does not show them as direct calls. For example, `calcInstructions()` passes `visitor::next` to `Path.forEveryEdge()` (line 177).

## 3. Impact and insights

**Searching the graph from `getTurn()`**

| Search | Question it answers | Result |
|---|---|---|
| **Backward** (against the arrows, Figure 1) | Who can be affected by the change? | 58 methods in 7 modules, up to four web services |
| **Forward** (along the arrows, Figure 2) | What does `getTurn()` rely on? | 14 methods called directly: 7 in `InstructionsOutgoingEdges`, 6 in `InstructionsHelper` and 1 in `AngleCalc`. Through these it also relies on others, such as `getSpeed()` and `isTheSameRoadClassAndLink()` |

- **Candidate Impact Set (CIS):** `getTurn()`, the 58 methods from the backward search, and the code that reads the result: `Instruction.getTurnDescription()`, `GpxConversions`, `InstructionListSerializer`, `NavigateResponseConverter` and `PathMerger.updateInstructionsWithContext()`.
- **Degree of `getTurn()` in Figure 2:** in-degree 1, out-degree 14.
- The actual (AIS), discovered (DIS) and false-positive (FPIS) sets are only known after the change is implemented, so they are not given here.

**What a change in `getTurn()` affects**

| Feature | Path back from `getTurn()` | What the user would notice |
|---|---|---|
| `/route` | `next` ← `calcInstructions` ← `PathMerger` ← `Router` ← `GraphHopper` ← `RouteResource` | Different instructions in the JSON and GPX output |
| `/navigate` | same path, ending at `NavigateResource` | Different spoken and on-screen directions |
| `/match` and the `match` command | `PathMerger` ← `MapMatchingResource`, `MatchCommand` | Different instructions for a matched GPS track |
| `/route-pt` | `next` ← `TripFromLabel` ← `PtRouter` ← `PtRouteResource` | Different directions for the walking parts of a trip |

**Insights**

1. **A small private method has a system-wide effect.** `getTurn()` has an in-degree of 1 (only `next()` calls it), so it looks safe to change. Following the arrows back shows that it reaches all four services in the table.
2. **Public transport is easy to miss.** `TripFromLabel` calls `next()` and `finish()` directly (lines 409 and 412) and skips `calcInstructions()`. A fix placed in `calcInstructions()` would therefore not reach `/route-pt`, while a change in `getTurn()` would.
3. **Adding a new turn type is riskier than adjusting a rule.** The result is a plain number (`sign`) that other modules interpret. In `NavigateResponseConverter`, `getModifier()` ends with `default: return null`. A new number would compile without errors, but navigation apps would receive no direction for that turn. `Instruction.getTurnDescription()`, which writes the text for all four services, would also fall back to its "unknown" message.
4. **The most sensitive helper is `isSameName()`.** Four methods call it, from 11 places, to decide whether the driver stays on the same road. Changing it would affect several decisions at once.
5. **Some callers are not affected every time.** `next()` calls `getTurn()` only at ordinary junctions. The first instruction, roundabouts and the arrival message are created elsewhere, and a `/route` request with `instructions=false` skips the component. The call graph shows what *can* be affected, not what always is, so the CIS may contain false positives.
6. **Arrows alone do not show how a returned value spreads.** This is a known limit of call graphs. `NavigateResponseConverter` never calls `getTurn()`, but it reads the `sign` that `getTurn()` returned. I found these readers by tracing who uses `Instruction.getSign()`, and added them to Figure 1 and the CIS.

**Conclusion:** the code change would be small, but the impact is **high** because four services share the result. These tests should be run again after any change to `getTurn()`:

| Area | Tests |
|---|---|
| Component | `InstructionsFromEdgesTest`, `PathTest`, `InstructionListTest` |
| `/route` and GPX | `RouteResourceTest`, `GpxConversionsTest` |
| `/navigate` | `NavigateResponseConverterTest`, `NavigateResourceTest` |
| `/match` | `MapMatchingTest` |
| `/route-pt` | `GraphHopperGtfsIT` |

---

**Tools:** `javap` (JDK 25) to list the calls, draw.io for the graphs. **AI use:** Claude Code helped understand the codebase and analyse the correctness of the graph.
