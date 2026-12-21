import * as THREE from 'three';
import type { ActorSkinColors } from './types';

export const DEFAULT_ACTOR_SKINS: Record<string, ActorSkinColors> = {
  mark: {
    skin: '#d9b391',
    skinShade: '#bf9572',
    hair: '#4a3222',
    eyes: '#2c4c6e',
    shirt: '#2f5d7a',
    shirtAccent: '#c97b36',
    pants: '#2c313c',
    boots: '#3b2b20',
  },
  alex: {
    skin: '#e3be9e',
    skinShade: '#c99f7d',
    hair: '#a85a2d',
    eyes: '#3a6e43',
    shirt: '#4a7a56',
    shirtAccent: '#d9b86c',
    pants: '#3a3029',
    boots: '#4d3b2c',
  },
};

function configureSkinTexture<T extends THREE.Texture>(tex: T): T {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a crisp procedural 64x64 Minecraft player skin onto a CanvasTexture.
 */
export function createDefaultSkinTexture(colors: ActorSkinColors): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 64, 64);

  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // --- HEAD (0,0 .. 32,16) ---
  // Top (8,0,8,8)
  fill(8, 0, 8, 8, colors.hair);
  fill(10, 2, 4, 3, '#5c3f2b');
  // Bottom (16,0,8,8)
  fill(16, 0, 8, 8, colors.skinShade);
  // Right (0,8,8,8)
  fill(0, 8, 8, 8, colors.skin);
  fill(0, 8, 8, 3, colors.hair);
  fill(0, 11, 2, 2, colors.hair);
  // Front (8,8,8,8)
  fill(8, 8, 8, 8, colors.skin);
  fill(8, 8, 8, 2, colors.hair);
  fill(8, 10, 1, 1, colors.hair);
  fill(15, 10, 1, 1, colors.hair);
  // Eyes
  fill(9, 12, 2, 1, '#f4f4f4');
  fill(10, 12, 1, 1, colors.eyes);
  fill(13, 12, 2, 1, '#f4f4f4');
  fill(13, 12, 1, 1, colors.eyes);
  // Eyebrows
  fill(9, 11, 2, 1, colors.hair);
  fill(13, 11, 2, 1, colors.hair);
  // Nose shade
  fill(11, 13, 2, 1, colors.skinShade);
  // Resting mouth
  fill(10, 14, 4, 1, '#8c6248');
  // Left (16,8,8,8)
  fill(16, 8, 8, 8, colors.skin);
  fill(16, 8, 8, 3, colors.hair);
  fill(22, 11, 2, 2, colors.hair);
  // Back (24,8,8,8)
  fill(24, 8, 8, 8, colors.hair);
  fill(24, 14, 8, 2, colors.skinShade);

  // --- TORSO (16,16 .. 40,32) ---
  // Top (20,16,8,4)
  fill(20, 16, 8, 4, colors.shirt);
  fill(22, 18, 4, 2, colors.skinShade);
  // Bottom (28,16,8,4)
  fill(28, 16, 8, 4, colors.pants);
  // Right (16,20,4,12)
  fill(16, 20, 4, 12, colors.shirt);
  // Front (20,20,8,12)
  fill(20, 20, 8, 12, colors.shirt);
  // Collar & jacket stripe detail
  fill(22, 20, 4, 2, colors.skinShade);
  fill(23, 22, 2, 10, colors.shirtAccent);
  fill(20, 30, 8, 2, '#1f232b'); // belt
  fill(23, 30, 2, 2, '#d4a34a'); // belt buckle
  // Left (28,20,4,12)
  fill(28, 20, 4, 12, colors.shirt);
  // Back (32,20,8,12)
  fill(32, 20, 8, 12, colors.shirt);
  fill(32, 30, 8, 2, '#1f232b');

  // Helper to paint an arm box (4x12x4)
  const paintArm = (ox: number, oy: number) => {
    fill(ox + 4, oy, 4, 4, colors.shirt); // top
    fill(ox + 8, oy, 4, 4, colors.skinShade); // bottom hand
    // Sides & front/back
    for (const sx of [ox, ox + 4, ox + 8, ox + 12]) {
      fill(sx, oy + 4, 4, 7, colors.shirt); // sleeve
      fill(sx, oy + 10, 4, 1, colors.shirtAccent); // cuff
      fill(sx, oy + 11, 4, 5, colors.skin); // forearm/hand
    }
  };

  // Right arm (40,16)
  paintArm(40, 16);
  // Left arm (32,48)
  paintArm(32, 48);

  // Helper to paint a leg box (4x12x4)
  const paintLeg = (ox: number, oy: number) => {
    fill(ox + 4, oy, 4, 4, colors.pants); // top
    fill(ox + 8, oy, 4, 4, colors.boots); // sole
    for (const sx of [ox, ox + 4, ox + 8, ox + 12]) {
      fill(sx, oy + 4, 4, 9, colors.pants);
      fill(sx, oy + 13, 4, 3, colors.boots);
    }
  };

  // Right leg (0,16)
  paintLeg(0, 16);
  // Left leg (16,48)
  paintLeg(16, 48);

  const tex = new THREE.CanvasTexture(canvas);
  return configureSkinTexture(tex);
}

/**
 * Loads a standard Minecraft skin PNG file (64x64 or legacy 64x32) uploaded by the user.
 */
export async function loadSkinTextureFromFile(file: File): Promise<{
  texture: THREE.Texture;
  isLegacy64x32: boolean;
}> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const isLegacy64x32 = img.naturalHeight > 0 && img.naturalWidth / img.naturalHeight >= 1.8;
    const texture = new THREE.Texture(img);
    configureSkinTexture(texture);
    return { texture, isLegacy64x32 };
  } finally {
    URL.revokeObjectURL(url);
  }
}
