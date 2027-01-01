# P2 benchmark: origin/master (A) vs origin/master (B)

| Metric | origin/master (A) median | origin/master (A) min | origin/master (A) max | origin/master (B) median | origin/master (B) min | origin/master (B) max | Change of median, origin/master (B) vs origin/master (A) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Import time (s) | 2.10 | 1.94 | 2.56 | 2.12 | 1.98 | 2.46 | +1.0 % (lower is better) |
| Import peak RSS (MB) | 439 | 438 | 442 | 440 | 437 | 443 | +0.2 % (lower is better) |
| Route requests per second | 1400.1 | 1329.3 | 1621.2 | 1293.5 | 1050.7 | 1509.9 | -7.6 % (higher is better) |
| Median latency, CH routes (ms) | 1.96 | 1.71 | 2.13 | 2.23 | 1.82 | 2.73 | +13.7 % (lower is better) |
| Median latency, non-CH routes (ms) | 2.94 | 2.56 | 3.07 | 3.18 | 2.68 | 3.85 | +7.9 % (lower is better) |
| Server RSS after requests (MB) | 951 | 909 | 959 | 904 | 888 | 964 | -5.0 % (lower is better) |
| Server heap after a full GC (MB) | 44 | 44 | 44 | 44 | 44 | 44 | -0.0 % (lower is better) |

- **origin/master (A)**: `origin/master` = commit `caccee576a2a6fb649066fe5ca09245951a3b055` (Add CODEOWNERS file); 3 of 3 runs used
- **origin/master (B)**: `origin/master` = commit `caccee576a2a6fb649066fe5ca09245951a3b055` (Add CODEOWNERS file); 3 of 3 runs used

Monaco is a small map: imports take seconds and routes milliseconds, so differences of a few per cent may be noise. Compare them with the spread between min and max.

## Settings

- Runs per ref: 3, order: A1, B1, A2, B2, A3, B3
- JVM: -Xms1g -Xmx1g -Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=9 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=9 -Djava.net.useSystemProxies=false
- Requests: 20 warm-up passes and 100 measured passes over 50 routes, 4 client threads with keep-alive connections
- Java: openjdk version "25.0.5" 2026-10-20 LTS (OpenJDK Runtime Environment Temurin-25.0.5+8 (build 25.0.5+8-LTS))
- Machine: Apple M1, 8 cores, 16.0 GB, macOS 26.6.2
- Started 2026-12-14T01:36:50+08:00, finished 2026-12-14T01:38:24+08:00
- Checkout: p2-routes at `6eaaee6c1234`

| Input (from the checkout) | SHA-256 | Same as in HEAD |
|---|---|---|
| core/src/test/resources/com/graphhopper/reader/osm/monaco-p2.osm.pbf | `98d0c8f10eb87d82` | yes |
| core/src/test/resources/com/graphhopper/routing/known-good-routes.json | `6ba65c803251a3aa` | yes |
| core/files/N43E007.hgt.zip | `ba877c24063e98b0` | yes |
| benchmark/p2/graphhopper-bench.yml | `6f08dcb13be08405` | no |
| benchmark/p2/bench.py | `9c894024591d8b98` | no |
| benchmark/p2/bench-config.json | `c6884feb2a86df8f` | no |

Every run is in runs.csv; the commands, logs and filled-in GraphHopper config are in logs/, and all settings in metadata.json.
