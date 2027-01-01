# P2 benchmark: v0-baseline vs v1-modernised

| Metric | v0-baseline median | v0-baseline min | v0-baseline max | v1-modernised median | v1-modernised min | v1-modernised max | Change of median, v1-modernised vs v0-baseline |
|---|---:|---:|---:|---:|---:|---:|---:|
| Import time (s) | 2.19 | 2.07 | 5.73 | 2.54 | 2.18 | 3.30 | +16.2 % (lower is better) |
| Import peak RSS (MB) | 440 | 308 | 450 | 420 | 418 | 442 | -4.6 % (lower is better) |
| Route requests per second | 978.1 | 973.8 | 1284.1 | 1200.8 | 837.6 | 1230.7 | +22.8 % (higher is better) |
| Median latency, CH routes (ms) | 2.64 | 2.25 | 2.88 | 2.43 | 2.30 | 2.73 | -8.0 % (lower is better) |
| Median latency, non-CH routes (ms) | 3.76 | 3.09 | 4.05 | 3.39 | 3.34 | 3.81 | -9.7 % (lower is better) |
| Server RSS after requests (MB) | 883 | 804 | 886 | 870 | 834 | 880 | -1.6 % (lower is better) |
| Server heap after a full GC (MB) | 44 | 44 | 44 | 44 | 44 | 44 | -0.4 % (lower is better) |

- **v0-baseline**: `v0-baseline` = commit `c485d5802f661fc20d4a1a36e71ba8d153b0ece9` (Merge pull request #21 from DYing04/p2-routes); 3 of 3 runs used
- **v1-modernised**: `v1-modernised` = commit `c55ab7cabb827319ad689036416e61f69d2a99a0` (Merge pull request #22 from DYing04/p7-deployment); 3 of 3 runs used

Monaco is a small map: imports take seconds and routes milliseconds, so differences of a few per cent may be noise. Compare them with the spread between min and max.

## Settings

- Runs per ref: 3, order: A1, B1, A2, B2, A3, B3
- JVM: -Xms1g -Xmx1g -Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=9 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=9 -Djava.net.useSystemProxies=false
- Requests: 20 warm-up passes and 100 measured passes over 50 routes, 4 client threads with keep-alive connections
- Java: openjdk version "25.0.5" 2026-10-20 LTS (OpenJDK Runtime Environment Temurin-25.0.5+8 (build 25.0.5+8-LTS))
- Machine: Apple M1, 8 cores, 16.0 GB, macOS 26.6.2
- Started 2027-01-02T01:01:04+08:00, finished 2027-01-02T01:03:02+08:00
- Checkout: p2-benchmark at `6b4e0b604ebd`

| Input (from the checkout) | SHA-256 | Same as in HEAD |
|---|---|---|
| core/src/test/resources/com/graphhopper/reader/osm/monaco-p2.osm.pbf | `98d0c8f10eb87d82` | yes |
| core/src/test/resources/com/graphhopper/routing/known-good-routes.json | `6ba65c803251a3aa` | yes |
| core/files/N43E007.hgt.zip | `ba877c24063e98b0` | yes |
| benchmark/p2/graphhopper-bench.yml | `6f08dcb13be08405` | yes |
| benchmark/p2/bench.py | `9c894024591d8b98` | yes |
| benchmark/p2/bench-config.json | `c6884feb2a86df8f` | yes |

Every run is in runs.csv; the commands, logs and filled-in GraphHopper config are in logs/, and all settings in metadata.json.
