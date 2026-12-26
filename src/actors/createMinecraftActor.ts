import * as THREE from 'three';
import {
  createEmptySlotsState,
  type CharacterSlotId,
  type PropHand,
} from '../props/gripTypes';
import { FaceExpressionRenderer } from './faceExpressions';
import {
  createDefaultSkinCanvas,
  DEFAULT_ACTOR_SKINS,
  STORY_CHARACTER_PRESETS,
} from './skinGenerator';
import type {
  ActorBuildOptions,
  FaceExpression,
  HoldingPropState,
  MinecraftActor,
  SkinArmModel,
} from './types';

// Scale: 1 Minecraft pixel = 0.05625m (total player height = 32px = 1.80m)
export const ACTOR_PX = 0.05625;
export const ACTOR_LEG_LENGTH = 12 * ACTOR_PX; // 0.675m

interface UVBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function createSkinnedBox(
  meshW: number,
  meshH: number,
  meshD: number,
  uvW: number,
  uvH: number,
  uvD: number,
  originX: number,
  originY: number,
  texW = 64,
  texH = 64
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(meshW, meshH, meshD);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  const rightFace: UVBox = { x: originX, y: originY + uvD, w: uvD, h: uvH };
  const frontFace: UVBox = { x: originX + uvD, y: originY + uvD, w: uvW, h: uvH };
  const leftFace: UVBox = { x: originX + uvD + uvW, y: originY + uvD, w: uvD, h: uvH };
  const backFace: UVBox = {
    x: originX + uvD + uvW + uvD,
    y: originY + uvD,
    w: uvW,
    h: uvH,
  };
  const topFace: UVBox = { x: originX + uvD, y: originY, w: uvW, h: uvD };
  const bottomFace: UVBox = { x: originX + uvD + uvW, y: originY, w: uvW, h: uvD };

  const faces: UVBox[] = [leftFace, rightFace, topFace, bottomFace, frontFace, backFace];

  for (let f = 0; f < 6; f++) {
    const box = faces[f];
    const u0 = box.x / texW;
    const u1 = (box.x + box.w) / texW;
    const v1 = 1 - box.y / texH;
    const v0 = 1 - (box.y + box.h) / texH;

    const idx = f * 4;
    uvAttr.setXY(idx + 0, u0, v1);
    uvAttr.setXY(idx + 1, u1, v1);
    uvAttr.setXY(idx + 2, u0, v0);
    uvAttr.setXY(idx + 3, u1, v0);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * Splits a Minecraft arm box UV vertically into upper (top 6px) or lower (bottom 6px) half
 * so the elbow articulates seamlessly with zero UV distortion.
 */
function createSkinnedArmSegment(
  meshW: number,
  meshH: number,
  meshD: number,
  uvW: number,
  uvH: number,
  uvD: number,
  originX: number,
  originY: number,
  segment: 'upper' | 'lower',
  texW = 64,
  texH = 64
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(meshW, meshH, meshD);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  const segH = uvH / 2;
  const sideY = segment === 'upper' ? originY + uvD : originY + uvD + segH;

  const rightFace: UVBox = { x: originX, y: sideY, w: uvD, h: segH };
  const frontFace: UVBox = { x: originX + uvD, y: sideY, w: uvW, h: segH };
  const leftFace: UVBox = { x: originX + uvD + uvW, y: sideY, w: uvD, h: segH };
  const backFace: UVBox = { x: originX + uvD + uvW + uvD, y: sideY, w: uvW, h: segH };
  const topFace: UVBox = { x: originX + uvD, y: originY, w: uvW, h: uvD };
  const bottomFace: UVBox = { x: originX + uvD + uvW, y: originY, w: uvW, h: uvD };

  const faces: UVBox[] = [leftFace, rightFace, topFace, bottomFace, frontFace, backFace];
  for (let f = 0; f < 6; f++) {
    const box = faces[f];
    const u0 = box.x / texW;
    const u1 = (box.x + box.w) / texW;
    const v1 = 1 - box.y / texH;
    const v0 = 1 - (box.y + box.h) / texH;
    const idx = f * 4;
    uvAttr.setXY(idx + 0, u0, v1);
    uvAttr.setXY(idx + 1, u1, v1);
    uvAttr.setXY(idx + 2, u0, v0);
    uvAttr.setXY(idx + 3, u1, v0);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

function applyFullFrontFaceUV(geo: THREE.BoxGeometry): THREE.BoxGeometry {
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
  const idx = 4 * 4;
  uvAttr.setXY(idx + 0, 0, 1);
  uvAttr.setXY(idx + 1, 1, 1);
  uvAttr.setXY(idx + 2, 0, 0);
  uvAttr.setXY(idx + 3, 1, 0);
  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * Strictly cubic grip-point marker (no spheres/cones): tiny bright cube + thin axis bars.
 */
function createCubicGripMarker(colorHex: number): THREE.Group {
  const marker = new THREE.Group();
  const centerMat = new THREE.MeshBasicMaterial({ color: colorHex, depthTest: false, transparent: true, opacity: 0.95 });
  const xMat = new THREE.MeshBasicMaterial({ color: 0xef4444, depthTest: false });
  const yMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, depthTest: false });
  const zMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, depthTest: false });

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), centerMat);
  const barX = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.012), xMat);
  const barY = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.012), yMat);
  const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.16), zMat);

  core.renderOrder = 999;
  barX.renderOrder = 999;
  barY.renderOrder = 999;
  barZ.renderOrder = 999;

  marker.add(core, barX, barY, barZ);
  marker.visible = false;
  return marker;
}

const _tmpQuat = new THREE.Quaternion();

/**
 * Builds an articulated Minecraft player rig with:
 * - Strictly cubic geometry (no spheres, cylinders, or real-time shadows)
 * - Articulated upper/lower arms with elbows
 * - Full 2nd layer (hat, jacket, sleeves, pants)
 * - Classic (4px) and Slim (3px) arm models
 * - Dedicated 8x8 face texture swapper
 * - 5 attachment slots: right_hand, left_hand, back, belt_left, belt_right
 */
export function createMinecraftActor(
  id: string,
  displayName = id,
  options?: ActorBuildOptions
): MinecraftActor {
  const preset = STORY_CHARACTER_PRESETS[id.toLowerCase()];
  const palette = options?.skinColors ?? DEFAULT_ACTOR_SKINS[id.toLowerCase()] ?? DEFAULT_ACTOR_SKINS.mark;
  const fallbackData = createDefaultSkinCanvas(palette);
  const modelScale = options?.scale ?? preset?.scale ?? 1.0;
  const initialArmModel = options?.armModel ?? preset?.armModel ?? 'classic';
  const hasArmor = options?.armor ?? preset?.armor ?? false;
  const armorBaseHex = options?.armorColor ?? preset?.armorColor ?? '#5c6675';
  const armorAccentHex = options?.armorAccent ?? preset?.armorAccent ?? '#d1a84b';

  const skinTex = new THREE.CanvasTexture(fallbackData.canvas);
  skinTex.magFilter = THREE.NearestFilter;
  skinTex.minFilter = THREE.NearestFilter;
  skinTex.generateMipmaps = false;
  skinTex.colorSpace = THREE.SRGBColorSpace;

  let currentSkinTex: THREE.Texture = skinTex;
  let blinkClosed = false;

  const faceRenderer = new FaceExpressionRenderer();
  faceRenderer.captureBaseFace(fallbackData.canvas, fallbackData.width, fallbackData.height);

  const innerMat = new THREE.MeshBasicMaterial({ map: currentSkinTex });
  const faceMat = new THREE.MeshBasicMaterial({ map: faceRenderer.texture });
  const outerMat = new THREE.MeshBasicMaterial({
    map: currentSkinTex,
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();
  root.name = `actor_${id}`;
  root.scale.setScalar(modelScale);

  const armorBaseColor = new THREE.Color(armorBaseHex);
  const armorAccentColor = new THREE.Color(armorAccentHex);
  const armorMat = hasArmor ? new THREE.MeshBasicMaterial({ color: armorBaseColor.clone() }) : null;
  const armorAccentMat = hasArmor
    ? new THREE.MeshBasicMaterial({ color: armorAccentColor.clone() })
    : null;

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Flat cubic pixel contact square under feet
  const shadowMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.006, 0.38),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false })
  );
  shadowMesh.position.y = 0.022;
  root.add(shadowMesh);

  // --- LEGS ---
  const hipY = ACTOR_LEG_LENGTH;

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * ACTOR_PX, hipY, 0);
  const rightLegMesh = new THREE.Mesh(
    createSkinnedBox(4 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 4, 12, 4, 0, 16),
    innerMat
  );
  rightLegMesh.position.y = -6 * ACTOR_PX;
  const rightPantsOuter = new THREE.Mesh(
    createSkinnedBox(4.5 * ACTOR_PX, 12.5 * ACTOR_PX, 4.5 * ACTOR_PX, 4, 12, 4, 0, 32),
    outerMat
  );
  rightPantsOuter.position.y = -6 * ACTOR_PX;
  const rightFootAnchor = new THREE.Object3D();
  rightFootAnchor.position.set(0, -12 * ACTOR_PX, 0);
  rightLegPivot.add(rightLegMesh, rightPantsOuter, rightFootAnchor);
  bodyPivot.add(rightLegPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * ACTOR_PX, hipY, 0);
  const leftLegMesh = new THREE.Mesh(
    createSkinnedBox(4 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 4, 12, 4, 16, 48),
    innerMat
  );
  leftLegMesh.position.y = -6 * ACTOR_PX;
  const leftPantsOuter = new THREE.Mesh(
    createSkinnedBox(4.5 * ACTOR_PX, 12.5 * ACTOR_PX, 4.5 * ACTOR_PX, 4, 12, 4, 0, 48),
    outerMat
  );
  leftPantsOuter.position.y = -6 * ACTOR_PX;
  const leftFootAnchor = new THREE.Object3D();
  leftFootAnchor.position.set(0, -12 * ACTOR_PX, 0);
  leftLegPivot.add(leftLegMesh, leftPantsOuter, leftFootAnchor);
  bodyPivot.add(leftLegPivot);

  // --- TORSO + STOW SLOTS (BACK / BELT_LEFT / BELT_RIGHT) ---
  const torsoMesh = new THREE.Mesh(
    createSkinnedBox(8 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 8, 12, 4, 16, 16),
    innerMat
  );
  torsoMesh.position.y = 18 * ACTOR_PX;

  const jacketOuter = new THREE.Mesh(
    createSkinnedBox(8.5 * ACTOR_PX, 12.5 * ACTOR_PX, 4.5 * ACTOR_PX, 8, 12, 4, 16, 32),
    outerMat
  );
  jacketOuter.position.y = 18 * ACTOR_PX;

  const backSlot = new THREE.Group();
  backSlot.name = 'slot_back';
  backSlot.position.set(0, 18 * ACTOR_PX, -2.9 * ACTOR_PX);

  const beltLeftSlot = new THREE.Group();
  beltLeftSlot.name = 'slot_belt_left';
  beltLeftSlot.position.set(4.7 * ACTOR_PX, 12.5 * ACTOR_PX, 0.2 * ACTOR_PX);

  const beltRightSlot = new THREE.Group();
  beltRightSlot.name = 'slot_belt_right';
  beltRightSlot.position.set(-4.7 * ACTOR_PX, 12.5 * ACTOR_PX, 0.2 * ACTOR_PX);

  bodyPivot.add(torsoMesh, jacketOuter, backSlot, beltLeftSlot, beltRightSlot);

  if (armorMat && armorAccentMat) {
    // Strictly cubic guard chestplate & belt emblem
    const chestPlate = new THREE.Mesh(
      new THREE.BoxGeometry(9.0 * ACTOR_PX, 8.2 * ACTOR_PX, 5.2 * ACTOR_PX),
      armorMat
    );
    chestPlate.position.set(0, 19.3 * ACTOR_PX, 0);
    const chestTrim = new THREE.Mesh(
      new THREE.BoxGeometry(9.2 * ACTOR_PX, 1.3 * ACTOR_PX, 5.4 * ACTOR_PX),
      armorAccentMat
    );
    chestTrim.position.set(0, 14.8 * ACTOR_PX, 0);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(2.2 * ACTOR_PX, 2.2 * ACTOR_PX, 0.6 * ACTOR_PX),
      armorAccentMat
    );
    badge.position.set(0, 20.2 * ACTOR_PX, 2.75 * ACTOR_PX);
    bodyPivot.add(chestPlate, chestTrim, badge);
  }

  // --- ARTICULATED ARMS (SHOULDER -> UPPER -> ELBOW -> FOREARM -> PALM) ---
  const shoulderY = 22.5 * ACTOR_PX;
  const rightArmPivot = new THREE.Group();
  const leftArmPivot = new THREE.Group();
  const rightElbowPivot = new THREE.Group();
  const leftElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(0, -4.5 * ACTOR_PX, 0);
  leftElbowPivot.position.set(0, -4.5 * ACTOR_PX, 0);

  const rightUpperMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), innerMat);
  const rightUpperOuter = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), outerMat);
  const rightForeMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), innerMat);
  const rightForeOuter = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), outerMat);

  const leftUpperMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), innerMat);
  const leftUpperOuter = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), outerMat);
  const leftForeMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), innerMat);
  const leftForeOuter = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), outerMat);

  const handSlot = new THREE.Group();
  handSlot.name = 'slot_right_hand';
  handSlot.position.set(0, -5.0 * ACTOR_PX, 1.6 * ACTOR_PX);

  const leftHandSlot = new THREE.Group();
  leftHandSlot.name = 'slot_left_hand';
  leftHandSlot.position.set(0, -5.0 * ACTOR_PX, 1.6 * ACTOR_PX);

  const rightGripMarker = createCubicGripMarker(0xfbbf24);
  const leftGripMarker = createCubicGripMarker(0x38bdf8);
  handSlot.add(rightGripMarker);
  leftHandSlot.add(leftGripMarker);

  rightElbowPivot.add(rightForeMesh, rightForeOuter, handSlot);
  rightArmPivot.add(rightUpperMesh, rightUpperOuter, rightElbowPivot);

  leftElbowPivot.add(leftForeMesh, leftForeOuter, leftHandSlot);
  leftArmPivot.add(leftUpperMesh, leftUpperOuter, leftElbowPivot);

  bodyPivot.add(rightArmPivot, leftArmPivot);

  const slots: Record<CharacterSlotId, THREE.Group> = {
    right_hand: handSlot,
    left_hand: leftHandSlot,
    back: backSlot,
    belt_left: beltLeftSlot,
    belt_right: beltRightSlot,
  };

  // --- HEAD ---
  const neckY = 24 * ACTOR_PX;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, neckY, 0);

  const headGeo = applyFullFrontFaceUV(
    createSkinnedBox(8 * ACTOR_PX, 8 * ACTOR_PX, 8 * ACTOR_PX, 8, 8, 8, 0, 0)
  );
  const headMesh = new THREE.Mesh(headGeo, [
    innerMat,
    innerMat,
    innerMat,
    innerMat,
    faceMat,
    innerMat,
  ]);
  headMesh.position.y = 4 * ACTOR_PX;

  const hatOuter = new THREE.Mesh(
    createSkinnedBox(8.75 * ACTOR_PX, 8.75 * ACTOR_PX, 8.75 * ACTOR_PX, 8, 8, 8, 32, 0),
    outerMat
  );
  hatOuter.position.y = 4 * ACTOR_PX;
  headPivot.add(headMesh, hatOuter);
  if (armorMat && armorAccentMat) {
    // Strictly cubic helmet crown & cheek plates (leaves face visible!)
    const helmTop = new THREE.Mesh(
      new THREE.BoxGeometry(9.4 * ACTOR_PX, 2.8 * ACTOR_PX, 9.4 * ACTOR_PX),
      armorMat
    );
    helmTop.position.set(0, 7.3 * ACTOR_PX, 0);
    const helmBack = new THREE.Mesh(
      new THREE.BoxGeometry(9.4 * ACTOR_PX, 6.2 * ACTOR_PX, 1.6 * ACTOR_PX),
      armorMat
    );
    helmBack.position.set(0, 4.1 * ACTOR_PX, -4.0 * ACTOR_PX);
    const helmSideL = new THREE.Mesh(
      new THREE.BoxGeometry(1.0 * ACTOR_PX, 5.4 * ACTOR_PX, 8.8 * ACTOR_PX),
      armorMat
    );
    helmSideL.position.set(4.5 * ACTOR_PX, 4.4 * ACTOR_PX, 0);
    const helmSideR = helmSideL.clone();
    helmSideR.position.x = -4.5 * ACTOR_PX;
    const helmCrest = new THREE.Mesh(
      new THREE.BoxGeometry(1.4 * ACTOR_PX, 1.4 * ACTOR_PX, 9.6 * ACTOR_PX),
      armorAccentMat
    );
    helmCrest.position.set(0, 9.0 * ACTOR_PX, 0);
    headPivot.add(helmTop, helmBack, helmSideL, helmSideR, helmCrest);

    // Cubic shoulder pauldrons & shin guards
    const pauldronGeo = new THREE.BoxGeometry(5.0 * ACTOR_PX, 3.2 * ACTOR_PX, 5.0 * ACTOR_PX);
    const rightPauldron = new THREE.Mesh(pauldronGeo, armorMat);
    rightPauldron.position.set(0, 0.4 * ACTOR_PX, 0);
    const leftPauldron = new THREE.Mesh(pauldronGeo, armorMat);
    leftPauldron.position.set(0, 0.4 * ACTOR_PX, 0);
    rightArmPivot.add(rightPauldron);
    leftArmPivot.add(leftPauldron);

    const shinGeo = new THREE.BoxGeometry(4.6 * ACTOR_PX, 5.2 * ACTOR_PX, 4.6 * ACTOR_PX);
    const rShin = new THREE.Mesh(shinGeo, armorMat);
    rShin.position.set(0, -9.2 * ACTOR_PX, 0);
    const lShin = new THREE.Mesh(shinGeo, armorMat);
    lShin.position.set(0, -9.2 * ACTOR_PX, 0);
    rightLegPivot.add(rShin);
    leftLegPivot.add(lShin);
  }
  bodyPivot.add(headPivot);

  const rebuildArmGeometry = (model: SkinArmModel, isLegacy64x32: boolean) => {
    const wPx = model === 'slim' ? 3 : 4;
    const pivotOffsetX = (4 + wPx / 2) * ACTOR_PX;

    rightArmPivot.position.set(-pivotOffsetX, shoulderY, 0);
    leftArmPivot.position.set(pivotOffsetX, shoulderY, 0);

    const texH = isLegacy64x32 ? 32 : 64;

    // Upper arms (span +1.5px down to -4.5px -> center at -1.5px, height 6px)
    rightUpperMesh.geometry.dispose();
    rightUpperMesh.geometry = createSkinnedArmSegment(
      wPx * ACTOR_PX, 6 * ACTOR_PX, 4 * ACTOR_PX, wPx, 12, 4, 40, 16, 'upper', 64, texH
    );
    rightUpperMesh.position.y = -1.5 * ACTOR_PX;

    rightUpperOuter.geometry.dispose();
    rightUpperOuter.geometry = createSkinnedArmSegment(
      (wPx + 0.5) * ACTOR_PX, 6.25 * ACTOR_PX, 4.5 * ACTOR_PX, wPx, 12, 4, 40, 32, 'upper', 64, 64
    );
    rightUpperOuter.position.y = -1.375 * ACTOR_PX;

    // Forearms (attached to elbow at -4.5px, span 0 down to -6px -> center at -3px, height 6px)
    rightForeMesh.geometry.dispose();
    rightForeMesh.geometry = createSkinnedArmSegment(
      wPx * ACTOR_PX, 6 * ACTOR_PX, 4 * ACTOR_PX, wPx, 12, 4, 40, 16, 'lower', 64, texH
    );
    rightForeMesh.position.y = -3 * ACTOR_PX;

    rightForeOuter.geometry.dispose();
    rightForeOuter.geometry = createSkinnedArmSegment(
      (wPx + 0.5) * ACTOR_PX, 6.25 * ACTOR_PX, 4.5 * ACTOR_PX, wPx, 12, 4, 40, 32, 'lower', 64, 64
    );
    rightForeOuter.position.y = -3.125 * ACTOR_PX;

    const leftOriginX = isLegacy64x32 ? 40 : 32;
    const leftOriginY = isLegacy64x32 ? 16 : 48;

    leftUpperMesh.geometry.dispose();
    leftUpperMesh.geometry = createSkinnedArmSegment(
      wPx * ACTOR_PX, 6 * ACTOR_PX, 4 * ACTOR_PX, wPx, 12, 4, leftOriginX, leftOriginY, 'upper', 64, texH
    );
    leftUpperMesh.position.y = -1.5 * ACTOR_PX;

    leftUpperOuter.geometry.dispose();
    leftUpperOuter.geometry = createSkinnedArmSegment(
      (wPx + 0.5) * ACTOR_PX, 6.25 * ACTOR_PX, 4.5 * ACTOR_PX, wPx, 12, 4, 48, 48, 'upper', 64, 64
    );
    leftUpperOuter.position.y = -1.375 * ACTOR_PX;

    leftForeMesh.geometry.dispose();
    leftForeMesh.geometry = createSkinnedArmSegment(
      wPx * ACTOR_PX, 6 * ACTOR_PX, 4 * ACTOR_PX, wPx, 12, 4, leftOriginX, leftOriginY, 'lower', 64, texH
    );
    leftForeMesh.position.y = -3 * ACTOR_PX;

    leftForeOuter.geometry.dispose();
    leftForeOuter.geometry = createSkinnedArmSegment(
      (wPx + 0.5) * ACTOR_PX, 6.25 * ACTOR_PX, 4.5 * ACTOR_PX, wPx, 12, 4, 48, 48, 'lower', 64, 64
    );
    leftForeOuter.position.y = -3.125 * ACTOR_PX;

    jacketOuter.visible = !isLegacy64x32;
    rightUpperOuter.visible = !isLegacy64x32;
    rightForeOuter.visible = !isLegacy64x32;
    leftUpperOuter.visible = !isLegacy64x32;
    leftForeOuter.visible = !isLegacy64x32;
    rightPantsOuter.visible = !isLegacy64x32;
    leftPantsOuter.visible = !isLegacy64x32;
  };

  const rebuildLegGeometry = (isLegacy64x32: boolean) => {
    const texH = isLegacy64x32 ? 32 : 64;
    rightLegMesh.geometry.dispose();
    rightLegMesh.geometry = createSkinnedBox(
      4 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 4, 12, 4, 0, 16, 64, texH
    );

    leftLegMesh.geometry.dispose();
    leftLegMesh.geometry = isLegacy64x32
      ? createSkinnedBox(4 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 4, 12, 4, 0, 16, 64, 32)
      : createSkinnedBox(4 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 4, 12, 4, 16, 48, 64, 64);

    headMesh.geometry.dispose();
    headMesh.geometry = applyFullFrontFaceUV(
      createSkinnedBox(8 * ACTOR_PX, 8 * ACTOR_PX, 8 * ACTOR_PX, 8, 8, 8, 0, 0, 64, texH)
    );
    hatOuter.geometry.dispose();
    hatOuter.geometry = createSkinnedBox(
      8.75 * ACTOR_PX, 8.75 * ACTOR_PX, 8.75 * ACTOR_PX, 8, 8, 8, 32, 0, 64, texH
    );
    torsoMesh.geometry.dispose();
    torsoMesh.geometry = createSkinnedBox(
      8 * ACTOR_PX, 12 * ACTOR_PX, 4 * ACTOR_PX, 8, 12, 4, 16, 16, 64, texH
    );
  };

  rebuildArmGeometry(initialArmModel, false);

  const actor: MinecraftActor = {
    id,
    displayName: displayName === id && preset ? preset.displayName : displayName,
    modelScale,
    root,
    bodyPivot,
    headPivot,
    rightArmPivot,
    leftArmPivot,
    rightElbowPivot,
    leftElbowPivot,
    rightLegPivot,
    leftLegPivot,
    leftFootAnchor,
    rightFootAnchor,
    handSlot,
    leftHandSlot,
    backSlot,
    beltLeftSlot,
    beltRightSlot,
    beltSlot: beltLeftSlot,
    slots,
    rightGripMarker,
    leftGripMarker,
    isSeated: false,
    holdingPropId: null,
    holdingPropHand: 'right' as PropHand,
    holdingPropState: 'none' as HoldingPropState,
    activeGripProfileName: null,
    stowedPropId: null,
    stowedSlot: null,
    slotState: createEmptySlotsState(),
    slotWarnings: [],
    breadBites: 0,
    placedProps: new Map(),
    activeExpression: 'neutral',
    expressionTalkOpen: false,
    walkPhase: 0,
    isMoving: false,
    stanceFoot: null,
    armModel: initialArmModel,
    isLegacySkin: false,
    blinkAlpha: 0,
    lastSitStandEvent: null,
    pathWarning: null,
    baseFloorY: 0,

    getEyeWorldPosition: (out) => {
      out.set(0, 4.2 * ACTOR_PX, 0.1);
      return headPivot.localToWorld(out);
    },

    getForwardWorldDirection: (out) => {
      out.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(_tmpQuat)).normalize();
      return out;
    },

    setGripMarkersVisible: (visible: boolean) => {
      rightGripMarker.visible = visible;
      leftGripMarker.visible = visible;
    },

    applySkinSource: (image, width, height, isLegacy64x32 = false, armModelOverride) => {
      const tex = new THREE.Texture(image as HTMLImageElement);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;

      const old = currentSkinTex;
      currentSkinTex = tex;
      innerMat.map = tex;
      outerMat.map = tex;
      innerMat.needsUpdate = true;
      outerMat.needsUpdate = true;

      faceRenderer.captureBaseFace(image, width, height);
      actor.isLegacySkin = isLegacy64x32;
      if (armModelOverride) {
        actor.armModel = armModelOverride;
      }
      rebuildLegGeometry(isLegacy64x32);
      rebuildArmGeometry(actor.armModel, isLegacy64x32);
      faceRenderer.render(actor.activeExpression, actor.expressionTalkOpen);

      if (old !== tex) {
        old.dispose();
      }
    },

    setArmModel: (model) => {
      actor.armModel = model;
      rebuildArmGeometry(model, actor.isLegacySkin);
    },

    setExpression: (expr: FaceExpression, talkOpen = false) => {
      actor.activeExpression = expr;
      actor.expressionTalkOpen = talkOpen;
      if (!blinkClosed) {
        faceRenderer.render(expr, talkOpen);
      }
    },

    setBlinkClosed: (closed: boolean) => {
      if (closed === blinkClosed) return;
      blinkClosed = closed;
      if (closed) {
        faceRenderer.render('sleepy', false);
      } else {
        faceRenderer.render(actor.activeExpression, actor.expressionTalkOpen);
      }
    },

    setLightTint: (r, g, b) => {
      const lr = Math.min(1, Math.max(0.16, r * 1.05));
      const lg = Math.min(1, Math.max(0.16, g * 1.05));
      const lb = Math.min(1, Math.max(0.18, b * 1.05));
      innerMat.color.setRGB(lr, lg, lb);
      outerMat.color.setRGB(lr, lg, lb);
      faceMat.color.setRGB(lr, lg, lb);
      if (armorMat && armorAccentMat) {
        armorMat.color.setRGB(armorBaseColor.r * lr, armorBaseColor.g * lg, armorBaseColor.b * lb);
        armorAccentMat.color.setRGB(
          armorAccentColor.r * lr,
          armorAccentColor.g * lg,
          armorAccentColor.b * lb
        );
      }
    },

    resetPose: (spawnX, spawnY, spawnZ, rotationY) => {
      root.position.set(spawnX, spawnY, spawnZ);
      root.rotation.set(0, rotationY, 0);
      bodyPivot.position.set(0, 0, 0);
      bodyPivot.rotation.order = 'XYZ';
      bodyPivot.rotation.set(0, 0, 0);
      headPivot.rotation.order = 'XYZ';
      headPivot.rotation.set(0, 0, 0);
      rightArmPivot.rotation.order = 'XYZ';
      rightArmPivot.rotation.set(0, 0, 0);
      leftArmPivot.rotation.order = 'XYZ';
      leftArmPivot.rotation.set(0, 0, 0);
      rightElbowPivot.rotation.order = 'XYZ';
      rightElbowPivot.rotation.set(0, 0, 0);
      leftElbowPivot.rotation.order = 'XYZ';
      leftElbowPivot.rotation.set(0, 0, 0);
      rightLegPivot.rotation.order = 'XYZ';
      rightLegPivot.rotation.set(0, 0, 0);
      leftLegPivot.rotation.order = 'XYZ';
      leftLegPivot.rotation.set(0, 0, 0);
      rightLegPivot.position.y = ACTOR_LEG_LENGTH;
      leftLegPivot.position.y = ACTOR_LEG_LENGTH;

      actor.isSeated = false;
      actor.holdingPropId = null;
      actor.holdingPropHand = 'right';
      actor.holdingPropState = 'none';
      actor.activeGripProfileName = null;
      actor.stowedPropId = null;
      actor.stowedSlot = null;
      actor.slotState = createEmptySlotsState();
      actor.slotWarnings = [];
      actor.breadBites = 0;
      actor.placedProps.clear();
      actor.activeExpression = 'neutral';
      actor.expressionTalkOpen = false;
      actor.walkPhase = 0;
      actor.isMoving = false;
      actor.stanceFoot = null;
      actor.blinkAlpha = 0;
      actor.lastSitStandEvent = null;
      actor.pathWarning = null;
      actor.baseFloorY = spawnY;
    },

    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.parent === rightGripMarker || obj.parent === leftGripMarker) {
            (obj.material as THREE.Material).dispose();
          }
        }
      });
      innerMat.dispose();
      outerMat.dispose();
      faceMat.dispose();
      armorMat?.dispose();
      armorAccentMat?.dispose();
      faceRenderer.dispose();
      currentSkinTex.dispose();
      (shadowMesh.material as THREE.Material).dispose();
    },
  };

  return actor;
}
