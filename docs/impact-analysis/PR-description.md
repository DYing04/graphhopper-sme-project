# CR: Include the reachable area (`area_km2`) in each `/isochrone` polygon

**Student:** Tan Chien Ling (23004992) · **Branch:** `assignment_Tan_Chien_Ling` · **Repository:** group fork of GraphHopper, analysed at commit `0fbbee79d` (1 Dec 2026). All line numbers refer to this commit.

All screenshots and the graph are in `docs/impact-analysis/23004992/`. File paths are relative to the repository root.

## A1. Describe and classify the CR

**CR (self-written, no issue link):** Every polygon returned by `/isochrone`, including public transport (`profile=pt`), should carry its reachable area in square kilometres as `area_km2`. This lets users compare, for example, how much land a car can cover in 10 minutes versus 20 minutes.

**Classification: perfective (ISO/IEC 14764).** Nothing is broken, since the endpoint already works as designed, so this is not corrective. The environment has not changed either, so it is not adaptive. The CR adds information that users find useful, which makes it a perfective enhancement.

**Current behaviour:** each polygon only has `bucket`, and `copyrights` when `type=geojson` is used.

![Current JSON response](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/a1-before-json.png?raw=true)
![Current demo page](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/a1-before-map.png?raw=true)

## A2. Impact analysis in the maintenance process

In **IEEE 1219**, impact analysis belongs to the **Analysis** phase. It comes after the change request has been identified and before any design work starts.

- **Input:** the validated CR (add `area_km2`), plus the current source code, tests and documentation.
- **Decision it supports:** whether to accept the CR, and with what scope and effort. Here it helps decide three things: whether PT isochrones are included, where the area calculation should go, and whether the risk is acceptable.

## A3. Impact sets

| Set | Definition | For this CR |
|---|---|---|
| **SIS** (Starting Impact Set) | The parts identified at the start as needing a direct change | The two resource classes that build polygon properties, a new area helper, and the API documentation |
| **CIS** (Candidate Impact Set) | Everything estimated to be affected after following dependencies out from the SIS | The SIS plus the tests, server registration, the PT redirect, the demo page and `SPTResource` (see B3) |
| **AIS** (Actual Impact Set) | The parts that really get modified once the change is implemented | Not known yet. Expected to be the five "Modify" rows in B3 |
| **FPIS** (False Positive Impact Set) | Parts in the CIS that end up not being affected | Expected: `SPTResource` and `IsochroneResourceUtilTest` |
| **DIS** (Discovered Impact Set) | Affected parts the analysis missed, found only during implementation | Possibly external API clients that reject unknown fields |

## A4. Traceability versus dependency analysis

**Traceability analysis** follows links across different kinds of artefacts, for example requirement → design → code → test. **Dependency analysis** looks at relationships inside the code itself, such as calls, data use and configuration.

For this CR I mostly used **dependency analysis**. The repository does have user and API documentation (such as `docs/web/api-doc.md`), but I could not find any requirements or design documents that link the isochrone feature to its code, so there was not much to trace. The code, the tests and the version history gave the most reliable evidence.

## B1. Starting Impact Set

| Component | Path | How I found it |
|---|---|---|
| `IsochroneResource.doGet` | `web-bundle/src/main/java/com/graphhopper/resources/IsochroneResource.java` (line 142) | Read the CR, then searched for `"bucket"` |
| `PtIsochroneResource.wrap` | `web-bundle/src/main/java/com/graphhopper/resources/PtIsochroneResource.java` (line 215) | `git grep` for `"bucket"` |
| New area helper | To be created | The coordinates are in lat/lon degrees, so the area can't be read straight from the polygon |
| API documentation | `docs/web/api-doc.md` (Isochrone section) | Keyword search for `/isochrone` |

![Where polygon properties are built](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b1-bucket-property.png?raw=true)

I checked whether the existing `degreesFromMeters` method could be reused. It cannot: it converts a length in metres into degrees, not an area.

![degreesFromMeters](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b1-degrees-from-meters.png?raw=true)

## B2. Dependency analysis with tools

### 1. VS Code Find All References and Call Hierarchy (static)

![Find All References](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b2-find-references.png?raw=true)

`IsochroneResource` is referenced 6 times across 3 files: `GraphHopperBundle`, the class itself, and `IsochroneResourceUtilTest`.

![Callers of degreesFromMeters](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b2-callhierarchy-degrees.png?raw=true)

`degreesFromMeters` is called from `doGet` and from two test methods.

![Callers of doGet](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b2-callhierarchy-doget.png?raw=true)

`doGet` has no callers in the hierarchy. Jersey calls it at runtime when an HTTP request arrives, so a static call tool cannot see who uses it.

### 2. git grep (data dependency)

![git grep](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b2-git-grep.png?raw=true)

Both resource classes write `bucket`, and `IsochroneResourceTest` reads it (lines 183, 322, 338, 341). The demo page `index.js` also calls `/isochrone` (line 205). None of these links showed up in the static analysis above.

### 3. git log (version history)

![git log](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b2-git-log.png?raw=true)

Commit `90fda0a9a` ("include osm date in response") is a similar change from the past. It added one field to the response using only 3 lines in `IsochroneResource`, although the whole commit touched 5 files.

![Co-change counts](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b2-cochange.png?raw=true)

Looking at the last 40 commits to `IsochroneResource`, `SPTResource` changed together with it 18 times, `Measurement` 13 times and `PtIsochroneResource` 11 times. I left `Measurement` and the other `core` files out of the CIS because they don't use the isochrone response.

## B3. Candidate Impact Set

| # | Component | Dependency type | Ripple level | How found | Action |
|---|---|---|---|---|---|
| 1 | `IsochroneResource.doGet` | SIS | 0 | Keyword search | Modify |
| 2 | `PtIsochroneResource.wrap` | SIS | 0 | git grep | Modify |
| 3 | New area helper | SIS | 0 | Design reasoning | Modify (new) |
| 4 | `docs/web/api-doc.md` | SIS | 0 | Keyword search | Modify |
| 5 | `IsochroneResourceTest` | Data | 1 | git grep | Modify (assert `area_km2`) |
| 6 | `PtIsochroneTest` | Data | 1 | Code reading | Retest only |
| 7 | `PtIsochroneResource.doGet` | Call | 1 | Code reading | Retest only |
| 8 | `GraphHopperBundle` | Configuration | 1 | Find References | Retest only |
| 9 | `PtRedirectFilter` | Configuration | 1 | Text search | Retest only |
| 10 | `index.js` `fetchAndDrawIsoline` | Data | 1 | git grep | Retest only |
| 11 | `SPTResource` | Co-change | 1 | git log | Retest only |
| 12 | `IsochroneResourceUtilTest` | Call | 1 | Find References | Retest only |
| 13 | `index.js` `drawIsoLayer` | Data | 2 | Code reading | Retest only |
| 14 | `index.js` `_updateIsochrone` | Call | 2 | Code reading | Retest only |

### Ripple effect graph

The arrows show the direction the impact spreads. The dashed arrow is a link from version history only.

![Ripple effect graph](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b3-ripple-graph.png?raw=true)

## B4. Checking the estimate

### Path traced by hand: SIS → level 1 → level 2

1. In `IsochroneResource.java`, lines 138–149 build the `properties` of each feature. This is where `area_km2` would be added.
2. Line 159 returns the features as `polygons` when `type=json`, which is the default.
3. In `maps/isochrone/index.js`, `fetchAndDrawIsoline` (level 1) calls `/isochrone` at line 205.
4. Line 210 passes `data.polygons[0]` on to `drawIsoLayer` (level 2).
5. Lines 217–235 use that feature as the map source and draw its outline.

![Server side](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b4-trace-server.png?raw=true)
![Client side](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b4-trace-client.png?raw=true)

So `area_km2` would reach `drawIsoLayer`, but nothing there reads it. It only needs retesting, not a change.

### Likely false positives

- **`SPTResource`:** it is in the CIS only because of co-change. `/spt` returns CSV rows, not polygons, so there is nowhere to put an area. The most recent shared commit (`4399f3275`) was just a refactoring.

![SPTResource produces](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b4-spt-produces.png?raw=true)
![SPTResource returns CSV](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_Tan_Chien_Ling/docs/impact-analysis/23004992/b4-spt-return.png?raw=true)

- **`IsochroneResourceUtilTest`:** it only tests `degreesFromMeters`, which this CR does not touch.

### Possible missing item (DIS)

**External API clients.** Programs outside this repository can call `/isochrone`, and none of my tools can see them. A client that rejects unknown fields would break when `area_km2` appears.

A related blind spot is runtime wiring. Jersey calls `doGet` through annotations, and `PtRedirectFilter` forwards PT requests using the path string `/isochrone-pt`. Call analysis shows neither of these.

## B5. Effort, risk and tool reflection

### Size of the change

- **Modify: 5** (`IsochroneResource`, `PtIsochroneResource`, the new area helper, `api-doc.md`, `IsochroneResourceTest`)
- **Retest only: 9** (rows 6–14), or 7 if the two likely false positives are dropped

`PtIsochroneResource` is counted twice because B3 works at method level: `wrap` is modified, while `doGet` only needs retesting.

### Risk: Medium

The change only adds a field. No existing field, parameter or route changes. The danger is that a wrong area would still look like a normal response, so the error could go unnoticed. The helper has to convert from degrees correctly and handle MultiPolygons (used by `full_geometry=true` and by PT) as well as holes. There are also two code paths that must give the same result.

**Mitigation:** test the helper on shapes with a known area, including one with a hole, and check that the 20-minute area is never smaller than the 10-minute area.

### Tool reflection

| Tool | Strength | Limitation |
|---|---|---|
| VS Code Find References / Call Hierarchy | Precise for Java references and callers, and the results are clickable | Cannot see HTTP clients, JavaScript consumers, or the framework calling `doGet` |
| git grep | Finds links across both Java and JavaScript | Only matches text, so every result had to be checked by hand |
| git log | Reveals links that only show in history, such as `PtIsochroneResource` | Refactoring commits create false positives, such as `SPTResource` |
