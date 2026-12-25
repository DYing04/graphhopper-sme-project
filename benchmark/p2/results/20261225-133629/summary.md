# P2 benchmark: v0-baseline vs origin/master

| Metric | v0-baseline median | v0-baseline min | v0-baseline max | origin/master median | origin/master min | origin/master max | Change of median, origin/master vs v0-baseline |
|---|---:|---:|---:|---:|---:|---:|---:|
| Import time (s) | 1.86 | 1.84 | 1.95 | 1.92 | 1.84 | 1.92 | +2.7 % (lower is better) |
| Import peak RSS (MB) | 443 | 433 | 449 | 436 | 434 | 439 | -1.6 % (lower is better) |
| Route requests per second | 1661.4 | 1506.0 | 1667.7 | 1604.0 | 1560.2 | 1680.1 | -3.5 % (higher is better) |
| Median latency, CH routes (ms) | 1.70 | 1.68 | 1.93 | 1.73 | 1.68 | 1.80 | +1.7 % (lower is better) |
| Median latency, non-CH routes (ms) | 2.43 | 2.43 | 2.78 | 2.56 | 2.43 | 2.67 | +5.5 % (lower is better) |
| Server RSS after requests (MB) | 958 | 955 | 972 | 946 | 942 | 967 | -1.2 % (lower is better) |
| Server heap after a full GC (MB) | 44 | 44 | 44 | 44 | 44 | 44 | -0.2 % (lower is better) |

- **v0-baseline**: `v0-baseline` = commit `c485d5802f661fc20d4a1a36e71ba8d153b0ece9` (Merge pull request #21 from DYing04/p2-routes); 3 of 3 runs used
- **origin/master**: `origin/master` = commit `44faf4dc29d3098538ca0b11b324bb3571be1bd0` (Merge pull request #20 from DYing04/p3-hppc); 3 of 3 runs used

Monaco is a small map: imports take seconds and routes milliseconds, so differences of a few per cent may be noise. Compare them with the spread between min and max.

## Settings

- Runs per ref: 3, order: A1, B1, A2, B2, A3, B3
- JVM: -Xms1g -Xmx1g -Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=9 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=9 -Djava.net.useSystemProxies=false
- Requests: 20 warm-up passes and 100 measured passes over 50 routes, 4 client threads with keep-alive connections
- Java: openjdk version "25.0.5" 2026-10-20 LTS (OpenJDK Runtime Environment Temurin-25.0.5+8 (build 25.0.5+8-LTS))
- Machine: Apple M1, 8 cores, 16.0 GB, macOS 26.6.2
- Started 2026-12-25T13:36:29+08:00, finished 2026-12-25T13:37:57+08:00
- Checkout: p2-benchmark at `ae7fbe0a501d`

| Input (from the checkout) | SHA-256 | Same as in HEAD |
|---|---|---|
| core/src/test/resources/com/graphhopper/reader/osm/monaco-p2.osm.pbf | `98d0c8f10eb87d82` | yes |
| core/src/test/resources/com/graphhopper/routing/known-good-routes.json | `6ba65c803251a3aa` | yes |
| core/files/N43E007.hgt.zip | `ba877c24063e98b0` | yes |
| benchmark/p2/graphhopper-bench.yml | `6f08dcb13be08405` | yes |
| benchmark/p2/bench.py | `9c894024591d8b98` | yes |
| benchmark/p2/bench-config.json | `c6884feb2a86df8f` | yes |

Every run is in runs.csv; the commands, logs and filled-in GraphHopper config are in logs/, and all settings in metadata.json.
