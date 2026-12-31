import * as THREE from 'three';
import type { BlockData } from './types';
import { MULTI_FACE_BLOCKS } from './vanillaTextureMap';

export interface BlockMaterialSet {
  getMaterial: (key: string, options?: THREE.MeshBasicMaterialParameters) => THREE.MeshBasicMaterial;
  getEmissiveMaterial: (key: string, color: number) => THREE.MeshBasicMaterial;
  getFlatColorMaterial: (color: number, vertexColors?: boolean) => THREE.MeshBasicMaterial;
  getGlassMaterial: () => THREE.MeshBasicMaterial;
  getDoorMaterial: (key: string) => THREE.MeshBasicMaterial;
}

export type BlockBuilderFn = (block: BlockData, mats: BlockMaterialSet) => THREE.Object3D;

function createUnitBox(
  key: string,
  mats: BlockMaterialSet,
  w = 1,
  h = 1,
  d = 1
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  return new THREE.Mesh(geo, mats.getMaterial(key));
}

function createColoredBox(
  color: number,
  w: number,
  h: number,
  d: number,
  mats: BlockMaterialSet,
  emissive = false
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mats.getFlatColorMaterial(color, !emissive));
  if (emissive) mesh.userData.isEmissive = true;
  return mesh;
}

/**
 * Creates a cube with distinct top / side / bottom materials (e.g. grass_block, oak_log).
 * BoxGeometry material indices: [0:+X, 1:-X, 2:+Y(top), 3:-Y(bottom), 4:+Z, 5:-Z]
 */
function createMultiFaceBox(blockType: string, mats: BlockMaterialSet): THREE.Mesh {
  const def = MULTI_FACE_BLOCKS[blockType];
  const geo = new THREE.BoxGeometry(1, 1, 1);
  if (!def) {
    return new THREE.Mesh(geo, mats.getMaterial(blockType));
  }
  const sideMat = mats.getMaterial(def.side);
  const topMat = mats.getMaterial(def.top);
  const bottomMat = mats.getMaterial(def.bottom);
  return new THREE.Mesh(geo, [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat]);
}

/**
 * Registry of all supported cubic voxel block types (strictly BoxGeometry, no real shadows).
 */
export const BLOCK_BUILDERS: Record<string, BlockBuilderFn> = {
  oak_planks: (_block, mats) => createUnitBox('oak_planks', mats),
  stone: (_block, mats) => createUnitBox('stone', mats),
  stone_brick: (_block, mats) => createUnitBox('stone_brick', mats),
  cobblestone: (_block, mats) => createUnitBox('cobblestone', mats),
  dirt: (_block, mats) => createUnitBox('dirt', mats),
  grass_block: (_block, mats) => createMultiFaceBox('grass_block', mats),
  oak_log: (_block, mats) => createMultiFaceBox('oak_log', mats),
  plaster_wall: (_block, mats) => createUnitBox('plaster_wall', mats),
  ceiling_tile: (_block, mats) => createUnitBox('ceiling_tile', mats),

  step_block: (_block, mats) => {
    const mesh = createUnitBox('oak_planks', mats, 1, 0.5, 1);
    mesh.position.y = -0.25;
    return mesh;
  },

  glowstone: (_block, mats) => {
    const mesh = createColoredBox(0xffdf85, 1, 1, 1, mats, true);
    mesh.userData.isEmissive = true;
    return mesh;
  },

  torch: (_block, mats) => {
    const group = new THREE.Group();
    // Wooden cubic stick
    const stick = createColoredBox(0x6b4b2a, 0.12, 0.56, 0.12, mats);
    stick.position.set(0, 0.28, 0);
    group.add(stick);
    // Glowing cubic flame tip
    const flame = createColoredBox(0xffb833, 0.16, 0.16, 0.16, mats, true);
    flame.position.set(0, 0.62, 0);
    flame.userData.isEmissive = true;
    const core = createColoredBox(0xfff1a8, 0.1, 0.1, 0.1, mats, true);
    core.position.set(0, 0.62, 0);
    core.userData.isEmissive = true;
    group.add(flame, core);
    return group;
  },

  red_lamp: (_block, mats) => {
    const group = new THREE.Group();
    const housing = createColoredBox(0x282b33, 0.44, 0.2, 0.44, mats);
    housing.position.set(0, 0.1, 0);
    const bulb = createColoredBox(0xff3b30, 0.32, 0.18, 0.32, mats, true);
    bulb.position.set(0, -0.05, 0);
    bulb.userData.isEmissive = true;
    group.add(housing, bulb);
    return group;
  },

  cool_lamp: (_block, mats) => {
    const group = new THREE.Group();
    const housing = createColoredBox(0x3a414d, 0.52, 0.14, 0.52, mats);
    housing.position.set(0, 0.08, 0);
    const panel = createColoredBox(0x9bd6ff, 0.42, 0.08, 0.42, mats, true);
    panel.position.set(0, -0.01, 0);
    panel.userData.isEmissive = true;
    group.add(housing, panel);
    return group;
  },

  bed: (_block, mats) => {
    const group = new THREE.Group();
    const legColor = 0x5c3e24;
    for (const [lx, lz] of [
      [-0.4, -0.82],
      [0.4, -0.82],
      [-0.4, 0.82],
      [0.4, 0.82],
    ]) {
      const leg = createColoredBox(legColor, 0.14, 0.24, 0.14, mats);
      leg.position.set(lx, 0.12, lz);
      group.add(leg);
    }
    const base = createColoredBox(0x6e4a2b, 0.98, 0.14, 1.88, mats);
    base.position.set(0, 0.28, 0);
    const blanket = createColoredBox(0xb3332d, 0.96, 0.24, 1.4, mats);
    blanket.position.set(0, 0.46, 0.22);
    const sheet = createColoredBox(0xe8e4da, 0.96, 0.24, 0.48, mats);
    sheet.position.set(0, 0.46, -0.7);
    const pillow = createColoredBox(0xf5f2ea, 0.72, 0.14, 0.34, mats);
    pillow.position.set(0, 0.62, -0.72);
    group.add(base, blanket, sheet, pillow);
    return group;
  },

  bookshelf: (_block, mats) => {
    const group = new THREE.Group();
    const box = createUnitBox('bookshelf', mats, 0.96, 1, 0.42);
    box.position.set(0, 0, -0.25);
    group.add(box);
    return group;
  },

  rug: (_block, mats) => {
    const mesh = createUnitBox('rug', mats, 1, 0.03, 1);
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
    return mesh;
  },

  window_frame: (block, mats) => {
    if (block.variant === 'sill') {
      const group = new THREE.Group();
      const sill = createUnitBox('window_frame', mats, 3.24, 0.14, 0.34);
      group.add(sill);
      const topBar = createUnitBox('window_frame', mats, 3.24, 0.12, 0.24);
      topBar.position.set(0, 2.02, -0.02);
      group.add(topBar);
      const leftBar = createUnitBox('window_frame', mats, 0.12, 2.08, 0.24);
      leftBar.position.set(-1.56, 1.01, -0.02);
      group.add(leftBar);
      const rightBar = createUnitBox('window_frame', mats, 0.12, 2.08, 0.24);
      rightBar.position.set(1.56, 1.01, -0.02);
      group.add(rightBar);
      const mullion = createUnitBox('window_frame', mats, 0.08, 2.0, 0.12);
      mullion.position.set(-0.5, 1.0, -0.06);
      group.add(mullion);
      const mullion2 = createUnitBox('window_frame', mats, 0.08, 2.0, 0.12);
      mullion2.position.set(0.5, 1.0, -0.06);
      group.add(mullion2);
      return group;
    }
    return createUnitBox('window_frame', mats);
  },

  glass: (_block, mats) => {
    const geo = new THREE.BoxGeometry(1, 1, 0.08);
    const mesh = new THREE.Mesh(geo, mats.getGlassMaterial());
    mesh.renderOrder = 2;
    mesh.userData.skipVertexColor = true;
    return mesh;
  },

  /** Cubic 2-block tall wooden Minecraft door (pivot at bottom-center y = 0; hinged panel swings cleanly) */
  door: (_block, mats) => {
    const group = new THREE.Group();
    const hinge = new THREE.Group();
    hinge.name = 'door_hinge';
    hinge.position.set(-0.5, 0, 0);

    const bottom = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.14), mats.getDoorMaterial('door_bottom'));
    bottom.position.set(0.5, 0.5, 0);
    hinge.add(bottom);

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.14), mats.getDoorMaterial('door_top'));
    top.position.set(0.5, 1.5, 0);
    hinge.add(top);

    group.add(hinge);
    group.userData.doorHinge = hinge;

    const frameMat = mats.getMaterial('window_frame');
    const postGeo = new THREE.BoxGeometry(0.1, 2.08, 0.22);
    const leftPost = new THREE.Mesh(postGeo, frameMat);
    leftPost.position.set(-0.52, 1.04, 0);
    const rightPost = new THREE.Mesh(postGeo, frameMat);
    rightPost.position.set(0.52, 1.04, 0);
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.1, 0.22), frameMat);
    header.position.set(0, 2.04, 0);
    group.add(leftPost, rightPost, header);
    return group;
  },

  desk: (_block, mats) => {
    const group = new THREE.Group();
    const top = createUnitBox('desk', mats, 2.75, 0.12, 0.96);
    top.position.set(0, 0.84, 0);
    group.add(top);

    const apron = createUnitBox('window_frame', mats, 2.52, 0.12, 0.72);
    apron.position.set(0, 0.72, -0.04);
    group.add(apron);

    const legGeo = new THREE.BoxGeometry(0.14, 0.78, 0.14);
    const legMat = mats.getMaterial('window_frame');
    for (const [lx, lz] of [
      [-1.22, -0.34],
      [1.22, -0.34],
      [-1.22, 0.34],
      [1.22, 0.34],
    ]) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, 0.39, lz);
      group.add(leg);
    }

    const drawer = createUnitBox('chair', mats, 0.62, 0.32, 0.76);
    drawer.position.set(-0.88, 0.56, 0.02);
    group.add(drawer);
    const handle = createColoredBox(0x6e7682, 0.18, 0.05, 0.06, mats);
    handle.position.set(-0.88, 0.56, 0.42);
    group.add(handle);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.035, 0.32),
      mats.getMaterial('chair_cushion')
    );
    pad.position.set(-0.1, 0.918, 0.08);
    pad.rotation.y = -0.14;
    group.add(pad);

    return group;
  },

  chair: (_block, mats) => {
    const group = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.1, 0.42, 0.1);
    const woodMat = mats.getMaterial('chair');
    for (const [lx, lz] of [
      [-0.24, -0.24],
      [0.24, -0.24],
      [-0.24, 0.24],
      [0.24, 0.24],
    ]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, 0.21, lz);
      group.add(leg);
    }

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), woodMat);
    base.position.set(0, 0.44, 0);
    group.add(base);

    const cushion = createUnitBox('chair_cushion', mats, 0.56, 0.04, 0.54);
    cushion.position.set(0, 0.495, 0.01);
    group.add(cushion);

    const postGeo = new THREE.BoxGeometry(0.09, 0.68, 0.09);
    const leftPost = new THREE.Mesh(postGeo, woodMat);
    leftPost.position.set(-0.24, 0.82, -0.25);
    const rightPost = new THREE.Mesh(postGeo, woodMat);
    rightPost.position.set(0.24, 0.82, -0.25);

    const topSlat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.07), woodMat);
    topSlat.position.set(0, 1.0, -0.25);
    const midSlat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.06), woodMat);
    midSlat.position.set(0, 0.72, -0.25);
    group.add(leftPost, rightPost, topSlat, midSlat);

    return group;
  },

  mug: (_block, mats) => {
    const group = new THREE.Group();
    const mugMat = mats.getMaterial('mug', { vertexColors: false });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), mugMat);
    body.position.set(0, 0.12, 0);
    group.add(body);

    const coffee = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.03, 0.16),
      mats.getMaterial('mug_coffee', { vertexColors: false })
    );
    coffee.position.set(0, 0.23, 0);
    group.add(coffee);

    const handleMat = mugMat;
    const hTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.05), handleMat);
    hTop.position.set(0.14, 0.18, 0);
    const hBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.05), handleMat);
    hBot.position.set(0.14, 0.07, 0);
    const hSide = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.05), handleMat);
    hSide.position.set(0.165, 0.125, 0);
    group.add(hTop, hBot, hSide);

    return group;
  },

  lamp: (_block, mats) => {
    const group = new THREE.Group();
    const frameMat = mats.getMaterial('lamp_frame');

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), frameMat);
    base.position.set(0, 0.03, 0);
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.26, 0.2),
      mats.getEmissiveMaterial('lamp_core', 0xffc060)
    );
    core.position.set(0, 0.19, 0);
    core.userData.isEmissive = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.3), frameMat);
    cap.position.set(0, 0.355, 0);
    const topKnob = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), frameMat);
    topKnob.position.set(0, 0.42, 0);
    group.add(base, core, cap, topKnob);

    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xd8eef8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.24), glassMat);
    glass.position.set(0, 0.19, 0);
    glass.renderOrder = 2;
    glass.userData.skipVertexColor = true;
    glass.userData.isGlassHousing = true;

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
    group.add(glass);

    return group;
  },

  /** Wall-mounted glass lamp fixture with bracket, frame, glass housing & glowing bulb (NOT a torch) */
  wall_lamp: (_block, mats) => {
    const group = new THREE.Group();
    const frameMat = mats.getMaterial('lamp_frame');

    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.06), frameMat);
    backplate.position.set(0, 0.24, -0.15);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.18), frameMat);
    arm.position.set(0, 0.32, -0.06);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), frameMat);
    cap.position.set(0, 0.28, 0.02);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.28), frameMat);
    base.position.set(0, 0.015, 0.02);

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.22, 0.2),
      mats.getEmissiveMaterial('lamp_core', 0xffc060)
    );
    core.position.set(0, 0.14, 0.02);
    core.userData.isEmissive = true;

    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xd8eef8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), glassMat);
    glass.position.set(0, 0.14, 0.02);
    glass.renderOrder = 2;
    glass.userData.skipVertexColor = true;
    glass.userData.isGlassHousing = true;

    group.add(backplate, arm, cap, base, core);
    const strutGeo = new THREE.BoxGeometry(0.04, 0.24, 0.04);
    for (const [sx, sz] of [
      [-0.11, -0.09],
      [0.11, -0.09],
      [-0.11, 0.13],
      [0.11, 0.13],
    ]) {
      const strut = new THREE.Mesh(strutGeo, frameMat);
      strut.position.set(sx, 0.14, sz);
      group.add(strut);
    }
    group.add(glass);

    return group;
  },

  /** Cubic wooden storage crate */
  crate: (_block, mats) => {
    const group = new THREE.Group();
    const box = createUnitBox('oak_planks', mats, 0.86, 0.86, 0.86);
    box.position.y = 0.43;
    const frameMat = mats.getMaterial('oak_log');
    const rimTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), frameMat);
    rimTop.position.y = 0.84;
    const rimBot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), frameMat);
    rimBot.position.y = 0.04;
    group.add(box, rimTop, rimBot);
    return group;
  },

  /** Cubic tabletop loaf of bread (important prop in scenes) */
  bread: (_block, mats) => {
    const group = new THREE.Group();
    const plateMat = mats.getMaterial('desk', { vertexColors: false });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.36), plateMat);
    plate.position.set(0, 0.015, 0);

    const crustMat = mats.getFlatColorMaterial(0xb8722c, false);
    const topCrustMat = mats.getFlatColorMaterial(0xd58f3f, false);
    const scoreMat = mats.getFlatColorMaterial(0xedd092, false);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.28), crustMat);
    base.position.set(0, 0.1, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.24), topCrustMat);
    top.position.set(0, 0.2, 0);
    const score1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.18), scoreMat);
    score1.position.set(-0.1, 0.245, 0);
    const score2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.18), scoreMat);
    score2.position.set(0.0, 0.245, 0);
    const score3 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.18), scoreMat);
    score3.position.set(0.1, 0.245, 0);
    group.add(plate, base, top, score1, score2, score3);
    return group;
  },
};

export const REGISTERED_BLOCK_TYPES = Object.keys(BLOCK_BUILDERS);
