import * as THREE from 'three';
import type { BlockData, LightColorPreset, LightFlickerMode, TimeOfDay, VoxelLightSample } from './types';

export interface VoxelLightSource {
  id: string;
  x: number;
  y: number;
  z: number;
  baseLevel: number; // 0..15
  color: [number, number, number]; // linear-ish sRGB 0..1
  flicker: LightFlickerMode;
  phase: number;
  currentMultiplier: number;
}

const PRESET_RGB: Record<LightColorPreset, [number, number, number]> = {
  warm: [1.0, 0.74, 0.42],
  cool: [0.62, 0.84, 1.0],
  red: [1.0, 0.22, 0.16],
};

const SKY_PRESETS: Record<TimeOfDay, { color: [number, number, number]; intensity: number }> = {
  day: { color: [1.0, 0.97, 0.90], intensity: 1.0 },
  sunset: { color: [1.0, 0.62, 0.36], intensity: 0.68 },
  dawn: { color: [0.85, 0.68, 0.74], intensity: 0.56 },
  night: { color: [0.34, 0.48, 0.78], intensity: 0.28 },
};

// Classic Minecraft smooth lighting brightness curve for AO 0..3 (0 = fully occluded corner)
const AO_CURVE = [0.44, 0.68, 0.86, 1.0];

// Blocks that completely block light propagation and cast voxel corner AO
const OPAQUE_TYPES = new Set([
  'oak_planks',
  'stone',
  'stone_brick',
  'cobblestone',
  'dirt',
  'grass_block',
  'oak_log',
  'plaster_wall',
  'ceiling_tile',
  'bookshelf',
  'step_block',
]);

// Light emission defaults by block type
const DEFAULT_EMITTERS: Record<
  string,
  { level: number; preset: LightColorPreset; flicker: LightFlickerMode }
> = {
  lamp: { level: 14, preset: 'warm', flicker: 'subtle' },
  torch: { level: 14, preset: 'warm', flicker: 'subtle' },
  glowstone: { level: 15, preset: 'warm', flicker: 'none' },
  red_lamp: { level: 13, preset: 'red', flicker: 'emergency' },
  cool_lamp: { level: 14, preset: 'cool', flicker: 'none' },
};

function parseLightColor(value: LightColorPreset | string | undefined, fallback: LightColorPreset): [number, number, number] {
  if (!value) return [...PRESET_RGB[fallback]];
  if (value === 'warm' || value === 'cool' || value === 'red') {
    return [...PRESET_RGB[value]];
  }
  if (value.startsWith('#')) {
    const c = new THREE.Color(value);
    return [c.r, c.g, c.b];
  }
  return [...PRESET_RGB[fallback]];
}

function normalizeFlicker(f: LightFlickerMode | boolean | undefined, fallback: LightFlickerMode): LightFlickerMode {
  if (f === true) return 'emergency';
  if (f === false) return 'none';
  return f ?? fallback;
}

/**
 * Pure Minecraft-style voxel lighting engine:
 * - Flood-fill block light (0..15) with RGB color mixing (warm/cool/red)
 * - Flood-fill sky light (0..15) entering through open/window cells
 * - Smooth lighting + vertex Ambient Occlusion (AO) baked straight into BoxGeometry vertex colors
 * - Zero real-time Three.js shadows
 */
export class VoxelLightingEngine {
  private minX: number;
  private maxX: number;
  private minY: number;
  private maxY: number;
  private minZ: number;
  private maxZ: number;
  private sx: number;
  private sy: number;
  private sz: number;
  private total: number;

  private opaque: Uint8Array;
  private glass: Uint8Array;
  private skyLight: Uint8Array;
  private blockLight: Float32Array;
  private blockR: Float32Array;
  private blockG: Float32Array;
  private blockB: Float32Array;
  private sources: VoxelLightSource[] = [];
  private timeOfDay: TimeOfDay = 'night';
  private hasOpenSky: boolean;
  private registeredMeshes: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; isDoubleSided?: boolean; isEmissive?: boolean }> = [];
  private lastBakeKey = '';

  constructor(blocks: BlockData[], hasOpenSky = true) {
    this.hasOpenSky = hasOpenSky;

    let minX = 0;
    let maxX = 8;
    let minY = -1;
    let maxY = 5;
    let minZ = -2;
    let maxZ = 7;

    for (const b of blocks) {
      const ix = Math.round(b.x);
      const iy = Math.floor(b.y + 0.01);
      const iz = Math.round(b.z);
      if (ix < minX) minX = ix;
      if (ix > maxX) maxX = ix;
      if (iy < minY) minY = iy;
      if (iy > maxY) maxY = iy;
      if (iz < minZ) minZ = iz;
      if (iz > maxZ) maxZ = iz;
    }

    // Add 1-cell border padding for clean exterior sky flood
    this.minX = minX - 1;
    this.maxX = maxX + 1;
    this.minY = minY;
    this.maxY = maxY + 1;
    this.minZ = minZ - 1;
    this.maxZ = maxZ + 1;

    this.sx = this.maxX - this.minX + 1;
    this.sy = this.maxY - this.minY + 1;
    this.sz = this.maxZ - this.minZ + 1;
    this.total = this.sx * this.sy * this.sz;

    this.opaque = new Uint8Array(this.total);
    this.glass = new Uint8Array(this.total);
    this.skyLight = new Uint8Array(this.total);
    this.blockLight = new Float32Array(this.total);
    this.blockR = new Float32Array(this.total);
    this.blockG = new Float32Array(this.total);
    this.blockB = new Float32Array(this.total);

    this.populateFromBlocks(blocks);
    this.recompute();
  }

  private idx(x: number, y: number, z: number): number {
    return (y - this.minY) * this.sx * this.sz + (z - this.minZ) * this.sx + (x - this.minX);
  }

  private inBounds(x: number, y: number, z: number): boolean {
    return (
      x >= this.minX &&
      x <= this.maxX &&
      y >= this.minY &&
      y <= this.maxY &&
      z >= this.minZ &&
      z <= this.maxZ
    );
  }

  private populateFromBlocks(blocks: BlockData[]): void {
    this.opaque.fill(0);
    this.glass.fill(0);
    this.sources = [];

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const ix = Math.round(b.x);
      const iy = Math.floor(b.y + 0.01);
      const iz = Math.round(b.z);
      if (!this.inBounds(ix, iy, iz)) continue;

      const cellIdx = this.idx(ix, iy, iz);
      if (OPAQUE_TYPES.has(b.type)) {
        this.opaque[cellIdx] = 1;
      } else if (b.type === 'glass') {
        this.glass[cellIdx] = 1;
      }

      const def = DEFAULT_EMITTERS[b.type];
      const emitLevel = typeof b.lightLevel === 'number' ? Math.max(0, Math.min(15, b.lightLevel)) : def?.level ?? 0;
      if (emitLevel > 0) {
        const preset = def?.preset ?? 'warm';
        const color = parseLightColor(b.lightColor, preset);
        const flicker = normalizeFlicker(b.flicker, def?.flicker ?? 'none');
        this.sources.push({
          id: b.id ?? `${b.type}_${i}`,
          x: ix,
          y: iy,
          z: iz,
          baseLevel: emitLevel,
          color,
          flicker,
          phase: i * 1.73,
          currentMultiplier: 1.0,
        });
      }
    }
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    this.timeOfDay = timeOfDay;
    this.lastBakeKey = '';
  }

  public setBlockLightLevel(
    x: number,
    y: number,
    z: number,
    level: number,
    color?: LightColorPreset | string
  ): void {
    const ix = Math.round(x);
    const iy = Math.floor(y + 0.01);
    const iz = Math.round(z);
    const existing = this.sources.find((s) => s.x === ix && s.y === iy && s.z === iz);
    if (existing) {
      existing.baseLevel = Math.max(0, Math.min(15, level));
      if (color) existing.color = parseLightColor(color, 'warm');
    } else if (level > 0) {
      this.sources.push({
        id: `dyn_${ix}_${iy}_${iz}`,
        x: ix,
        y: iy,
        z: iz,
        baseLevel: Math.max(0, Math.min(15, level)),
        color: parseLightColor(color, 'warm'),
        flicker: 'none',
        phase: 0,
        currentMultiplier: 1.0,
      });
    }
    this.recompute();
    this.applyToAllMeshes();
  }

  public getStats(): {
    sourceCount: number;
    maxBlockLight: number;
    maxSkyLight: number;
    activeFlickers: number;
  } {
    let maxB = 0;
    let maxS = 0;
    for (let i = 0; i < this.total; i++) {
      if (this.blockLight[i] > maxB) maxB = this.blockLight[i];
      if (this.skyLight[i] > maxS) maxS = this.skyLight[i];
    }
    const activeFlickers = this.sources.filter((s) => s.flicker !== 'none').length;
    return {
      sourceCount: this.sources.length,
      maxBlockLight: Number(maxB.toFixed(1)),
      maxSkyLight: maxS,
      activeFlickers,
    };
  }

  public getSources(): VoxelLightSource[] {
    return this.sources;
  }

  /**
   * Computes 6-connected BFS flood fill for sky light (0..15) and colored block light (0..15).
   */
  public recompute(): void {
    this.skyLight.fill(0);
    this.blockLight.fill(0);
    this.blockR.fill(0);
    this.blockG.fill(0);
    this.blockB.fill(0);

    const queueX = new Int16Array(this.total * 2);
    const queueY = new Int16Array(this.total * 2);
    const queueZ = new Int16Array(this.total * 2);

    // 1. SKY LIGHT FLOOD FILL (enters through open top, exterior edges, and glass window panes)
    if (this.hasOpenSky) {
      let head = 0;
      let tail = 0;

      // Seed top layer and window/exterior glass faces
      for (let y = this.minY; y <= this.maxY; y++) {
        for (let z = this.minZ; z <= this.maxZ; z++) {
          for (let x = this.minX; x <= this.maxX; x++) {
            const isBorder =
              y === this.maxY ||
              z === this.minZ ||
              z === this.maxZ ||
              x === this.minX ||
              x === this.maxX;
            const id = this.idx(x, y, z);
            if ((isBorder && !this.opaque[id]) || this.glass[id]) {
              this.skyLight[id] = 15;
              queueX[tail] = x;
              queueY[tail] = y;
              queueZ[tail] = z;
              tail++;
            }
          }
        }
      }

      const dirs = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];

      while (head < tail) {
        const cx = queueX[head];
        const cy = queueY[head];
        const cz = queueZ[head];
        head++;
        const curLevel = this.skyLight[this.idx(cx, cy, cz)];
        if (curLevel <= 1) continue;

        for (let d = 0; d < 6; d++) {
          const nx = cx + dirs[d][0];
          const ny = cy + dirs[d][1];
          const nz = cz + dirs[d][2];
          if (!this.inBounds(nx, ny, nz)) continue;
          const nIdx = this.idx(nx, ny, nz);
          if (this.opaque[nIdx]) continue;
          // Straight downward open sky preserves level 15 in Minecraft
          const nextLevel =
            d === 3 && curLevel === 15 && !this.glass[nIdx] ? 15 : curLevel - 1;
          if (nextLevel > this.skyLight[nIdx]) {
            this.skyLight[nIdx] = nextLevel;
            if (tail < queueX.length) {
              queueX[tail] = nx;
              queueY[tail] = ny;
              queueZ[tail] = nz;
              tail++;
            }
          }
        }
      }
    }

    // 2. BLOCK LIGHT FLOOD FILL (separate pass per emitter to blend warm/cool/red RGB smoothly)
    const dirs = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    const tmpLevel = new Float32Array(this.total);

    for (const src of this.sources) {
      const effLevel = src.baseLevel * src.currentMultiplier;
      if (effLevel <= 0.1) continue;
      if (!this.inBounds(src.x, src.y, src.z)) continue;

      tmpLevel.fill(0);
      let head = 0;
      let tail = 0;

      const sIdx = this.idx(src.x, src.y, src.z);
      tmpLevel[sIdx] = effLevel;
      queueX[tail] = src.x;
      queueY[tail] = src.y;
      queueZ[tail] = src.z;
      tail++;

      while (head < tail) {
        const cx = queueX[head];
        const cy = queueY[head];
        const cz = queueZ[head];
        head++;
        const cl = tmpLevel[this.idx(cx, cy, cz)];
        if (cl <= 1.0) continue;
        const nl = cl - 1.0;

        for (let d = 0; d < 6; d++) {
          const nx = cx + dirs[d][0];
          const ny = cy + dirs[d][1];
          const nz = cz + dirs[d][2];
          if (!this.inBounds(nx, ny, nz)) continue;
          const nIdx = this.idx(nx, ny, nz);
          if (this.opaque[nIdx]) continue;
          if (nl > tmpLevel[nIdx]) {
            tmpLevel[nIdx] = nl;
            if (tail < queueX.length) {
              queueX[tail] = nx;
              queueY[tail] = ny;
              queueZ[tail] = nz;
              tail++;
            }
          }
        }
      }

      // Accumulate into global blockLight + RGB channels
      for (let i = 0; i < this.total; i++) {
        const l = tmpLevel[i];
        if (l <= 0) continue;
        if (l > this.blockLight[i]) this.blockLight[i] = l;
        // Nonlinear Minecraft-like curve so close lights pop cleanly
        const w = Math.pow(l / 15, 1.35);
        this.blockR[i] = Math.min(1.4, this.blockR[i] + src.color[0] * w);
        this.blockG[i] = Math.min(1.4, this.blockG[i] + src.color[1] * w);
        this.blockB[i] = Math.min(1.4, this.blockB[i] + src.color[2] * w);
      }
    }
  }

  public updateFlicker(elapsed: number): boolean {
    let dirty = false;
    const keyParts: string[] = [this.timeOfDay];

    for (const src of this.sources) {
      let mult = 1.0;
      if (src.flicker === 'subtle') {
        mult =
          0.92 +
          Math.sin(elapsed * 5.2 + src.phase) * 0.05 +
          Math.sin(elapsed * 11.7 + src.phase * 0.7) * 0.03;
      } else if (src.flicker === 'emergency') {
        // Sharp repeating industrial emergency flash + occasional stutter
        const cycle = (elapsed * 1.45 + src.phase * 0.25) % 1;
        const pulse = cycle < 0.42 ? 1.0 : cycle < 0.56 ? 0.14 : cycle < 0.66 ? 0.78 : 0.1;
        mult = pulse;
      }
      // Quantize slightly so we only re-bake vertex colors on real brightness steps
      const q = Math.round(mult * 10) / 10;
      if (Math.abs(q - src.currentMultiplier) >= 0.09) {
        src.currentMultiplier = q;
        dirty = true;
      }
      keyParts.push(String(src.currentMultiplier));
    }

    const bakeKey = keyParts.join('|');
    if (dirty || bakeKey !== this.lastBakeKey) {
      this.lastBakeKey = bakeKey;
      this.recompute();
      this.applyToAllMeshes();
      return true;
    }
    return false;
  }

  public isOpaque(x: number, y: number, z: number): boolean {
    const ix = Math.round(x);
    const iy = Math.floor(y + 0.01);
    const iz = Math.round(z);
    if (!this.inBounds(ix, iy, iz)) return false;
    return this.opaque[this.idx(ix, iy, iz)] === 1;
  }

  public sampleLightAt(x: number, y: number, z: number): VoxelLightSample {
    const ix = Math.round(x);
    const iy = Math.floor(y + 0.01);
    const iz = Math.round(z);
    if (!this.inBounds(ix, iy, iz)) {
      const sky = SKY_PRESETS[this.timeOfDay];
      return {
        sky: this.hasOpenSky ? 15 : 0,
        block: 0,
        r: Math.max(0.14, sky.color[0] * sky.intensity),
        g: Math.max(0.14, sky.color[1] * sky.intensity),
        b: Math.max(0.16, sky.color[2] * sky.intensity),
      };
    }

    const id = this.idx(ix, iy, iz);
    const skyLv = this.skyLight[id];
    const blockLv = this.blockLight[id];
    const skyPreset = SKY_PRESETS[this.timeOfDay];
    const skyNorm = Math.pow(skyLv / 15, 1.35) * skyPreset.intensity;

    // Combine ambient minimum + sky light + RGB block light (no pure pitch black void)
    const minAmb = this.hasOpenSky ? 0.075 : 0.055;
    const r = Math.min(1.0, Math.max(minAmb, skyPreset.color[0] * skyNorm + this.blockR[id]));
    const g = Math.min(1.0, Math.max(minAmb, skyPreset.color[1] * skyNorm + this.blockG[id]));
    const b = Math.min(1.0, Math.max(minAmb + 0.01, skyPreset.color[2] * skyNorm + this.blockB[id]));

    return { sky: skyLv, block: blockLv, r, g, b };
  }

  /**
   * Computes Minecraft corner AO multiplier (0.44..1.0) at a world vertex on a face with normal (nx,ny,nz).
   */
  private computeCornerAO(
    wx: number,
    wy: number,
    wz: number,
    nx: number,
    ny: number,
    nz: number
  ): number {
    // Tangent sample cell just outside the face
    const cx = Math.floor(wx + nx * 0.15 + 0.5);
    const cy = Math.floor(wy + ny * 0.15 + 0.01);
    const cz = Math.floor(wz + nz * 0.15 + 0.5);

    const sx = wx - (cx - 0.5) > 0.5 ? 1 : -1;
    const sy = wy - cy > 0.5 ? 1 : -1;
    const sz = wz - (cz - 0.5) > 0.5 ? 1 : -1;

    let side1 = 0;
    let side2 = 0;
    let corner = 0;

    if (Math.abs(ny) > 0.5) {
      side1 = this.isOpaque(cx + sx, cy, cz) ? 1 : 0;
      side2 = this.isOpaque(cx, cy, cz + sz) ? 1 : 0;
      corner = this.isOpaque(cx + sx, cy, cz + sz) ? 1 : 0;
    } else if (Math.abs(nx) > 0.5) {
      side1 = this.isOpaque(cx, cy + sy, cz) ? 1 : 0;
      side2 = this.isOpaque(cx, cy, cz + sz) ? 1 : 0;
      corner = this.isOpaque(cx, cy + sy, cz + sz) ? 1 : 0;
    } else {
      side1 = this.isOpaque(cx + sx, cy, cz) ? 1 : 0;
      side2 = this.isOpaque(cx, cy + sy, cz) ? 1 : 0;
      corner = this.isOpaque(cx + sx, cy + sy, cz) ? 1 : 0;
    }

    const aoIdx = side1 && side2 ? 0 : 3 - (side1 + side2 + corner);
    return AO_CURVE[aoIdx];
  }

  public registerMesh(
    mesh: THREE.Mesh,
    baseX: number,
    baseY: number,
    baseZ: number,
    isEmissive = false
  ): void {
    this.registeredMeshes.push({ mesh, baseX, baseY, baseZ, isEmissive });
  }

  public applyToAllMeshes(): void {
    const tmpPos = new THREE.Vector3();
    const tmpNorm = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();

    for (const entry of this.registeredMeshes) {
      const { mesh, isEmissive } = entry;
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
      const normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
      if (!posAttr || !normAttr) continue;

      let colorAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
      if (!colorAttr || colorAttr.count !== posAttr.count) {
        colorAttr = new THREE.BufferAttribute(new Float32Array(posAttr.count * 3), 3);
        geo.setAttribute('color', colorAttr);
      }

      mesh.updateWorldMatrix(true, false);
      mesh.getWorldQuaternion(tmpQuat);

      for (let i = 0; i < posAttr.count; i++) {
        if (isEmissive) {
          // Check owning source flicker brightness for glowing blocks
          tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
          const s = this.sampleLightAt(tmpPos.x, tmpPos.y, tmpPos.z);
          const boost = Math.max(0.25, Math.min(1.0, 0.35 + (s.block / 15) * 0.75));
          colorAttr.setXYZ(i, boost, boost, boost);
          continue;
        }

        tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
        tmpNorm.fromBufferAttribute(normAttr, i).applyQuaternion(tmpQuat).normalize();

        // Sample slightly outward along face normal (smooth lighting offset)
        const sx = tmpPos.x + tmpNorm.x * 0.25;
        const sy = tmpPos.y + tmpNorm.y * 0.25;
        const sz = tmpPos.z + tmpNorm.z * 0.25;

        const light = this.sampleLightAt(sx, sy, sz);
        const ao = this.computeCornerAO(tmpPos.x, tmpPos.y, tmpPos.z, tmpNorm.x, tmpNorm.y, tmpNorm.z);

        // Classic Minecraft directional face shade (top brightest, sides medium, bottom darkest)
        let faceShade = 0.88;
        if (tmpNorm.y > 0.5) faceShade = 1.0;
        else if (tmpNorm.y < -0.5) faceShade = 0.62;
        else if (Math.abs(tmpNorm.x) > 0.5) faceShade = 0.82;
        else if (Math.abs(tmpNorm.z) > 0.5) faceShade = 0.9;

        const mult = ao * faceShade;
        colorAttr.setXYZ(
          i,
          Math.min(1, light.r * mult),
          Math.min(1, light.g * mult),
          Math.min(1, light.b * mult)
        );
      }

      colorAttr.needsUpdate = true;
    }
  }
}
