import * as THREE from 'three';
import { ITEM_DEFINITIONS, type ItemDefinition } from './itemDefinitions';

export const MIN_ITEM_BRIGHTNESS = 0.35;

export interface BuiltItemHandle {
  def: ItemDefinition;
  group: THREE.Group;
  biteMeshes: Array<{ mesh: THREE.Mesh; biteMin: number }>;
  stackCopies: THREE.Group[];
  setBitesConsumed: (bites: number) => void;
  setStackCount: (count: number) => void;
  setLightTint: (r: number, g: number, b: number) => void;
  dispose: () => void;
}

interface CachedMatEntry {
  mat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
  emissive: boolean;
}

function buildSingleMeshGroup(
  def: ItemDefinition,
  matCache: Map<string, CachedMatEntry>,
  biteMeshes?: Array<{ mesh: THREE.Mesh; biteMin: number }>
): THREE.Group {
  const sub = new THREE.Group();
  for (const part of def.boxes) {
    const emissive = Boolean(part.emissive);
    const key = `${part.color}_${emissive}`;
    let entry = matCache.get(key);
    if (!entry) {
      const baseColor = new THREE.Color(part.color);
      const mat = new THREE.MeshBasicMaterial({
        color: baseColor.clone(),
      });
      entry = { mat, baseColor, emissive };
      matCache.set(key, entry);
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(part.w, part.h, part.d), entry.mat);
    mesh.position.set(part.x, part.y, part.z);
    mesh.userData.isEmissive = emissive;
    if (biteMeshes && typeof part.biteMin === 'number') {
      biteMeshes.push({ mesh, biteMin: part.biteMin });
    }
    sub.add(mesh);
  }
  return sub;
}

/**
 * Helper to apply minimum 35% light tint to any movable world prop (e.g. world mug).
 */
export function applyPropLightTint(obj: THREE.Object3D, r: number, g: number, b: number): void {
  const cr = Math.max(MIN_ITEM_BRIGHTNESS, Math.min(1.05, r));
  const cg = Math.max(MIN_ITEM_BRIGHTNESS, Math.min(1.05, g));
  const cb = Math.max(MIN_ITEM_BRIGHTNESS, Math.min(1.05, b));

  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.userData.isEmissive) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshBasicMaterial) {
        if (!mat.userData.baseColor) {
          mat.userData.baseColor = mat.color.clone();
        }
        const base = mat.userData.baseColor as THREE.Color;
        mat.color.setRGB(base.r * cr, base.g * cg, base.b * cb);
      }
    }
  });
}

/**
 * Builds a strictly cubic Three.js item mesh directly from its data definition.
 * Supports bite stages (bread), fanned multi-item stacks, and min-35% light tinting.
 */
export function buildDataItem(itemId: string): BuiltItemHandle | null {
  const def = ITEM_DEFINITIONS[itemId];
  if (!def) return null;

  const group = new THREE.Group();
  group.name = `item_${itemId}`;
  group.userData.itemId = itemId;
  group.userData.isItemObject = true;

  const matCache = new Map<string, CachedMatEntry>();
  const biteMeshes: Array<{ mesh: THREE.Mesh; biteMin: number }> = [];
  const stackCopies: THREE.Group[] = [];

  const primary = buildSingleMeshGroup(def, matCache, biteMeshes);
  group.add(primary);
  stackCopies.push(primary);

  if (def.stackable && def.maxStack && def.maxStack > 1) {
    const offsets = def.stackOffsets ?? [];
    for (let i = 1; i < def.maxStack; i++) {
      const copy = buildSingleMeshGroup(def, matCache);
      const off = offsets[i] ?? { pos: [i * 0.04, i * 0.015, 0], rot: [0, 0, -i * 0.14] };
      copy.position.set(off.pos[0], off.pos[1], off.pos[2]);
      copy.rotation.set(off.rot[0], off.rot[1], off.rot[2]);
      copy.visible = false;
      group.add(copy);
      stackCopies.push(copy);
    }
  }

  return {
    def,
    group,
    biteMeshes,
    stackCopies,
    setBitesConsumed: (bites: number) => {
      if (!def.maxBites || biteMeshes.length === 0) return;
      const remaining = Math.max(0, def.maxBites - bites);
      for (const bm of biteMeshes) {
        bm.mesh.visible = bm.biteMin < remaining;
      }
    },
    setStackCount: (count: number) => {
      const visibleCount = Math.max(1, Math.min(stackCopies.length, Math.floor(count)));
      for (let i = 0; i < stackCopies.length; i++) {
        stackCopies[i].visible = i < visibleCount;
      }
    },
    setLightTint: (r: number, g: number, b: number) => {
      const cr = Math.max(MIN_ITEM_BRIGHTNESS, Math.min(1.05, r));
      const cg = Math.max(MIN_ITEM_BRIGHTNESS, Math.min(1.05, g));
      const cb = Math.max(MIN_ITEM_BRIGHTNESS, Math.min(1.05, b));
      for (const entry of matCache.values()) {
        if (entry.emissive) continue;
        entry.mat.color.setRGB(
          entry.baseColor.r * cr,
          entry.baseColor.g * cg,
          entry.baseColor.b * cb
        );
      }
    },
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      for (const entry of matCache.values()) entry.mat.dispose();
      matCache.clear();
    },
  };
}
