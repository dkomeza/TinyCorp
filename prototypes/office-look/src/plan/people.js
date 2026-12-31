// Who works here and what makes them recognisable.
import { CHARACTERS, PALETTES } from '../specs.js';

const box = (c, size, at, more) => ({ c, box: size, at, ...more });
const [skin, ...defaultHead] = CHARACTERS.low.head;
const defaultHair = defaultHead.filter((p) => p.c === 'hair');
const blush = defaultHead.filter((p) => p.c === 'blush');
const headphones = defaultHead.filter((p) => p.c === 'dark');

const cap = box('hair', [0.37, 0.14, 0.34], [0, 0.32, -0.015], { round: 0.06 });
const back = (h) => box('hair', [0.37, h, 0.12], [0, 0.36 - h / 2, -0.12], { round: 0.05 });
const HAIR = {
  short: defaultHair,
  bob: [cap, back(0.32), ...[-1, 1].map((k) => box('hair', [0.06, 0.28, 0.24], [k * 0.175, 0.2, -0.03], { round: 0.025 })), box('hair', [0.3, 0.08, 0.06], [0.02, 0.3, 0.145], { round: 0.025 })],
  bun: [cap, back(0.2), box('hair', [0.16, 0.15, 0.16], [0, 0.44, -0.08], { round: 0.06 }), box('hair', [0.22, 0.06, 0.06], [-0.05, 0.31, 0.14], { rot: [0, 0, 0.15], round: 0.02 })],
  curly: [cap, back(0.26), ...[[-0.13, 0.38, 0.06], [0, 0.42, 0.04], [0.13, 0.38, 0.06], [-0.16, 0.3, -0.06], [0.16, 0.3, -0.06], [0, 0.4, -0.12], [-0.08, 0.34, 0.13], [0.08, 0.34, 0.13]].map((at) => ({ c: 'hair', ball: [0.08, 0.075, 0.08], at }))],
  long: [cap, back(0.5), box('hair', [0.16, 0.08, 0.06], [-0.09, 0.3, 0.145], { rot: [0, 0, 0.25], round: 0.025 }), box('hair', [0.16, 0.08, 0.06], [0.09, 0.3, 0.145], { rot: [0, 0, -0.25], round: 0.025 })],
};
const glasses = [-0.075, 0.075].flatMap((x) => [
  box('dark', [0.1, 0.012, 0.012], [x, 0.215, 0.166]), box('dark', [0.1, 0.012, 0.012], [x, 0.125, 0.166]),
  box('dark', [0.012, 0.09, 0.012], [x - 0.048, 0.17, 0.166]), box('dark', [0.012, 0.09, 0.012], [x + 0.048, 0.17, 0.166]),
]).concat(box('dark', [0.05, 0.012, 0.012], [0, 0.18, 0.168]));

function look(id, { hair, extra = [], top, trousers = '#465a7c', hairColor, skinColor = '#f2bd94', blushColor = '#e99a78', torso = [] }) {
  const shade = `#${top.slice(1).match(/../g).map((h) => Math.round(parseInt(h, 16) * 0.86).toString(16).padStart(2, '0')).join('')}`;
  return {
    id,
    spec: { ...CHARACTERS.low, head: [skin, ...blush, ...HAIR[hair], ...extra], torso: [...CHARACTERS.low.torso, ...torso] },
    palette: { ...PALETTES.low, hoodie: top, hoodieDark: shade, jeans: trousers, hair: hairColor, skin: skinColor, blush: blushColor },
  };
}

const TONES = [['#f2bd94', '#e99a78'], ['#8d5a3b', '#a8623f'], ['#d79f70', '#cf8258'], ['#f6cba8', '#eea386'], ['#6b4330', '#875038']];
const LOOKS = [
  { hair: 'bob', extra: glasses, top: '#4f8f8b', hairColor: '#2f2a33' },
  { hair: 'short', extra: headphones, top: '#e08a3c', hairColor: '#5b3828' },
  { hair: 'curly', extra: headphones, top: '#7d6bb0', hairColor: '#2c2020' },
  { hair: 'bun', top: '#c95f56', hairColor: '#a4552f' },
  { hair: 'short', extra: glasses, top: '#6d9a55', hairColor: '#d9ad5b' },
  { hair: 'long', extra: headphones, top: '#d9a23c', hairColor: '#3a2620' },
  { hair: 'curly', extra: glasses, top: '#4f7fae', hairColor: '#8a4b2b' },
  { hair: 'bob', extra: headphones, top: '#b0607f', hairColor: '#d8b06a' },
];
const PEOPLE = 24;
const looks = Array.from({ length: PEOPLE }, (_, i) => {
  const base = LOOKS[i % LOOKS.length];
  const [skinColor, blushColor] = TONES[(i * 2 + Math.floor(i / LOOKS.length)) % TONES.length];
  return look(`person${i}`, { ...base, skinColor, blushColor });
});

export const BOSS_LOOK = look('boss', {
  hair: 'short', top: '#34435c', trousers: '#2c3444', hairColor: '#4a3326',
  torso: [box('paper', [0.1, 0.24, 0.02], [0, 0.2, 0.103]), box('red', [0.035, 0.2, 0.02], [0, 0.18, 0.112])],
});

export const projectName = (i) => (i === 0 ? 'TinyCorp' : `Project ${i + 1}`);

// The first project has the two employees from TIN-2; later ones show a full row.
export function teamFor(project) {
  const roles = project === 0 ? ['PM', 'Developer'] : ['PM', 'Developer 1', 'Developer 2'];
  return roles.map((role, seat) => ({ id: `p${project}s${seat}`, role, project, desk: `desk${project * 3 + seat}`, look: looks[(project * 3 + seat) % PEOPLE] }));
}
