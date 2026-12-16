import { capture, count, log, snapCanvas, span, villager } from './sentry';
import * as THREE from 'three/webgpu';
import { color } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRenderer, createPost, fitToWindow } from './lib/renderer.js';
import { createWorld, GROUND_Y, shake, shakeAge, stirPhase } from './scene/globe';
import { PieceLayer, ghostOf, PIECE_SCALE } from './scene/pieces';
import { glow } from './scene/materials';
import { Smoke } from './scene/smoke';
import { cursors, joinVillage, me, place, removePiece, watchMayor, watchPieces, watchTotals, type Piece } from './net';
import { GRID_RADIUS, PIECES, isInTown, isReserved, isUnlocked, type PieceKind } from '../shared/village';
import { createHud } from './ui';
import { seedLayout } from '../shared/seedLayout';
import { installWorldTaste } from './lib/world-taste-hook.js';

const params = new URLSearchParams(location.search);
/** ?demo=1: a seeded village with no backend, for screenshots and offline previews. */
const DEMO = params.get('demo') === '1';

async function boot() {
  const renderer = await createRenderer({ exposure: 1.04 });
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.5, 500);
  camera.position.set(6, GROUND_Y + 9, 21);
  const post = createPost({ renderer, scene, camera, bloom: { strength: 0.25, threshold: 1.2 } });
  fitToWindow(renderer, camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, GROUND_Y + 1, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 8;
  controls.maxDistance = 58;
  controls.minPolarAngle = 0.18;
  controls.maxPolarAngle = 1.56;
  controls.rotateSpeed = 0.6;
  controls.mouseButtons = { LEFT: -1 as never, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: -1 as never, TWO: THREE.TOUCH.DOLLY_ROTATE };

  const world = createWorld(scene, renderer);
  const layer = new PieceLayer(GROUND_Y);
  scene.add(layer.group);
  const smoke = new Smoke();
  scene.add(smoke.sprite);
  const chimneys: number[] = [];

  // The village tree in the middle square: nobody can build there.
  {
    const tree = new PieceLayer(0);
    tree.group.position.y = GROUND_Y; // scaled about the floor, not the base
    tree.add('tree', 'pine', 0, 0, 0, 3, 0, false);
    tree.group.scale.setScalar(3.4); // the town's centrepiece, like a square's Christmas tree
    tree.group.add(treeLights());
    scene.add(tree.group);
  }

  const who = me();
  villager(who.id, who.name);
  const hud = createHud(who);
  if (params.get('hud') === '0') hud.hide();

  // The piece you hold, ghosted over the hovered cell.
  let held: PieceKind = 'cottage';
  let rot = 0;
  let total = 0;
  const myColor = new THREE.Color().setHSL(who.hue / 360, 0.65, 0.55);
  const ghosts = new Map<PieceKind, THREE.Group>();
  const ghostFor = (kind: PieceKind, col: THREE.Color, cache: Map<PieceKind, THREE.Group>) => {
    let g = cache.get(kind);
    if (!g) {
      g = ghostOf(kind, col);
      cache.set(kind, g);
      scene.add(g);
    }
    return g;
  };
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.5, 4, 1, Math.PI / 4),
    new THREE.MeshBasicNodeMaterial({ color: myColor, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  marker.rotation.x = -Math.PI / 2;
  scene.add(marker);

  hud.onPick((k) => {
    held = k;
    net.send(hover.x, hover.z, held, true);
  });
  hud.onRotate(() => (rot = (rot + 1) % 4));

  // What is where, from Convex.
  const byCell = new Map<string, Piece>();
  let firstLoad = true;
  const onPieces = (rows: Piece[]) => {
    const now = firstLoad ? 0 : clock.getElapsed(); // the demo loads before the clock exists
    const seen = new Set<string>();
    byCell.clear();
    for (const p of rows) {
      seen.add(p.id);
      byCell.set(`${p.x},${p.z}`, p);
      // A confirmed row replaces our optimistic one without dropping it twice.
      const pendingId = `pending:${p.x},${p.z}`;
      if (!p.id.startsWith('pending:') && layer.has(pendingId)) {
        layer.remove(pendingId);
        layer.add(p.id, p.kind, p.x, p.z, p.rot, seedOf(p), now, false);
        continue;
      }
      layer.add(p.id, p.kind, p.x, p.z, p.rot, seedOf(p), now, !firstLoad);
    }
    for (const id of layer.ids()) if (!seen.has(id)) layer.remove(id);
    firstLoad = false;
    smoke.set(layer.chimneys(chimneys));
    hud.setFeed(rows);
  };
  let net: { send: (x: number, z: number, kind: PieceKind, now?: boolean) => void; read: () => Map<string, { x: number; z: number; kind: PieceKind }> };
  if (DEMO) {
    const rows: Piece[] = seedLayout().map((p, i) => ({ id: `seed${i}`, ...p, by: 'Seed', mine: 'seed', at: i }));
    onPieces(rows);
    total = rows.length;
    const counts = Object.fromEntries(PIECES.map((d) => [d.kind, rows.filter((r) => r.kind === d.kind).length])) as Record<PieceKind, number>;
    hud.setTotals(total, counts);
    hud.setVillagers([{ id: who.id, name: who.name, hue: who.hue, online: true }]);
    net = { send() {}, read: () => new Map() };
  } else {
    watchPieces(onPieces);
    watchTotals((t) => {
      total = t.total;
      hud.setTotals(t.total, t.counts);
    });
    joinVillage(who, (list) => hud.setVillagers(list));
    watchMayor((rows) => hud.setMayor(rows[0]));
    net = cursors(who);
  }
  const others = new Map<string, THREE.Group>();
  const otherGhosts = new Map<string, Map<PieceKind, THREE.Group>>();

  // Pointer → cell on the ground plane.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -GROUND_Y);
  const hit = new THREE.Vector3();
  const hover = { x: 0, z: 0, valid: false, inside: false };
  const pointerAt = (e: PointerEvent) => {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return false;
    hover.x = Math.round(hit.x);
    hover.z = Math.round(hit.z);
    hover.inside = Math.hypot(hit.x, hit.z) < GRID_RADIUS + 0.6;
    hover.valid = isInTown(hover.x, hover.z) && !isReserved(hover.x, hover.z);
    return true;
  };
  let downAt = { x: 0, y: 0, t: 0 };
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (pointerAt(e) && hover.inside) net.send(hit.x, hit.z, held);
  });
  renderer.domElement.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY, t: performance.now() }));
  renderer.domElement.addEventListener('pointerup', async (e) => {
    if (e.button !== 0) return;
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return; // that was a drag
    if (!pointerAt(e) || !hover.valid) return;
    const there = byCell.get(`${hover.x},${hover.z}`);
    if (there) {
      if (there.mine === who.id && e.shiftKey) return void removePiece(who, there.id);
      return hud.toast(there.mine === who.id ? 'Shift-click to take your piece back' : `${there.by} built here`);
    }
    if (!isUnlocked(held, total)) return hud.toast('Not unlocked yet');
    net.send(hit.x, hit.z, held, true);
    const r = await span('village.place', 'game.build', { kind: held, x: hover.x, z: hover.z }, () => place(who, hover.x, hover.z, held, rot));
    count(r.ok ? 'piece.placed' : 'piece.refused', { kind: held, code: r.ok ? 'ok' : r.code });
    if (r.ok) log('placed a piece', { kind: held, x: hover.x, z: hover.z, by: who.name });
    if (!r.ok) {
      const msg: Record<string, string> = {
        taken: `${r.by ?? 'Someone'} got there first`,
        slow: 'Your hands are cold: wait a moment',
        busy: 'The village is very busy: try again',
        locked: 'Not unlocked yet',
        outside: 'That is outside the village',
        error: 'Could not reach the village',
      };
      hud.toast(msg[r.code] ?? 'Could not place that');
    } else {
      hud.placed();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === 'r' || e.key === 'R') rot = (rot + 1) % 4;
    const n = Number(e.key);
    if (n >= 1 && n <= PIECES.length && isUnlocked(PIECES[n - 1].kind, total)) hud.pick(PIECES[n - 1].kind);
    if (e.key === ' ') shakeIt();
  });

  // Shake: a drag on the base, or the space bar, stirs the snow.
  let shakeEnergy = DEMO ? 0 : 0.9; // the game opens mid-flurry; the demo opens at rest for screenshots
  const shakeIt = () => {
    if (shakeEnergy < 0.5) shakeAge.value = 0; // a fresh shake bursts up from the floor
    shakeEnergy = Math.min(1, shakeEnergy + 0.8);
  };
  hud.onShake(shakeIt);

  const clock = new THREE.Timer();
  const puffs: { at: number; x: number; z: number }[] = [];
  renderer.setAnimationLoop(() => {
    clock.update();
    const now = clock.getElapsed();
    const dt = Math.min(clock.getDelta(), 0.05);
    controls.update(dt);
    shakeEnergy = Math.max(0, shakeEnergy - dt * 0.16); // about six seconds to settle
    shake.value = shakeEnergy * shakeEnergy;
    stirPhase.value += dt * (0.04 + shake.value * 2.6);
    shakeAge.value += dt;
    world.cloud.visible = shake.value > 0.002; // 9000 sprites cost nothing at rest
    glow.value = 0.9; // night: every window lit
    world.room.alignBackdropToCamera(camera.position);
    world.room.updateOptics(now, 0, 0, 0, 0);

    layer.update(now, (x, z) => puffs.push({ at: now, x, z }));

    // My hand.
    const showMine = hover.inside && hover.valid && !byCell.has(`${hover.x},${hover.z}`);
    for (const [k, g] of ghosts) g.visible = false;
    marker.visible = hover.inside && hover.valid;
    marker.position.set(hover.x, GROUND_Y + 0.02, hover.z);
    if (showMine) {
      const g = ghostFor(held, myColor, ghosts);
      g.visible = true;
      g.position.set(hover.x, GROUND_Y + 0.04 + Math.sin(now * 3) * 0.04, hover.z);
      g.rotation.y = (rot * Math.PI) / 2;
    }

    // Everyone else's hands.
    const live = net.read();
    for (const [stream, c] of live) {
      const hue = hud.hueOf(stream.split(':')[0]);
      let cache = otherGhosts.get(stream);
      if (!cache) otherGhosts.set(stream, (cache = new Map()));
      for (const g of cache.values()) g.visible = false;
      const g = ghostFor(c.kind, new THREE.Color().setHSL(hue / 360, 0.65, 0.55), cache);
      const cx = Math.round(c.x), cz = Math.round(c.z);
      g.visible = isInTown(cx, cz) && !isReserved(cx, cz) && !byCell.has(`${cx},${cz}`);
      g.position.set(cx, GROUND_Y + 0.05, cz);
      let pin = others.get(stream);
      if (!pin) others.set(stream, (pin = new THREE.Group()));
      pin.position.set(c.x, GROUND_Y + 1.6, c.z);
    }
    for (const [stream, cache] of otherGhosts) {
      if (!live.has(stream)) for (const g of cache.values()) g.visible = false;
    }
    hud.drawCursors(live, camera);
    hud.puffs(puffs, now, camera);
    while (puffs.length && now - puffs[0].at > 0.8) puffs.shift();

    post.render();
    snapCanvas(renderer.domElement, performance.now());
  });

  // Fixed shots for the visual check and for recordings (?cam=hero).
  installWorldTaste({
    camera,
    controls,
    cameras: {
      hero: { position: [4.55, 17.85, 43.75], target: [0, 12.04, 0] },
      close: { position: [6, GROUND_Y + 7, 14], target: [0, GROUND_Y + 1.2, 0] },
      wide: { position: [-21, 19, 50], target: [0, 10, 0] },
      street: { position: [8.2, GROUND_Y + 0.38, -0.25], target: [0, GROUND_Y + 0.6, 0.15] },
      away: { position: [-12, GROUND_Y + 7, -18], target: [0, GROUND_Y + 1.5, 0] },
      top: { position: [0, GROUND_Y + 26, 6], target: [0, GROUND_Y, 0] },
    },
    beforeShot: () => hud.hide(),
  });

  if (DEMO) Object.assign(window, { __shake: shakeIt });
  hud.ready();
  if (params.get('debug') === '1') Object.assign(window, { renderer, scene, camera, layer });
  // ?rec=1: hooks for the scripted demo recording (tools/record.mjs). Nothing here changes the game.
  if (params.get('rec') === '1') {
    const v = new THREE.Vector3();
    Object.assign(window, {
      __rec: {
        controls,
        camera,
        shake: shakeIt,
        cellToScreen: (x: number, z: number) => {
          v.set(x, GROUND_Y + 0.15, z).project(camera);
          return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
        },
        freeCells: () => {
          const out: [number, number][] = [];
          for (let x = -GRID_RADIUS; x <= GRID_RADIUS; x++)
            for (let z = -GRID_RADIUS; z <= GRID_RADIUS; z++)
              if (isInTown(x, z) && !isReserved(x, z) && !byCell.has(`${x},${z}`)) out.push([x, z]);
          return out;
        },
        total: () => total,
      },
    });
  }
}

/** String lights wound round the village tree's tiers, and a star on top. In the tree's own (pre-scale) space. */
function treeLights() {
  const g = new THREE.Group();
  const k = PIECE_SCALE * 0.85; // the size the layer gives this pine (seed 3)
  const tiers = [[0.36, 0.5, 0.12], [0.28, 0.44, 0.38], [0.19, 0.38, 0.62]];
  const spots: THREE.Vector3[] = [];
  for (const [r, h, y] of tiers) {
    for (const f of [0.16, 0.5]) {
      const ring = r * (1 - f) + 0.012;
      const n = Math.round(ring * 60);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + f * 3 + y * 7;
        spots.push(new THREE.Vector3(Math.cos(a) * ring * k, (y + h * f) * k, Math.sin(a) * ring * k));
      }
    }
  }
  const bulb = new THREE.SphereGeometry(0.011, 6, 4);
  const palette = ['#ffd27a', '#ffb347', '#ff6a4d', '#fff1c9'];
  const mats = palette.map((c) => {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = color(new THREE.Color(c)).mul(6);
    return m;
  });
  mats.forEach((m, j) => {
    const mine = spots.filter((_, i) => i % palette.length === j);
    const mesh = new THREE.InstancedMesh(bulb, m, mine.length);
    mine.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    g.add(mesh);
  });
  // A five-pointed star, glowing gold.
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? 0.028 : 0.07;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
  starGeo.translate(0, 0, -0.01);
  const starMat = new THREE.MeshBasicNodeMaterial();
  starMat.colorNode = color('#ffcf5a').mul(9);
  const star = new THREE.Mesh(starGeo, starMat);
  star.position.y = 1.0 * k + 0.05;
  g.add(star);
  return g;
}

function seedOf(p: Piece) {
  return (p.x * 73856093) ^ (p.z * 19349663);
}

boot().catch((e) => {
  console.error(e);
  capture(e);
  const el = document.getElementById('fail');
  if (el) {
    el.hidden = false;
    el.querySelector('p')!.textContent = String(e?.message ?? e);
  }
});
