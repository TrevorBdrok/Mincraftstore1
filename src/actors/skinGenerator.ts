import type { ActorSkinColors, SkinArmModel } from './types';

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
  oldman: {
    skin: '#d6b296',
    skinShade: '#b89074',
    hair: '#c8cdd4',
    eyes: '#495866',
    shirt: '#edeae1',
    shirtAccent: '#8a5a3c',
    pants: '#4a433d',
    boots: '#2d241e',
  },
  girl: {
    skin: '#ebd0b8',
    skinShade: '#d4b296',
    hair: '#7a4b2a',
    eyes: '#3f6f8a',
    shirt: '#b85c6b',
    shirtAccent: '#e6d39c',
    pants: '#4f5d75',
    boots: '#543c2c',
  },
  brother: {
    skin: '#dfb99a',
    skinShade: '#c49876',
    hair: '#2b2420',
    eyes: '#45594a',
    shirt: '#3e4756',
    shirtAccent: '#7f5e42',
    pants: '#282c34',
    boots: '#2f2925',
  },
  guard: {
    skin: '#cfa988',
    skinShade: '#b08663',
    hair: '#3b332d',
    eyes: '#3b4f6b',
    shirt: '#545f6e',
    shirtAccent: '#d1a84b',
    pants: '#3b434f',
    boots: '#252930',
  },
};

export interface CharacterPresetSpec {
  id: string;
  displayName: string;
  scale: number;
  armModel: SkinArmModel;
  armor?: boolean;
  armorColor?: string;
  armorAccent?: string;
}

export const STORY_CHARACTER_PRESETS: Record<string, CharacterPresetSpec> = {
  mark: { id: 'mark', displayName: 'Марк', scale: 1.0, armModel: 'classic' },
  oldman: { id: 'oldman', displayName: 'Старик', scale: 0.96, armModel: 'classic' },
  girl: { id: 'girl', displayName: 'Девочка', scale: 0.75, armModel: 'slim' },
  brother: { id: 'brother', displayName: 'Брат', scale: 0.9, armModel: 'slim' },
  guard: {
    id: 'guard',
    displayName: 'Охранник',
    scale: 1.04,
    armModel: 'classic',
    armor: true,
    armorColor: '#5c6675',
    armorAccent: '#d1a84b',
  },
};

export interface LoadedSkinData {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  isLegacy64x32: boolean;
  detectedArmModel: SkinArmModel;
}

/**
 * Auto-detects Slim (3px arms) vs Classic (4px arms) by checking transparency
 * on pixels (54, 20) and (55, 20) of the right arm area in a 64x64 Minecraft skin.
 */
export function detectSkinArmModel(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): SkinArmModel {
  if (height < 64) return 'classic';
  const sx = Math.round((54 / 64) * width);
  const sy = Math.round((20 / 64) * height);
  const data = ctx.getImageData(sx, sy, 2, 1).data;
  const bothTransparent = data[3] < 16 && data[7] < 16;
  return bothTransparent ? 'slim' : 'classic';
}

function imageToSkinData(img: HTMLImageElement): LoadedSkinData {
  const width = img.naturalWidth || 64;
  const height = img.naturalHeight || 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0);

  const isLegacy64x32 = height > 0 && width / height >= 1.8;
  const detectedArmModel = isLegacy64x32 ? 'classic' : detectSkinArmModel(ctx, width, height);

  return { canvas, width, height, isLegacy64x32, detectedArmModel };
}

/**
 * Draws a rich, shaded procedural 64x64 Minecraft skin with pixel grain, hair depth,
 * and outfit details (far richer than flat solid rectangles).
 */
export function createDefaultSkinCanvas(colors: ActorSkinColors): LoadedSkinData {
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

  // Deterministic shade helper for authentic Minecraft pixel texture
  const shiftHex = (hex: string, delta: number) => {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
    const b = Math.max(0, Math.min(255, (num & 255) + delta));
    return `rgb(${r},${g},${b})`;
  };
  const texturedFill = (x: number, y: number, w: number, h: number, base: string, amp = 12) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const hash = Math.sin((x + dx) * 12.9898 + (y + dy) * 78.233) * 43758.5453;
        const n = (hash - Math.floor(hash)) * 2 - 1;
        fill(x + dx, y + dy, 1, 1, shiftHex(base, Math.round(n * amp)));
      }
    }
  };

  const isGirl = colors.shirt === '#b85c6b';
  const isOldman = colors.hair === '#c8cdd4';

  // Head top & bottom
  texturedFill(8, 0, 8, 8, colors.hair, 16);
  texturedFill(16, 0, 8, 8, colors.skinShade, 8);

  // Side faces (right 0..8, left 16..24) with rich hair framing
  texturedFill(0, 8, 8, 8, colors.skin, 6);
  texturedFill(16, 8, 8, 8, colors.skin, 6);
  if (isGirl) {
    // Longer hair draping down both sides of the face
    texturedFill(0, 8, 8, 5, colors.hair, 15);
    texturedFill(0, 13, 4, 3, colors.hair, 14);
    texturedFill(16, 8, 8, 5, colors.hair, 15);
    texturedFill(20, 13, 4, 3, colors.hair, 14);
    // Cute ribbon accent on side
    fill(2, 9, 2, 1, '#e6d39c');
    fill(20, 9, 2, 1, '#e6d39c');
  } else {
    texturedFill(0, 8, 8, 3, colors.hair, 15);
    texturedFill(0, 11, 2, 3, colors.hair, 12); // sideburn
    texturedFill(16, 8, 8, 3, colors.hair, 15);
    texturedFill(22, 11, 2, 3, colors.hair, 12);
  }

  // Front face (8, 8)
  texturedFill(8, 8, 8, 8, colors.skin, 5);
  texturedFill(8, 8, 8, 2, colors.hair, 14);
  if (isGirl) {
    // Framed bangs
    texturedFill(8, 10, 2, 2, colors.hair, 12);
    texturedFill(14, 10, 2, 2, colors.hair, 12);
    fill(10, 10, 1, 1, colors.hair);
    fill(13, 10, 1, 1, colors.hair);
  } else if (isOldman) {
    // Silver temple wisps & gentle mustache
    fill(8, 10, 1, 2, shiftHex(colors.hair, -18));
    fill(15, 10, 1, 2, shiftHex(colors.hair, -18));
    texturedFill(10, 13, 4, 1, shiftHex(colors.hair, -14), 10);
  } else {
    fill(8, 10, 1, 1, colors.hair);
    fill(15, 10, 1, 1, colors.hair);
  }

  // Eyes (row 12 => patch row 4)
  fill(9, 12, 2, 1, '#f4f4f4');
  fill(10, 12, 1, 1, colors.eyes);
  fill(13, 12, 2, 1, '#f4f4f4');
  fill(13, 12, 1, 1, colors.eyes);
  // Eyebrows (row 11)
  fill(9, 11, 2, 1, shiftHex(colors.hair, -20));
  fill(13, 11, 2, 1, shiftHex(colors.hair, -20));
  // Subtle neutral mouth
  fill(10, 14, 4, 1, isGirl ? '#b57b6f' : '#8c6248');

  // Back of head (24, 8) — shaded strands so back views never look flat clay!
  texturedFill(24, 8, 8, 8, colors.hair, 18);
  for (let i = 0; i < 4; i++) {
    fill(24 + i * 2, 10 + (i % 2), 1, 5, shiftHex(colors.hair, -22));
  }
  if (isGirl) {
    fill(25, 14, 6, 1, '#e6d39c');
  } else if (isOldman) {
    texturedFill(24, 14, 8, 2, shiftHex(colors.hair, -24), 10);
  }

  // Torso (front 20,20; back 32,20; sides 16,20 & 28,20)
  texturedFill(20, 16, 8, 4, colors.shirt, 10);
  texturedFill(28, 16, 8, 4, colors.pants, 10);
  texturedFill(16, 20, 4, 12, shiftHex(colors.shirt, -10), 10);
  texturedFill(20, 20, 8, 12, colors.shirt, 11);
  texturedFill(28, 20, 4, 12, shiftHex(colors.shirt, -10), 10);
  texturedFill(32, 20, 8, 12, shiftHex(colors.shirt, -14), 12);

  if (isOldman) {
    // Keeper apron over shirt (front + straps on back)
    texturedFill(21, 23, 6, 9, colors.shirtAccent, 12);
    fill(21, 20, 1, 3, colors.shirtAccent);
    fill(26, 20, 1, 3, colors.shirtAccent);
    fill(22, 26, 4, 1, shiftHex(colors.shirtAccent, -20)); // pocket edge
    fill(33, 21, 6, 1, colors.shirtAccent);
    fill(33, 20, 1, 10, colors.shirtAccent);
    fill(38, 20, 1, 10, colors.shirtAccent);
  } else {
    // Collar + accent placket + belt
    fill(22, 20, 4, 1, shiftHex(colors.shirt, -26));
    fill(23, 22, 2, 8, colors.shirtAccent);
    fill(33, 20, 6, 1, shiftHex(colors.shirt, -24));
  }
  texturedFill(20, 30, 8, 2, '#242830', 8);
  texturedFill(32, 30, 8, 2, '#242830', 8);
  fill(23, 30, 2, 1, '#9c8b68'); // belt buckle

  const paintArm = (ox: number, oy: number) => {
    texturedFill(ox + 4, oy, 4, 4, colors.shirt, 10);
    texturedFill(ox + 8, oy, 4, 4, colors.skinShade, 8);
    for (const sx of [ox, ox + 4, ox + 8, ox + 12]) {
      texturedFill(sx, oy + 4, 4, 7, colors.shirt, 11);
      fill(sx, oy + 10, 4, 1, colors.shirtAccent);
      texturedFill(sx, oy + 11, 4, 5, colors.skin, 6);
    }
  };
  paintArm(40, 16);
  paintArm(32, 48);

  const paintLeg = (ox: number, oy: number) => {
    texturedFill(ox + 4, oy, 4, 4, colors.pants, 10);
    texturedFill(ox + 8, oy, 4, 4, colors.boots, 10);
    for (const sx of [ox, ox + 4, ox + 8, ox + 12]) {
      texturedFill(sx, oy + 4, 4, 9, colors.pants, 11);
      texturedFill(sx, oy + 13, 4, 3, colors.boots, 10);
    }
  };
  paintLeg(0, 16);
  paintLeg(16, 48);

  return {
    canvas,
    width: 64,
    height: 64,
    isLegacy64x32: false,
    detectedArmModel: 'classic',
  };
}

export async function loadSkinDataFromUrl(url: string): Promise<LoadedSkinData> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = url;
  });
  return imageToSkinData(img);
}

export async function loadSkinDataFromFile(file: File): Promise<LoadedSkinData> {
  const url = URL.createObjectURL(file);
  try {
    return await loadSkinDataFromUrl(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
