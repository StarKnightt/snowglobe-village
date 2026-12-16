// The village's world: the NYC globe's desk, night window, base and glass (room.ts) scaled up around a snowy plinth,
// the snow falling inside, and the cozy night light that makes the town glow from within.
import * as THREE from 'three/webgpu';
import {
  abs, color, float, Fn, hash, instanceIndex, mix, positionWorld, pow, sin, cos, smoothstep, time, uniform, vec3,
  vec4, uv, length, fract, min, mx_noise_float,
} from 'three/tsl';
import { GRID_RADIUS } from '../../shared/village';
import { buildSnowGlobeAndDesk, CITY_FLOOR_Y, R_INNER, SPHERE_CENTER_Y } from './room';
import { createDaylightStudioEnvScene } from './roomTextures';

/** The NYC globe is modelled about 1.7 units tall; the village grid needs it about seven times larger. */
export const WORLD_SCALE = 7;
/** The village floor: the top of the snowy plinth inside the glass. */
export const GROUND_Y = CITY_FLOOR_Y * WORLD_SCALE;
export const GLOBE_R = R_INNER * WORLD_SCALE;
export const GLOBE_CY = SPHERE_CENTER_Y * WORLD_SCALE;
/** Radius of the plinth top the snow lies on. */
export const RIM_R = 1.42 * WORLD_SCALE - 0.1;

/** Shaking the globe: 0 at rest, up to 1 mid-shake. Drives the snow inside. */
export const shake = uniform(0);
/** How far the water has turned since load: advanced on the CPU by the shake, so the swirl never jumps. */
export const stirPhase = uniform(0);
/** Seconds since the last shake: the cloud bursts up off the floor, then settles. */
export const shakeAge = uniform(99);

function snowGround() {
  // A polar mesh: flat where the village stands, soft drifts toward the edge, then a rounded lip over the plinth.
  const rings = 90;
  const segs = 128;
  const pos: number[] = [];
  const idx: number[] = [];
  const edge = RIM_R;
  const flat = GRID_RADIUS + 0.5;
  pos.push(0, GROUND_Y, 0);
  for (let r = 1; r <= rings; r++) {
    const rr = (r / rings) * edge;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const t = Math.max(0, (rr - flat) / (edge - flat));
      const drift = Math.sin(t * Math.PI) * (0.35 + Math.sin(a * 3 + 1.3) * 0.15 + Math.sin(a * 7) * 0.08);
      const lip = r === rings ? -0.18 : 0;
      const bump = Math.sin(rr * Math.cos(a) * 1.7) * Math.cos(rr * Math.sin(a) * 1.3) * 0.03;
      pos.push(Math.cos(a) * rr, GROUND_Y + 0.04 + drift + bump + lip, Math.sin(a) * rr);
    }
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let r = 1; r < rings; r++) {
    const a0 = 1 + (r - 1) * segs;
    const a1 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const s1 = (s + 1) % segs;
      idx.push(a0 + s, a0 + s1, a1 + s, a0 + s1, a1 + s1, a1 + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, groundSnow());
  mesh.receiveShadow = true;
  return mesh;
}

/** Snow with soft wind-blown tone, and lanes trodden by villagers: round the square and out along the four roads. */
function groundSnow() {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  mat.colorNode = Fn(() => {
    const p = positionWorld.xz;
    const r = length(p);
    const drift = mx_noise_float(vec3(p.x.mul(0.35), 0, p.y.mul(0.35))).mul(0.5).add(0.5);
    const fine = mx_noise_float(vec3(p.x.mul(2.1), 1.7, p.y.mul(2.1))).mul(0.5).add(0.5);
    const fresh = mix(color('#e3e9f2'), color('#f6f8fb'), drift.mul(0.7).add(fine.mul(0.3)));
    // Lanes wobble a little so they look walked, not drawn.
    const wob = mx_noise_float(vec3(p.x.mul(0.8), 3.1, p.y.mul(0.8))).mul(0.18);
    const lane = min(abs(p.x.add(wob)), abs(p.y.add(wob)));
    const lanes = smoothstep(0.42, 0.22, lane).mul(smoothstep(2.0, 2.6, r)).mul(smoothstep(9.6, 8.6, r));
    const square = smoothstep(0.5, 0.2, abs(r.sub(2.1).add(wob)));
    const trodden = lanes.max(square).mul(fine.mul(0.35).add(0.65));
    return mix(fresh, color('#c9ccd4'), trodden);
  })();
  return mat;
}

function snowfall() {
  // Flakes suspended in the globe's water, placed and moved entirely in the shader.
  const count = 2600;
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const i = instanceIndex;
  const r = pow(hash(i), 0.4).mul(RIM_R - 0.6);
  const a = hash(i.add(7)).mul(Math.PI * 2);
  const speed = mix(float(0.18), float(0.45), hash(i.add(13)));
  const height = float(GLOBE_R + GLOBE_CY - GROUND_Y - 0.6);
  const stir = shake.mul(6).add(0.25);
  const t = time.mul(speed.mul(shake.mul(2.5).add(1)));
  const y = fract(hash(i.add(3)).sub(t.div(height))).mul(height).add(GROUND_Y);
  const swirl = a.add(time.mul(shake.mul(1.6).add(0.05)));
  const wob = sin(time.mul(1.3).add(hash(i.add(21)).mul(40))).mul(0.25).mul(stir);
  const x = cos(swirl).mul(r).add(wob);
  const z = sin(swirl).mul(r).add(cos(time.add(hash(i).mul(30))).mul(0.2).mul(stir));
  // Keep every flake inside the glass.
  const p = vec3(x, y, z);
  const fromCentre = p.sub(vec3(0, GLOBE_CY, 0));
  const limit = float(GLOBE_R - 0.5);
  const inside = fromCentre.mul(limit.div(length(fromCentre).max(limit)));
  mat.positionNode = inside.add(vec3(0, GLOBE_CY, 0));
  mat.scaleNode = pow(hash(i.add(5)), 2.5).mul(0.11).add(0.03);
  // Mixed sizes, and only some flecks catch the light.
  const d = length(uv().sub(0.5)).mul(2);
  const tone = hash(i.add(11)).mul(0.7).add(0.45);
  mat.colorNode = vec4(vec3(1.35, 1.4, 1.48).mul(tone), smoothstep(1, 0.35, d).mul(0.85));
  const sprite = new THREE.Sprite(mat);
  sprite.count = count;
  sprite.frustumCulled = false;
  sprite.renderOrder = 5;
  return sprite;
}

function stirred() {
  const count = 9000;
  const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const i = instanceIndex;
  const r0 = pow(hash(i.add(41)), 0.6).mul(RIM_R - 0.8);
  const lift = pow(shake, 0.6);
  // Inner water turns faster, like a real vortex; each flake also wanders up and down.
  const a = hash(i.add(43)).mul(Math.PI * 2).add(stirPhase.mul(float(2.2).div(r0.mul(0.25).add(1))));
  const burst = smoothstep(0, 1.4, shakeAge.mul(hash(i.add(61)).mul(0.6).add(0.7)));
  const h = hash(i.add(47)).mul(GLOBE_R + GLOBE_CY - GROUND_Y - 1).mul(lift).mul(burst.mul(0.85).add(0.15));
  const bob = sin(time.mul(hash(i.add(53)).mul(2).add(1)).add(hash(i).mul(20))).mul(0.5).mul(lift);
  const r = r0.mul(float(0.75).add(lift.mul(0.25)));
  const p = vec3(cos(a).mul(r), h.add(bob).add(GROUND_Y + 0.08), sin(a).mul(r));
  const fromCentre = p.sub(vec3(0, GLOBE_CY, 0));
  const limit = float(GLOBE_R - 0.5);
  mat.positionNode = fromCentre.mul(limit.div(length(fromCentre).max(limit))).add(vec3(0, GLOBE_CY, 0));
  mat.scaleNode = pow(hash(i.add(59)), 2).mul(0.15).add(0.025);
  const d = length(uv().sub(0.5)).mul(2);
  const tone = hash(i.add(67)).mul(0.9).add(0.55); // glitter: some flakes catch the light, most do not
  mat.colorNode = vec4(vec3(1.5, 1.55, 1.6).mul(tone), smoothstep(1, 0.25, d).mul(smoothstep(0.02, 0.2, shake)).mul(0.95));
  const sprite = new THREE.Sprite(mat);
  sprite.count = count;
  sprite.frustumCulled = false;
  sprite.renderOrder = 6;
  return sprite;
}

export function createWorld(scene: THREE.Scene, renderer: THREE.WebGPURenderer) {
  scene.background = new THREE.Color(0x161c28);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(createDaylightStudioEnvScene(), 0.04).texture;
  scene.environmentIntensity = 0.72;
  pmrem.dispose();

  const room = buildSnowGlobeAndDesk(scene);
  room.root.scale.setScalar(WORLD_SCALE);
  const S = WORLD_SCALE;
  // Point lights fall off with distance: at seven times the size they need about S^decay times the power
  // to light the same surfaces.
  const point = (hex: number, power: number, dist: number, decay: number) =>
    new THREE.PointLight(hex, power * Math.pow(S, decay), dist * S, decay); // range is in world units, not scaled

  // Cozy winter night: the village glows from within, a warm lamp to the left, cool window light behind.
  const core = point(0xffad42, 2.6, 8.5, 1.35);
  core.position.set(0, CITY_FLOOR_Y + 1.45, 0.4); // high over the square, so the tree is lit, not blown out
  room.globeRig.add(core);
  const lanes = point(0xff9828, 1.5, 4.5, 1.45);
  lanes.position.set(-0.12, CITY_FLOOR_Y + 0.25, 0.22);
  room.globeRig.add(lanes);

  const key = new THREE.DirectionalLight(0xffb454, 1.2);
  key.position.set(-5.4, 5.2, 3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 16;
  const d = 1.75;
  Object.assign(key.shadow.camera, { left: -d, right: d, top: d + 0.6, bottom: -d + 0.4 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.012;
  room.deskBackdropGroup.add(key);
  const sideLamp = point(0xff9e32, 3.2, 9.5, 1.45);
  sideLamp.position.set(-2.75, 2.55, 1.35);
  room.deskBackdropGroup.add(sideLamp);
  const windowLight = new THREE.DirectionalLight(0x5c88cc, 0.48);
  windowLight.position.set(4.4, 6.0, -4.6);
  room.deskBackdropGroup.add(windowLight);
  const hemi = new THREE.HemisphereLight(0x3e5880, 0x6e4422, 0.44);
  scene.add(hemi, new THREE.AmbientLight(0x362d34, 0.46));

  const ground = snowGround();
  const cloud = stirred();
  scene.add(ground, snowfall(), cloud);
  return { room, ground, cloud };
}
