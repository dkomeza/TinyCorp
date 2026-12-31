// What is in the room and what the employee looks like. Shared by every style; only palettes
// and a few character shapes differ, so the comparison stays about style.

export const PALETTES = {
  low: {
    wall: '#ecd9bd', wallSide: '#dfc7a5', trim: '#8a5a3a', floorA: '#b9804f', floorB: '#ad7547', floorC: '#c48b59', base: '#7a4d31',
    rug: '#b9503f', rugEdge: '#ecc58c', wood: '#cf965f', woodDark: '#8f5d3b', metal: '#6d6a70', dark: '#38363f', paper: '#fbf1df',
    chair: '#3f7274', plant: '#5f8f4c', plantDark: '#4a7a42', pot: '#cf7350', red: '#c5533f', blue: '#4d7c94', yellow: '#e6b04a',
    hoodie: '#e08a3c', hoodieDark: '#c67330', jeans: '#465a7c', skin: '#f2bd94', blush: '#e99a78', hair: '#5b3828', shoe: '#f5eadb', mug: '#f7ead6',
  },
  voxel: {
    wall: '#d8cdb4', wallSide: '#c9bb9d', trim: '#7c5336', floorA: '#a9713f', floorB: '#9c6638', floorC: '#b57c49', base: '#6b442b',
    rug: '#3f7f86', rugEdge: '#e8d3a0', wood: '#c4894f', woodDark: '#865433', metal: '#77757c', dark: '#34333c', paper: '#f8eedb',
    chair: '#b4483c', plant: '#5fa048', plantDark: '#48863a', pot: '#c96c46', red: '#c74a3a', blue: '#47809f', yellow: '#e8b440',
    hoodie: '#e68a34', hoodieDark: '#c8722a', jeans: '#41588a', skin: '#f0b98c', blush: '#e2936f', hair: '#54331f', shoe: '#f3e9da', mug: '#f7ead6',
  },
  toon: {
    wall: '#bfe5dc', wallSide: '#a5d6cf', trim: '#ffffff', floorA: '#f7cf98', floorB: '#f3c586', floorC: '#fad8a8', base: '#d99a5e',
    rug: '#ff8f7e', rugEdge: '#ffe3b0', wood: '#ffbd6e', woodDark: '#e2935a', metal: '#9aa3b8', dark: '#4b4763', paper: '#ffffff',
    chair: '#6f86f7', plant: '#5fcf80', plantDark: '#3fb573', pot: '#ff9d6c', red: '#ff6b61', blue: '#58b5e8', yellow: '#ffd24f',
    hoodie: '#ff9f3f', hoodieDark: '#f0852a', jeans: '#5a73c4', skin: '#ffd0ab', blush: '#ffab93', hair: '#7a4632', shoe: '#ffffff', mug: '#ffffff',
  },
};

const box = (c, size, at, more) => ({ c, box: size, at, ...more });
const cyl = (c, size, at, more) => ({ c, cyl: size, at, ...more });
const ball = (c, size, at, more) => ({ c, ball: size, at, ...more });

const planks = Array.from({ length: 8 }, (_, i) =>
  box(['floorA', 'floorB', 'floorC'][(i * 2) % 3], [4, 0.05, 0.4], [0, -0.025, -1.4 + i * 0.4], { round: 0.004 }));

export const ROOM = {
  floor: [box('base', [4, 0.1, 3.2], [0, -0.1, 0]), ...planks],
  // The window is a gap between four wall pieces.
  walls: [
    box('wall', [1.0, 1.9, 0.1], [-1.5, 0.95, -1.65], { round: 0.004 }),
    box('wall', [1.7, 1.9, 0.1], [1.15, 0.95, -1.65], { round: 0.004 }),
    box('wall', [1.3, 0.75, 0.1], [-0.35, 0.375, -1.65], { round: 0.004 }),
    box('wall', [1.3, 0.25, 0.1], [-0.35, 1.775, -1.65], { round: 0.004 }),
    box('wallSide', [0.1, 1.9, 3.3], [-2.05, 0.95, -0.05], { round: 0.004 }),
    box('trim', [4, 0.1, 0.05], [0, 0.05, -1.575]),
    box('trim', [0.05, 0.1, 3.2], [-1.975, 0.05, 0]),
    box('trim', [1.4, 0.05, 0.15], [-0.35, 0.775, -1.575]),
    box('trim', [1.3, 0.05, 0.05], [-0.35, 1.625, -1.6]),
    box('trim', [0.05, 0.85, 0.05], [-0.975, 1.2, -1.6]),
    box('trim', [0.05, 0.85, 0.05], [0.275, 1.2, -1.6]),
    box('trim', [0.05, 0.85, 0.05], [-0.35, 1.2, -1.625]),
  ],
  rug: [
    cyl('rugEdge', [1.0, 1.0, 0.02], [0, 0.01, 0], { sides: 20 }),
    cyl('rug', [0.88, 0.88, 0.03], [0, 0.017, 0], { sides: 20 }),
  ],
  shelf: [
    box('woodDark', [0.05, 1.2, 0.3], [-0.375, 0.6, 0]), box('woodDark', [0.05, 1.2, 0.3], [0.375, 0.6, 0]),
    ...[0.075, 0.425, 0.775, 1.175].map((y) => box('wood', [0.7, 0.05, 0.3], [0, y, 0])),
    ...['red', 'blue', 'yellow', 'paper', 'plantDark'].map((c, i) => box(c, [0.06, 0.22 + (i % 3) * 0.025, 0.2], [-0.28 + i * 0.07, 0.56 + (i % 3) * 0.0125, 0])),
    ...['blue', 'paper', 'red'].map((c, i) => box(c, [0.07, 0.24 - i * 0.02, 0.2], [0.09 + i * 0.09, 0.92 - i * 0.01, 0])),
    box('yellow', [0.25, 0.2, 0.2], [-0.15, 0.2, 0]), ball('pot', [0.09, 0.09, 0.09], [-0.2, 0.89, 0.02]),
  ],
  counter: [
    box('wood', [1.1, 0.6, 0.45], [0, 0.35, 0]), box('paper', [1.2, 0.05, 0.5], [0, 0.675, 0]),
    box('woodDark', [1.0, 0.1, 0.4], [0, 0.05, 0]),
    box('woodDark', [0.45, 0.45, 0.03], [-0.26, 0.35, 0.235]), box('woodDark', [0.45, 0.45, 0.03], [0.26, 0.35, 0.235]),
    // Coffee machine and cups
    box('red', [0.3, 0.4, 0.15], [0.15, 0.9, -0.12]), box('red', [0.3, 0.12, 0.3], [0.15, 1.05, -0.02]),
    box('dark', [0.3, 0.04, 0.3], [0.15, 0.72, -0.02]), cyl('metal', [0.03, 0.03, 0.08], [0.15, 0.96, 0.05]),
    cyl('mug', [0.05, 0.045, 0.1], [-0.2, 0.75, 0.05]), cyl('blue', [0.05, 0.045, 0.1], [-0.34, 0.75, -0.04]),
  ],
  plant: [
    cyl('pot', [0.19, 0.14, 0.3], [0, 0.15, 0]), cyl('woodDark', [0.03, 0.04, 0.4], [0, 0.45, 0]),
    ball('plant', [0.24, 0.26, 0.24], [0, 0.82, 0]), ball('plantDark', [0.18, 0.18, 0.18], [0.16, 0.62, 0.08]),
    ball('plantDark', [0.17, 0.17, 0.17], [-0.16, 0.66, -0.05]), ball('plant', [0.15, 0.15, 0.15], [0.05, 0.62, 0.17]),
  ],
  desk: [
    box('wood', [0.6, 0.05, 1.3], [0, 0.495, 0]),
    ...[[-0.25, -0.6], [0.25, -0.6], [-0.25, 0.6], [0.25, 0.6]].map(([x, z]) => box('woodDark', [0.06, 0.48, 0.06], [x, 0.24, z])),
    box('woodDark', [0.5, 0.18, 0.4], [0.02, 0.38, -0.4]), box('yellow', [0.03, 0.03, 0.1], [-0.245, 0.38, -0.4]),
  ],
  deskThings: [
    box('paper', [0.18, 0.02, 0.25], [-0.12, 0.53, -0.42], { rot: [0, 0.25, 0] }),
    box('blue', [0.2, 0.04, 0.26], [0.15, 0.54, 0.5]), box('red', [0.18, 0.04, 0.24], [0.15, 0.58, 0.5], { rot: [0, 0.2, 0] }),
  ],
  keyboard: [box('dark', [0.15, 0.03, 0.42], [0, 0.015, 0]), box('paper', [0.11, 0.02, 0.36], [0, 0.03, 0])],
  monitor: [
    box('dark', [0.05, 0.36, 0.6], [0, 0.31, 0]), box('dark', [0.05, 0.15, 0.08], [0.03, 0.09, 0]), box('dark', [0.18, 0.03, 0.25], [0.02, 0.015, 0]),
  ],
  lamp: [
    cyl('dark', [0.07, 0.08, 0.03], [0, 0.015, 0]), cyl('dark', [0.015, 0.015, 0.3], [0, 0.17, 0]),
  ],
  chair: [
    box('chair', [0.42, 0.07, 0.4], [0, 0.265, 0]), box('chair', [0.38, 0.4, 0.07], [0, 0.55, -0.2]),
    box('dark', [0.05, 0.15, 0.05], [0, 0.32, -0.22]), cyl('metal', [0.03, 0.03, 0.2], [0, 0.13, 0]),
    box('dark', [0.44, 0.04, 0.06], [0, 0.03, 0]), box('dark', [0.06, 0.04, 0.44], [0, 0.03, 0]),
  ],
  picture: [box('trim', [0.04, 0.5, 0.65], [0, 0, 0]), box('paper', [0.05, 0.4, 0.55], [0.005, 0, 0]),
    box('yellow', [0.06, 0.12, 0.12], [0.005, 0.08, -0.12]), box('plantDark', [0.06, 0.12, 0.5], [0.005, -0.12, 0])],
  mug: [cyl('mug', [0.045, 0.04, 0.1], [0, 0.05, 0]), box('mug', [0.02, 0.05, 0.05], [0, 0.05, 0.055], { round: 0.008 })],
};

// Limb lengths are shared by the poses in motion.js.
export const BODY = { thigh: 0.2, shin: 0.2, upperArm: 0.18, foreArm: 0.17, shoulderY: 0.27, shoulderX: 0.17, neckY: 0.33 };

const limbs = {
  upperArm: [box('hoodie', [0.1, 0.22, 0.11], [0, -0.08, 0], { round: 0.035 })],
  foreArm: [box('hoodieDark', [0.095, 0.15, 0.1], [0, -0.06, 0], { round: 0.03 }), ball('skin', [0.05, 0.05, 0.05], [0, -0.165, 0])],
  thigh: [box('jeans', [0.12, 0.23, 0.13], [0, -0.09, 0], { round: 0.035 })],
  shin: [box('jeans', [0.11, 0.17, 0.12], [0, -0.07, 0], { round: 0.03 }), box('shoe', [0.12, 0.07, 0.19], [0, -0.165, 0.03], { round: 0.03 })],
};

const headphones = (r, y) => [
  box('dark', [0.05, 0.12, 0.12], [-r, y, 0], { round: 0.02 }), box('dark', [0.05, 0.12, 0.12], [r, y, 0], { round: 0.02 }),
];

export const CHARACTERS = {
  low: {
    ...limbs,
    torso: [
      box('hoodie', [0.3, 0.34, 0.22], [0, 0.15, 0], { round: 0.05, taper: 0.16 }),
      box('hoodieDark', [0.18, 0.1, 0.03], [0, 0.07, 0.108]), box('hoodieDark', [0.24, 0.07, 0.2], [0, 0.31, -0.02], { round: 0.03 }),
    ],
    head: [
      box('skin', [0.34, 0.33, 0.31], [0, 0.18, 0], { round: 0.09 }),
      box('hair', [0.37, 0.14, 0.34], [0, 0.32, -0.015], { round: 0.06 }), box('hair', [0.36, 0.24, 0.12], [0, 0.22, -0.12], { round: 0.05 }),
      box('hair', [0.2, 0.09, 0.07], [-0.07, 0.29, 0.145], { rot: [0, 0, 0.2], round: 0.03 }), box('hair', [0.13, 0.08, 0.06], [0.1, 0.3, 0.145], { rot: [0, 0, -0.3], round: 0.025 }),
      box('hair', [0.12, 0.09, 0.12], [0.04, 0.4, -0.02], { rot: [0.2, 0.4, 0.3], round: 0.03 }),
      box('blush', [0.05, 0.03, 0.01], [-0.115, 0.115, 0.153]), box('blush', [0.05, 0.03, 0.01], [0.115, 0.115, 0.153]),
      ...headphones(0.19, 0.19), box('dark', [0.4, 0.04, 0.05], [0, 0.4, -0.02], { round: 0.015 }),
      box('dark', [0.03, 0.18, 0.05], [-0.195, 0.31, -0.01]), box('dark', [0.03, 0.18, 0.05], [0.195, 0.31, -0.01]),
    ],
    face: { z: 0.158, y: 0.17 },
  },
  toon: {
    ...limbs,
    torso: [
      box('hoodie', [0.3, 0.34, 0.24], [0, 0.15, 0], { round: 0.11, taper: 0.18 }),
      box('hoodieDark', [0.18, 0.1, 0.05], [0, 0.07, 0.105], { round: 0.022 }), ball('hoodieDark', [0.14, 0.05, 0.12], [0, 0.32, -0.02]),
    ],
    head: [
      ball('skin', [0.205, 0.19, 0.19], [0, 0.2, 0]),
      ball('hair', [0.222, 0.175, 0.2], [0, 0.265, -0.045]), ball('hair', [0.1, 0.06, 0.06], [-0.07, 0.335, 0.125], { rot: [0, 0, 0.35] }),
      ball('hair', [0.08, 0.05, 0.05], [0.08, 0.335, 0.125], { rot: [0, 0, -0.4] }), ball('hair', [0.045, 0.07, 0.045], [0.03, 0.45, -0.04], { rot: [0, 0, -0.5] }),
      ball('blush', [0.03, 0.018, 0.01], [-0.12, 0.145, 0.152], { rot: [0, -0.65, 0] }), ball('blush', [0.03, 0.018, 0.01], [0.12, 0.145, 0.152], { rot: [0, 0.65, 0] }),
      ...headphones(0.22, 0.2),
    ],
    face: { z: 0.186, y: 0.19 },
  },
  voxel: {
    upperArm: [box('hoodie', [0.1, 0.2, 0.1], [0, -0.1, 0])],
    foreArm: [box('hoodieDark', [0.1, 0.1, 0.1], [0, -0.05, 0]), box('skin', [0.1, 0.1, 0.1], [0, -0.15, 0])],
    thigh: [box('jeans', [0.1, 0.2, 0.1], [0, -0.1, 0])],
    shin: [box('jeans', [0.1, 0.15, 0.1], [0, -0.075, 0]), box('shoe', [0.1, 0.05, 0.2], [0, -0.175, 0.05])],
    torso: [box('hoodie', [0.3, 0.35, 0.2], [0, 0.175, 0]), box('hoodieDark', [0.2, 0.1, 0.05], [0, 0.1, 0.125])],
    head: [
      box('skin', [0.4, 0.35, 0.3], [0, 0.175, 0]), box('hair', [0.4, 0.1, 0.35], [0, 0.35, -0.025]), box('hair', [0.4, 0.25, 0.05], [0, 0.225, -0.175]),
      box('hair', [0.2, 0.05, 0.05], [-0.1, 0.325, 0.175]), box('hair', [0.1, 0.05, 0.05], [0.15, 0.325, 0.175]), box('hair', [0.2, 0.05, 0.2], [0, 0.425, -0.05]),
      box('blush', [0.05, 0.05, 0.05], [-0.175, 0.075, 0.125]), box('blush', [0.05, 0.05, 0.05], [0.175, 0.075, 0.125]),
      box('dark', [0.05, 0.15, 0.1], [-0.225, 0.175, 0]), box('dark', [0.05, 0.15, 0.1], [0.225, 0.175, 0]),
    ],
    face: { z: 0.153, y: 0.175 },
  },
};
