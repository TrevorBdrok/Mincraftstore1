import * as THREE from 'three';

export type CubicParticleKind = 'sparks' | 'steam' | 'crumbs' | 'dust' | 'smoke';

export interface CubicParticleEmitter {
  id: string;
  kind: CubicParticleKind;
  origin: [number, number, number];
  startTime: number;
  endTime: number;
  /** Optional movement direction hint (e.g. walk velocity XZ) */
  dir?: [number, number, number];
  intensity?: number;
}

interface PooledCube {
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
}

const MAX_POOL_SIZE = 160;

/** Deterministic pseudo-random float in [0, 1) from integer seeds. */
function hash01(a: number, b: number, c: number): number {
  let n = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b ^ 0xc2b2ae35, 0x27d4eb2f) + Math.imul(c, 0x165667b1);
  n ^= n >>> 15;
  n = Math.imul(n, 0x2c1b3c6d);
  n ^= n >>> 12;
  return ((n >>> 0) % 100000) / 100000;
}

function hashIdSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PARTICLE_COLORS: Record<CubicParticleKind, number[]> = {
  sparks: [0xfff3a1, 0xfbbf24, 0xf97316, 0xffe066],
  steam: [0xf1f5f9, 0xe2e8f0, 0xcbd5e1],
  crumbs: [0xc68642, 0xa8642a, 0xdba55a, 0x8b4e1e],
  dust: [0xa8a29e, 0x948d85, 0xc2b8ad],
  smoke: [0x64748b, 0x475569, 0x94a3b8],
};

/**
 * Strictly cubic (THREE.BoxGeometry only) deterministic particle system.
 * Evaluates pure as a function of (timeSec, emitters) so parallel workers and
 * 1/30s offline stepping produce identical frames on every seek.
 */
export class CubicParticleSystem {
  public readonly group = new THREE.Group();
  private sharedGeo: THREE.BoxGeometry;
  private pool: PooledCube[] = [];

  constructor() {
    this.group.name = 'cubic_particles';
    this.group.userData.isParticleGroup = true;
    this.sharedGeo = new THREE.BoxGeometry(1, 1, 1);

    for (let i = 0; i < MAX_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        depthWrite: true,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.visible = false;
      mesh.userData.isParticle = true;
      mesh.userData.excludeFromIdPass = true;
      this.group.add(mesh);
      this.pool.push({ mesh });
    }
  }

  public update(timeSec: number, emitters: CubicParticleEmitter[]): void {
    let cursor = 0;

    for (let ei = 0; ei < emitters.length; ei++) {
      const em = emitters[ei];
      if (timeSec < em.startTime - 0.01) continue;

      const intensity = Math.max(0.4, Math.min(2.0, em.intensity ?? 1));
      const baseSeed = hashIdSeed(em.id) ^ (ei * 97);
      const colors = PARTICLE_COLORS[em.kind];
      const [ox, oy, oz] = em.origin;

      // Determine particle count & lifecycle per kind
      let spawnRate = 10;
      let life = 0.7;
      let maxParticles = 18;
      if (em.kind === 'sparks') {
        spawnRate = 26 * intensity;
        life = 0.55;
        maxParticles = 28;
      } else if (em.kind === 'steam') {
        spawnRate = 4.5 * intensity;
        life = 1.65;
        maxParticles = 12;
      } else if (em.kind === 'crumbs') {
        spawnRate = 18 * intensity;
        life = 0.65;
        maxParticles = 18;
      } else if (em.kind === 'dust') {
        spawnRate = 10 * intensity;
        life = 0.72;
        maxParticles = 14;
      } else if (em.kind === 'smoke') {
        spawnRate = 5.5 * intensity;
        life = 2.0;
        maxParticles = 16;
      }

      const activeEnd = em.endTime + life;
      if (timeSec > activeEnd) continue;

      const spawnDuration = Math.max(0.08, em.endTime - em.startTime);
      const totalSpawned = Math.min(180, Math.ceil(spawnDuration * spawnRate));
      const windowEnd = Math.min(timeSec, em.endTime);
      const latestIdx = Math.min(totalSpawned - 1, Math.floor((windowEnd - em.startTime) * spawnRate));
      const earliestIdx = Math.max(0, latestIdx - maxParticles);

      for (let idx = earliestIdx; idx <= latestIdx; idx++) {
        if (cursor >= MAX_POOL_SIZE) break;
        const spawnT = em.startTime + idx / spawnRate;
        if (spawnT > em.endTime || spawnT > timeSec) continue;
        const age = timeSec - spawnT;
        const pLife = life * (0.72 + 0.45 * hash01(baseSeed, idx, 1));
        if (age < 0 || age > pLife) continue;

        const u = age / pLife; // 0..1
        const r1 = hash01(baseSeed, idx, 2);
        const r2 = hash01(baseSeed, idx, 3);
        const r3 = hash01(baseSeed, idx, 4);
        const r4 = hash01(baseSeed, idx, 5);

        const cube = this.pool[cursor++];
        cube.mesh.visible = true;
        cube.mesh.material.color.setHex(colors[idx % colors.length]);

        let px = ox;
        let py = oy;
        let pz = oz;
        let size = 0.05;
        let opacity = 1;

        if (em.kind === 'sparks') {
          const ang = r1 * Math.PI * 2;
          const spd = 0.85 + r2 * 1.95;
          const vy0 = 0.65 + r3 * 1.85;
          px = ox + Math.cos(ang) * spd * age;
          pz = oz + Math.sin(ang) * spd * age;
          py = oy + vy0 * age - 4.2 * age * age;
          size = (0.048 + r4 * 0.032) * (1 - u * 0.68);
          opacity = Math.max(0, 1 - u * u);
          cube.mesh.rotation.set(age * 9 * r1, age * 11 * r2, 0);
        } else if (em.kind === 'steam') {
          const driftX = (r1 - 0.5) * 0.24 + Math.sin(age * 2.8 + r2 * 6) * 0.04;
          const driftZ = (r3 - 0.5) * 0.24;
          px = ox + driftX * age;
          pz = oz + driftZ * age;
          py = oy + age * (0.42 + r4 * 0.22);
          size = (0.065 + r2 * 0.035) * (0.6 + u * 0.85);
          opacity = Math.max(0, (u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8) * 0.68);
          cube.mesh.rotation.set(0, age * 0.7 * (r1 - 0.5), 0);
        } else if (em.kind === 'crumbs') {
          const ang = r1 * Math.PI * 2;
          const spd = 0.28 + r2 * 0.72;
          const vy0 = 0.35 + r3 * 0.75;
          px = ox + Math.cos(ang) * spd * age;
          pz = oz + Math.sin(ang) * spd * age;
          py = Math.max(0.02, oy + vy0 * age - 4.5 * age * age);
          size = 0.034 + r4 * 0.022;
          opacity = Math.max(0, 1 - Math.max(0, (u - 0.65) / 0.35));
          cube.mesh.rotation.set(age * 6 * r1, age * 5 * r2, age * 4 * r3);
        } else if (em.kind === 'dust') {
          const dx = em.dir ? -em.dir[0] : 0;
          const dz = em.dir ? -em.dir[2] : 0;
          const spreadAng = r1 * Math.PI * 2;
          const rad = 0.12 + r2 * 0.22;
          px = ox + (Math.cos(spreadAng) * rad + dx * 0.55) * age * 1.4;
          pz = oz + (Math.sin(spreadAng) * rad + dz * 0.55) * age * 1.4;
          py = Math.max(0.03, oy + age * (0.28 + r3 * 0.22));
          size = (0.055 + r4 * 0.035) * (0.7 + u * 0.75);
          opacity = Math.max(0, (1 - u) * 0.62);
          cube.mesh.rotation.set(0, spreadAng + age, 0);
        } else {
          // smoke
          const driftX = (r1 - 0.5) * 0.35 + Math.sin(age * 2.0 + r2 * 5) * 0.08;
          const driftZ = (r3 - 0.5) * 0.35;
          px = ox + driftX * age;
          pz = oz + driftZ * age;
          py = oy + age * (0.52 + r4 * 0.28);
          size = (0.095 + r2 * 0.06) * (0.75 + u * 1.1);
          opacity = Math.max(0, (u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82) * 0.55);
          cube.mesh.rotation.set(age * 0.4, age * 0.6, 0);
        }

        cube.mesh.position.set(px, py, pz);
        cube.mesh.scale.setScalar(Math.max(0.01, size));
        cube.mesh.material.opacity = opacity;
        cube.mesh.material.transparent = opacity < 0.99;
      }
    }

    for (let i = cursor; i < MAX_POOL_SIZE; i++) {
      if (this.pool[i].mesh.visible) {
        this.pool[i].mesh.visible = false;
      }
    }
  }

  public getVisibleCount(): number {
    let n = 0;
    for (const c of this.pool) if (c.mesh.visible) n++;
    return n;
  }

  public dispose(): void {
    this.sharedGeo.dispose();
    for (const c of this.pool) {
      c.mesh.material.dispose();
      this.group.remove(c.mesh);
    }
    this.pool = [];
  }
}
