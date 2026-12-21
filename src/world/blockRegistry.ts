import * as THREE from 'three';
import type { BlockData } from './types';

export interface BlockMaterialSet {
  getMaterial: (key: string, options?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  getEmissiveMaterial: (key: string, color: number, intensity: number) => THREE.MeshStandardMaterial;
  getGlassMaterial: () => THREE.MeshStandardMaterial;
}

export type BlockBuilderFn = (block: BlockData, mats: BlockMaterialSet) => THREE.Object3D;

function createUnitBox(
  key: string,
  mats: BlockMaterialSet,
  w = 1,
  h = 1,
  d = 1,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mats.getMaterial(key));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/**
 * Registry of all supported voxel block types.
 * To add a new block type:
 * 1. Add a texture key in texturePacks.ts (or supply <type>.png in your texture pack folder).
 * 2. Register a builder function below.
 */
export const BLOCK_BUILDERS: Record<string, BlockBuilderFn> = {
  oak_planks: (_block, mats) => createUnitBox('oak_planks', mats, 1, 1, 1, false, true),

  stone_brick: (_block, mats) => createUnitBox('stone_brick', mats, 1, 1, 1, true, true),

  plaster_wall: (_block, mats) => createUnitBox('plaster_wall', mats, 1, 1, 1, true, true),

  ceiling_tile: (_block, mats) => createUnitBox('ceiling_tile', mats, 1, 1, 1, false, true),

  bookshelf: (_block, mats) => {
    const group = new THREE.Group();
    const box = createUnitBox('bookshelf', mats, 0.96, 1, 0.42, true, true);
    box.position.set(0, 0, -0.25);
    group.add(box);
    return group;
  },

  rug: (_block, mats) => {
    const mesh = createUnitBox('rug', mats, 1, 0.03, 1, false, true);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
    return mesh;
  },

  window_frame: (block, mats) => {
    if (block.variant === 'sill') {
      const group = new THREE.Group();
      const sill = createUnitBox('window_frame', mats, 3.24, 0.14, 0.34, true, true);
      group.add(sill);
      const topBar = createUnitBox('window_frame', mats, 3.24, 0.12, 0.24, true, true);
      topBar.position.set(0, 2.02, -0.02);
      group.add(topBar);
      const leftBar = createUnitBox('window_frame', mats, 0.12, 2.08, 0.24, true, true);
      leftBar.position.set(-1.56, 1.01, -0.02);
      group.add(leftBar);
      const rightBar = createUnitBox('window_frame', mats, 0.12, 2.08, 0.24, true, true);
      rightBar.position.set(1.56, 1.01, -0.02);
      group.add(rightBar);
      // Central vertical mullion
      const mullion = createUnitBox('window_frame', mats, 0.08, 2.0, 0.12, true, true);
      mullion.position.set(-0.5, 1.0, -0.06);
      group.add(mullion);
      const mullion2 = createUnitBox('window_frame', mats, 0.08, 2.0, 0.12, true, true);
      mullion2.position.set(0.5, 1.0, -0.06);
      group.add(mullion2);
      return group;
    }
    return createUnitBox('window_frame', mats, 1, 1, 1, true, true);
  },

  glass: (_block, mats) => {
    const geo = new THREE.BoxGeometry(1, 1, 0.08);
    const mesh = new THREE.Mesh(geo, mats.getGlassMaterial());
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 2;
    return mesh;
  },

  /** Composite voxel desk (2.8 wide x 0.90 tall x 0.95 deep, pivot at bottom-center y=0) */
  desk: (_block, mats) => {
    const group = new THREE.Group();
    // Tabletop (top at y = 0.90)
    const top = createUnitBox('desk', mats, 2.75, 0.12, 0.96, true, true);
    top.position.set(0, 0.84, 0);
    group.add(top);

    // Apron rail under tabletop
    const apron = createUnitBox('window_frame', mats, 2.52, 0.12, 0.72, true, true);
    apron.position.set(0, 0.72, -0.04);
    group.add(apron);

    // Four sturdy wooden legs grounded at y = 0
    const legGeo = new THREE.BoxGeometry(0.14, 0.78, 0.14);
    const legMat = mats.getMaterial('window_frame');
    const offsets = [
      [-1.22, -0.34],
      [1.22, -0.34],
      [-1.22, 0.34],
      [1.22, 0.34],
    ];
    for (const [lx, lz] of offsets) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, 0.39, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      group.add(leg);
    }

    // Small voxel drawer box on left side
    const drawer = createUnitBox('chair', mats, 0.62, 0.32, 0.76, true, true);
    drawer.position.set(-0.88, 0.56, 0.02);
    group.add(drawer);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.05, 0.06),
      mats.getMaterial('lamp_frame', { metalness: 0.7, roughness: 0.3 })
    );
    handle.position.set(-0.88, 0.56, 0.42);
    group.add(handle);

    // Flat voxel notebook/datapad resting on center of desk
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.035, 0.32),
      mats.getMaterial('chair_cushion', { roughness: 0.85 })
    );
    pad.position.set(-0.1, 0.918, 0.08);
    pad.rotation.y = -0.14;
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);

    return group;
  },

  /** Composite voxel chair (seat top at y = 0.50, backrest at local -Z, facing local +Z) */
  chair: (_block, mats) => {
    const group = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.1, 0.42, 0.1);
    const woodMat = mats.getMaterial('chair');
    const offsets = [
      [-0.24, -0.24],
      [0.24, -0.24],
      [-0.24, 0.24],
      [0.24, 0.24],
    ];
    for (const [lx, lz] of offsets) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, 0.21, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      group.add(leg);
    }

    // Wooden seat base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), woodMat);
    base.position.set(0, 0.44, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Soft pixel cushion (top at y = 0.51)
    const cushion = createUnitBox('chair_cushion', mats, 0.56, 0.04, 0.54, true, true);
    cushion.position.set(0, 0.495, 0.01);
    group.add(cushion);

    // Backrest posts on -Z side (so when rotated 180°, backrest is on +Z facing away from desk)
    const postGeo = new THREE.BoxGeometry(0.09, 0.68, 0.09);
    const leftPost = new THREE.Mesh(postGeo, woodMat);
    leftPost.position.set(-0.24, 0.82, -0.25);
    leftPost.castShadow = true;
    group.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, woodMat);
    rightPost.position.set(0.24, 0.82, -0.25);
    rightPost.castShadow = true;
    group.add(rightPost);

    // Backrest slats
    const topSlat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.07), woodMat);
    topSlat.position.set(0, 1.0, -0.25);
    topSlat.castShadow = true;
    group.add(topSlat);

    const midSlat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.06), woodMat);
    midSlat.position.set(0, 0.72, -0.25);
    midSlat.castShadow = true;
    group.add(midSlat);

    return group;
  },

  /** Composite voxel coffee mug (pivot at bottom-center y = 0) */
  mug: (_block, mats) => {
    const group = new THREE.Group();
    const body = createUnitBox('mug', mats, 0.22, 0.24, 0.22, true, true);
    body.position.set(0, 0.12, 0);
    group.add(body);

    const coffee = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.03, 0.16),
      mats.getMaterial('mug_coffee', { roughness: 0.25, metalness: 0.1 })
    );
    coffee.position.set(0, 0.23, 0);
    group.add(coffee);

    // Voxel handle on +X side
    const handleMat = mats.getMaterial('mug');
    const hTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.05), handleMat);
    hTop.position.set(0.14, 0.18, 0);
    const hBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.05), handleMat);
    hBot.position.set(0.14, 0.07, 0);
    const hSide = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.05), handleMat);
    hSide.position.set(0.165, 0.125, 0);
    group.add(hTop, hBot, hSide);

    return group;
  },

  /** Composite Minecraft-style desk lantern (pivot at bottom-center y = 0) */
  lamp: (_block, mats) => {
    const group = new THREE.Group();
    const frameMat = mats.getMaterial('lamp_frame', { metalness: 0.65, roughness: 0.35 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), frameMat);
    base.position.set(0, 0.03, 0);
    base.castShadow = true;
    group.add(base);

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.26, 0.2),
      mats.getEmissiveMaterial('lamp_core', 0xffb347, 2.2)
    );
    core.position.set(0, 0.19, 0);
    group.add(core);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.3), frameMat);
    cap.position.set(0, 0.355, 0);
    cap.castShadow = true;
    group.add(cap);

    const topKnob = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), frameMat);
    topKnob.position.set(0, 0.42, 0);
    group.add(topKnob);

    // Corner cage struts
    const strutGeo = new THREE.BoxGeometry(0.04, 0.28, 0.04);
    for (const [sx, sz] of [
      [-0.11, -0.11],
      [0.11, -0.11],
      [-0.11, 0.11],
      [0.11, 0.11],
    ]) {
      const strut = new THREE.Mesh(strutGeo, frameMat);
      strut.position.set(sx, 0.19, sz);
      group.add(strut);
    }

    return group;
  },
};

export const REGISTERED_BLOCK_TYPES = Object.keys(BLOCK_BUILDERS);
