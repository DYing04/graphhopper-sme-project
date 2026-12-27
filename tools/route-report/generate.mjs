import { readFile, writeFile } from 'node:fs/promises';

const [input, output, baseline, candidate] = process.argv.slice(2);
if (!input || !output || process.argv.length > 6) {
    console.error('Usage: node tools/route-report/generate.mjs <results.json> <report.html> [baseline] [candidate]');
    process.exit(1);
}

function check(condition, message) {
    if (!condition) throw new Error(message);
}

function validPoint(point) {
    return Array.isArray(point) && point.length === 3 && point.every(Number.isFinite)
        && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180;
}

function readPath(path, location) {
    if (path === null) return null;
    check(path && Number.isFinite(path.distance) && path.distance >= 0
        && Number.isSafeInteger(path.time) && path.time >= 0
        && Array.isArray(path.points) && path.points.length > 0 && path.points.every(validPoint),
    location + ' has invalid distance, time or coordinates');
    return { distanceMeters: path.distance, timeMs: path.time, points: path.points };
}

function readRoute(route, index) {
    const location = 'Route ' + (index + 1);
    check(route && typeof route.name === 'string' && route.name.trim()
        && typeof route.vehicle === 'string' && route.vehicle.trim()
        && ['same', 'changed'].includes(route.status), location + ' must have a name, vehicle and valid status');
    check(Array.isArray(route.changes) && route.changes.every(change => typeof change === 'string'),
        location + ' must have a changes array');
    check(Array.isArray(route.choices) && route.choices.length <= 3, location + ' must have up to three route choices');

    const before = [null, null, null];
    const after = [null, null, null];
    const ranks = new Set();
    for (const entry of route.choices) {
        const rank = entry?.choice;
        check(Number.isInteger(rank) && rank >= 1 && rank <= 3 && !ranks.has(rank),
            location + ' has an invalid or duplicate choice number');
        ranks.add(rank);
        before[rank - 1] = readPath(entry.before, location + ', choice ' + rank + ' before');
        after[rank - 1] = readPath(entry.after, location + ', choice ' + rank + ' after');
    }
    return { name: route.name, vehicle: route.vehicle, changed: route.status === 'changed', changes: route.changes, before, after };
}

try {
    const data = JSON.parse((await readFile(input, 'utf8')).replace(/^\uFEFF/, ''));
    check(data && Array.isArray(data.routes) && data.routes.length > 0, 'Expected a non-empty routes array');
    const routes = data.routes.map(readRoute);
    const changed = routes.filter(route => route.changed).length;
    check(data.checked === routes.length && data.changed === changed && data.same === routes.length - changed,
        'The checked, same and changed totals do not match the route entries');
    const sample = data.sample === true;
    const results = {
        sample,
        baseline: baseline || (sample ? 'Sample baseline' : 'Recorded baseline'),
        candidate: candidate || (sample ? 'Sample candidate' : 'Current build'),
        routes
    };

    const template = await readFile(new URL('./report.html', import.meta.url), 'utf8');
    // Escape HTML's script terminator even though the block contains JSON, not executable code.
    const embedded = JSON.stringify(results).replaceAll('<', '\\u003c');
    await writeFile(output, template.replace('<!-- ROUTE_RESULTS -->', () => embedded), 'utf8');
    console.log('Wrote ' + results.routes.length + ' route checks to ' + output);
} catch (error) {
    console.error('Route report: ' + error.message);
    process.exitCode = 1;
}
