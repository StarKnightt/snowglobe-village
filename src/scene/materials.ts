// Shared materials for the village. Direction: snowy village morning (world-taste #11):
// blue shadows on white snow, warm windows, dark timber.
import * as THREE from 'three/webgpu';
import { color, float, smoothstep, uniform, uv } from 'three/tsl';

/** 0 at noon, 1 at night: drives how much the windows and lamps glow. Set from the village clock. */
export const glow = uniform(0.35);

const std = (color: string, roughness: number, extra: Partial<THREE.MeshStandardNodeMaterialParameters> = {}) =>
  new THREE.MeshStandardNodeMaterial({ color, roughness, metalness: 0, ...extra });

function emissive(hex: string, strength: number, base = '#2a2016') {
  const m = std(base, 0.4);
  m.emissiveNode = color(new THREE.Color(hex)).mul(float(strength).mul(glow.mul(0.85).add(0.15)));
  return m;
}

export const MAT = {
  plaster: std('#ffffff', 0.92),
  timber: std('#2a1d16', 0.8),
  roof: std('#5b5f66', 0.75),
  snow: std('#f7f9fc', 0.85),
  stone: std('#8a8580', 0.9),
  door: std('#5a3122', 0.7),
  window: emissive('#ffb35c', 7),
  lampglass: emissive('#ffc070', 14, '#3a2c18'),
  clockface: emissive('#fff0d0', 1.6, '#ece4d4'),
  awning: std('#a8443b', 0.8),
  brass: std('#c9a055', 0.2, { metalness: 1, envMapIntensity: 4 }),
  bark: std('#4b3527', 0.9),
  needles: std('#1d3426', 0.85),
  iron: std('#26282b', 0.55, { metalness: 0.4 }),
  carrot: std('#d9772b', 0.6),
  scarf: std('#ffffff', 0.85),
  /** Warm light pooled on the snow under a lamp: additive, so it only ever warms what it lands on. */
  lampPool: (() => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const d = uv().sub(0.5).length().mul(2);
    m.colorNode = color('#ffb060').mul(smoothstep(1, 0, d).pow(2).mul(glow.mul(0.6).add(0.25)));
    return m;
  })(),
} satisfies Record<string, THREE.Material>;

export type MatName = keyof typeof MAT;
