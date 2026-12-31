// Finds the shortest way across the free floor, going around furniture.
const CLEAR = 0.19; // how far people keep from solid things
const CELL = 0.1;

export function makeRouter({ width, depth, solid }) {
  const nx = Math.round(width / CELL);
  const nz = Math.round(depth / CELL);

  function blocked(x, z, clear = CLEAR) {
    if (x < clear || z < clear || x > width - clear || z > depth - clear) return true;
    return solid.some(([a, b, c, d]) => x > a - clear && x < b + clear && z > c - clear && z < d + clear);
  }

  const centre = (i) => [((i % nx) + 0.5) * CELL, (Math.floor(i / nx) + 0.5) * CELL];
  const free = Uint8Array.from({ length: nx * nz }, (_, i) => (blocked(...centre(i)) ? 0 : 1));

  function nearestFree([x, z]) {
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < free.length; i++) {
      if (!free[i]) continue;
      const [a, b] = centre(i);
      const d = (a - x) ** 2 + (b - z) ** 2;
      if (d < bestDistance) [best, bestDistance] = [i, d];
    }
    return best;
  }

  function clearLine([ax, az], [bx, bz]) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let i = 1; i < steps; i++) if (blocked(ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps)) return false;
    return true;
  }

  // Distances spread outwards from the goal, one ring of cells at a time (Dijkstra with buckets:
  // straight steps cost 5, diagonal steps 7).
  function distancesTo(goal) {
    const distance = new Int32Array(free.length).fill(1e9);
    const buckets = [[goal]];
    distance[goal] = 0;
    for (let d = 0; d < buckets.length; d++) {
      for (const here of buckets[d] ?? []) {
        if (distance[here] !== d) continue;
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
          if ((!dx && !dz) || !free[here + dx] || !free[here + dz * nx]) continue;
          const next = here + dx + dz * nx;
          const g = d + (dx && dz ? 7 : 5);
          if (!free[next] || g >= distance[next]) continue;
          distance[next] = g;
          (buckets[g] ??= []).push(next);
        }
      }
    }
    return distance;
  }
  const known = new Map();

  // Returns the corners to walk through, ending at `to`.
  function findPath(from, to) {
    if (clearLine(from, to)) return [to];
    const goal = nearestFree(to);
    if (!known.has(goal)) known.set(goal, distancesTo(goal));
    const distance = known.get(goal);
    const cells = [];
    for (let here = nearestFree(from); ;) {
      cells.push(centre(here));
      if (here === goal) break;
      let best = here;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const next = here + dx + dz * nx;
        if (free[next] && free[here + dx] && free[here + dz * nx] && distance[next] < distance[best]) best = next;
      }
      if (best === here) return null; // walled in
      here = best;
    }
    // Cut every corner that can be cut without touching anything.
    const path = [];
    let at = from;
    for (let i = -1; i < cells.length - 1;) {
      let j = cells.length - 1;
      while (j > i + 1 && !clearLine(at, cells[j])) j--;
      at = cells[j];
      path.push(at);
      i = j;
    }
    path.push(to);
    return path;
  }

  const nearestFreePoint = (point) => (blocked(...point) ? centre(nearestFree(point)) : point);

  return { blocked, findPath, nearestFreePoint };
}
