// Who is doing what, where that puts them, and how they get there. Knows nothing about drawing.
import { makeOffice, PLACES } from './office.js';
import { makeRouter } from './routes.js';
import { teamFor } from './people.js';

const SPEED = 1.25;
const COFFEE_SECONDS = 9;
const ANSWER_SECONDS = 5; // how long the boss takes when the day runs by itself
const { min, max, hypot, atan2, sign, abs } = Math;

const settles = (spot) => Boolean(spot.entry); // sits or lies down, rather than just standing there

export class Simulation {
  constructor(projects) {
    this.employees = [];
    this.queue = []; // ids of everyone waiting for the boss, first in line first
    this.running = false;
    this.nextEvent = 2;
    this.time = 0;
    this.listeners = new Set();
    this.setProjects(projects);
    for (const e of this.employees) this.arrive(e, this.spot(e.desk), 1);
  }

  changed() { for (const listener of this.listeners) listener(); }

  spot(id) { return this.spots.get(id); }

  setProjects(count) {
    this.office = makeOffice(count);
    this.router = makeRouter(this.office);
    this.spots = new Map(Object.values(this.office.spots).flat().map((s) => [s.id, s]));
    const staff = Array.from({ length: count }, (_, i) => teamFor(i)).flat();
    const existing = new Map(this.employees.map((e) => [e.id, e]));
    this.employees = staff.map((person, i) => existing.get(person.id) ?? {
      ...person, activity: 'work', place: person.desk, x: 1.5 + (i % 3) * 0.6, z: this.office.depth - 0.3,
      yaw: Math.PI, spot: null, path: null, settled: 0, since: 0, moving: 0, stride: i, pose: null,
    });
    this.queue = this.queue.filter((id) => this.employees.some((e) => e.id === id));
    for (const e of this.employees) {
      e.path = null; // furniture may have moved, so look for the way again
      if (e.spot) this.arrive(e, this.spot(e.spot.id), e.settled);
      else [e.x, e.z] = this.router.nearestFreePoint([e.x, e.z]); // the walls may have moved too
    }
    this.changed();
  }

  arrive(e, spot, settled = 0) {
    Object.assign(e, { spot, settled, path: null });
    this.settleAt(e);
  }

  settleAt(e) {
    const from = e.spot.entry ?? e.spot.at;
    const k = e.settled * e.settled * (3 - 2 * e.settled);
    e.x = from[0] + (e.spot.at[0] - from[0]) * k;
    e.z = from[1] + (e.spot.at[1] - from[1]) * k;
  }

  setActivity(id, activity) {
    const e = this.employees.find((other) => other.id === id);
    if (!e || e.activity === activity) return;
    this.queue = this.queue.filter((other) => other !== id);
    e.activity = activity;
    if (activity === 'needs') this.queue.push(id);
    const taken = new Set(this.employees.filter((other) => other !== e).map((other) => other.place));
    e.place = PLACES[activity]?.find((place) => !taken.has(place)) ?? e.desk;
    e.since = 0;
    this.changed();
  }

  atTheDesk() { // the employee talking to the boss right now, if any
    const first = this.employees.find((e) => e.id === this.queue[0]);
    return first?.spot?.id === 'queue0' ? first : null;
  }

  answer() { if (this.queue.length) this.setActivity(this.queue[0], 'work'); }

  wantedSpot(e) {
    const position = this.queue.indexOf(e.id);
    if (position < 0) return this.spot(e.place);
    return this.spot(`queue${position}`) ?? this.spot(e.desk);
  }

  step(dt) {
    this.time += dt;
    for (const e of this.employees) this.stepEmployee(e, dt);
    if (this.running) this.runDay(dt);
  }

  stepEmployee(e, dt) {
    const wanted = this.wantedSpot(e);
    const before = [e.x, e.z];
    let face = null;
    if (e.spot && e.spot.id !== wanted.id) {
      e.settled = settles(e.spot) ? max(0, e.settled - dt * 1.8) : 0;
      this.settleAt(e);
      if (e.settled === 0) e.spot = null;
    } else if (e.spot) {
      e.settled = settles(e.spot) ? min(1, e.settled + dt * 1.8) : 1;
      this.settleAt(e);
      if (e.settled === 1) e.since += dt;
      face = e.spot.after !== undefined && e.since > 1.4 ? e.spot.after : e.spot.yaw;
    }
    if (!e.spot) {
      if (!e.path || e.goal !== wanted.id) {
        e.goal = wanted.id;
        e.path = this.router.findPath([e.x, e.z], wanted.entry ?? wanted.at) ?? [wanted.entry ?? wanted.at];
      }
      let left = SPEED * dt;
      while (left > 0 && e.path.length) {
        const [tx, tz] = e.path[0];
        const d = hypot(tx - e.x, tz - e.z);
        if (d <= left) { [e.x, e.z] = e.path.shift(); left -= d; } else {
          e.x += ((tx - e.x) / d) * left;
          e.z += ((tz - e.z) / d) * left;
          face = atan2(tx - e.x, tz - e.z);
          left = 0;
        }
      }
      if (!e.path.length) { e.since = 0; this.arrive(e, wanted); }
    }
    const travelled = e.spot && settles(e.spot) ? 0 : hypot(e.x - before[0], e.z - before[1]);
    e.stride += travelled * 11;
    e.moving += ((travelled > 0 ? 1 : 0) - e.moving) * (1 - Math.exp(-10 * dt));
    if (face !== null) {
      const turn = ((((face - e.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      e.yaw += sign(turn) * min(abs(turn), abs(turn) * (1 - Math.exp(-9 * dt)) + 0.2 * dt);
    }
    if (e.activity === 'coffee' && e.since > COFFEE_SECONDS) this.setActivity(e.id, 'work');
  }

  // A made-up working day, so there is always something to watch.
  runDay(dt) {
    if (this.atTheDesk()?.since > ANSWER_SECONDS) this.answer();
    this.nextEvent -= dt;
    if (this.nextEvent > 0) return;
    this.nextEvent = max(1.2, 7 / this.employees.length) * (0.7 + Math.random() * 0.6);
    const settled = this.employees.filter((e) => e.settled === 1 && e.since > 4 && e.activity !== 'needs' && e.activity !== 'coffee');
    const e = settled[Math.floor(Math.random() * settled.length)];
    if (!e) return;
    if (e.activity !== 'work') {
      if (e.since > 9) this.setActivity(e.id, 'work');
      return;
    }
    const options = ['needs', 'needs', 'needs', 'idle', 'idle', 'coffee', 'coffee', 'out', 'failed'];
    this.setActivity(e.id, options[Math.floor(Math.random() * options.length)]);
  }
}
