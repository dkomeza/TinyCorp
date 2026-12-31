// Arranges the areas into an office. The floor, walls and windows follow from what is in it, so
// growing the office means adding a project to the list or another area below.
import { place } from '../geometry.js';
import { ROOM } from '../specs.js';
import { bossOffice, freeSlot, kitchen, playSpace, project, restSpace } from './areas.js';

const RIGHT = Math.PI / 2;
const PER_ROW = 4; // projects side by side before a new row starts
const PROJECT_WIDTH = 2.7;
const ROW_DEPTH = 5;
const FIRST_SEAT = [1.2, 6.65];
const RUGS = ['rug', 'chair', 'blue', 'pot'];

const box = (c, size, at, more) => ({ c, box: size, at, ...more });

const WINDOW = { half: 0.65, low: 0.8, high: 1.6 };
const HEIGHT = 1.9;

function wall(length, windows, color) {
  const prims = [box('trim', [length, 0.1, 0.05], [0, 0.05, 0.07])];
  let x = -length / 2;
  const solid = (to) => { if (to > x) prims.push(box(color, [to - x, HEIGHT, 0.1], [(x + to) / 2, HEIGHT / 2, 0], { round: 0.004 })); };
  for (const w of windows) {
    solid(w - WINDOW.half);
    x = w + WINDOW.half;
    prims.push(
      box(color, [1.3, WINDOW.low, 0.1], [w, WINDOW.low / 2, 0], { round: 0.004 }),
      box(color, [1.3, HEIGHT - WINDOW.high, 0.1], [w, (HEIGHT + WINDOW.high) / 2, 0], { round: 0.004 }),
      box('trim', [1.4, 0.05, 0.15], [w, WINDOW.low, 0.07]), box('trim', [1.3, 0.05, 0.06], [w, WINDOW.high, 0.03]),
      ...[-0.625, 0, 0.625].map((dx) => box('trim', [0.05, 0.8, 0.05], [w + dx, 1.2, 0.02])),
    );
  }
  solid(length / 2);
  return prims;
}

function planks(width, depth) {
  const prims = [box('base', [width, 0.1, depth], [width / 2, -0.1, depth / 2])];
  const rows = Math.round(depth / 0.4);
  for (let row = 0; row < rows; row++) {
    let x = 0;
    for (let i = 0; x < width - 0.01; i++) {
      const length = Math.min(i ? 3.1 : 1 + ((row * 7) % 5) * 0.5, width - x);
      prims.push(box(['floorA', 'floorB', 'floorC'][(row * 2 + i) % 3], [length, 0.05, depth / rows], [x + length / 2, -0.025, ((row + 0.5) * depth) / rows], { round: 0.004 }));
      x += length;
    }
  }
  return prims;
}

export function makeOffice(projectCount) {
  const slots = projectCount + 1; // there is always room marked out for one more
  const columns = Math.min(slots, PER_ROW);
  const [boss, food, rest, play] = [bossOffice(), kitchen(), restSpace(), playSpace()];
  const width = Math.max(
    boss.size[0] + 0.7 + food.size[0] + 0.6 + rest.size[0],
    FIRST_SEAT[0] + (columns - 1) * PROJECT_WIDTH + 2.3 + play.size[0],
  );
  const depth = 5 + Math.ceil(slots / PER_ROW) * ROW_DEPTH;
  const restX = width - rest.size[0];
  const kitchenX = (boss.size[0] + restX - food.size[0]) / 2;

  const office = {
    width, depth, projectCount, solid: [], spots: {}, glass: [], lamps: [], screens: [], nightlights: [], lights: [], signs: [], tv: null,
    prims: planks(width, depth),
  };
  const backWindows = [];
  function add(area, x, z) {
    office.prims.push(...place(area.prims, [x, 0, z]));
    office.solid.push(...area.solid.map(([a, b, c, d]) => [a + x, b + x, c + z, d + z]));
    for (const [kind, list] of Object.entries(area.spots ?? {})) {
      const all = (office.spots[kind] ??= []);
      for (const s of list) all.push({ ...s, kind, id: `${kind}${all.length}`, at: [s.at[0] + x, s.at[1] + z], entry: s.entry && [s.entry[0] + x, s.entry[1] + z] });
    }
    office.glass.push(...(area.glass ?? []).map((g) => ({ ...g, at: [g.at[0] + x, g.at[1] + z] })));
    for (const key of ['lamps', 'screens', 'nightlights']) office[key].push(...(area[key] ?? []).map(([a, b, c]) => [a + x, b, c + z]));
    if (area.tv) office.tv = [area.tv[0] + x, area.tv[1], area.tv[2] + z];
    if (area.window) backWindows.push(area.window + x);
    if (area.light) office.lights.push([area.light[0] + x, area.light[1] + z]);
  }

  add(boss, 0, 0);
  add(food, kitchenX, 0);
  add(rest, restX, 0);
  add(play, width - play.size[0], 3.8);
  for (let i = 0; i < slots; i++) {
    const x = FIRST_SEAT[0] + (i % PER_ROW) * PROJECT_WIDTH;
    const z = FIRST_SEAT[1] + Math.floor(i / PER_ROW) * ROW_DEPTH;
    add(i < projectCount ? project({ rug: RUGS[i % RUGS.length] }) : freeSlot(), x, z);
    office.signs.push({ project: i, free: i === projectCount, at: [x + 0.22, z + 2.62] });
  }

  const leftWindows = Array.from({ length: Math.ceil(slots / PER_ROW) }, (_, row) => depth / 2 - (FIRST_SEAT[1] + row * ROW_DEPTH));
  office.prims.push(
    ...place(wall(width + 0.1, backWindows.map((x) => x - width / 2 + 0.05), 'wall'), [width / 2 - 0.05, 0, -0.05]),
    ...place(wall(depth, leftWindows, 'wallSide'), [-0.05, 0, depth / 2], RIGHT),
  );
  office.windows = { back: backWindows, left: leftWindows.map((x) => depth / 2 - x) };
  office.views = {
    all: { at: [width / 2, depth / 2], size: width + depth * 0.62 },
    projects: { at: [FIRST_SEAT[0] + ((columns - 1) * PROJECT_WIDTH) / 2, 6.6], size: 3 + columns * 2.3 },
    boss: { at: [3.0, 1.9], size: 6.5 },
    kitchen: { at: [kitchenX + 1.4, 1.4], size: 5.2 },
    play: { at: [width - 1.8, 6.6], size: 7 },
    rest: { at: [restX + 2.1, 1.3], size: 5.6 },
  };
  return office;
}

// Where people go for each activity, in order of preference.
export const PLACES = {
  idle: ['couch0', 'pool0', 'couch1', 'pool1', 'couch2', 'table0', 'table1'],
  coffee: ['coffee0', 'coffee1', 'table0', 'table1'],
  out: ['bed0', 'bed1', 'bed2'],
};
