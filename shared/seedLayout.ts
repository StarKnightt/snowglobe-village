// A believable starting village, the same every time. Used by the offline demo (?demo=1) and by the seed
// script, so the globe never opens empty. Seeded pieces are labelled as such in the README.
import { GRID_RADIUS, isInTown, isReserved, type PieceKind } from './village';

export interface SeedPiece {
  x: number;
  z: number;
  kind: PieceKind;
  rot: number;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Faces a piece toward the village tree, in quarter turns (rot 0 faces +z). */
function faceCentre(x: number, z: number) {
  const a = Math.atan2(-x, -z);
  return ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4;
}

export function seedLayout(count = 150, seed = 7): SeedPiece[] {
  const r = rng(seed);
  const out: SeedPiece[] = [];
  const taken = new Set<string>();
  // Four lanes out of the square stay open, so the town has streets.
  const lane = (x: number, z: number) => (x === 0 || z === 0) && Math.max(Math.abs(x), Math.abs(z)) >= 2;
  const put = (x: number, z: number, kind: PieceKind, rot = faceCentre(x, z)) => {
    const k = `${x},${z}`;
    if (taken.has(k) || !isInTown(x, z) || isReserved(x, z) || lane(x, z) || out.length >= count) return false;
    taken.add(k);
    out.push({ x, z, kind, rot });
    return true;
  };

  // Landmarks on the square around the tree.
  put(0, -3, 'chapel', 0);
  put(3, 2, 'clocktower');
  put(-3, 2, 'bakery');
  // Lamps around the square.
  for (const [x, z] of [[2, -2], [-2, -2], [2, 2], [-2, 2]]) put(x, z, 'lamp');

  // Two rings of houses facing the square, with gaps for lanes.
  for (const ring of [4.2, 6.6]) {
    const n = Math.round(ring * 2.4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.37;
      if (Math.abs(Math.sin(a * 2)) < 0.12) continue; // lanes out of the square
      const x = Math.round(Math.cos(a) * ring);
      const z = Math.round(Math.sin(a) * ring);
      put(x, z, r() < 0.12 ? 'bakery' : 'cottage');
    }
  }

  // Lamps along the four lanes.
  for (let d = 3; d <= 8; d += 2) {
    const s = d % 4 === 1 ? 1 : -1; // alternate sides of the lane
    for (const [x, z] of [[d, s], [-d, -s], [s, d], [-s, -d]]) put(x, z, 'lamp');
  }

  // A fence along part of the outer edge, and pines in clumps beyond the houses.
  for (let i = 0; i < 14; i++) {
    const a = -0.4 + i * 0.09;
    put(Math.round(Math.cos(a) * 8), Math.round(Math.sin(a) * 8), 'fence', faceCentre(Math.cos(a), Math.sin(a)));
  }
  for (let c = 0; c < 9; c++) {
    const a = r() * Math.PI * 2;
    const rr = 7.2 + r() * 1.6;
    const cx = Math.cos(a) * rr;
    const cz = Math.sin(a) * rr;
    for (let k = 0; k < 6; k++) put(Math.round(cx + (r() - 0.5) * 3), Math.round(cz + (r() - 0.5) * 3), 'pine', 0);
  }

  // Snowmen in the open spaces, then fill the rest with pines and cottages.
  for (let i = 0; i < 6; i++) put(Math.round((r() - 0.5) * 10), Math.round((r() - 0.5) * 10), 'snowman', Math.floor(r() * 4));
  let guard = 0;
  while (out.length < count && guard++ < 4000) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * GRID_RADIUS;
    const x = Math.round(Math.cos(a) * rr);
    const z = Math.round(Math.sin(a) * rr);
    // Leave a gap beside houses so roofs never fuse into one block.
    const crowded = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => taken.has(`${x + dx},${z + dz}`));
    put(x, z, rr > 6.5 || crowded ? 'pine' : r() < 0.7 ? 'cottage' : 'pine');
  }
  return out;
}
