import * as THREE from 'three';
import { createDefaultSkinTexture, DEFAULT_ACTOR_SKINS } from './skinGenerator';
import type { MinecraftActor } from './types';

// Scale: 1 Minecraft pixel = 1 / 16 * 0.90 = 0.05625m (total player height = 1.80m)
const PX = 0.05625;

interface UVBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Creates a BoxGeometry with UVs mapped to a standard Minecraft skin layout.
 * Face order in Three.js BoxGeometry: 0:+X(left), 1:-X(right), 2:+Y(top), 3:-Y(bottom), 4:+Z(front), 5:-Z(back)
 */
function createSkinnedBox(
  widthPx: number,
  heightPx: number,
  depthPx: number,
  originX: number,
  originY: number,
  texW = 64,
  texH = 64
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(widthPx * PX, heightPx * PX, depthPx * PX);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  // Minecraft skin box net layout
  const rightFace: UVBox = { x: originX, y: originY + depthPx, w: depthPx, h: heightPx };
  const frontFace: UVBox = { x: originX + depthPx, y: originY + depthPx, w: widthPx, h: heightPx };
  const leftFace: UVBox = {
    x: originX + depthPx + widthPx,
    y: originY + depthPx,
    w: depthPx,
    h: heightPx,
  };
  const backFace: UVBox = {
    x: originX + depthPx + widthPx + depthPx,
    y: originY + depthPx,
    w: widthPx,
    h: heightPx,
  };
  const topFace: UVBox = { x: originX + depthPx, y: originY, w: widthPx, h: depthPx };
  const bottomFace: UVBox = {
    x: originX + depthPx + widthPx,
    y: originY,
    w: widthPx,
    h: depthPx,
  };

  const faces: UVBox[] = [leftFace, rightFace, topFace, bottomFace, frontFace, backFace];

  for (let f = 0; f < 6; f++) {
    const box = faces[f];
    const u0 = box.x / texW;
    const u1 = (box.x + box.w) / texW;
    const v1 = 1 - box.y / texH;
    const v0 = 1 - (box.y + box.h) / texH;

    // Three.js BoxGeometry UV order per face: TL, TR, BL, BR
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
 * Builds a blocky Minecraft player character rig with pivots for limbs, head, eyes, animated mouth, and hand prop slot.
 */
export function createMinecraftActor(
  id: string,
  displayName = id
): MinecraftActor {
  const palette = DEFAULT_ACTOR_SKINS[id.toLowerCase()] ?? DEFAULT_ACTOR_SKINS.mark;
  let currentSkinTex: THREE.Texture = createDefaultSkinTexture(palette);

  const skinMat = new THREE.MeshStandardMaterial({
    map: currentSkinTex,
    roughness: 0.78,
    metalness: 0.02,
  });

  const root = new THREE.Group();
  root.name = `actor_${id}`;

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Subtle soft contact shadow plane under feet (grounded on floor at y = 0.02)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 32;
  shadowCanvas.height = 32;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  grad.addColorStop(0, 'rgba(0,0,0,0.46)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 32, 32);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.022;
  root.add(shadowMesh);

  // --- LEGS (height 12px, pivot at hip y = 12 * PX = 0.675) ---
  const hipY = 12 * PX;
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * PX, hipY, 0);
  const rightLegMesh = new THREE.Mesh(createSkinnedBox(4, 12, 4, 0, 16), skinMat);
  rightLegMesh.position.y = -6 * PX;
  rightLegMesh.castShadow = true;
  rightLegMesh.receiveShadow = true;
  rightLegPivot.add(rightLegMesh);
  bodyPivot.add(rightLegPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * PX, hipY, 0);
  const leftLegGeo = createSkinnedBox(4, 12, 4, 16, 48);
  const leftLegMesh = new THREE.Mesh(leftLegGeo, skinMat);
  leftLegMesh.position.y = -6 * PX;
  leftLegMesh.castShadow = true;
  leftLegMesh.receiveShadow = true;
  leftLegPivot.add(leftLegMesh);
  bodyPivot.add(leftLegPivot);

  // --- TORSO (8x12x4 px, sits on hipY..24*PX) ---
  const torsoMesh = new THREE.Mesh(createSkinnedBox(8, 12, 4, 16, 16), skinMat);
  torsoMesh.position.y = 18 * PX;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // --- ARMS (4x12x4 px, pivot near top shoulder y = 23 * PX) ---
  const shoulderY = 22.5 * PX;
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-6 * PX, shoulderY, 0);
  const rightArmMesh = new THREE.Mesh(createSkinnedBox(4, 12, 4, 40, 16), skinMat);
  rightArmMesh.position.y = -4.5 * PX;
  rightArmMesh.castShadow = true;
  rightArmMesh.receiveShadow = true;
  rightArmPivot.add(rightArmMesh);

  // Prop attachment slot inside right hand
  const handSlot = new THREE.Group();
  handSlot.position.set(0, -10 * PX, 3 * PX);
  rightArmPivot.add(handSlot);
  bodyPivot.add(rightArmPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(6 * PX, shoulderY, 0);
  const leftArmGeo = createSkinnedBox(4, 12, 4, 32, 48);
  const leftArmMesh = new THREE.Mesh(leftArmGeo, skinMat);
  leftArmMesh.position.y = -4.5 * PX;
  leftArmMesh.castShadow = true;
  leftArmMesh.receiveShadow = true;
  leftArmPivot.add(leftArmMesh);
  bodyPivot.add(leftArmPivot);

  // --- HEAD (8x8x8 px, pivot at neck y = 24 * PX) ---
  const neckY = 24 * PX;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, neckY, 0);
  const headMesh = new THREE.Mesh(createSkinnedBox(8, 8, 8, 0, 0), skinMat);
  headMesh.position.y = 4 * PX;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // Animated dark mouth quad for `talk` action
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0x3b1e16,
    roughness: 0.9,
  });
  const mouthMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6 * PX, 1.3 * PX, 0.22 * PX), mouthMat);
  mouthMesh.position.set(0, 1.55 * PX, 4.08 * PX);
  mouthMesh.scale.y = 0.05;
  mouthMesh.visible = false;
  headPivot.add(mouthMesh);

  // Subtle eyelid blink planes matching skin color
  const blinkMat = new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.8 });
  const leftEyeBlink = new THREE.Mesh(new THREE.BoxGeometry(2.05 * PX, 1.05 * PX, 0.16 * PX), blinkMat);
  leftEyeBlink.position.set(2 * PX, 3.5 * PX, 4.06 * PX);
  leftEyeBlink.visible = false;
  headPivot.add(leftEyeBlink);

  const rightEyeBlink = new THREE.Mesh(new THREE.BoxGeometry(2.05 * PX, 1.05 * PX, 0.16 * PX), blinkMat);
  rightEyeBlink.position.set(-2 * PX, 3.5 * PX, 4.06 * PX);
  rightEyeBlink.visible = false;
  headPivot.add(rightEyeBlink);

  bodyPivot.add(headPivot);

  const actor: MinecraftActor = {
    id,
    displayName,
    root,
    bodyPivot,
    headPivot,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    handSlot,
    mouthMesh,
    leftEyeBlink,
    rightEyeBlink,
    isSeated: false,
    holdingPropId: null,
    activeLookTarget: null,
    headYawOffset: 0,
    headPitchOffset: 0,
    headRollOffset: 0,
    mouthOpenAmount: 0,
    walkPhase: 0,
    isMoving: false,

    getEyeWorldPosition: (out) => {
      out.set(0, 4.2 * PX, 0.1);
      return headPivot.localToWorld(out);
    },

    getForwardWorldDirection: (out) => {
      out.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(_tmpQuat)).normalize();
      return out;
    },

    applySkinTexture: (tex, isLegacy64x32 = false) => {
      const old = currentSkinTex;
      currentSkinTex = tex;
      skinMat.map = tex;
      skinMat.needsUpdate = true;
      // Support legacy 64x32 skins by mirroring right limb UVs onto left limbs
      const newLeftLegGeo = isLegacy64x32
        ? createSkinnedBox(4, 12, 4, 0, 16, 64, 32)
        : createSkinnedBox(4, 12, 4, 16, 48, 64, 64);
      const newLeftArmGeo = isLegacy64x32
        ? createSkinnedBox(4, 12, 4, 40, 16, 64, 32)
        : createSkinnedBox(4, 12, 4, 32, 48, 64, 64);

      leftLegMesh.geometry.dispose();
      leftLegMesh.geometry = newLeftLegGeo;
      leftArmMesh.geometry.dispose();
      leftArmMesh.geometry = newLeftArmGeo;

      if (old !== tex) {
        old.dispose();
      }
    },

    resetPose: (spawnX, spawnY, spawnZ, rotationY) => {
      root.position.set(spawnX, spawnY, spawnZ);
      root.rotation.set(0, rotationY, 0);
      bodyPivot.position.set(0, 0, 0);
      bodyPivot.rotation.set(0, 0, 0);
      headPivot.rotation.set(0, 0, 0);
      rightArmPivot.rotation.set(0, 0, 0);
      leftArmPivot.rotation.set(0, 0, 0);
      rightLegPivot.rotation.set(0, 0, 0);
      leftLegPivot.rotation.set(0, 0, 0);
      mouthMesh.visible = false;
      mouthMesh.scale.y = 0.05;
      leftEyeBlink.visible = false;
      rightEyeBlink.visible = false;

      actor.isSeated = false;
      actor.holdingPropId = null;
      actor.activeLookTarget = null;
      actor.headYawOffset = 0;
      actor.headPitchOffset = 0;
      actor.headRollOffset = 0;
      actor.mouthOpenAmount = 0;
      actor.walkPhase = 0;
      actor.isMoving = false;
    },

    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      skinMat.dispose();
      mouthMat.dispose();
      blinkMat.dispose();
      currentSkinTex.dispose();
      shadowTex.dispose();
      (shadowMesh.material as THREE.Material).dispose();
    },
  };

  return actor;
}

const _tmpQuat = new THREE.Quaternion();
