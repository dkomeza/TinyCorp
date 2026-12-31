// The parts an office is made of. Each area is a self-contained block measured from its own
// back-left corner (projects: from the middle seat): what it looks like, what is solid, and where
// people can be. `entry` is where someone stands before sitting or lying down.
import { place } from '../geometry.js';
import { ROOM } from '../specs.js';

const RIGHT = Math.PI / 2; // facing +x, which keeps faces visible to the camera
const TO_CAMERA = 0.6;

const box = (c, size, at, more) => ({ c, box: size, at, ...more });
const cyl = (c, size, at, more) => ({ c, cyl: size, at, ...more });
const ball = (c, size, at, more) => ({ c, ball: size, at, ...more });

const rug = (color, w, d) => [box('rugEdge', [w, 0.02, d], [0, 0.01, 0]), box(color, [w - 0.16, 0.03, d - 0.16], [0, 0.013, 0])];

const deskSet = [
  ...ROOM.desk, ...ROOM.deskThings,
  ...place(ROOM.keyboard, [-0.18, 0.52, 0]), ...place(ROOM.monitor, [0.1, 0.52, -0.2], -0.32), ...place(ROOM.lamp, [0.16, 0.52, -0.54]),
];
const bossDesk = [
  box('trim', [0.75, 0.07, 1.7], [0, 0.49, 0]), box('woodDark', [0.6, 0.45, 0.4], [0, 0.23, -0.6]), box('woodDark', [0.6, 0.45, 0.4], [0, 0.23, 0.6]),
  box('woodDark', [0.05, 0.35, 0.9], [0.25, 0.27, 0]), ...place(ROOM.monitor, [0.12, 0.52, -0.5], -0.5), ...place(ROOM.keyboard, [-0.2, 0.52, -0.1]),
  box('paper', [0.2, 0.02, 0.26], [0, 0.535, 0.35]), ...place(ROOM.mug, [-0.15, 0.525, 0.62]),
];

const frame = (length) => [ // glass wall: the panes themselves are drawn separately
  box('trim', [length, 0.12, 0.08], [0, 0.06, 0]), box('trim', [length, 0.05, 0.08], [0, 1.52, 0]),
  ...[-0.5, 0.5].map((k) => box('trim', [0.07, 1.5, 0.08], [k * (length - 0.07), 0.77, 0])),
];
const fridge = [box('chair', [0.6, 1.35, 0.5], [0, 0.7, 0], { round: 0.04 }), box('dark', [0.58, 0.015, 0.02], [0, 0.95, 0.25]),
  box('metal', [0.03, 0.2, 0.03], [-0.22, 1.12, 0.27]), box('metal', [0.03, 0.3, 0.03], [-0.22, 0.7, 0.27]), box('yellow', [0.1, 0.1, 0.01], [0.1, 1.15, 0.255])];
const sink = [box('wood', [0.9, 0.6, 0.45], [0, 0.35, 0]), box('paper', [0.95, 0.05, 0.5], [0, 0.675, 0]), box('woodDark', [0.8, 0.1, 0.4], [0, 0.05, 0]),
  box('woodDark', [0.38, 0.45, 0.03], [-0.21, 0.35, 0.235]), box('woodDark', [0.38, 0.45, 0.03], [0.21, 0.35, 0.235]),
  box('metal', [0.4, 0.02, 0.28], [0.05, 0.7, 0.03]), box('metal', [0.03, 0.2, 0.03], [0.05, 0.78, -0.15]), box('metal', [0.03, 0.03, 0.14], [0.05, 0.88, -0.09]),
  ball('red', [0.06, 0.06, 0.06], [-0.32, 0.76, 0]), ball('yellow', [0.06, 0.06, 0.06], [-0.25, 0.76, 0.08])];
const roundTable = [cyl('wood', [0.42, 0.42, 0.05], [0, 0.6, 0], { sides: 12 }), cyl('woodDark', [0.05, 0.06, 0.58], [0, 0.3, 0]), cyl('woodDark', [0.2, 0.24, 0.04], [0, 0.02, 0]),
  cyl('mug', [0.05, 0.045, 0.1], [0.12, 0.67, 0.1]), cyl('pot', [0.07, 0.05, 0.1], [-0.08, 0.67, -0.05]), ball('plant', [0.09, 0.1, 0.09], [-0.08, 0.78, -0.05])];

const sofa = [box('blue', [0.75, 0.24, 1.95], [0, 0.2, 0], { round: 0.05 }), box('blue', [0.22, 0.42, 1.95], [-0.3, 0.45, 0], { round: 0.06 }),
  ...[-1, 1].map((k) => box('blue', [0.72, 0.36, 0.2], [0, 0.3, k * 0.98], { round: 0.06 })),
  ...[-0.55, 0, 0.55].map((z) => box('cushion', [0.5, 0.08, 0.52], [0.1, 0.32, z], { round: 0.03 })), box('yellow', [0.1, 0.24, 0.26], [-0.13, 0.5, 0.78], { rot: [0, 0, 0.3], round: 0.04 })];
const tv = [box('wood', [0.4, 0.3, 1.4], [0, 0.2, 0]), box('woodDark', [0.34, 0.06, 1.3], [0, 0.03, 0]), box('dark', [0.05, 0.66, 1.15], [0.03, 0.77, 0]), box('dark', [0.18, 0.08, 0.4], [0.03, 0.39, 0]),
  box('paper', [0.2, 0.06, 0.26], [-0.05, 0.38, 0.45]), box('dark', [0.08, 0.03, 0.12], [-0.1, 0.365, -0.42]), box('red', [0.08, 0.03, 0.12], [-0.08, 0.365, -0.58], { rot: [0, 0.4, 0] })];
const poolTable = [box('felt', [1.56, 0.04, 0.82], [0, 0.5, 0]), box('trim', [1.7, 0.1, 0.08], [0, 0.5, 0.44]), box('trim', [1.7, 0.1, 0.08], [0, 0.5, -0.44]),
  box('trim', [0.08, 0.1, 0.8], [0.81, 0.5, 0]), box('trim', [0.08, 0.1, 0.8], [-0.81, 0.5, 0]), box('woodDark', [1.5, 0.14, 0.76], [0, 0.42, 0]),
  ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => box('trim', [0.12, 0.38, 0.12], [x * 0.7, 0.19, z * 0.32])),
  ...[[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].map(([x, z]) => cyl('dark', [0.05, 0.05, 0.02], [x * 0.75, 0.52, z * 0.38])),
  ball('paper', [0.035, 0.035, 0.035], [-0.35, 0.555, 0]), ...[['red', 0.3, 0], ['yellow', 0.37, 0.04], ['blue', 0.37, -0.04], ['dark', 0.44, 0], ['pot', 0.44, 0.08], ['plant', 0.44, -0.08], ['red', 0.1, 0.24]].map(([c, x, z]) => ball(c, [0.035, 0.035, 0.035], [x, 0.555, z]))];

const bed = [box('woodDark', [0.86, 0.18, 1.7], [0, 0.15, 0]), box('woodDark', [0.86, 0.6, 0.08], [0, 0.3, -0.85]), box('paper', [0.78, 0.14, 1.6], [0, 0.29, 0.02], { round: 0.04 }),
  box('mug', [0.56, 0.1, 0.32], [0, 0.39, -0.62], { round: 0.045 })];
const divider = [box('wood', [0.3, 0.06, 2.3], [0, 0.75, 0]), box('wood', [0.3, 0.06, 2.3], [0, 0.4, 0]), box('wood', [0.3, 0.06, 2.3], [0, 0.05, 0]),
  ...[-1.12, 0, 1.12].map((z) => box('woodDark', [0.3, 0.75, 0.06], [0, 0.39, z])),
  ...['red', 'yellow', 'paper', 'blue'].map((c, i) => box(c, [0.18, 0.24, 0.06], [0, 0.55, 0.3 + i * 0.07])), box('pot', [0.2, 0.2, 0.26], [0, 0.18, -0.5]),
  ...[-0.75, 0.15, 0.85].flatMap((z) => [cyl('pot', [0.09, 0.07, 0.12], [0, 0.84, z]), ball('plantDark', [0.14, 0.17, 0.15], [0, 1.0, z]), ball('plant', [0.1, 0.1, 0.1], [0.05, 1.12, z + 0.05])])];
const nightstand = [box('wood', [0.22, 0.34, 0.26], [0, 0.17, 0]), cyl('dark', [0.02, 0.05, 0.1], [0, 0.39, 0])];
const boxes = [box('cardboard', [0.5, 0.36, 0.42], [0, 0.18, 0]), box('paper', [0.09, 0.365, 0.425], [0, 0.18, 0]), box('cardboard', [0.36, 0.28, 0.34], [0.06, 0.5, 0.02], { rot: [0, 0.35, 0] }), box('cardboard', [0.34, 0.26, 0.34], [0.5, 0.13, 0.14], { rot: [0, -0.3, 0] })];

// ---- Areas ----

const SEATS = [-1.35, 0, 1.35];
export const TEAM_SIZE = SEATS.length;

export function project({ rug: color }) {
  return {
    prims: [...place(rug(color, 2.1, 4.5), [0.22, 0, 0.1]), ...SEATS.flatMap((z) => [...place(deskSet, [0.53, 0, z]), ...place(ROOM.chair, [0, 0, z], RIGHT)])],
    solid: SEATS.flatMap((z) => [[0.23, 0.83, z - 0.65, z + 0.65], [-0.24, 0.2, z - 0.2, z + 0.2]]),
    spots: { desk: SEATS.map((z) => ({ at: [0, z], entry: [-0.1, z + 0.62], yaw: RIGHT })) },
    lamps: SEATS.map((z) => [0.69, 0.88, z - 0.54]),
    screens: SEATS.map((z) => [0.63, 0.83, z - 0.2]),
  };
}

// Marked-out floor where the next project goes.
export function freeSlot() {
  const lines = [[-1.05, 0, 0.05, 4.5], [1.05, 0, 0.05, 4.5], [0, -2.25, 2.15, 0.05], [0, 2.25, 2.15, 0.05]];
  return {
    prims: [...lines.map(([x, z, w, d]) => box('rugEdge', [w, 0.012, d], [x + 0.22, 0.004, z + 0.1])), ...place(boxes, [0.1, 0, -0.4])],
    solid: [[-0.2, 0.8, -0.65, -0.1]],
  };
}

export function bossOffice() {
  const glass = [
    { length: 3.6, at: [1.8, 3.3], turn: 0 },
    { length: 1.15, at: [3.6, 0.6], turn: RIGHT },
    { length: 1.1, at: [3.6, 2.75], turn: RIGHT },
  ];
  const door = 1.7;
  return {
    size: [3.6, 3.3],
    prims: [
      ...place(rug('plantDark', 2.6, 2.3), [1.7, 0, door]), ...place(bossDesk, [1.48, 0, door]), ...place(ROOM.chair, [0.9, 0, door], RIGHT), ...place(ROOM.shelf, [2.85, 0, 0.2]), ...place(ROOM.plant, [0.4, 0, 2.85]),
      ...place(ROOM.picture, [0.03, 1.25, door]), ...glass.flatMap((g) => place(frame(g.length), [g.at[0], 0, g.at[1]], g.turn)),
    ],
    solid: [[0, 3.6, 3.26, 3.34], [3.56, 3.64, 0, 1.18], [3.56, 3.64, 2.2, 3.3], [1.08, 1.86, 0.85, 2.55], [0.65, 1.1, 1.45, 1.95], [2.45, 3.3, 0, 0.35], [0.1, 0.7, 2.6, 3.1]],
    // First in line stands at your desk; the rest wait outside the door.
    spots: { boss: [{ at: [0.9, door], yaw: RIGHT }], queue: [2.4, 4.15, 4.8, 5.45, 6.1, 6.75].map((x) => ({ at: [x, door], yaw: -RIGHT })) },
    glass,
    window: 1.4,
    lamps: [],
    screens: [[1.57, 0.83, 1.2]],
    light: [2.0, 1.9],
  };
}

export function kitchen() {
  const tiles = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) tiles.push(box((i + j) % 2 ? 'paper' : 'tile', [0.4, 0.02, 0.43], [0.2 + i * 0.41, 0.005, 0.24 + j * 0.44], { round: 0.004 }));
  return {
    size: [2.85, 3.2],
    prims: [...tiles, ...place(fridge, [0.3, 0, 0.3]), ...place(ROOM.counter, [1.25, 0, 0.3]), ...place(sink, [2.35, 0, 0.3]), ...place(roundTable, [1.75, 0, 2.75])],
    solid: [[0, 2.85, 0, 0.58], [1.33, 2.17, 2.33, 3.17]],
    spots: {
      coffee: [1.3, 2.0].map((x) => ({ at: [x, 1.03], yaw: Math.PI, after: TO_CAMERA })),
      table: [{ at: [1.08, 2.75], yaw: RIGHT }, { at: [2.42, 2.75], yaw: -0.9 }],
    },
    window: 1.65,
    light: [1.4, 1.0],
  };
}

export function restSpace() {
  const beds = [1.05, 2.15, 3.25];
  const stands = [1.6, 2.7];
  return {
    size: [4, 2.5],
    prims: [...place(rug('night', 3.5, 2.6), [2.15, 0, 1.35]), ...beds.flatMap((x) => place(bed, [x, 0, 0.95])), ...place(divider, [0.15, 0, 1.2]), ...stands.flatMap((x) => place(nightstand, [x, 0, 0.3]))],
    solid: [[0, 0.3, 0, 2.37], ...beds.map((x) => [x - 0.43, x + 0.43, 0, 1.82])],
    spots: { bed: beds.map((x) => ({ at: [x, 1.65], entry: [x, 2.3], yaw: 0 })) },
    nightlights: stands.map((x) => [x, 0.5, 0.3]),
    window: 2.15,
    light: [2.15, 0.9],
  };
}

export function playSpace() {
  return {
    size: [3.7, 5.6],
    prims: [...place(rug('yellow', 3.4, 2.7), [1.8, 0, 4.2]), ...place(sofa, [0.45, 0, 4.2]), ...place(tv, [3.2, 0, 4.2]), ...place(poolTable, [1.9, 0, 1.2]), ...place(ROOM.plant, [3.25, 0, 2.5])],
    solid: [[0.07, 0.85, 3.15, 5.25], [2.95, 3.45, 3.5, 4.9], [1.03, 2.77, 0.7, 1.7], [3, 3.5, 2.25, 2.75]],
    spots: {
      couch: [4.2, 3.65, 4.75].map((z) => ({ at: [0.52, z], entry: [1.2, z], yaw: RIGHT })),
      pool: [{ at: [0.62, 1.2], yaw: RIGHT }, { at: [1.9, 0.34], yaw: 0 }],
    },
    tv: [3.2, 0.77, 4.2],
    light: [1.7, 3],
  };
}
