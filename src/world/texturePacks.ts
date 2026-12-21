import * as THREE from 'three';
import type { TexturePack, TexturePackInfo } from './types';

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
    name: 'Классика (пиксели)',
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
  noir: {
    name: 'Ночной нуар',
    palette: {
      woodBase: '#4d4640',
      woodMid: '#3f3934',
      woodDark: '#2b2623',
      woodLight: '#615951',
      stoneBase: '#495059',
      stoneMid: '#3a4047',
      stoneDark: '#262a30',
      stoneLight: '#606873',
      plasterBase: '#686e75',
      plasterMid: '#5a6066',
      plasterTrim: '#30343b',
      ceilingBase: '#2f333a',
      ceilingLine: '#1f2227',
      deskTop: '#3e3a38',
      deskEdge: '#242120',
      chairBase: '#3b3532',
      chairCushion: '#46586b',
      mugBody: '#c4c9cf',
      mugStripe: '#b87f2d',
      mugCoffee: '#241812',
      rugBase: '#2e3847',
      rugAccent: '#b08446',
      rugBorder: '#1c232d',
      frameBase: '#1f2226',
      glassTint: '#607891',
      glassReflect: '#adc2d9',
      lampCore: '#ffba52',
      lampFrame: '#1b1d21',
    },
  },
};

export const BUILT_IN_TEXTURE_PACKS: TexturePackInfo[] = Object.entries(PALETTES).map(
  ([id, value]) => ({ id, name: value.name })
);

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

function buildPaletteDrawers(p: Palette): Record<string, { seed: number; draw: PixelDrawer; repeat?: boolean }> {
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
        // Horizontal plank seams
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 4, 16, 1);
        ctx.fillRect(0, 8, 16, 1);
        ctx.fillRect(0, 12, 16, 1);
        // Staggered vertical seams
        ctx.fillRect(5, 0, 1, 4);
        ctx.fillRect(12, 4, 1, 4);
        ctx.fillRect(3, 8, 1, 4);
        ctx.fillRect(10, 12, 1, 4);
        // Highlights beneath seams
        ctx.fillStyle = p.woodLight;
        ctx.fillRect(1, 1, 3, 1);
        ctx.fillRect(7, 5, 4, 1);
        ctx.fillRect(8, 9, 5, 1);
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
        // Top highlight on bricks
        ctx.fillStyle = p.stoneLight;
        ctx.fillRect(1, 1, 6, 1);
        ctx.fillRect(9, 1, 6, 1);
        ctx.fillRect(5, 9, 6, 1);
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
        ctx.fillStyle = p.woodDark;
        ctx.fillRect(0, 14, 16, 1);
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
        ctx.fillRect(0, 7, 16, 1);
        ctx.fillRect(8, 0, 1, 16);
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
            } else if (rng() > 0.88) {
              ctx.fillStyle = p.woodLight;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
        ctx.fillStyle = p.deskEdge;
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
        ctx.fillRect(0, 0, 1, 16);
        ctx.fillRect(15, 0, 1, 16);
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
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, 0, 16, 1);
        ctx.fillRect(0, 15, 16, 1);
        ctx.fillRect(0, 0, 1, 16);
        ctx.fillRect(15, 0, 1, 16);
      },
    },
    mug: {
      seed: 707,
      draw: (ctx) => {
        ctx.fillStyle = p.mugBody;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = p.mugStripe;
        ctx.fillRect(0, 6, 16, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(0, 13, 16, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(2, 2, 2, 10);
      },
    },
    mug_coffee: {
      seed: 708,
      draw: (ctx) => {
        ctx.fillStyle = p.mugCoffee;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#5c3c28';
        ctx.fillRect(3, 3, 4, 2);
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
        ctx.fillRect(10, 11, 1, 2);
        ctx.fillRect(11, 10, 1, 2);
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
        const bookColors = ['#8c3b32', '#355c78', '#4f7348', '#b88b3d', '#6e4c73', '#a65e3a'];
        // Upper row of books
        let x = 1;
        while (x < 14) {
          const w = 2 + Math.floor(rng() * 2);
          ctx.fillStyle = bookColors[Math.floor(rng() * bookColors.length)];
          ctx.fillRect(x, 2, Math.min(w, 15 - x), 5);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(x, 3, 1, 1);
          x += w + (rng() > 0.75 ? 1 : 0);
        }
        // Lower row of books
        x = 1;
        while (x < 14) {
          const w = 2 + Math.floor(rng() * 2);
          ctx.fillStyle = bookColors[Math.floor(rng() * bookColors.length)];
          ctx.fillRect(x, 9, Math.min(w, 15 - x), 5);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(x, 11, 1, 1);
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
        // Inner diamond motif
        ctx.fillRect(7, 5, 2, 1);
        ctx.fillRect(6, 6, 4, 1);
        ctx.fillRect(5, 7, 6, 2);
        ctx.fillRect(6, 9, 4, 1);
        ctx.fillRect(7, 10, 2, 1);
      },
    },
    lamp_core: {
      seed: 1212,
      draw: (ctx) => {
        ctx.fillStyle = p.lampCore;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#fff3c4';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#ff9d2e';
        ctx.fillRect(0, 0, 16, 2);
        ctx.fillRect(0, 14, 16, 2);
      },
    },
    lamp_frame: {
      seed: 1213,
      draw: (ctx) => {
        ctx.fillStyle = p.lampFrame;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(2, 2, 12, 1);
      },
    },
  };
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
 * Loads a custom texture pack from a user-selected folder (<input type="file" webkitdirectory />).
 * Filenames without extension match block keys (e.g. oak_planks.png, stone_brick.png, glass.png).
 * Missing textures gracefully fall back to the active base pack.
 */
export async function loadTexturePackFromFiles(
  files: FileList,
  fallbackPackId = 'classic'
): Promise<{ pack: TexturePack; loadedNames: string[]; ignoredNames: string[] }> {
  const base = createBuiltInTexturePack(fallbackPackId);
  const textures: Record<string, THREE.Texture> = { ...base.textures };
  const ownedCustomTextures: THREE.Texture[] = [];
  const loadedNames: string[] = [];
  const ignoredNames: string[] = [];

  const fileArr = Array.from(files);
  for (const file of fileArr) {
    if (!/\.(png|jpg|jpeg|webp)$/i.test(file.name)) {
      ignoredNames.push(file.name);
      continue;
    }

    const key = file.name.replace(/\.[^.]+$/, '').toLowerCase().trim();
    const url = URL.createObjectURL(file);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const tex = new THREE.Texture(img);
      configurePixelTexture(tex, key === 'oak_planks' || key === 'stone_brick');
      if (textures[key] && base.textures[key] === textures[key]) {
        // Keep base texture disposal clean
      }
      textures[key] = tex;
      ownedCustomTextures.push(tex);
      loadedNames.push(key);
    } catch {
      ignoredNames.push(file.name);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return {
    pack: {
      id: `custom_${Date.now()}`,
      name: `Пользовательский (${loadedNames.length})`,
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
