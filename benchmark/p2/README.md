# P2 benchmark: before and after the modernisation

`bench.py` compares two git refs of this fork, normally `v0-baseline` and `v1-modernised`. Any ref works:
a tag, a branch or a commit.

```sh
python3 benchmark/p2/bench.py v0-baseline v1-modernised
```

It needs macOS or Linux (it uses `os.wait4` and `os.killpg`, which Windows does not have), Python 3.9 or newer (standard library only), git, tar, Maven and a Java 25 JDK. It does not switch
the branch of the checkout and does not change any file in it. It only writes the results folder.

Results go to `benchmark/p2/results/<date-time>/`:

| File | Contents |
|---|---|
| `summary.md` | Median, minimum and maximum per ref, the flagged runs and the settings |
| `runs.csv` | One row per run, flagged runs included |
| `metadata.json` | Commits, Java and Maven versions, machine, settings, input checksums, every run |
| `logs/` | Build logs, and per run the import, GC and server logs and the GraphHopper config used |

The script exits with code 0 if every run passed the checks, 1 if a run was flagged, and 2 on an error such as a
failed build.

## What it does

1. Resolves both refs to commits. For each, it exports the commit with `git archive` into a temporary folder and
   builds the web jar with Maven, using Java 25 (`maven_args` in the config). The build is not timed as part of
   the benchmark. It downloads Maven dependencies and the maps UI bundle if they are not cached.
2. Runs the benchmark `runs_per_ref` times (3) per ref, alternating the refs: A1, B1, A2, B2, A3, B3. Each run:
   - **Import.** `java -jar graphhopper-web.jar import` into a new, empty graph folder. Measures the wall time,
     and the peak resident memory (RSS) of the Java process, which the operating system reports when it ends.
   - **Checks the import.** There must be a CH preparation for car, car_tc, bike and foot.
   - **Server.** Starts the server on a free port (never 8989 or 8990) and waits for `/health`. Checks with
     `/info` that every profile is served.
   - **Warm-up.** Sends every route 20 times (1000 requests). The script does not time these requests.
   - **Measured requests.** Sends every route 100 times (5000 requests) from 4 client threads with keep-alive
     connections. Requests per second = requests / time from the first request to the last response. Also
     records the median latency of the CH routes and of the non-CH routes.
   - **Memory after the requests.** The RSS of the server process, then the heap still in use after a full GC
     (`jcmd GC.run` and `jcmd GC.heap_info`).
   - **Stops the server.** The script stops only processes it started. Each runs in its own process group,
     and on Ctrl-C or an error the script stops those groups.
3. Writes `runs.csv`, `summary.md` and `metadata.json`.

## Fairness

- Both refs run on the same machine in one session, with the same Java 25 and the same fixed heap
  (`-Xms1g -Xmx1g`, `jvm_xms` and `jvm_xmx` in the config).
- The map, the routes, the GraphHopper config and this script all come from the **current checkout**, not from
  the ref being measured. Only the GraphHopper code differs. The summary lists the SHA-256 of each input and
  whether it matches the committed version.
- Every import uses a new graph folder and a new copy of `core/files/N43E007.hgt.zip` as the SRTM cache.
- Nothing is downloaded during a run. The elevation tile is local. The JVM also points Java's HTTP and
  HTTPS proxy at a closed local port (`block_network`), so any download attempt fails. If elevation were then
  missing, the distances would change and the run would be flagged.
- The refs alternate, so a slow drift in the machine (heat, background work) affects both refs about equally.

The GraphHopper config is `graphhopper-bench.yml`. It is `config-example.yml` with the settings of
`KnownGoodRoutesTest`: the extra profile `car_tc` with turn costs, CH for all four profiles, the SRTM cache
folder, and the snap preventions `tunnel, bridge, ferry`. The server sends logs to the console (written to
`logs/.../server.log`) and keeps every request log line, which is used for the CH check below.

## Correctness checks

The script checks every response, warm-up and measured, against `known-good-routes.json`, after the timing so
that the checks do not slow the client:

- HTTP status 200 and a readable route.
- Distance within 0.001 m of the recorded value, weight within 0.001, time equal.
- Points (latitude, longitude, elevation) equal at the recorded precision, and the instructions (sign and street
  name) equal.
- CH used exactly when the route asks for it, read from the server's request log line.

A run with any failed request, any differing route, or a failed import or CH check is marked `FLAGGED` in
`runs.csv`. It is **left out of the median, minimum and maximum**, and listed under "Flagged runs" in
`summary.md` with examples. A flagged run is not a speed result. If a route changes on purpose, record the
routes again with `KnownGoodRoutesTest` (see its Javadoc) before you benchmark.

## Reading the results

**Monaco is small.** An import takes a few seconds and a route a few milliseconds. JVM start-up, JIT compilation,
garbage collection and other programs on the laptop matter at this size, so **differences of a few per cent may
be noise**. Compare a difference with the spread between the minimum and maximum of each ref. Only call a
difference real if it is larger than that spread. With 3 runs per ref, the median is the value to quote.

- **Import time** includes JVM start-up and the CH preparation of all four profiles.
- **Import peak RSS** is the peak memory the operating system saw for the Java process. It includes the JVM
  itself and every part of the 1 GB heap the JVM has touched, live or garbage. It is not the memory GraphHopper
  strictly needed. It is comparable between refs because the heap settings are the same. The script does not
  report the peak heap of the import: Java 25 does not log the heap at exit, and with a 1 GB heap a Monaco import
  runs only 2 or 3 GCs, so the GC log would miss the peak.
- **Requests per second** comes from a Python client on the same machine. The CSV column `client_cpu_pct` shows
  how busy the client was. If it is near 100 %, the client may be the limit, and the summary says so. The
  latency columns show whether a change comes from CH or non-CH
  routing.
- **Server heap after a full GC** is the memory the loaded graph and server keep. **Server RSS** also includes
  heap that the JVM keeps but does not use.

For more stable numbers, close other programs, keep the laptop on power, and raise `runs_per_ref` or
`measured_passes`.

### How large the noise is

On 14 Dec 2026, `origin/master` was compared with itself (`results/20261214-013650/`) on an Apple M1 with 16 GB
and Java 25.0.5. All 6 runs passed every check. The code was identical, yet the medians differed by:

| Metric | Median A | Median B | Difference |
|---|---:|---:|---:|
| Import time | 2.10 s | 2.12 s | +1.0 % |
| Import peak RSS | 439 MB | 440 MB | +0.2 % |
| Route requests per second | 1400 | 1294 | −7.6 % |
| Median latency, CH routes | 1.96 ms | 2.23 ms | +13.7 % |
| Median latency, non-CH routes | 2.94 ms | 3.18 ms | +7.9 % |
| Server RSS after requests | 951 MB | 904 MB | −5.0 % |
| Server heap after a full GC | 44 MB | 44 MB | 0.0 % |

Requests per second ranged from 1051 to 1621 across the six runs. So on this laptop a difference of 15 % or less
in requests per second or latency between `v0-baseline` and `v1-modernised` is **not** evidence of a change.
Import time, import RSS and the heap after GC were much steadier. Server RSS is close to the 1 GB heap, so
it mostly shows the heap setting, not GraphHopper.

## Configuration: `bench-config.json`

| Key | Meaning |
|---|---|
| `runs_per_ref` | Runs per ref (`--runs` overrides it) |
| `required_java_major`, `java_home` | Java version required. An empty `java_home` means `/usr/libexec/java_home -v 25`, then `JAVA_HOME` |
| `jvm_xms`, `jvm_xmx`, `extra_jvm_args` | JVM settings for import and server, the same for both refs |
| `block_network` | Point Java's HTTP(S) proxy at a closed port during runs |
| `maven_args` | Maven arguments for the build |
| `map`, `routes`, `srtm_tile`, `graphhopper_config` | Inputs, relative to the repository root |
| `ch_profiles` | Profiles that must have a CH preparation and be served |
| `warmup_passes`, `measured_passes`, `client_threads` | Request load |
| `distance_tolerance_m`, `weight_tolerance` | Tolerances of the route check, as in `KnownGoodRoutesTest` |
| `import_timeout_s`, `server_start_timeout_s`, `request_timeout_s` | Time limits |
| `keep_graphs` | Keep each run's graph folder in the work folder (use with `--keep-work`) |

Other options: `--out DIR` for the results folder, `--work-dir DIR` for the builds and graphs, and
`--keep-work` to keep the temporary folder for inspection.
