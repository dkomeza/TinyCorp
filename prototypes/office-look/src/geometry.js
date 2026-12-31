// Turns one shared list of simple shapes into geometry for each visual style.
//   { box: [w, h, d] }  { cyl: [topRadius, bottomRadius, height] }  { ball: [rx, ry, rz] }
// plus at: position, rot: rotation, c: palette colour, taper: how much a box narrows at the top.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function random(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function matrixOf({ at = [0, 0, 0], rot = [0, 0, 0], placed }) {
  const own = new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(1, 1, 1),
  );
  return placed ? matrixOf(placed).multiply(own) : own;
}

// Moves a group of shapes together, so a whole office can be merged into one object.
export function place(prims, at, rotY = 0) {
  const outer = { at, rot: [0, rotY, 0] };
  const nest = (inner) => (inner ? { ...inner, placed: nest(inner.placed) } : outer);
  return prims.map((prim) => ({ ...prim, placed: nest(prim.placed) }));
}

function roundedCylinder(top, bottom, height, segments) {
  const b = Math.min(top || bottom, bottom || top, height / 2) * 0.3;
  const points = [
    [0, -height / 2], [Math.max(bottom - b, 0), -height / 2], [bottom, -height / 2 + b],
    [top, height / 2 - b], [Math.max(top - b, 0), height / 2], [0, height / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}

function shape(prim, style) {
  const toon = style === 'toon';
  if (prim.box) {
    const [w, h, d] = prim.box;
    const limit = Math.min(w, h, d) / 2;
    const radius = Math.min(limit * 0.95, prim.round ?? (toon ? 0.045 : 0.014));
    const geo = new RoundedBoxGeometry(w, h, d, toon ? 3 : 1, radius);
    if (prim.taper) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 1 - prim.taper * (p.getY(i) / h + 0.5);
        p.setX(i, p.getX(i) * k);
        p.setZ(i, p.getZ(i) * k);
      }
    }
    return geo;
  }
  if (prim.cyl) {
    const [top, bottom, h] = prim.cyl;
    return toon ? roundedCylinder(top, bottom, h, 24) : new THREE.CylinderGeometry(top, bottom, h, prim.sides ?? 8);
  }
  const geo = toon ? new THREE.SphereGeometry(1, 24, 16) : new THREE.IcosahedronGeometry(1, 1);
  return geo.scale(...prim.ball);
}

function smoothOrFaceted(prims, palette, style) {
  const rand = random(7);
  const parts = prims.map((prim) => {
    let geo = shape(prim, style);
    geo.deleteAttribute('uv');
    geo.applyMatrix4(matrixOf(prim));
    if (geo.index) geo = geo.toNonIndexed();
    if (style === 'low') geo.computeVertexNormals();
    const base = new THREE.Color(palette[prim.c]);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 9) {
      const k = style === 'low' ? 0.96 + rand() * 0.08 : 1;
      for (let j = 0; j < 9; j += 3) colors.set([base.r * k, base.g * k, base.b * k], i + j);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.clearGroups();
    return geo;
  });
  return mergeGeometries(parts);
}

const FACES = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
];

function voxels(prims, palette, size) {
  const cells = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  const rand = random(11);
  const p = new THREE.Vector3();
  for (const prim of prims) {
    const m = matrixOf(prim);
    const inverse = m.clone().invert();
    const least = size * 0.51; // thin shapes still fill one voxel
    const half = (prim.box ? prim.box.map((n) => n / 2)
      : prim.cyl ? [Math.max(prim.cyl[0], prim.cyl[1]), prim.cyl[2] / 2, Math.max(prim.cyl[0], prim.cyl[1])]
        : prim.ball).map((n) => Math.max(n, least));
    const bounds = new THREE.Box3(new THREE.Vector3(...half).negate(), new THREE.Vector3(...half)).applyMatrix4(m);
    const lo = bounds.min.divideScalar(size).floor();
    const hi = bounds.max.divideScalar(size).ceil();
    for (let x = lo.x; x < hi.x; x++) for (let y = lo.y; y < hi.y; y++) for (let z = lo.z; z < hi.z; z++) {
      p.set(x + 0.5, y + 0.5, z + 0.5).multiplyScalar(size).applyMatrix4(inverse);
      const [a, b, c] = [p.x / half[0], p.y / half[1], p.z / half[2]];
      const e = 1.0001;
      let inside = Math.abs(a) <= e && Math.abs(b) <= e && Math.abs(c) <= e;
      if (prim.ball) inside &&= a * a + b * b + c * c <= 1.05;
      if (prim.cyl) {
        const r = THREE.MathUtils.lerp(prim.cyl[1], prim.cyl[0], (b + 1) / 2);
        inside &&= Math.hypot(p.x, p.z) <= Math.max(r, size * 0.75);
      }
      if (inside) cells.set(key(x, y, z), { x, y, z, color: new THREE.Color(palette[prim.c]).multiplyScalar(0.93 + rand() * 0.14) });
    }
  }
  const position = [], normal = [], color = [];
  for (const { x, y, z, color: c } of cells.values()) {
    for (const [n, u, v] of FACES) {
      if (cells.has(key(x + n[0], y + n[1], z + n[2]))) continue;
      const solid = (i, j) => cells.has(key(x + n[0] + u[0] * i + v[0] * j, y + n[1] + u[1] * i + v[1] * j, z + n[2] + u[2] * i + v[2] * j));
      const corner = (i, j) => {
        const [s1, s2] = [solid(i, 0), solid(0, j)];
        const shade = [1, 0.84, 0.7, 0.58][s1 && s2 ? 3 : s1 + s2 + solid(i, j)];
        const at = [0, 1, 2].map((k) => ([x, y, z][k] + 0.5 + (n[k] + u[k] * i + v[k] * j) / 2) * size);
        return { at, shade };
      };
      const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      const order = q[0].shade + q[2].shade < q[1].shade + q[3].shade ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
      for (const i of order) {
        position.push(...q[i].at);
        normal.push(...n);
        color.push(c.r * q[i].shade, c.g * q[i].shade, c.b * q[i].shade);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

const cache = new Map();

export function geometryFor(id, prims, palette, style, voxelSize = 0.05) {
  const key = `${style}:${id}`;
  if (!cache.has(key)) {
    cache.set(key, style === 'voxel' ? voxels(prims, palette, voxelSize) : smoothOrFaceted(prims, palette, style));
  }
  return cache.get(key);
}

export function kenneyGeometry(parts) {
  const geo = new THREE.BufferGeometry();
  const position = parts.flatMap((part) => part.positions);
  const color = parts.flatMap((part) => {
    const c = new THREE.Color().setRGB(...part.color, THREE.SRGBColorSpace);
    return Array.from({ length: part.positions.length / 3 }, () => [c.r, c.g, c.b]).flat();
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return geo;
}
