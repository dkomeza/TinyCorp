// Decides where the employee is and how the body and face should look at each moment.
import * as THREE from 'three';

export const CHAIR = new THREE.Vector3(-0.98, 0, 0);
const ROUTE = [[-0.98, 0], [-1.0, 0.75], [-0.75, 1.0], [0.2, 1.0], [0.7, 0.6], [1.15, -0.72]].map(([x, z]) => new THREE.Vector3(x, 0, z));
const curve = new THREE.CatmullRomCurve3(ROUTE, false, 'centripetal');
const LENGTH = curve.getLength();
const STANDING_UP = 0.45; // metres of the route spent getting out of the chair
const SPEED = 0.85;
const AT_DESK = Math.PI / 2;
const TO_CAMERA = 0.75;
const BREAK_SECONDS = 4;

const damp = THREE.MathUtils.damp;
const { sin, cos, abs, PI } = Math;

export function createActor() {
  return { s: 0, sip: 0, seated: 1, moving: 0, yaw: AT_DESK, chairYaw: AT_DESK, position: CHAIR.clone(), hasMug: false, stride: 0, pose: null };
}

export function dampAngle(from, to, lambda, dt) {
  const delta = ((((to - from) % (2 * PI)) + 3 * PI) % (2 * PI)) - PI;
  return from + delta * (1 - Math.exp(-lambda * dt));
}

export function stepActor(actor, activity, dt, onBreakDone) {
  const outbound = activity === 'coffee';
  const target = outbound ? LENGTH : 0;
  const before = actor.s;
  actor.s = THREE.MathUtils.clamp(actor.s + Math.sign(target - actor.s) * Math.min(SPEED * dt, abs(target - actor.s)), 0, LENGTH);
  const travelled = abs(actor.s - before);
  actor.stride += travelled * 11;
  actor.moving = damp(actor.moving, travelled > 0 ? 1 : 0, 10, dt);
  actor.seated = 1 - THREE.MathUtils.smoothstep(actor.s, 0, STANDING_UP);
  curve.getPointAt(actor.s / LENGTH, actor.position);

  if (actor.s === LENGTH) {
    actor.sip += dt;
    if (actor.sip > 1.2) actor.hasMug = true;
    if (actor.sip > BREAK_SECONDS) onBreakDone();
  } else if (!outbound) actor.sip = 0;
  if (actor.s === 0) actor.hasMug = false;

  let yaw = activity === 'needs' ? TO_CAMERA : AT_DESK;
  actor.chairYaw = dampAngle(actor.chairYaw, actor.s === 0 ? yaw : AT_DESK, 6, dt);
  if (actor.s > STANDING_UP * 0.5) {
    const t = curve.getTangentAt(actor.s / LENGTH);
    yaw = Math.atan2(t.x, t.z) + (outbound ? 0 : PI);
    if (actor.s === LENGTH) yaw = actor.sip > 1.4 ? TO_CAMERA : PI;
  }
  actor.yaw = dampAngle(actor.yaw, yaw, 8, dt);
}

export const REST = {
  hip: 0.4, lean: 0, twist: 0, nod: 0, look: 0, tilt: 0,
  armL: 0.05, armLOut: 0.1, elbowL: 0.15, armR: 0.05, armROut: 0.1, elbowR: 0.15,
  legL: 0, kneeL: 0, legR: 0, kneeR: 0,
  eyes: 1, brow: 0, browLift: 0, smile: 0.5, mouthOpen: 0,
};

// What someone sitting at a desk does with their body and face.
export function deskPose(activity, t) {
  const p = {};
  if (activity === 'work' || activity === 'coffee') {
    const thinking = sin(t * 0.55) > 0.82;
    const tap = thinking ? 0 : 1;
    Object.assign(p, {
      armL: 0.72, armLOut: -0.12, elbowL: 0.75 + sin(t * 17) * 0.13 * tap, armR: 0.72, armROut: -0.12, elbowR: 0.75 + cos(t * 14.3) * 0.13 * tap,
      lean: 0.06 + sin(t * 1.6) * 0.015, nod: 0.06 + sin(t * 3.4) * 0.035, look: -0.15 + sin(t * 0.7) * 0.12, smile: 0.45, brow: -0.12,
    });
    if (thinking) Object.assign(p, { armR: 1.35, elbowR: 2.1, tilt: 0.16, nod: -0.1, look: 0.35, browLift: 1, smile: 0.1, brow: 0 });
  }
  if (activity === 'needs') Object.assign(p, {
    armR: 2.75, armROut: 0.3 + sin(t * 7) * 0.2, elbowR: 0.35, armL: 0.45, elbowL: 0.7,
    nod: -0.1, tilt: 0.14 * sin(t * 1.7), browLift: 1.3, smile: 0.7, mouthOpen: 0.7, lean: -0.02,
  });
  if (activity === 'failed') Object.assign(p, {
    armL: 1.55, elbowL: 2.05, armLOut: 0.05, armR: 1.55, elbowR: 2.05, armROut: 0.05,
    lean: 0.2, nod: 0.24 + sin(t * 1.3) * 0.03, look: sin(t * 2.6) * 0.13, brow: 0.5, browLift: 0.7, smile: -1, eyes: 0.8,
  });
  if (activity === 'out') Object.assign(p, {
    hip: 0.36, lean: 0.62 + sin(t * 1.3) * 0.02, nod: 0.3, tilt: 0.25, look: -0.8, armL: 1.75, elbowL: 0.3, armLOut: 0.05, armR: 1.75, elbowR: 0.3, armROut: 0.05,
    eyes: 0.08, brow: 0, smile: 0.35, kneeL: 1.4,
  });
  return p;
}

// Standing, walking or sitting, before any activity is added.
// Angles: positive arm and leg values swing forward.
export function basePose(actor, t) {
  const p = { ...REST };
  const seated = actor.seated;
  const walk = actor.moving * (1 - seated);
  const step = sin(actor.stride);
  Object.assign(p, {
    hip: THREE.MathUtils.lerp(0.4 + abs(cos(actor.stride)) * 0.025 * walk, 0.36, seated),
    legL: 0.65 * step * walk, legR: -0.65 * step * walk,
    kneeL: Math.max(0, -cos(actor.stride)) * 0.8 * walk, kneeR: Math.max(0, cos(actor.stride)) * 0.8 * walk,
    armL: -0.55 * step * walk, armR: 0.55 * step * walk, elbowL: 0.15 + 0.35 * walk, elbowR: 0.15 + 0.35 * walk,
    lean: 0.05 * walk + sin(t * 1.8) * 0.012, tilt: 0.05 * step * walk,
  });
  if (seated > 0.5) {
    p.legL = p.legR = PI / 2 - 0.08;
    p.kneeL = 1.35 + sin(t * 2.1) * 0.12;
    p.kneeR = 1.45;
  }
  return p;
}

export function mugPose(sipping) {
  return { armR: sipping ? 1.1 : 0.55, elbowR: sipping ? 1.75 : 1.2, armROut: 0.05, nod: sipping ? -0.12 : 0, eyes: sipping ? 0.12 : 1, smile: 1 };
}

function poseFor(actor, activity, t) {
  const p = basePose(actor, t);
  if (actor.hasMug) Object.assign(p, mugPose(actor.s === LENGTH && sin(t * 2.2) > 0.2));
  else if (actor.s === LENGTH) Object.assign(p, { armR: 1.0, elbowR: 0.45 });

  if (actor.s === 0) Object.assign(p, deskPose(activity, t));
  return p;
}

export function updatePose(actor, activity, t, dt) {
  easeInto(actor, poseFor(actor, activity, t), t, dt);
}

// Moves the body smoothly towards the next pose, with a blink now and then.
export function easeInto(actor, next, t, dt) {
  if (next.eyes > 0.5 && t % 3.7 < 0.13) next.eyes = 0.08;
  if (!actor.pose) actor.pose = next;
  for (const k in next) actor.pose[k] = damp(actor.pose[k], next[k], k.startsWith('elbow') || k === 'eyes' ? 26 : 11, dt);
}
