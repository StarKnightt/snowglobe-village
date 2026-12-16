// Wood smoke from every chimney: soft puffs that rise, drift with a light breeze and fade. All motion is in the shader.
import * as THREE from 'three/webgpu';
import { float, fract, hash, instancedBufferAttribute, instanceIndex, length, mix, sin, smoothstep, time, uv, vec3, vec4 } from 'three/tsl';

const MAX = 320;
const PUFFS = 14; // overlapping puffs read as one continuous plume

export class Smoke {
  readonly sprite: THREE.Sprite;
  private attr: THREE.InstancedBufferAttribute;

  constructor() {
    this.attr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * PUFFS * 4), 4);
    const src = instancedBufferAttribute(this.attr, 'vec4') as unknown as ReturnType<typeof vec4>;
    const i = instanceIndex;
    const t = fract(time.mul(0.11).add(hash(i).mul(7.3)));
    const rise = t.mul(1.7);
    const breeze = t.mul(t).mul(1.1); // the plume leans one way with the wind
    const wob = sin(time.mul(0.9).add(hash(i.add(3)).mul(30))).mul(0.06).mul(t.add(0.2));
    const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    mat.positionNode = src.xyz.add(vec3(breeze.add(wob), rise, breeze.mul(0.35)));
    mat.scaleNode = mix(float(0.05), float(0.6), t.mul(t).add(t).mul(0.5)).mul(src.w);
    const d = length(uv().sub(0.5)).mul(2);
    const fade = smoothstep(0, 0.08, t).mul(float(1).sub(t)).mul(0.3).mul(src.w);
    mat.colorNode = vec4(0.6, 0.58, 0.57, smoothstep(1, 0.15, d).mul(fade));
    this.sprite = new THREE.Sprite(mat);
    this.sprite.count = 0;
    this.sprite.frustumCulled = false;
    this.sprite.renderOrder = 4;
  }

  /** Flat list of chimney positions (x, y, z, ...). */
  set(chimneys: number[]) {
    const n = Math.min(MAX, chimneys.length / 3);
    const a = this.attr.array as Float32Array;
    for (let c = 0; c < n; c++) {
      for (let k = 0; k < PUFFS; k++) {
        const o = (c * PUFFS + k) * 4;
        a[o] = chimneys[c * 3];
        a[o + 1] = chimneys[c * 3 + 1];
        a[o + 2] = chimneys[c * 3 + 2];
        a[o + 3] = 1;
      }
    }
    this.attr.needsUpdate = true;
    this.sprite.count = n * PUFFS;
  }
}
