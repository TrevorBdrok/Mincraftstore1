import * as THREE from 'three';
import type { TexturePack, TexturePackInfo } from './types';
import { TERRAIN_ATLAS_MAP, VANILLA_TO_ENGINE_MAP } from './vanillaTextureMap';

type PixelDrawer = (ctx: CanvasRenderingContext2D, rng: () => number) => void;

interface Palette {
  woodBase: string;
  woodMid: string;
  woodDark: string;
  woodLight: string;
  stoneBase: string;
  stoneMid: string;
  stoneDark: string;
  stoneLight: string;
  plasterBase: string;
  plasterMid: string;
  plasterTrim: string;
  ceilingBase: string;
  ceilingLine: string;
  deskTop: string;
  deskEdge: string;
  chairBase: string;
  chairCushion: string;
  mugBody: string;
  mugStripe: string;
  mugCoffee: string;
  rugBase: string;
  rugAccent: string;
  rugBorder: string;
  frameBase: string;
  glassTint: string;
  glassReflect: string;
  lampCore: string;
  lampFrame: string;
}

const PALETTES: Record<string, { name: string; palette: Palette }> = {
  classic: {
    name: 'Классика (встроенный)',
    palette: {
      woodBase: '#8c6239',
      woodMid: '#78522d',
      woodDark: '#593a1d',
      woodLight: '#a67a4d',
      stoneBase: '#69707a',
      stoneMid: '#565c66',
      stoneDark: '#3f454e',
      stoneLight: '#808894',
      plasterBase: '#a89f8d',
      plasterMid: '#99907e',
      plasterTrim: '#6e5236',
      ceilingBase: '#5d4a38',
      ceilingLine: '#423326',
      deskTop: '#7a4f2b',
      deskEdge: '#4d3018',
      chairBase: '#6b4426',
      chairCushion: '#3c5f78',
      mugBody: '#d9d4c7',
      mugStripe: '#c25934',
      mugCoffee: '#3b2416',
      rugBase: '#7c3430',
      rugAccent: '#c48d42',
      rugBorder: '#4d1f1d',
      frameBase: '#3d2a1d',
      glassTint: '#7ca7cc',
      glassReflect: '#c7e2f5',
      lampCore: '#ffd27a',
      lampFrame: '#2d3138',
    },
  },
  warm_cabin: {
    name: 'Тёплая каюта',
    palette: {
      woodBase: '#9c5f34',
      woodMid: '#824c27',
      woodDark: '#5c3318',
      woodLight: '#b87646',
      stoneBase: '#5e5652',
      stoneMid: '#4c4541',
      stoneDark: '#36302d',
      stoneLight: '#756c67',
      plasterBase: '#bfa888',
      plasterMid: '#ab9474',
      plasterTrim: '#6e3d21',
      ceilingBase: '#69442c',
      ceilingLine: '#452b1a',
      deskTop: '#6e3e20',
      deskEdge: '#3e210e',
      chairBase: '#784422',
      chairCushion: '#8f472e',
      mugBody: '#e8dcc8',
      mugStripe: '#477068',
      mugCoffee: '#2f1a0f',
      rugBase: '#315457',
      rugAccent: '#d99e4e',
      rugBorder: '#1f3638',
      frameBase: '#382012',
      glassTint: '#8cb3c7',
      glassReflect: '#d7eaf2',
      lampCore: '#ffcf6e',
      lampFrame: '#26211e',
    },
  },
};

export const BUILT_IN_TEXTURE_PACKS: TexturePackInfo[] = [
  { id: 'finlandpack', name: 'FinlandPack 16×16 (1.4.2)' },
  ...Object.entries(PALETTES).map(([id, value]) => ({ id, name: value.name })),
];

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function configurePixelTexture(tex: THREE.Texture, isRepeat = false): THREE.Texture {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = isRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = isRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvasTexture(seed: number, draw: PixelDrawer, repeat = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, createRng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  configurePixelTexture(tex, repeat);
  return tex;
}

function buildPaletteDrawers(
  p: Palette
): Record<string, { seed: number; draw: PixelDrawer; repeat?: boolean }> {
  return {
    oak_planks: {
      seed: 101,
      repeat: true,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.woodBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = rng();
            if (r < 0.22) {
              ctx.fillStyle = p.woodMid;
              ctx.fillRect(x, y, 1, 1);
            } else if (r > 0.84) {
              ctx.fillStyle = p.woodLight;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 4, 16, 1);
        ctx.fillRect(0, 8, 16, 1);
        ctx.fillRect(0, 12, 16, 1);
        ctx.fillRect(5, 0, 1, 4);
        ctx.fillRect(12, 4, 1, 4);
        ctx.fillRect(3, 8, 1, 4);
        ctx.fillRect(10, 12, 1, 4);
      },
    },
    stone: {
      seed: 200,
      repeat: true,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.stoneBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = rng();
            if (r < 0.3) {
              ctx.fillStyle = p.stoneMid;
              ctx.fillRect(x, y, 1, 1);
            } else if (r > 0.82) {
              ctx.fillStyle = p.stoneLight;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      },
    },
    cobblestone: {
      seed: 201,
      repeat: true,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.stoneDark;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y += 4) {
          for (let x = 0; x < 16; x += 4) {
            ctx.fillStyle = rng() > 0.5 ? p.stoneBase : p.stoneMid;
            ctx.fillRect(x + 1, y + 1, 3, 3);
            ctx.fillStyle = p.stoneLight;
            ctx.fillRect(x + 1, y + 1, 2, 1);
          }
        }
      },
    },
    dirt: {
      seed: 205,
      repeat: true,
      draw: (ctx, rng) => {
        ctx.fillStyle = '#6e4c31';
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = rng();
            if (r < 0.25) {
              ctx.fillStyle = '#593b24';
              ctx.fillRect(x, y, 1, 1);
            } else if (r > 0.86) {
              ctx.fillStyle = '#876342';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      },
    },
    grass_block_top: {
      seed: 206,
      repeat: true,
      draw: (ctx, rng) => {
        ctx.fillStyle = '#558a3a';
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = rng();
            if (r < 0.28) {
              ctx.fillStyle = '#47782f';
              ctx.fillRect(x, y, 1, 1);
            } else if (r > 0.8) {
              ctx.fillStyle = '#6aa649';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      },
    },
    grass_block_side: {
      seed: 207,
      repeat: false,
      draw: (ctx, rng) => {
        ctx.fillStyle = '#6e4c31';
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 3; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (rng() < 0.25) {
              ctx.fillStyle = '#593b24';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        for (let x = 0; x < 16; x++) {
          const depth = 3 + ((x * 7) % 3);
          ctx.fillStyle = '#558a3a';
          ctx.fillRect(x, 0, 1, depth);
          ctx.fillStyle = '#47782f';
          ctx.fillRect(x, depth - 1, 1, 1);
        }
      },
    },
    oak_log_side: {
      seed: 208,
      draw: (ctx, rng) => {
        ctx.fillStyle = '#5c442d';
        ctx.fillRect(0, 0, 16, 16);
        for (let x = 0; x < 16; x += 2) {
          ctx.fillStyle = rng() > 0.5 ? '#473320' : '#6e5236';
          ctx.fillRect(x, 0, 1, 16);
        }
      },
    },
    oak_log_top: {
      seed: 209,
      draw: (ctx) => {
        ctx.fillStyle = '#5c442d';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#b08b5c';
        ctx.fillRect(2, 2, 12, 12);
        ctx.fillStyle = '#8c6a41';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#b08b5c';
        ctx.fillRect(6, 6, 4, 4);
      },
    },
    stone_brick: {
      seed: 202,
      repeat: true,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.stoneBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = rng();
            if (r < 0.24) {
              ctx.fillStyle = p.stoneMid;
              ctx.fillRect(x, y, 1, 1);
            } else if (r > 0.85) {
              ctx.fillStyle = p.stoneLight;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = p.stoneDark;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 8, 16, 1);
        ctx.fillRect(0, 0, 1, 8);
        ctx.fillRect(8, 0, 1, 8);
        ctx.fillRect(4, 8, 1, 8);
        ctx.fillRect(12, 8, 1, 8);
      },
    },
    plaster_wall: {
      seed: 303,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.plasterBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (rng() < 0.28) {
              ctx.fillStyle = p.plasterMid;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = p.plasterTrim;
        ctx.fillRect(0, 15, 16, 1);
      },
    },
    ceiling_tile: {
      seed: 404,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.ceilingBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (rng() < 0.2) {
              ctx.fillStyle = p.ceilingLine;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = p.ceilingLine;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 0, 1, 16);
      },
    },
    desk: {
      seed: 505,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.deskTop;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (rng() < 0.22) {
              ctx.fillStyle = p.woodMid;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = p.deskEdge;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
      },
    },
    chair: {
      seed: 606,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.chairBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (rng() < 0.2) {
              ctx.fillStyle = p.woodDark;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      },
    },
    chair_cushion: {
      seed: 607,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.chairCushion;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 1; y < 15; y++) {
          for (let x = 1; x < 15; x++) {
            if ((x + y) % 4 === 0 || rng() < 0.14) {
              ctx.fillStyle = 'rgba(255,255,255,0.08)';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      },
    },
    mug: {
      seed: 707,
      draw: (ctx) => {
        ctx.fillStyle = p.mugBody;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.mugStripe;
        ctx.fillRect(0, 6, 16, 3);
      },
    },
    mug_coffee: {
      seed: 708,
      draw: (ctx) => {
        ctx.fillStyle = p.mugCoffee;
        ctx.fillRect(0, 0, 16, 16);
      },
    },
    window_frame: {
      seed: 808,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.frameBase;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (rng() < 0.25) {
              ctx.fillStyle = 'rgba(255,255,255,0.06)';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      },
    },
    glass: {
      seed: 909,
      draw: (ctx) => {
        ctx.clearRect(0, 0, 16, 16);
        ctx.fillStyle = p.glassTint;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(0, 0, 16, 16);
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = p.frameBase;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
        ctx.fillRect(0, 0, 1, 16);
        ctx.fillRect(15, 0, 1, 16);
        ctx.fillStyle = p.glassReflect;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(3, 3, 1, 2);
        ctx.fillRect(4, 2, 1, 2);
        ctx.globalAlpha = 1;
      },
    },
    bookshelf: {
      seed: 1010,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.woodBase;
        ctx.fillRect(0, 0, 16, 2);
        ctx.fillRect(0, 7, 16, 2);
        ctx.fillRect(0, 14, 16, 2);
        const colors = ['#8c3b32', '#355c78', '#4f7348', '#b88b3d', '#6e4c73'];
        let x = 1;
        while (x < 14) {
          const w = 2 + Math.floor(rng() * 2);
          ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
          ctx.fillRect(x, 2, Math.min(w, 15 - x), 5);
          ctx.fillRect(x, 9, Math.min(w, 15 - x), 5);
          x += w + (rng() > 0.75 ? 1 : 0);
        }
      },
    },
    rug: {
      seed: 1111,
      draw: (ctx) => {
        ctx.fillStyle = p.rugBase;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.rugBorder;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
        ctx.fillRect(0, 0, 1, 16);
        ctx.fillRect(15, 0, 1, 16);
        ctx.fillStyle = p.rugAccent;
        ctx.fillRect(2, 2, 12, 1);
        ctx.fillRect(2, 13, 12, 1);
        ctx.fillRect(2, 2, 1, 12);
        ctx.fillRect(13, 2, 1, 12);
      },
    },
    lamp_core: {
      seed: 1212,
      draw: (ctx) => {
        ctx.fillStyle = '#e59a32';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.lampCore;
        ctx.fillRect(1, 1, 14, 14);
        ctx.fillStyle = '#ffe599';
        ctx.fillRect(3, 3, 10, 10);
        ctx.fillStyle = '#fff5cf';
        ctx.fillRect(5, 5, 6, 6);
        // Subtle vertical lantern glass rim accents
        ctx.fillStyle = '#d48224';
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
      },
    },
    lamp_frame: {
      seed: 1213,
      draw: (ctx, rng) => {
        ctx.fillStyle = p.lampFrame;
        ctx.fillRect(0, 0, 16, 16);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = rng();
            if (r > 0.78) {
              ctx.fillStyle = '#474f5c';
              ctx.fillRect(x, y, 1, 1);
            } else if (r < 0.18) {
              ctx.fillStyle = '#1f2329';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = '#525b69';
        ctx.fillRect(0, 0, 16, 1);
      },
    },
    door_top: {
      seed: 1301,
      draw: (ctx) => {
        ctx.fillStyle = p.woodBase;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(0, 0, 16, 2);
        ctx.fillRect(0, 0, 2, 16);
        ctx.fillRect(14, 0, 2, 16);
        ctx.clearRect(3, 3, 10, 8);
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(7, 3, 2, 8);
        ctx.fillRect(3, 6, 10, 2);
        ctx.fillRect(2, 11, 12, 5);
        ctx.fillStyle = '#d4a64a';
        ctx.fillRect(11, 13, 2, 2);
      },
    },
    door_bottom: {
      seed: 1302,
      draw: (ctx) => {
        ctx.fillStyle = p.woodBase;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(0, 0, 2, 16);
        ctx.fillRect(14, 0, 2, 16);
        ctx.fillRect(0, 14, 16, 2);
        ctx.fillStyle = p.woodMid;
        ctx.fillRect(4, 3, 8, 9);
      },
    },
  };
}

/**
 * Slices a classic 256x256 Minecraft 1.4.2 terrain.png atlas into individual 16x16 NearestFilter textures.
 */
function sliceTerrainAtlas(
  atlasImg: HTMLImageElement,
  basePack: TexturePack
): { textures: Record<string, THREE.Texture>; owned: THREE.Texture[]; count: number } {
  const tileSize = Math.max(16, Math.floor(atlasImg.naturalWidth / 16));
  const textures: Record<string, THREE.Texture> = { ...basePack.textures };
  const owned: THREE.Texture[] = [];
  let count = 0;

  for (const [engineKey, coord] of Object.entries(TERRAIN_ATLAS_MAP)) {
    const canvas = document.createElement('canvas');
    canvas.width = tileSize;
    canvas.height = tileSize;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, tileSize, tileSize);
    ctx.drawImage(
      atlasImg,
      coord.col * tileSize,
      coord.row * tileSize,
      tileSize,
      tileSize,
      0,
      0,
      tileSize,
      tileSize
    );

    // Strip opaque pure-white background on FinlandPack glass tile so moon/sky stays visible through window
    if (engineKey === 'glass') {
      const imgData = ctx.getImageData(0, 0, tileSize, tileSize);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) {
          d[i + 3] = 28;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const tex = new THREE.CanvasTexture(canvas);
    configurePixelTexture(tex, engineKey === 'oak_planks' || engineKey === 'stone_brick');
    textures[engineKey] = tex;
    owned.push(tex);
    count++;
  }

  return { textures, owned, count };
}

function loadImageUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = url;
  });
}

/**
 * Generates a built-in procedural 16x16 pixel-art texture pack (NearestFilter, no smoothing).
 */
export function createBuiltInTexturePack(packId: string): TexturePack {
  const entry = PALETTES[packId] ?? PALETTES.classic;
  const drawers = buildPaletteDrawers(entry.palette);
  const textures: Record<string, THREE.Texture> = {};

  for (const [key, cfg] of Object.entries(drawers)) {
    textures[key] = makeCanvasTexture(cfg.seed, cfg.draw, cfg.repeat);
  }

  return {
    id: packId,
    name: entry.name,
    isCustom: false,
    textures,
    dispose: () => {
      Object.values(textures).forEach((t) => t.dispose());
    },
  };
}

/**
 * Loads the bundled FinlandPack-16x16-142-V142 terrain.png atlas from /assets/finlandpack/terrain.png.
 */
export async function loadBundledFinlandPack(): Promise<TexturePack> {
  const base = createBuiltInTexturePack('classic');
  try {
    const atlasImg = await loadImageUrl('/assets/finlandpack/terrain.png');
    const { textures, owned } = sliceTerrainAtlas(atlasImg, base);
    return {
      id: 'finlandpack',
      name: 'FinlandPack 16×16 (1.4.2)',
      isCustom: false,
      textures,
      dispose: () => {
        base.dispose();
        owned.forEach((t) => t.dispose());
      },
    };
  } catch {
    return base;
  }
}

/**
 * Loads a custom Minecraft resource pack folder (vanilla 1.13+ PNG names OR classic terrain.png atlas).
 * Always applies NearestFilter and falls back to the built-in pack for any missing texture.
 */
export async function loadTexturePackFromFiles(
  files: FileList,
  fallbackPackId = 'classic'
): Promise<{ pack: TexturePack; loadedNames: string[]; ignoredNames: string[] }> {
  const base = createBuiltInTexturePack(fallbackPackId === 'finlandpack' ? 'classic' : fallbackPackId);
  const textures: Record<string, THREE.Texture> = { ...base.textures };
  const ownedCustomTextures: THREE.Texture[] = [];
  const loadedNames: string[] = [];
  const ignoredNames: string[] = [];

  const fileArr = Array.from(files);

  // First check for a classic Minecraft terrain.png atlas (e.g. unzipped FinlandPack 1.4.2)
  const terrainFile = fileArr.find((f) => f.name.toLowerCase() === 'terrain.png');
  if (terrainFile) {
    const url = URL.createObjectURL(terrainFile);
    try {
      const atlasImg = await loadImageUrl(url);
      const sliced = sliceTerrainAtlas(atlasImg, base);
      Object.assign(textures, sliced.textures);
      ownedCustomTextures.push(...sliced.owned);
      loadedNames.push(`terrain.png (${sliced.count} блоков)`);
    } catch {
      ignoredNames.push(terrainFile.name);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Load individual vanilla or engine-named PNGs (supports nested assets/minecraft/textures/block/ paths)
  for (const file of fileArr) {
    if (!/\.(png|jpg|jpeg|webp)$/i.test(file.name)) continue;
    if (file.name.toLowerCase() === 'terrain.png') continue;

    const baseName = file.name.replace(/\.[^.]+$/, '').toLowerCase().trim();
    const mappedKeys = VANILLA_TO_ENGINE_MAP[baseName] ?? (base.textures[baseName] ? [baseName] : []);

    if (mappedKeys.length === 0) {
      ignoredNames.push(file.name);
      continue;
    }

    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageUrl(url);
      const tex = new THREE.Texture(img);
      configurePixelTexture(tex, mappedKeys.includes('oak_planks') || mappedKeys.includes('stone_brick'));
      for (const engineKey of mappedKeys) {
        textures[engineKey] = tex;
      }
      ownedCustomTextures.push(tex);
      loadedNames.push(`${baseName} → ${mappedKeys.join(', ')}`);
    } catch {
      ignoredNames.push(file.name);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return {
    pack: {
      id: `custom_${Date.now()}`,
      name: `Ресурс-пак (${loadedNames.length})`,
      isCustom: true,
      textures,
      dispose: () => {
        base.dispose();
        ownedCustomTextures.forEach((t) => t.dispose());
      },
    },
    loadedNames,
    ignoredNames,
  };
}
