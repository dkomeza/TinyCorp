// Runs made-up working days without drawing them, adding and removing projects along the way, and
// checks that people get where they are going. Run: npm run check
import assert from 'node:assert/strict';
import { Simulation } from './src/plan/simulation.js';

// Someone walking along the right-hand wall when a project goes and the building gets smaller.
const shrinking = new Simulation(4);
const walker = shrinking.employees[0];
Object.assign(walker, { spot: null, path: null, x: shrinking.office.width - 0.3, z: shrinking.office.depth - 0.3 });
shrinking.setProjects(1);
assert(!shrinking.router.blocked(walker.x, walker.z), 'removing a project left someone outside the building');

const sim = new Simulation(1);
sim.running = true;
const travelling = new Map();
const seen = {};
let longestWalk = 0;
const HOURS = 2;
for (let tick = 0; tick < HOURS * 3600 * 20; tick++) {
  if (tick % 6000 === 5999) sim.setProjects(1 + ((sim.office.projectCount * 3 + tick / 6000) | 0) % 7);
  sim.step(1 / 20);
  const used = new Set();
  for (const e of sim.employees) {
    assert(Number.isFinite(e.x + e.z + e.yaw), `${e.id} has no position`);
    assert(e.x >= 0 && e.z >= 0 && e.x <= sim.office.width && e.z <= sim.office.depth, `${e.id} left the building at ${e.x}, ${e.z}`);
    const arrived = e.spot?.id === sim.wantedSpot(e).id;
    const since = arrived ? 0 : (travelling.get(e.id) ?? 0) + 1 / 20;
    travelling.set(e.id, since);
    longestWalk = Math.max(longestWalk, since);
    assert(since < 60, `${e.id} has been walking for a minute (${e.activity})`);
    if (arrived) {
      assert(!used.has(e.spot.id), `two people are in ${e.spot.id}`);
      used.add(e.spot.id);
      if (e.settled === 1) (seen[e.activity] ??= new Set()).add(e.spot.kind);
    }
  }
}
console.log(`${HOURS} hours, longest walk ${longestWalk.toFixed(0)} s`);
for (const [activity, kinds] of Object.entries(seen)) console.log(`  ${activity}: ${[...kinds].join(', ')}`);
