#!/usr/bin/env python3
"""P2 benchmark: compare two git refs of this GraphHopper fork.

For each ref the script exports the commit with `git archive`, builds the web jar, then runs the benchmark
several times, alternating the two refs. Each run imports the Monaco map into a fresh graph folder, starts the
server on a free port, sends the known-good routes (warm-up first, then the measured passes), checks every
response against the recorded route, and records the memory of the server.

The map, the routes, the GraphHopper config and this script always come from the current checkout, so both
refs are measured with the same inputs. See README.md in this folder.

Usage:
    python3 benchmark/p2/bench.py v0-baseline v1-modernised
    python3 benchmark/p2/bench.py origin/master origin/master --runs 1

Only the Python standard library is used.
"""

import argparse
import csv
import datetime
import glob
import hashlib
import http.client
import json
import os
import platform
import re
import shutil
import signal
import socket
import statistics
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
UA_PREFIX = "p2-bench"
RESERVED_PORTS = {8989, 8990}  # the default GraphHopper ports, never used here

# Every process this script starts, so that only these are stopped on exit.
STARTED = []


class BenchError(Exception):
    pass


def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def run(args, cwd=None, env=None, check=True):
    """Runs a short command and returns stdout and stderr together."""
    p = subprocess.run(args, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       stdin=subprocess.DEVNULL, text=True)
    if check and p.returncode != 0:
        raise BenchError(f"command failed ({p.returncode}): {' '.join(args)}\n{p.stdout[-2000:]}")
    return p.stdout


# ---------------------------------------------------------------------------------------------------------------------
# processes

def start(args, cwd, logfile, env=None):
    """Starts a process in its own process group, with stdout and stderr written to logfile."""
    out = open(logfile, "wb")
    p = subprocess.Popen(args, cwd=cwd, env=env, stdout=out, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                         start_new_session=True)
    p.bench_log = out
    STARTED.append(p)
    return p


def forget(p):
    p.bench_log.close()
    if p in STARTED:
        STARTED.remove(p)


def stop(p, grace_s=30):
    """Stops a process started by start(): SIGTERM to its process group, SIGKILL after grace_s."""
    if p.poll() is None:
        try:
            os.killpg(p.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        try:
            p.wait(grace_s)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            p.wait()
    forget(p)


def wait_with_rusage(p, timeout_s):
    """Waits for p and returns its resource usage. This gives the peak RSS of that one process."""
    deadline = time.monotonic() + timeout_s
    while True:
        pid, status, usage = os.wait4(p.pid, os.WNOHANG)
        if pid == p.pid:
            p.returncode = os.waitstatus_to_exitcode(status)
            forget(p)
            return usage
        if time.monotonic() > deadline:
            stop(p)
            raise BenchError(f"timed out after {timeout_s} s")
        time.sleep(0.01)


def stop_all_started():
    for p in list(STARTED):
        try:
            stop(p, grace_s=10)
        except Exception as e:  # keep stopping the others
            print(f"could not stop process {p.pid}: {e}", file=sys.stderr)


def free_port(exclude):
    for _ in range(100):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        if port not in exclude and port not in RESERVED_PORTS:
            return port
    raise BenchError("no free port found")


def port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


# ---------------------------------------------------------------------------------------------------------------------
# environment

def find_java(cfg):
    major = int(cfg["required_java_major"])
    home = cfg.get("java_home") or ""
    if not home and sys.platform == "darwin":
        found = run(["/usr/libexec/java_home", "-v", str(major)], check=False).strip()
        home = found if os.path.isdir(found) else ""
    if not home:
        home = os.environ.get("JAVA_HOME", "")
    java = os.path.join(home, "bin", "java")
    if not home or not os.path.exists(java):
        raise BenchError(f"no Java {major} found: set java_home in the config")
    version_text = run([java, "-version"]).strip()
    m = re.search(r'version "(\d+)', version_text)
    if not m or int(m.group(1)) != major:
        raise BenchError(f"{java} is not Java {major}:\n{version_text}")
    return home, version_text


def machine_info():
    info = {"platform": platform.platform(), "python": platform.python_version()}
    if sys.platform == "darwin":
        info["macos"] = run(["sw_vers", "-productVersion"], check=False).strip()
        info["cpu"] = run(["sysctl", "-n", "machdep.cpu.brand_string"], check=False).strip()
        info["cpus"] = run(["sysctl", "-n", "hw.ncpu"], check=False).strip()
        mem = run(["sysctl", "-n", "hw.memsize"], check=False).strip()
        info["memory_gb"] = round(int(mem) / 2 ** 30, 1) if mem.isdigit() else mem
    return info


def git(repo, *args):
    return run(["git", "-C", repo, *args]).strip()


# ---------------------------------------------------------------------------------------------------------------------
# build

def build_ref(repo, ref, work, java_home, cfg, log_path):
    """Exports the commit with git archive into a new folder, builds it and returns the path of the web jar."""
    src = os.path.join(work, f"src-{ref['key']}")
    os.makedirs(src)
    archive = subprocess.Popen(["git", "-C", repo, "archive", "--format=tar", ref["commit"]], stdout=subprocess.PIPE)
    untar = subprocess.run(["tar", "-x", "-f", "-", "-C", src], stdin=archive.stdout)
    archive.stdout.close()
    if archive.wait() != 0 or untar.returncode != 0:
        raise BenchError(f"git archive of {ref['ref']} failed")

    env = dict(os.environ, JAVA_HOME=java_home, PATH=os.path.join(java_home, "bin") + os.pathsep + os.environ["PATH"])
    mvn = shutil.which("mvn")
    if not mvn:
        raise BenchError("mvn not found on PATH")
    t0 = time.perf_counter()
    p = start([mvn, *cfg["maven_args"]], cwd=src, logfile=log_path, env=env)
    p.wait()
    forget(p)
    build_s = time.perf_counter() - t0
    if p.returncode != 0:
        raise BenchError(f"build of {ref['ref']} failed, see {log_path}")
    jars = [j for j in glob.glob(os.path.join(src, "web", "target", "graphhopper-web-*.jar"))
            if not re.search(r"-(sources|javadoc|tests)\.jar$", j)]
    if len(jars) != 1:
        raise BenchError(f"expected one web jar for {ref['ref']}, found {jars}")
    jar = os.path.join(work, "jars", f"{ref['key']}.jar")
    os.makedirs(os.path.dirname(jar), exist_ok=True)
    shutil.copyfile(jars[0], jar)
    shutil.rmtree(src)  # the jar is all that is needed
    return jar, build_s, run([mvn, "-v"], env=env).strip()


# ---------------------------------------------------------------------------------------------------------------------
# routes and response checks

def load_routes(path):
    with open(path) as f:
        routes = json.load(f)
    for r in routes:
        missing = [k for k in ("name", "profile", "ch", "waypoints", "distance", "weight", "time", "points",
                               "instructions") if k not in r]
        if missing:
            raise BenchError(f"route {r.get('name')} has no {missing} in {path}")
        params = [("point", f"{lat},{lon}") for lat, lon in r["waypoints"]]
        params += [("profile", r["profile"]), ("ch.disable", "false" if r["ch"] else "true"),
                   ("elevation", "true"), ("points_encoded_multiplier", "1000000")]
        r["_path"] = "/route?" + urllib.parse.urlencode(params)
        # the recorded points rounded like the encoded polyline: 1e6 for lat/lon, 1e2 for elevation
        r["_points"] = [(round(lat * 1e6), round(lon * 1e6), round(ele * 100)) for lat, lon, ele in r["points"]]
    names = [r["name"] for r in routes]
    if len(set(names)) != len(names):
        raise BenchError(f"duplicate route names in {path}")
    return routes


def decode_polyline(encoded, is_3d):
    """Decodes GraphHopper's encoded polyline into integer (lat, lon, ele) tuples, still multiplied."""
    out, i, lat, lon, ele = [], 0, 0, 0, 0

    def number():
        nonlocal i
        result = shift = 0
        while True:
            b = ord(encoded[i]) - 63
            i += 1
            result |= (b & 0x1f) << shift
            shift += 5
            if b < 0x20:
                return ~(result >> 1) if result & 1 else result >> 1

    while i < len(encoded):
        lat += number()
        lon += number()
        if is_3d:
            ele += number()
        out.append((lat, lon, ele))
    return out


def check_response(route, status, body, cfg):
    """Returns (error, differences): error is set when there is no usable route, differences lists changed values."""
    if status != 200:
        return f"HTTP {status}: {body[:300].decode('utf-8', 'replace') if body else ''}", []
    try:
        path = json.loads(body)["paths"][0]
    except (ValueError, KeyError, IndexError) as e:
        return f"unreadable response ({e!r})", []
    diffs = []
    if not abs(path["distance"] - route["distance"]) <= cfg["distance_tolerance_m"] + 1e-9:
        diffs.append(f"distance {route['distance']} -> {path['distance']}")
    if not abs(path["weight"] - route["weight"]) <= cfg["weight_tolerance"] + 1e-9:
        diffs.append(f"weight {route['weight']} -> {path['weight']}")
    if path["time"] != route["time"]:
        diffs.append(f"time {route['time']} -> {path['time']}")
    if path.get("points_encoded_multiplier") != 1e6 or not path.get("points_encoded", False):
        diffs.append("points not encoded with multiplier 1e6")
    elif decode_polyline(path["points"], True) != route["_points"]:
        diffs.append("points changed")
    instructions = [f"{i['sign']} {i['street_name']}" for i in path.get("instructions", [])]
    if instructions != route["instructions"]:
        diffs.append("instructions changed")
    return None, diffs


# ---------------------------------------------------------------------------------------------------------------------
# requests

def send_requests(port, routes, passes, threads, timeout_s, tag):
    """Sends every route `passes` times from `threads` client threads with keep-alive connections.

    Returns the list of results (route index, phase index, status, body, seconds, error) and the elapsed time from
    the moment all clients are connected until the last response has been read."""
    jobs = [i for _ in range(passes) for i in range(len(routes))]
    results = [None] * len(jobs)
    next_job = [0]
    lock = threading.Lock()
    ready = threading.Barrier(threads + 1)

    def connect():
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout_s)
        conn.connect()
        return conn

    def client():
        try:
            conn = connect()
        except OSError:
            conn = None  # retried below, and counted as a failed request if it fails again
        ready.wait()
        while True:
            with lock:
                j = next_job[0]
                next_job[0] += 1
            if j >= len(jobs):
                break
            route = routes[jobs[j]]
            headers = {"User-Agent": f"{UA_PREFIX}/{tag}/{j}/{route['name']}"}
            t0 = time.perf_counter()
            try:
                if conn is None:
                    conn = connect()
                conn.request("GET", route["_path"], headers=headers)
                resp = conn.getresponse()
                body = resp.read()
                results[j] = (jobs[j], j, resp.status, body, time.perf_counter() - t0, None)
            except Exception as e:
                results[j] = (jobs[j], j, None, None, time.perf_counter() - t0, repr(e))
                if conn is not None:
                    conn.close()
                conn = None
        if conn is not None:
            conn.close()

    workers = [threading.Thread(target=client, daemon=True) for _ in range(threads)]
    for w in workers:
        w.start()
    ready.wait()
    cpu0, t0 = time.process_time(), time.perf_counter()
    for w in workers:
        w.join()
    elapsed = time.perf_counter() - t0
    client_cpu = (time.process_time() - cpu0) / elapsed if elapsed > 0 else 0.0
    return results, elapsed, client_cpu


def http_get(port, path, timeout_s=5):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout_s)
    try:
        conn.request("GET", path)
        resp = conn.getresponse()
        return resp.status, resp.read()
    finally:
        conn.close()


LOG_LINE = re.compile(re.escape(UA_PREFIX) + r"/(?P<tag>[^/\s]+)/(?P<j>\d+)/(?P<name>\S+)\s.*debugInfo: (?P<debug>.*)$")


def check_ch_in_log(server_log, tags, results_by_tag, routes):
    """Reads the request log lines of the server: every successful request must have one, and it must show a CH
    algorithm exactly when the route asks for CH. Returns a list of problems."""
    seen = {}
    with open(server_log, errors="replace") as f:
        for line in f:
            m = LOG_LINE.search(line)
            if m and m.group("tag") in tags:
                seen[(m.group("tag"), int(m.group("j")))] = m.group("debug")
    problems, missing = [], 0
    for tag, results in results_by_tag.items():
        for route_index, j, status, _, _, _ in results:
            if status != 200:
                continue
            route = routes[route_index]
            debug = seen.get((tag, j))
            if debug is None:
                missing += 1
            elif ("|ch" in debug) != route["ch"]:
                problems.append(f"{route['name']}: CH used must be {route['ch']}, debug info: {debug.strip()}")
    if missing:
        problems.append(f"{missing} requests have no log line, so CH use could not be checked for them")
    return problems


# ---------------------------------------------------------------------------------------------------------------------
# one run

def heap_after_gc_mb(java_home, pid):
    jcmd = os.path.join(java_home, "bin", "jcmd")
    run([jcmd, str(pid), "GC.run"])
    out = run([jcmd, str(pid), "GC.heap_info"])
    m = re.search(r"used (\d+)K", out)
    if not m:
        raise BenchError(f"no heap size in jcmd output: {out[:300]}")
    return int(m.group(1)) / 1024


def rss_mb(pid):
    return int(run(["ps", "-o", "rss=", "-p", str(pid)]).strip()) / 1024


def jvm_args(cfg):
    args = [f"-Xms{cfg['jvm_xms']}", f"-Xmx{cfg['jvm_xmx']}"]
    if cfg.get("block_network", True):
        # any HTTP(S) download from Java goes to a closed local port and fails, so a run cannot download anything
        args += ["-Dhttp.proxyHost=127.0.0.1", "-Dhttp.proxyPort=9", "-Dhttps.proxyHost=127.0.0.1",
                 "-Dhttps.proxyPort=9", "-Djava.net.useSystemProxies=false"]
    return args + list(cfg.get("extra_jvm_args", []))


def run_once(number, ref, ctx):
    cfg, routes, java_home = ctx["cfg"], ctx["routes"], ctx["java_home"]
    java = os.path.join(java_home, "bin", "java")
    tag = f"run{number}-{ref['key']}"
    run_dir = os.path.join(ctx["work"], "runs", tag)
    logs = os.path.join(ctx["out"], "logs", tag)
    os.makedirs(logs)
    graph = os.path.join(run_dir, "graph")
    srtm = os.path.join(run_dir, "srtm")
    os.makedirs(srtm)  # run_dir is new, so the graph folder is fresh
    shutil.copyfile(ctx["inputs"]["srtm_tile"], os.path.join(srtm, os.path.basename(ctx["inputs"]["srtm_tile"])))

    row = {"run": number, "label": ref["label"], "ref": ref["ref"], "commit": ref["commit"][:12]}
    flags, notes = [], []

    port = free_port(set())
    admin_port = free_port({port})
    gh_config = os.path.join(logs, "graphhopper.yml")
    text = ctx["gh_template"]
    for name, value in {"MAP": ctx["inputs"]["map"], "GRAPH": graph, "SRTM": srtm,
                        "PORT": port, "ADMIN_PORT": admin_port}.items():
        text = text.replace(f'"@@{name}@@"', json.dumps(value) if isinstance(value, str) else str(value))
    with open(gh_config, "w") as f:
        f.write(text)

    # 1. import
    log(f"{tag}: import")
    imp = start([java, *jvm_args(cfg), "-jar", ref["jar"], "import", gh_config], cwd=run_dir,
                logfile=os.path.join(logs, "import.log"))
    t0 = time.perf_counter()
    try:
        usage = wait_with_rusage(imp, cfg["import_timeout_s"])
    except BenchError as e:
        flags.append(f"import {e}")
        return finish_run(row, flags, notes, run_dir, cfg)
    row["import_s"] = time.perf_counter() - t0
    peak_rss = usage.ru_maxrss if sys.platform == "darwin" else usage.ru_maxrss * 1024
    row["import_peak_rss_mb"] = peak_rss / 2 ** 20
    if imp.returncode != 0:
        flags.append(f"import exited with code {imp.returncode}")
        return finish_run(row, flags, notes, run_dir, cfg)
    missing_ch = [p for p in cfg["ch_profiles"]
                  if not (os.path.exists(os.path.join(graph, f"nodes_ch_{p}"))
                          and os.path.exists(os.path.join(graph, f"shortcuts_{p}")))]
    if missing_ch:
        flags.append(f"no CH preparation for {missing_ch}")

    # 2. server, warm-up and measured requests
    if port_in_use(port) or port_in_use(admin_port):
        flags.append(f"port {port} or {admin_port} was taken before the server started")
        return finish_run(row, flags, notes, run_dir, cfg)
    log(f"{tag}: server on port {port}")
    server_log = os.path.join(logs, "server.log")
    server = start([java, *jvm_args(cfg), "-jar", ref["jar"], "server", gh_config], cwd=run_dir, logfile=server_log)
    try:
        deadline = time.monotonic() + cfg["server_start_timeout_s"]
        while True:
            if server.poll() is not None:
                flags.append(f"server exited with code {server.returncode} during start")
                return finish_run(row, flags, notes, run_dir, cfg)
            try:
                if http_get(port, "/health")[0] == 200:
                    break
            except OSError:
                pass
            if time.monotonic() > deadline:
                flags.append("server did not start in time")
                return finish_run(row, flags, notes, run_dir, cfg)
            time.sleep(0.2)
        status, body = http_get(port, "/info")
        served = {p["name"] for p in json.loads(body).get("profiles", [])} if status == 200 else set()
        if not set(cfg["ch_profiles"]) <= served:
            flags.append(f"server does not serve all profiles: {sorted(served)}")

        log(f"{tag}: warm-up, {cfg['warmup_passes']} x {len(routes)} requests")
        warm, _, _ = send_requests(port, routes, cfg["warmup_passes"], cfg["client_threads"],
                                   cfg["request_timeout_s"], tag + "w")
        log(f"{tag}: measured, {cfg['measured_passes']} x {len(routes)} requests")
        measured, elapsed, client_cpu = send_requests(port, routes, cfg["measured_passes"], cfg["client_threads"],
                                                      cfg["request_timeout_s"], tag + "m")

        # 3. memory of the server after the requests
        row["server_rss_mb"] = rss_mb(server.pid)
        try:
            row["server_heap_live_mb"] = heap_after_gc_mb(java_home, server.pid)
        except BenchError as e:
            notes.append(f"heap after GC not measured: {e}")
    finally:
        if server in STARTED:
            stop(server)

    # 4. checks, after the timing so that they do not slow the client down
    errors, differences = 0, 0
    examples = {}
    for route_index, _, status, body, _, error in warm + measured:
        route = routes[route_index]
        if error is None:
            error, diffs = check_response(route, status, body, cfg)
        else:
            diffs = []
        if error:
            errors += 1
            examples.setdefault(route["name"], f"{route['name']}: {error}")
        elif diffs:
            differences += 1
            examples.setdefault(route["name"], f"{route['name']}: {', '.join(diffs)}")
    row["requests"] = len(measured)
    row["request_errors"] = errors
    row["route_differences"] = differences
    if errors:
        flags.append(f"{errors} requests failed")
    if differences:
        flags.append(f"{differences} responses differ from the recorded routes")
    ch_problems = check_ch_in_log(server_log, {tag + "w", tag + "m"}, {tag + "w": warm, tag + "m": measured}, routes)
    row["ch_check"] = "ok" if not ch_problems else "FAILED"
    if ch_problems:
        flags.append(f"CH check: {len(ch_problems)} problems")
    row["examples"] = list(examples.values())[:10] + ch_problems[:10]

    row["rps"] = len(measured) / elapsed
    row["client_cpu_pct"] = 100 * client_cpu
    for key, ch in (("p50_ms_ch", True), ("p50_ms_flex", False)):
        times = [t for ri, _, s, _, t, e in measured if e is None and s == 200 and routes[ri]["ch"] == ch]
        row[key] = 1000 * statistics.median(times) if times else None
    return finish_run(row, flags, notes, run_dir, cfg)


def finish_run(row, flags, notes, run_dir, cfg):
    row["status"] = "FLAGGED" if flags else "ok"
    row["flags"] = "; ".join(flags)
    row["notes"] = "; ".join(notes)
    if not cfg.get("keep_graphs"):
        shutil.rmtree(run_dir, ignore_errors=True)
    log(f"run {row['run']} {row['label']}: {row['status']} {row['flags']}".rstrip())
    return row


# ---------------------------------------------------------------------------------------------------------------------
# results

CSV_FIELDS = ["run", "label", "ref", "commit", "status", "flags", "import_s", "import_peak_rss_mb", "rps", "p50_ms_ch", "p50_ms_flex", "server_rss_mb", "server_heap_live_mb",
              "requests", "request_errors", "route_differences", "ch_check", "client_cpu_pct", "notes"]

METRICS = [  # key, name, decimals, True when higher is better
    ("import_s", "Import time (s)", 2, False),
    ("import_peak_rss_mb", "Import peak RSS (MB)", 0, False),
    ("rps", "Route requests per second", 1, True),
    ("p50_ms_ch", "Median latency, CH routes (ms)", 2, False),
    ("p50_ms_flex", "Median latency, non-CH routes (ms)", 2, False),
    ("server_rss_mb", "Server RSS after requests (MB)", 0, False),
    ("server_heap_live_mb", "Server heap after a full GC (MB)", 0, False),
]


def fmt(value, decimals):
    return "n/a" if value is None else f"{value:.{decimals}f}"


def write_csv(path, rows):
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=CSV_FIELDS, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: (f"{v:.4f}" if isinstance(v, float) else v) for k, v in r.items()})


def write_summary(path, rows, refs, meta):
    cfg = meta["settings"]
    lines = [f"# P2 benchmark: {refs[0]['label']} vs {refs[1]['label']}", ""]
    flagged = [r for r in rows if r["status"] != "ok"]
    if flagged:
        lines += [f"**{len(flagged)} of {len(rows)} runs were flagged. They are left out of the table below; "
                  f"see \"Flagged runs\".**", ""]
    a, b = refs
    head = "| Metric | " + " | ".join(f"{r['label']} {s}" for r in refs for s in ("median", "min", "max"))
    lines += [head + f" | Change of median, {b['label']} vs {a['label']} |",
              "|---|" + "---:|" * 7]
    for key, name, dec, higher_better in METRICS:
        cells, medians = [], []
        for ref in refs:
            vals = [r[key] for r in rows if r["label"] == ref["label"] and r["status"] == "ok"
                    and r.get(key) is not None]
            med = statistics.median(vals) if vals else None
            medians.append(med)
            cells += [fmt(med, dec), fmt(min(vals) if vals else None, dec), fmt(max(vals) if vals else None, dec)]
        if None in medians or medians[0] == 0:
            change = "n/a"
        else:
            pct = 100 * (medians[1] - medians[0]) / medians[0]
            change = f"{pct:+.1f} % ({'higher' if higher_better else 'lower'} is better)"
        lines.append(f"| {name} | " + " | ".join(cells) + f" | {change} |")
    lines.append("")
    for ref in refs:
        n_ok = sum(1 for r in rows if r["label"] == ref["label"] and r["status"] == "ok")
        n_all = sum(1 for r in rows if r["label"] == ref["label"])
        lines.append(f"- **{ref['label']}**: `{ref['ref']}` = commit `{ref['commit']}` ({ref['subject']}); "
                     f"{n_ok} of {n_all} runs used")
    lines += ["", "Monaco is a small map: imports take seconds and routes milliseconds, so differences of a few "
              "per cent may be noise. Compare them with the spread between min and max.", ""]
    busy = [r for r in rows if (r.get("client_cpu_pct") or 0) > 80]
    if busy:
        lines += [f"Note: in {len(busy)} runs the Python client used more than 80 % of one CPU core while measuring, "
                  "so requests per second may be limited by the client, not the server.", ""]
    if flagged:
        lines += ["## Flagged runs", ""]
        for r in flagged:
            lines.append(f"- run {r['run']}, {r['label']}: {r['flags']}")
            for ex in r.get("examples", []):
                lines.append(f"  - {ex}")
        lines.append("")
    lines += ["## Settings", "",
              f"- Runs per ref: {cfg['runs_per_ref']}, order: {', '.join(meta['order'])}",
              f"- JVM: {' '.join(meta['jvm_args'])}",
              f"- Requests: {cfg['warmup_passes']} warm-up passes and {cfg['measured_passes']} measured passes over "
              f"{meta['routes_count']} routes, {cfg['client_threads']} client threads with keep-alive connections",
              f"- Java: {meta['java_version'].splitlines()[0]} ({meta['java_version'].splitlines()[1]})",
              f"- Machine: {meta['machine'].get('cpu', '')}, {meta['machine'].get('cpus', '')} cores, "
              f"{meta['machine'].get('memory_gb', '')} GB, macOS {meta['machine'].get('macos', '')}",
              f"- Started {meta['started']}, finished {meta['finished']}",
              f"- Checkout: {meta['checkout']['branch']} at `{meta['checkout']['head'][:12]}`",
              ""]
    lines += ["| Input (from the checkout) | SHA-256 | Same as in HEAD |", "|---|---|---|"]
    for name, info in meta["inputs"].items():
        lines.append(f"| {info['path']} | `{info['sha256'][:16]}` | {'no' if info['modified'] else 'yes'} |")
    lines += ["", "Every run is in runs.csv; the commands, logs and filled-in GraphHopper config are in logs/, "
              "and all settings in metadata.json.", ""]
    with open(path, "w") as f:
        f.write("\n".join(lines))


# ---------------------------------------------------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description="Benchmark two git refs of this GraphHopper fork (P2).")
    ap.add_argument("ref_a", help="first ref, e.g. v0-baseline")
    ap.add_argument("ref_b", help="second ref, e.g. v1-modernised")
    ap.add_argument("--config", default=os.path.join(SCRIPT_DIR, "bench-config.json"))
    ap.add_argument("--runs", type=int, help="runs per ref, instead of runs_per_ref in the config")
    ap.add_argument("--out", help="results folder (default benchmark/p2/results/<time>)")
    ap.add_argument("--work-dir", help="folder for builds and graphs (default: a new temporary folder)")
    ap.add_argument("--keep-work", action="store_true", help="do not delete the work folder at the end")
    args = ap.parse_args()

    with open(args.config) as f:
        cfg = json.load(f)
    if args.runs:
        cfg["runs_per_ref"] = args.runs

    repo = git(SCRIPT_DIR, "rev-parse", "--show-toplevel")
    started = datetime.datetime.now().astimezone()
    out = os.path.abspath(args.out or os.path.join(SCRIPT_DIR, "results", started.strftime("%Y%m%d-%H%M%S")))
    if os.path.exists(out) and os.listdir(out):
        raise BenchError(f"results folder {out} is not empty")
    os.makedirs(os.path.join(out, "logs"), exist_ok=True)

    # inputs, always from the current checkout
    input_paths = {k: os.path.join(repo, cfg[k]) for k in ("map", "routes", "srtm_tile", "graphhopper_config")}
    input_paths["script"] = os.path.abspath(__file__)
    input_paths["script_config"] = os.path.abspath(args.config)
    inputs = {}
    for name, path in input_paths.items():
        if not os.path.isfile(path):
            raise BenchError(f"{name} not found: {path}")
        rel = os.path.relpath(path, repo)
        if rel.startswith(".."):  # outside the repository, so not the committed version
            inputs[name] = {"path": path, "sha256": sha256(path), "modified": True}
            continue
        tracked = run(["git", "-C", repo, "ls-files", "--error-unmatch", rel], check=False).strip() != ""
        changed = run(["git", "-C", repo, "status", "--porcelain", "--", rel]).strip() != ""
        inputs[name] = {"path": rel, "sha256": sha256(path), "modified": changed or not tracked}
    routes = load_routes(input_paths["routes"])
    with open(input_paths["graphhopper_config"]) as f:
        gh_template = f.read()
    for token in ("MAP", "GRAPH", "SRTM", "PORT", "ADMIN_PORT"):
        if f'"@@{token}@@"' not in gh_template:
            raise BenchError(f'placeholder "@@{token}@@" missing in {input_paths["graphhopper_config"]}')

    java_home, java_version = find_java(cfg)

    refs = []
    for key, ref in (("A", args.ref_a), ("B", args.ref_b)):
        commit = git(repo, "rev-parse", "--verify", f"{ref}^{{commit}}")
        label = ref if args.ref_a != args.ref_b else f"{ref} ({key})"
        refs.append({"key": key, "ref": ref, "label": label, "commit": commit,
                     "subject": git(repo, "log", "-1", "--format=%s", commit)})

    work = os.path.abspath(args.work_dir) if args.work_dir else tempfile.mkdtemp(prefix="gh-p2-bench-")
    os.makedirs(work, exist_ok=True)
    log(f"work folder {work}")
    log(f"results folder {out}")

    meta = {"command": sys.argv, "started": started.isoformat(timespec="seconds"), "settings": cfg,
            "jvm_args": jvm_args(cfg), "java_home": java_home, "java_version": java_version,
            "machine": machine_info(), "inputs": inputs, "routes_count": len(routes),
            "checkout": {"head": git(repo, "rev-parse", "HEAD"),
                         "branch": git(repo, "rev-parse", "--abbrev-ref", "HEAD")},
            "refs": refs}
    rows = []
    try:
        for ref in refs:
            log(f"build {ref['label']} ({ref['commit'][:12]})")
            ref["jar"], ref["build_s"], meta["maven_version"] = build_ref(
                repo, ref, work, java_home, cfg, os.path.join(out, "logs", f"build-{ref['key']}.log"))
            ref["jar_sha256"] = sha256(ref["jar"])
            log(f"built {ref['label']} in {ref['build_s']:.0f} s")

        ctx = {"cfg": cfg, "routes": routes, "java_home": java_home, "work": work, "out": out,
               "inputs": input_paths, "gh_template": gh_template}
        meta["order"] = []
        for number in range(1, cfg["runs_per_ref"] + 1):
            for ref in refs:  # alternate the refs: A, B, A, B, ...
                meta["order"].append(f"{ref['key']}{number}")
                rows.append(run_once(number, ref, ctx))
                write_csv(os.path.join(out, "runs.csv"), rows)
    finally:
        stop_all_started()
        meta["finished"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
        meta["runs"] = rows
        with open(os.path.join(out, "metadata.json"), "w") as f:
            json.dump(meta, f, indent=2, default=str)
        if not args.keep_work and not args.work_dir:
            shutil.rmtree(work, ignore_errors=True)

    write_csv(os.path.join(out, "runs.csv"), rows)
    write_summary(os.path.join(out, "summary.md"), rows, refs, meta)
    log(f"done: {out}/summary.md")
    flagged = [r for r in rows if r["status"] != "ok"]
    return 1 if flagged else 0


def on_signal(signum, _frame):
    raise KeyboardInterrupt(f"signal {signum}")


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, on_signal)
    signal.signal(signal.SIGHUP, on_signal)
    try:
        sys.exit(main())
    except BenchError as e:
        stop_all_started()
        print(f"error: {e}", file=sys.stderr)
        sys.exit(2)
    except KeyboardInterrupt:
        stop_all_started()
        print("interrupted: stopped the processes this script started", file=sys.stderr)
        sys.exit(130)
