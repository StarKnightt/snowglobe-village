// Every piece a villager can place, built in code and drawn with one InstancedMesh per part,
// so a full village is a few dozen draw calls instead of thousands.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PieceKind } from '../../shared/village';
import { PIECE_KINDS } from '../../shared/village';
import { MAT, type MatName } from './materials';

interface Part {
  geo: THREE.BufferGeometry;
  mat: MatName;
  /** Part takes the per-piece colour (walls), picked from the piece's palette. */
  tinted?: boolean;
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  return g;
};
const cyl = (rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0) => {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y + h / 2, z);
  return g;
};
const cone = (r: number, h: number, seg: number, x = 0, y = 0, z = 0) => {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y + h / 2, z);
  return g;
};
const sphere = (r: number, x = 0, y = 0, z = 0, ws = 12, hs = 9) => {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.translate(x, y, z);
  return g;
};

/** A gabled roof along X: a triangular prism with a little overhang. */
function gable(w: number, d: number, h: number, y: number, x = 0, z = 0) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

/** Snow lying on both slopes of a gable: two thin slabs following the pitch. */
function gableSnow(w: number, d: number, h: number, y: number, x = 0, z = 0) {
  const slope = Math.hypot(d / 2, h);
  const ang = Math.atan2(h, d / 2);
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.BoxGeometry(w * 0.99, 0.11, slope * 1.04);
    g.translate(0, 0.06, (-side * slope * 1.04) / 2);
    g.rotateX(-side * ang); // tip the slab down from the ridge toward its eave
    g.translate(x, y + h, z);
    parts.push(g);
  }
  // A rounded ridge cap, so the two slabs read as one pillow of snow.
  const cap = new THREE.CylinderGeometry(0.075, 0.075, w * 0.99, 10).rotateZ(Math.PI / 2);
  cap.translate(x, y + h + 0.05, z);
  parts.push(cap.toNonIndexed());
  return merge(parts);
}

function merge(list: THREE.BufferGeometry[]) {
  const nonIndexed = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIndexed) {
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  }
  return mergeGeometries(nonIndexed)!;
}

/** Windows on the long sides of a house, as thin glowing panes. */
function windows(w: number, d: number, y: number, size: number, count: number) {
  const panes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + (w / (count + 1)) * (i + 1);
    for (const side of [-1, 1]) panes.push(box(size, size * 1.2, 0.02, x, y, side * (d / 2 + 0.005)));
  }
  return merge(panes);
}

/** Dark timber surrounds behind the panes, so windows read as set into the wall. */
function frames(w: number, d: number, y: number, size: number, count: number) {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + (w / (count + 1)) * (i + 1);
    for (const side of [-1, 1]) out.push(box(size + 0.05, size * 1.2 + 0.05, 0.016, x, y - 0.025, side * (d / 2 + 0.002)));
  }
  return merge(out);
}

function cottage(): Part[] {
  const w = 0.62, d = 0.5, h = 0.42;
  return [
    { geo: box(w, h, d), mat: 'plaster', tinted: true },
    { geo: box(w + 0.03, 0.06, d + 0.03), mat: 'timber' },
    { geo: gable(w + 0.1, d + 0.14, 0.3, h), mat: 'roof' },
    { geo: gableSnow(w + 0.1, d + 0.14, 0.3, h), mat: 'snow' },
    { geo: box(0.08, 0.3, 0.08, 0.18, h + 0.1, 0.06), mat: 'timber' },
    { geo: box(0.14, 0.24, 0.02, -0.12, 0, d / 2 + 0.006), mat: 'door' },
    {
      // Half-timbered: corner posts, a beam belt, window surrounds, an eave line and a step at the door.
      geo: merge([
        frames(w, d, 0.17, 0.1, 2),
        box(w + 0.12, 0.035, d + 0.16, 0, h - 0.02),
        ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => box(0.035, h, 0.035, (sx * w) / 2, 0, (sz * d) / 2)),
        box(w + 0.01, 0.03, d + 0.01, 0, h * 0.52),
        box(0.016, 0.15, 0.15, w / 2 + 0.002, 0.145), box(0.016, 0.15, 0.15, -w / 2 - 0.002, 0.145),
        box(0.2, 0.03, 0.08, -0.12, 0, d / 2 + 0.04),
      ]),
      mat: 'timber',
    },
    // Lit windows on the long sides and one in each gable end.
    { geo: merge([windows(w, d, 0.17, 0.1, 2), box(0.02, 0.1, 0.1, w / 2 + 0.006, 0.17), box(0.02, 0.1, 0.1, -w / 2 - 0.006, 0.17), box(0.02, 0.09, 0.07, w / 2 + 0.056, h + 0.07), box(0.02, 0.09, 0.07, -w / 2 - 0.056, h + 0.07)]), mat: 'window' },
  ];
}

function bakery(): Part[] {
  const w = 0.82, d = 0.6, h = 0.5;
  const awning = gable(w * 0.9, 0.22, 0.08, 0.3, 0, d / 2 + 0.1);
  return [
    { geo: box(w, h, d), mat: 'plaster', tinted: true },
    { geo: box(w + 0.03, 0.07, d + 0.03), mat: 'timber' },
    { geo: gable(w + 0.1, d + 0.14, 0.34, h), mat: 'roof' },
    { geo: gableSnow(w + 0.1, d + 0.14, 0.34, h), mat: 'snow' },
    { geo: awning, mat: 'awning' },
    { geo: box(w * 0.7, 0.2, 0.02, 0, 0.06, d / 2 + 0.006), mat: 'window' },
    { geo: box(0.1, 0.24, 0.1, -0.24, h + 0.12, -0.08), mat: 'stone' },
    { geo: cyl(0.07, 0.07, 0.02, 16, 0.3, 0.36, d / 2 + 0.03).rotateX(Math.PI / 2).translate(0, 0.37, 0.37), mat: 'brass' },
  ];
}

function chapel(): Part[] {
  const w = 0.5, d = 0.8, h = 0.55;
  const tower = 0.24;
  return [
    { geo: box(w, h, d), mat: 'plaster', tinted: true },
    { geo: gable(d + 0.08, w + 0.12, 0.34, h).rotateY(Math.PI / 2), mat: 'roof' },
    { geo: gableSnow(d + 0.08, w + 0.12, 0.34, h).rotateY(Math.PI / 2), mat: 'snow' },
    { geo: box(tower, 0.95, tower, 0, 0, d / 2 - tower / 2), mat: 'plaster', tinted: true },
    { geo: cone(0.2, 0.5, 4, 0, 0.95, d / 2 - tower / 2).rotateY(0), mat: 'roof' },
    { geo: cone(0.12, 0.16, 4, 0, 1.1, d / 2 - tower / 2), mat: 'snow' },
    { geo: box(0.13, 0.26, 0.02, 0, 0, d / 2 + 0.006), mat: 'door' },
    { geo: merge([box(0.02, 0.22, 0.1, w / 2 + 0.006, 0.22, -0.12), box(0.02, 0.22, 0.1, -w / 2 - 0.006, 0.22, -0.12), box(0.1, 0.12, 0.02, 0, 0.66, d / 2 + 0.006)]), mat: 'window' },
  ];
}

function clocktower(): Part[] {
  const s = 0.42;
  return ([
    { geo: box(s, 1.35, s), mat: 'stone' },
    { geo: box(s + 0.06, 0.08, s + 0.06, 0, 1.35), mat: 'timber' },
    { geo: cone(0.36, 0.6, 4, 0, 1.43).rotateY(Math.PI / 4), mat: 'roof' },
    { geo: cone(0.2, 0.22, 4, 0, 1.6).rotateY(Math.PI / 4), mat: 'snow' },
    {
      geo: merge([0, 1, 2, 3].map((i) => cyl(0.12, 0.12, 0.02, 20).rotateX(Math.PI / 2).translate(0, 1.08, s / 2 + 0.012).rotateY((i * Math.PI) / 2))),
      mat: 'clockface',
    },
    { geo: box(0.13, 0.25, 0.02, 0, 0, s / 2 + 0.006), mat: 'door' },
    {
      // Hands at ten past ten, on all four faces.
      geo: merge([0, 1, 2, 3].map((i) =>
        merge([box(0.012, 0.09, 0.01, 0, 0, 0).rotateZ(0.5), box(0.012, 0.065, 0.01, 0, 0, 0).rotateZ(-1.9)]).translate(0, 1.08, s / 2 + 0.03).rotateY((i * Math.PI) / 2))),
      mat: 'iron',
    },
  ] as Part[]).map((p) => ({ ...p, geo: p.geo.scale(1.15, 1.55, 1.15) })); // the town's landmark: taller than any pine
}

function pine(): Part[] {
  const tiers: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const levels = [
    [0.36, 0.5, 0.12],
    [0.28, 0.44, 0.38],
    [0.19, 0.38, 0.62],
  ];
  for (const [r, h, y] of levels) {
    tiers.push(cone(r, h, 9, 0, y));
    snow.push(cone(r * 0.72, h * 0.5, 9, 0, y + h * 0.42));
  }
  return [
    { geo: cyl(0.045, 0.06, 0.2, 6), mat: 'bark' },
    { geo: merge(tiers), mat: 'needles' },
    { geo: merge(snow), mat: 'snow' },
  ];
}

function lamp(): Part[] {
  return [
    { geo: merge([cyl(0.022, 0.03, 0.62, 8), cyl(0.06, 0.07, 0.05, 8)]), mat: 'iron' },
    { geo: box(0.1, 0.12, 0.1, 0, 0.62), mat: 'lampglass' },
    { geo: cone(0.09, 0.07, 4, 0, 0.74).rotateY(Math.PI / 4), mat: 'iron' },
    { geo: cone(0.06, 0.03, 4, 0, 0.79).rotateY(Math.PI / 4), mat: 'snow' },
    { geo: new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2).translate(0, 0.012, 0), mat: 'lampPool' },
  ];
}

function snowman(): Part[] {
  return [
    { geo: merge([sphere(0.17, 0, 0.15), sphere(0.12, 0, 0.38), sphere(0.085, 0, 0.55)]), mat: 'snow' },
    { geo: cone(0.018, 0.09, 6).rotateX(Math.PI / 2).translate(0, 0.555, 0.12), mat: 'carrot' },
    { geo: merge([cyl(0.07, 0.07, 0.1, 12, 0, 0.6), cyl(0.1, 0.1, 0.015, 14, 0, 0.6)]), mat: 'iron' },
    { geo: merge([cyl(0.13, 0.13, 0.04, 14, 0, 0.44)]), mat: 'scarf', tinted: true },
  ];
}

function fence(): Part[] {
  const posts = [-0.42, -0.14, 0.14, 0.42].map((x) => box(0.05, 0.3, 0.05, x));
  const rails = [0.1, 0.22].map((y) => box(0.92, 0.04, 0.03, 0, y));
  return [
    { geo: merge([...posts, ...rails]), mat: 'timber' },
    { geo: merge([box(0.92, 0.025, 0.045, 0, 0.24), ...[-0.42, -0.14, 0.14, 0.42].map((x) => box(0.06, 0.025, 0.06, x, 0.3))]), mat: 'snow' },
  ];
}

const BUILDERS: Record<PieceKind, () => Part[]> = { cottage, bakery, chapel, clocktower, pine, lamp, snowman, fence };

/** Wall and scarf colours: painted timber-town plaster, warm and cool, never saturated. */
const TINTS: Record<string, string[]> = {
  plaster: ['#e9dcc4', '#c98f6b', '#a8b8c4', '#d8c08a', '#b5634e', '#9fae93', '#e3d6d0'],
  scarf: ['#b23a35', '#2f5d8a', '#d9a23a', '#3f7a52'],
};

function tintFor(mat: MatName, seed: number) {
  const list = TINTS[mat] ?? ['#ffffff'];
  return new THREE.Color(list[Math.abs(seed) % list.length]);
}

const CAPACITY = 512;
/** Small things stay small next to houses: a lamp is about one storey, a snowman a little shorter. */
const KIND_SCALE: Partial<Record<PieceKind, number>> = { lamp: 0.8, snowman: 0.65, bakery: 0.88 };
/** Houses vary in height so streets are not one block repeated. */
const tallness = (slot: { kind: PieceKind; seed: number }) =>
  slot.kind === 'cottage' || slot.kind === 'bakery' ? 1 + (Math.abs(slot.seed >> 5) % 4) * 0.11 : 1;
/** Chimney tops in a piece's own space. */
const CHIMNEY: Partial<Record<PieceKind, [number, number, number]>> = { cottage: [0.18, 0.84, 0.06], bakery: [-0.24, 0.88, -0.08] };
/** Pieces are modelled for a 1-unit cell; this makes neighbours sit shoulder to shoulder like a real village. */
export const PIECE_SCALE = 1.25;

interface Slot {
  kind: PieceKind;
  index: number;
  x: number;
  z: number;
  rot: number;
  seed: number;
  born: number; // time the drop animation started (s), or -1 when settled
}

export class PieceLayer {
  readonly group = new THREE.Group();
  private parts = new Map<PieceKind, THREE.InstancedMesh[]>();
  private free = new Map<PieceKind, number[]>();
  private used = new Map<PieceKind, (string | null)[]>();
  private slots = new Map<string, Slot>();
  private animating = new Set<string>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(private groundY: number) {
    for (const kind of PIECE_KINDS) {
      const meshes = BUILDERS[kind]().map((part) => {
        const mesh = new THREE.InstancedMesh(part.geo, MAT[part.mat], CAPACITY);
        mesh.count = 0;
        mesh.castShadow = part.mat !== 'lampPool';
        mesh.receiveShadow = part.mat !== 'lampPool';
        mesh.frustumCulled = false;
        mesh.userData.tinted = part.tinted ? part.mat : null;
        if (part.tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3).fill(1), 3);
        this.group.add(mesh);
        return mesh;
      });
      this.parts.set(kind, meshes);
      this.free.set(kind, []);
      this.used.set(kind, []);
    }
  }

  has(id: string) {
    return this.slots.has(id);
  }

  /** Adds a piece. `animate` drops it in with a little squash; pieces already there on load appear settled. */
  add(id: string, kind: PieceKind, x: number, z: number, rot: number, seed: number, now: number, animate: boolean) {
    if (this.slots.has(id)) return;
    const meshes = this.parts.get(kind)!;
    const used = this.used.get(kind)!;
    let index = this.free.get(kind)!.pop();
    if (index === undefined) {
      index = used.length;
      if (index >= CAPACITY) return;
      used.push(null);
      for (const mesh of meshes) mesh.count = used.length;
    }
    used[index] = id;
    const slot: Slot = { kind, index, x, z, rot, seed, born: animate ? now : -1 };
    this.slots.set(id, slot);
    for (const mesh of meshes) {
      const tinted = mesh.userData.tinted as MatName | null;
      if (tinted) {
        mesh.setColorAt(index, tintFor(tinted, seed));
        mesh.instanceColor!.needsUpdate = true;
      }
    }
    this.write(slot, animate ? 0 : 1);
    if (animate) this.animating.add(id);
  }

  remove(id: string) {
    const slot = this.slots.get(id);
    if (!slot) return;
    this.slots.delete(id);
    this.animating.delete(id);
    this.used.get(slot.kind)![slot.index] = null;
    this.free.get(slot.kind)!.push(slot.index);
    this.m.makeScale(0, 0, 0);
    for (const mesh of this.parts.get(slot.kind)!) {
      mesh.setMatrixAt(slot.index, this.m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  ids() {
    return [...this.slots.keys()];
  }

  /** World positions of every chimney top, for the smoke. */
  chimneys(out: number[] = []) {
    out.length = 0;
    for (const slot of this.slots.values()) {
      const c = CHIMNEY[slot.kind];
      if (!c) continue;
      const jitter = ((slot.seed % 17) / 17 - 0.5) * 0.12;
      const a = (slot.rot * Math.PI) / 2 + jitter;
      const x = c[0] * PIECE_SCALE, z = c[2] * PIECE_SCALE;
      out.push(slot.x + x * Math.cos(a) + z * Math.sin(a), this.groundY + c[1] * PIECE_SCALE * tallness(slot), slot.z - x * Math.sin(a) + z * Math.cos(a));
    }
    return out;
  }

  /** Drop from above, land with a squash, settle. t in 0..1. */
  private write(slot: Slot, t: number) {
    const fall = Math.min(1, t / 0.45);
    const y = this.groundY + (1 - fall * fall) * 2.2;
    let sy = 1;
    let sxz = 1;
    if (t > 0.45) {
      const k = (t - 0.45) / 0.55;
      const wob = Math.sin(k * Math.PI * 2.5) * (1 - k) * 0.22;
      sy = 1 - wob;
      sxz = 1 + wob * 0.5;
    }
    const jitter = ((slot.seed % 17) / 17 - 0.5) * 0.12; // a little life in the rotation
    this.q.setFromAxisAngle(this.up, (slot.rot * Math.PI) / 2 + (slot.kind === 'pine' || slot.kind === 'snowman' ? slot.seed : jitter));
    this.p.set(slot.x, y, slot.z);
    const size = PIECE_SCALE * (slot.kind === 'pine' ? 0.85 + ((slot.seed >> 3) % 7) * 0.045 : KIND_SCALE[slot.kind] ?? 1);
    this.s.set(sxz * size, sy * size * tallness(slot), sxz * size);
    this.m.compose(this.p, this.q, this.s);
    for (const mesh of this.parts.get(slot.kind)!) {
      mesh.setMatrixAt(slot.index, this.m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Returns cells that just landed this frame, for a puff of snow. */
  update(now: number, landed: (x: number, z: number) => void) {
    for (const id of this.animating) {
      const slot = this.slots.get(id)!;
      const t = Math.min(1, (now - slot.born) / 0.9);
      const before = (now - slot.born - 1 / 60) / 0.9;
      if (before < 0.45 && t >= 0.45) landed(slot.x, slot.z);
      this.write(slot, t);
      if (t >= 1) this.animating.delete(id);
    }
  }
}

/** A see-through copy of one piece, for the hovered cell and other villagers' hands. */
export function ghostOf(kind: PieceKind, color: THREE.Color) {
  const mat = new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity: 0.42, depthWrite: false });
  const g = new THREE.Group();
  for (const part of BUILDERS[kind]()) g.add(new THREE.Mesh(part.geo, mat));
  g.userData.mat = mat;
  g.scale.setScalar(PIECE_SCALE);
  return g;
}
