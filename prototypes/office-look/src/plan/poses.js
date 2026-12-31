// What an employee's body does at each place in the office.
import { basePose, deskPose, easeInto, mugPose } from '../motion.js';

const { sin, max, PI } = Math;
const SEATED = new Set(['desk', 'couch', 'boss']);

function placePose(e, t, talking) {
  switch (e.spot.kind) {
    case 'desk':
      return deskPose(e.activity === 'idle' ? 'work' : e.activity, t);
    case 'boss':
      return talking
        ? { armL: 0.75, elbowL: 0.7, armLOut: -0.15, armR: 0.75, elbowR: 0.7, armROut: -0.15, nod: 0.05 + max(0, sin(t * 3.2)) * 0.14, smile: 0.9, lean: 0.05, look: 0 }
        : deskPose('work', t);
    case 'queue':
      return talking
        ? { armR: 0.75 + sin(t * 3.1) * 0.3, elbowR: 1.0 + sin(t * 4.3) * 0.25, armROut: 0.2, armL: 0.35, elbowL: 0.7, nod: sin(t * 2.6) * 0.06, browLift: 1, mouthOpen: 0.5 + sin(t * 11) * 0.5, smile: 0.5 }
        : { armL: 0.5, elbowL: 1.75, armLOut: -0.35, armR: 0.5, elbowR: 1.75, armROut: -0.35, look: sin(t * 0.8) * 0.45, tilt: sin(t * 0.6) * 0.06, smile: 0.1, legR: 0.08, kneeR: max(0, sin(t * 6)) * 0.12 };
    case 'couch':
      return { hip: 0.42, armL: 0.6, elbowL: 1.15, armLOut: -0.25, armR: 0.6 + sin(t * 9) * 0.03, elbowR: 1.15, armROut: -0.25, lean: -0.06 + sin(t * 1.1) * 0.07, tilt: sin(t * 1.4) * 0.14, smile: 1, mouthOpen: max(0, sin(t * 0.9)) * 0.9, browLift: 0.6 };
    case 'pool':
      return e.aiming
        ? { lean: 0.72, nod: -0.5, armL: 2.0, elbowL: 0.05, armLOut: -0.1, armR: 0.35 + sin(t * 3) * 0.12, elbowR: 1.35, legL: 0.25, legR: -0.35, hip: 0.38, eyes: 0.6, smile: 0.2, brow: -0.1 }
        : { armR: 0.55, elbowR: 1.0, armL: 0.1, look: sin(t * 0.9) * 0.3, smile: 0.9 };
    case 'coffee':
    case 'table':
      return e.hasMug ? mugPose(sin(t * 1.7) > 0.45) : { armR: 1.0, elbowR: 0.45 };
    case 'bed':
      return { hip: 0.4, eyes: 0.08, armL: 0.15, armR: 0.15, elbowL: 0.4, elbowR: 0.4, armLOut: 0.02, armROut: 0.02, legL: 0, legR: 0, kneeL: 0, kneeR: 0, lean: sin(t * 1.3) * 0.015, tilt: 0.12, smile: 0.4 };
    default:
      return {};
  }
}

export function updatePerson(e, t, dt, talking) {
  const settled = e.spot && e.settled > 0.5;
  const kind = e.spot?.kind;
  e.seated = SEATED.has(kind) ? e.settled : 0;
  e.aiming = settled && kind === 'pool' && sin(t * 0.7) > -0.3;
  e.hasMug = e.activity === 'coffee' || kind === 'table' ? (settled && e.since > 1.2 && (kind === 'coffee' || kind === 'table')) || (e.hasMug && !settled) : false;
  e.lying = kind === 'bed' ? e.settled : 0;
  const p = basePose(e, t);
  if (settled) Object.assign(p, placePose(e, t, talking));
  else if (e.hasMug) Object.assign(p, mugPose(false));
  else if (e.activity === 'failed') Object.assign(p, { nod: 0.3, smile: -0.8, brow: 0.4 });
  if (e.lying > 0 && !settled) Object.assign(p, { legL: PI / 6, legR: PI / 6 });
  easeInto(e, p, t, dt);
}
