// Checks, for small and large offices, that every place can be reached and that no route crosses
// furniture. Run: npm run check
import assert from 'node:assert/strict';
import { makeOffice } from './src/plan/office.js';
import { makeRouter } from './src/plan/routes.js';

for (const projects of [1, 2, 3, 4, 7]) {
  const office = makeOffice(projects);
  const { blocked, findPath } = makeRouter(office);
  const doors = Object.values(office.spots).flat().filter((s) => s.kind !== 'boss').map((s) => [s.id, s.entry ?? s.at]);
  for (const [id, at] of doors) assert(!blocked(...at), `${projects} projects: ${id} at ${at} is inside something`);
  let routes = 0;
  for (const [idA, a] of doors) for (const [idB, b] of doors) {
    if (a === b) continue;
    const path = findPath(a, b);
    assert(path, `${projects} projects: no way from ${idA} to ${idB}`);
    let from = a;
    for (const to of path) {
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.05) || 1;
      for (let i = 0; i <= n; i++) {
        const p = [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n];
        assert(!blocked(...p, 0.1), `${projects} projects: ${idA} to ${idB} touches something at ${p.map((v) => v.toFixed(2))}`);
      }
      from = to;
    }
    routes++;
  }
  console.log(`${projects} projects: ${office.width.toFixed(1)} x ${office.depth} m, ${doors.length} places, ${routes} routes clear`);
}
