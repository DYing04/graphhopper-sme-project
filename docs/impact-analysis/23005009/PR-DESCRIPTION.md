# CR: Roundabout instructions should say "take the first exit" instead of "take exit 1" (#1087)

**Student:** Dennis Heng Shu Yi (23005009) · **Branch:** `assignment_DennisHengShuYi` · **Repository:** group fork of GraphHopper, analysed at commit `ccac72955`. All line numbers refer to that commit. The fork's `master` has moved on since then, but the newer commits do not change the roundabout wording.

All screenshots and the graph are in [`docs/impact-analysis/23005009/`](https://github.com/DYing04/graphhopper-sme-project/tree/assignment_DennisHengShuYi/docs/impact-analysis/23005009), together with the scripts that made the screenshots ([`scripts/`](https://github.com/DYing04/graphhopper-sme-project/tree/assignment_DennisHengShuYi/docs/impact-analysis/23005009/scripts)) and the raw tool output ([`raw/`](https://github.com/DYing04/graphhopper-sme-project/tree/assignment_DennisHengShuYi/docs/impact-analysis/23005009/raw)). Paths below are relative to the repository root; `.../` stands for `src/main/java/com/graphhopper/`.

---

## A1. Describe and classify the CR

**CR:** When a route goes through a roundabout, GraphHopper's turn instruction should use an ordinal ("At roundabout, take the **first** exit onto X") instead of a number ("At roundabout, take exit **1** onto X"). The change must work in every supported language.
**Issue:** https://github.com/graphhopper/graphhopper/issues/1087 (open, label `improvement`)

Current behaviour, measured on the Berlin map at the Großer Stern roundabout:

![Current behaviour of /route](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/01-current-behaviour-route-api.png?raw=true)

**Classification: perfective** (ISO/IEC 14764). The current text is correct, so this is not a fault fix (corrective). Nothing in the environment changed, so it is not adaptive. It does not reduce future problems, so it is not preventive. It improves an existing feature for users: directions sound more natural, especially when spoken by a navigation app. That is a perfective change.

**Size:** moderate. It changes two classes in two modules: `RoundaboutInstruction` (web-api) and `TranslationMap` (core), plus the translation data in core. It forces test changes in four modules (core, web-api, navigation and web). The routing logic, the exit counting and the API fields stay the same, so no redesign is needed.

## A2. Position impact analysis in the maintenance process

In **IEEE 1219** the phases are: problem/modification identification, classification and prioritisation → **analysis** → design → implementation → system test → acceptance test → delivery. Impact analysis happens in the **analysis** phase. In ISO/IEC 14764 it is part of the *problem and modification analysis* activity.

- **Input:** the validated modification request (issue #1087), the source code of the fork, and the existing documentation (`docs/core/translations.md`, `docs/web/api-doc.md`, `CHANGELOG.md`).
- **Decision it supports:** whether to accept #1087 and how to plan it. It tells the maintainers this is not a one-line change: it touches 51 translation files that are generated from an external spreadsheet, the navigation voice output and about 10 test files. So it needs translator help for each language and a fallback plan for languages that do not have ordinals yet.

## A3. Define the impact sets

| Set | Definition (own words) | For CR #1087 |
|---|---|---|
| **SIS**: Starting Impact Set | The components I expect to change directly, found at the start before tracing dependencies. | `RoundaboutInstruction.getTurnDescription()` and the roundabout keys in the translation files (`en_US.txt` plus 50 other `.txt` files). |
| **CIS**: Candidate Impact Set | The SIS plus everything that may be affected through dependencies (ripple effect). It is an estimate. | S1–S2 plus the 22 rows of the B3 table: serializers, GPX export, navigation voice/banner text, `TranslationMap`, the HTTP resources, the web UI, clients and tests. |
| **AIS**: Actual Impact Set | The components that really get changed when the CR is implemented. It is only known after the change. | Expected: `RoundaboutInstruction` (ordinal wording with a numeric fallback), `TranslationMap.postImportHook()` (must not fill the new ordinal keys with English, see B4), the translation spreadsheet and generated `.txt` files, 9 test classes (including `TranslationMapTest`), 2 JSON fixtures and `CHANGELOG.md`. |
| **FPIS**: False Positive Impact Set | Items in the CIS that turn out not to be affected (CIS − AIS). | `InstructionsFromEdges`, `ResponsePathDeserializerHelper` and `I18NResource` (B3 rows 5, 6 and 15). |
| **DIS**: Discovered Impact Set | Items that are affected but were missing from the CIS (AIS − CIS). They are found later. | The translation spreadsheet with `core/files/update-translations.sh`, and the test `TranslationMapTest.testToRoundaboutString()`, which reads the roundabout key by name. |

## A4. Traceability versus dependency analysis

- **Traceability analysis** follows links between artefacts at different levels: requirement → design → code → test. It needs documents that record those links (requirements specification, design models, traceability matrix).
- **Dependency analysis** follows links inside the software itself: which method calls which, which class reads which data or configuration, which files change together.

**I mainly rely on dependency analysis.** GraphHopper has no requirements specification, design models or traceability matrix. Its documentation is a README, user guides in `docs/` and GitHub issues. The only traceability links are commit messages that mention issue numbers (for example `a8547d7a4 Improve roundabout instruction (#3180)`), and I use them only as a supplement in the git history analysis. The code, the translation files and the git history are the reliable sources, so dependency analysis gives the most accurate result.

---

## B1. Identify the SIS

| # | Component (file path) | What changes | How I found it |
|---|---|---|---|
| S1 | `RoundaboutInstruction.getTurnDescription(Translation)` (lines 107–142) in `web-api/.../util/RoundaboutInstruction.java` | Use an ordinal key ("first", "second", …) for exit numbers 1–10 and keep the numeric text as a fallback. Lines 122–132 call `tr.tr("roundabout_exit", getExitNumber())` and `tr.tr("roundabout_exit_onto", getExitNumber(), …)`. | **Traced from the user interface:** the `/route` JSON field `text` contains "take exit 4" (screenshot above). **Keyword search:** "take exit" leads to the key `roundabout_exit` in `en_US.txt`, and `git grep roundabout_exit` leads to this method (B2, tool 2). |
| S2 | Translation files `core/src/main/resources/com/graphhopper/util/*.txt` (51 files, e.g. `en_US.txt`, `de_DE.txt`) | Add new keys for the ordinal sentence (e.g. `roundabout_exit_ordinal`, `roundabout_exit_ordinal_onto`) and ordinal words, so every language can use its own grammar. | **Keyword search** of the wording, then `git grep -l '^roundabout_exit='`, which found 51 files. **Reading the issue:** it says "we need to add a lot of translations". |

## B2. Dependency analysis with tools

I used three tools (two static, one version history) and an AI assistant as an extra aid.

**How the screenshots were made:** each screenshot (01–06) is a PowerShell window in which a short script ran the real tool and printed a condensed view of its output. The yellow `PS ...>` line shows the equivalent command (`<8 modules>` stands for the eight module folders listed under it). Long paths are shortened to `.../`. Grey lines are my notes, and cyan lines highlight a note or a key result. The scripts are in [`scripts/`](https://github.com/DYing04/graphhopper-sme-project/tree/assignment_DennisHengShuYi/docs/impact-analysis/23005009/scripts). The full `jdeps` output and the per-commit co-change data are in [`raw/`](https://github.com/DYing04/graphhopper-sme-project/tree/assignment_DennisHengShuYi/docs/impact-analysis/23005009/raw), so every number can be checked.

### Tool 1: `jdeps` (static analysis, class-level dependency graph)

`jdeps` from JDK 25 read the compiled classes of 8 modules (15,594 dependency lines). I then searched for the classes that depend on the SIS and on each level-1 class.

![jdeps output](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/02-tool1-jdeps.png?raw=true)

**What it shows:**
- 4 classes depend directly on `RoundaboutInstruction`: `GpxConversions`, `ResponsePathDeserializerHelper`, `NavigateResponseConverter` and `InstructionsFromEdges`.
- The next level: `RouteResource`, `MapMatchingResource` and `MatchCommand` use `GpxConversions`, and `NavigateResource` uses `NavigateResponseConverter`.
- **Important gap:** `InstructionListSerializer`, which writes the JSON `text` field, is *not* listed. It calls `getTurnDescription()` on the parent type `Instruction`, so a class-level tool cannot see that it reaches `RoundaboutInstruction` at run time.

### Tool 2: `git grep` (data dependency: method callers and translation keys)

![git grep callers](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/03-tool2-git-grep-callers.png?raw=true)

![git grep translation files](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/04-tool2-git-grep-translation-files.png?raw=true)

**What it shows:**
- Every production caller of `getTurnDescription(`, including the `InstructionListSerializer` that `jdeps` missed (line 41), `GpxConversions` (lines 78 and 159) and four call sites in `NavigateResponseConverter` (lines 518, 572, 627, 687).
- In the production code, the roundabout keys are read only in `RoundaboutInstruction` (lines 122–137). The other hits (`NavigateResource:92`, `Parameters:106`) are the unrelated request parameter `roundabout_exits`.
- **51 translation files** define `roundabout_exit`. Grammar differs by language: German puts the number in the middle ("Ausfahrt %1$s nehmen"), French and Spanish already use an ordinal suffix ("la %1$se sortie", "la %1$sª salida").
- Every `.txt` file starts with `# do not edit manually, instead use spreadsheet from translations.md and script ./core/files/update-translations.sh`.
- `TranslationMap` loads the files by building file names from its `LOCALES` list (lines 35, 73–75).

### Tool 3: `git log` co-change analysis (version history)

![co-change counts](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/05-tool3-git-cochange-counts.png?raw=true)

![commit #3180](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/06-tool3-git-show-3180.png?raw=true)

**What it shows:**
- `RoundaboutInstruction.java` changed in 26 commits. I analysed 19 of them; 7 project-wide reformatting commits with more than 60 files were skipped.
- The files that change with it most often are tests (`InstructionListTest` 11×, `PathTest` 8×), `InstructionsFromEdges` 6×, `docs/web/api-doc.md` 5× and `CHANGELOG.md` 4×.
- The translation files changed together with it once (commit `1924fad75`, 24 `.txt` files).
- The latest roundabout change, #3180 (2026-07-17), touched 21 files in 7 modules, including the navigation module and its tests and the web-module tests `RouteResourceTest` and `RouteResourceClientHCTest`. This confirms the navigation module and the web tests belong in the CIS.

### AI assistant (extra aid, not the main tool)

I used Claude Code (an AI coding assistant) as an extra aid. **Prompts used:**
1. *"try to check the github issue and [the group's Google Doc] to see which is good to do, i more prefer for the github issue ones"*: the assistant listed candidate issues and I chose #1087.
2. *"help me do its"*: the assistant ran `jdeps`, `git grep` and `git log` on my laptop (screenshots above), read the code and drafted the CIS, the graph and the false-positive and DIS candidates.
3. *"check this"* (with the assignment brief attached): the assistant checked this report against the brief and the code. It found that two of my first DIS items were already in the CIS. It also suggested widening the key search to the test folders, which found `TranslationMapTest` (B4).

I checked every AI suggestion against the code or the tool output above. Items that came from the AI's code reading and not directly from a tool are marked **(AI)** in the CIS table.

## B3. Candidate Impact Set with ripple levels

| # | Component | Dependency type | Ripple level | How found | Action |
|---|---|---|---|---|---|
| 1 | `InstructionListSerializer.serialize()`: `web-api/.../jackson/InstructionListSerializer.java:41` | call | 1 | git grep (missed by jdeps) | Retest |
| 2 | `GpxConversions.createWayPointBlock()` and `createRteptBlock()`: `web-bundle/.../gpx/GpxConversions.java:78, 159` | call | 1 | jdeps, git grep | Retest |
| 3 | `NavigateResponseConverter` (voice, banner and maneuver text): `navigation/.../navigation/NavigateResponseConverter.java:518, 572, 627, 687` | call | 1 | jdeps, git grep, co-change (#3180) | Retest |
| 4 | `TranslationMap.doImport()` and `postImportHook()`: `core/.../util/TranslationMap.java:73–75, 134–170` | data | 1 | git grep, then code reading (B4) | **Modify** (`postImportHook()`, see B4) |
| 5 | `InstructionsFromEdges`: `core/.../routing/InstructionsFromEdges.java:228–309` | call | 1 | jdeps, co-change 6× | Retest only (likely FP) |
| 6 | `ResponsePathDeserializerHelper` (Java client side): `web-api/.../jackson/ResponsePathDeserializerHelper.java:97` | call | 1 | jdeps | Retest only (likely FP) |
| 7 | `RoundaboutInstructionTest` (6 assertions), `PathTest` (15), `GraphHopperTest` (1, line 1307), `InstructionsFromEdgesTest` (1) | call | 1 | git grep "take exit", co-change | **Modify** |
| 8 | `InstructionListRepresentationTest` (mock translation) + fixtures `web-api/src/test/resources/fixtures/roundabout1.json`, `roundabout2.json` | data | 1 | git grep "take exit" | **Modify** |
| 9 | `ResponsePathSerializer.jsonObject()`: `web-api/.../jackson/ResponsePathSerializer.java:112`, which reaches row 1 through the Jackson module registered in `GraphHopperModule.java:38` | call (run-time, Jackson) | 2 | git grep + code reading **(AI)** | Retest |
| 10 | `RouteResource` (`/route`, JSON and `type=gpx`): `web-bundle/.../resources/RouteResource.java:249` | call | 2 | jdeps | Retest |
| 11 | `MapMatchingResource` (`/match`, line 175) and `MatchCommand` CLI (`web/.../application/cli/MatchCommand.java:144`) | call | 2 | jdeps | Retest |
| 12 | `NavigateResource` (`/navigate`): `navigation/.../navigation/NavigateResource.java:154, 225` | call | 2 | jdeps, co-change (#3180) | Retest |
| 13 | `VoiceInstructionConfig` and `DistanceConfig` (build "In 200 meters" + turn text): `navigation/.../navigation/VoiceInstructionConfig.java:67, 86` | data | 2 | jdeps (TranslationMap users) + code reading **(AI)** | Retest |
| 14 | `Router` and `GraphHopper` (pass the `Translation` to the paths) | data | 2 | jdeps | Retest |
| 15 | `I18NResource` (`/i18n` serves all keys) | data | 2 | jdeps | Retest only (likely FP) |
| 16 | `NavigateResponseConverterTest` (9 assertions such as "In 200 meters at roundabout, take exit 2 onto CS-340"), `RouteResourceTest` (3), `RouteResourceClientHCTest` (1) | data | 2 | git grep, co-change (#3180) | **Modify** |
| 17 | GraphHopper Maps web UI (`web-bundle/.../maps/bundle.*.js`, built from a separate repository) | data | 3 | running the UI, git grep on the bundle | Retest (manual) |
| 18 | `client-hc` `GraphHopperWeb` (Java client of `/route`) | data | 3 | git grep `ResponsePathDeserializer` | Retest |
| 19 | Navigation apps that speak `voiceInstructions` | data | 3 | code reading of row 3 **(AI)** | Retest (external) |
| 20 | GPS devices and apps that read the exported GPX `<desc>` | data | 3 | code reading of row 2 | Retest (external) |
| 21 | `CHANGELOG.md` | co-change | 1 | git log (4×) | **Modify** |
| 22 | `docs/web/api-doc.md` (describes `exit_number`, line 123) | co-change | 1 | git log (5×), git grep | Retest (check wording) |

**Ripple-effect graph** (drawn in draw.io). Arrows go from the changed item to the item that depends on it.

- **Boxes:** thick border = component to modify (the SIS, plus `TranslationMap`, which B4 moves to "modify"); thin border = ripple item to retest, except the test box, whose 8 test classes and 2 fixtures (B3 rows 7, 8 and 16) must be modified; dashed border = likely false positive (FPIS); dotted border = discovered item (DIS, B4) that is not in the table.
- **Lines:** solid = call; dashed = data; dash-dot = configuration; dotted = call through the Jackson module (reflection); hollow arrowhead = test that must be modified.
- Not drawn, for space: B3 rows 21–22 (`CHANGELOG.md`, `api-doc.md`) and the DIS item `TranslationMapTest` (B4).

![Ripple effect graph](https://github.com/DYing04/graphhopper-sme-project/blob/assignment_DennisHengShuYi/docs/impact-analysis/23005009/07-ripple-effect-graph.png?raw=true)

## B4. Check the estimate

### Hand trace: SIS → level 1 → level 2 (GPX export)

1. **SIS:** `RoundaboutInstruction.getTurnDescription(Translation tr)` (`RoundaboutInstruction.java:107`) builds the text with `tr.tr("roundabout_exit_onto", getExitNumber(), streetName)` (line 122). Today that gives "at roundabout, take exit 4 onto Helmut-Kohl-Allee".
2. **Level 1:** `GpxConversions.createGPX(...)` (`GpxConversions.java:86`) loops over the instructions (line 122) and calls `createRteptBlock(...)` (line 154). That method writes `<desc>` with `instruction.getTurnDescription(tr)` (line 159). The variable has the type `Instruction`, but at run time it is a `RoundaboutInstruction`, so Java calls the overriding method from step 1. The same method also writes `<gh:exit_number>` when `instruction instanceof RoundaboutInstruction` (lines 173–176).
3. **Level 2:** `RouteResource.doGet(...)` (`RouteResource.java:84`) sets `writeGPX` when the request has `type=gpx` (line 111) and returns `GpxConversions.createGPX(instructions, …, instructions.getTr())` (line 249).

**Result:** a user who downloads `/route?...&type=gpx` gets the new wording inside `<desc>`. So `RouteResource` must be retested with `type=gpx`, which confirms rows 2 and 10.

### Likely false positives (FPIS)

- **`InstructionsFromEdges` (row 5).** `jdeps` lists it because it creates `RoundaboutInstruction` objects. Reading the code shows it only counts exits: `increaseExitNumber()` at lines 236 and 270, and `setExitNumber()` at line 305. It never calls `getTurnDescription()`. The exit *number* does not change, only the words, so this class needs no change.
- **`ResponsePathDeserializerHelper` (row 6).** The Java client builds a `RoundaboutInstruction` from the server's JSON and then calls `instr.setUseRawName()` (line 137). `getTurnDescription()` then returns the server's text unchanged (`RoundaboutInstruction.java:108`, `if (rawName) return getName();`). The client simply shows whatever the server sends.
- **Tool noise, kept out of the CIS:** `git grep roundabout_exit` also matched `NavigateResource.java:92` and `Parameters.java:106`. These are the `roundabout_exits` request parameter, a different feature that splits a roundabout into two instructions, so they were never CIS rows.

### Possibly missing items (DIS)

- **The translation spreadsheet and `core/files/update-translations.sh`.** Every `.txt` file says "do not edit manually". The 51 files are generated from a Google spreadsheet linked in `docs/core/translations.md`. If a developer edits the `.txt` files directly, the next translation import overwrites the change. This is a configuration and process dependency that no code tool can see.
- **`TranslationMapTest.testToRoundaboutString()`** (`core/src/test/java/com/graphhopper/util/TranslationMapTest.java:76–78`). It calls `ptMap.tr("roundabout_exit_onto", "1", "somestreet")`, so it depends on the roundabout key *by name*, in Portuguese. None of my B2 searches found it: the key search covered only `*/src/main/*.java`, the "take exit" search matches only English text, and `jdeps` cannot see string keys. It was found only by widening the key search to the test folders (`git grep -n roundabout_exit -- '*/src/test/*'`), which the AI assistant suggested (prompt 3 in B2). The test keeps passing if the old key stays, but it must change if the CR renames the key or changes its placeholders.

**Correcting the estimate for `TranslationMap` (B3 row 4).** The CIS marks it "Retest", but reading `postImportHook()` (lines 134–170) shows more risk. The keys are plain strings, so the call graph does not connect them. On start-up this method copies the English value into every language that lacks a key (line 142). It also throws `IllegalStateException` if a translation has a different number of `%` placeholders than English (line 168). Two consequences:
- A badly translated new key stops the server from starting.
- A language without the new key would show an **English** sentence where it now shows its own language.

So `TranslationMap` moves from "retest" to **modify**, and it is part of the planned change:
- `postImportHook()` must **not** copy the new ordinal keys (e.g. `roundabout_exit_ordinal`, `roundabout_exit_ordinal_onto`) from English into other languages.
- `RoundaboutInstruction.getTurnDescription()` then checks whether the language has the ordinal key. `TranslationHashMap.tr()` returns the key itself when a value is missing (`TranslationMap.java:202–203`). If the key is missing, it falls back to the existing numeric keys.
- **Result:** a language with ordinals gets "take the first exit". A language without them keeps today's "take exit 1" in its own language, instead of an English sentence.
- `TranslationMapTest` gets a test for this rule, and every language's new keys must keep the same `%` placeholders as English so the start-up check (line 168) still passes.

## B5. Effort, risk and tool reflection

**Size of the change:**
- **To modify: 15 components, about 65 files:**
  - Production: 2 classes in 2 modules (`RoundaboutInstruction` in web-api, `TranslationMap` in core), plus the translation spreadsheet with its regenerated `en_US.txt` and up to 50 other `.txt` files (one component, 51 files).
  - Tests: 9 test classes (the 8 in B3 rows 7, 8 and 16, plus `TranslationMapTest`) and 2 JSON fixtures (37 lines in the first 8 test classes contain "take exit").
  - Docs: `CHANGELOG.md`.
- **To retest (16 components):** 12 inside the server (rows 1–3, 5, 6 and 9–15; rows 5, 6 and 15 are likely false positives, so a quick check is enough) and 4 outside it (rows 17–20: web UI, Java client, navigation apps, GPX readers).

**Risk: medium.**
- *Low side:* the code change is small and local (one method in each of two classes), the exit-number logic is untouched, and the API fields do not change.
- *Higher side:*
  - The visible text changes in 51 languages, and each language forms ordinals differently ("erste", "1re", "第一个"), so native translators are needed.
  - If the `TranslationMap` change is missed, untranslated languages suddenly show English sentences.
  - The start-up placeholder check can stop the server.
  - The same text is spoken by navigation apps, so a mistake reaches drivers directly.
  - About 37 test assertions compare exact strings and must be updated together.

**Tool reflection:**

| Tool | Strength | Limitation |
|---|---|---|
| `jdeps` | Fast and complete: reads the compiled bytecode of all modules and lists every class-to-class dependency without needing an IDE. | Class level only. It misses calls made through a parent type (`InstructionListSerializer`), run-time links such as the Jackson module, and non-Java files (the translation `.txt` files). It also over-reports (`InstructionsFromEdges`). |
| `git grep` | Finds data dependencies that compilers cannot see: translation keys, the exact test strings and JSON fixtures, and text inside the JavaScript bundle. | Pure text matching: produces false positives (`roundabout_exits`), cannot follow keys that are built at run time, and only finds what the chosen paths cover (my first key search skipped the tests and missed `TranslationMapTest`). |
| `git log` co-change | Shows what really changed together in the past (commit #3180 touched navigation and web tests), which points to tests and docs that a call graph does not show. | History is noisy: 7 of 26 commits were mass reformatting and had to be skipped, files moved between modules (`Instruction.java` in `core` and `web-api`), and new kinds of dependency do not appear in old commits. |
| AI assistant | Reads and connects code across modules quickly, and proposes false-positive and DIS candidates to check. | Can be confidently wrong; every item had to be verified against the code, and it cannot replace the tools. |
