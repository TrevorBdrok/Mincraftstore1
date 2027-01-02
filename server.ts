import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  CATALOG_MAX_BOXES,
  CATALOG_MAX_PIXELS_PER_AXIS,
  type CatalogAction,
  type CatalogBoxPart,
  type CatalogCategory,
  type CatalogMoodTag,
  type CatalogMountKind,
  type CatalogPropEntry,
  type PropCatalogFile,
} from './src/catalog/types.js';

import {
  MAX_BOXES_PER_MODULE,
  type AssetKind,
  type AssetLibraryFile,
  type LibraryAssetEntry,
} from './src/catalog/libraryTypes.js';
import {
  isDuplicateAssetId,
  propToLibraryAsset,
  searchLibraryAssets,
} from './src/catalog/assetLibrary.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const CATALOG_PATH = path.resolve(ROOT_DIR, 'public/catalog/props.json');
const LIBRARY_PATH = path.resolve(ROOT_DIR, 'public/catalog/library.json');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const VALID_CATEGORIES = new Set<CatalogCategory>([
  'light',
  'tool',
  'food',
  'weapon',
  'furniture',
  'container',
  'decor',
  'document',
]);

const VALID_ACTIONS = new Set<CatalogAction>([
  'hold',
  'use',
  'place_on',
  'hang',
  'sit',
  'store',
  'read',
]);

const VALID_MOODS = new Set<CatalogMoodTag>([
  'warm',
  'cold',
  'danger',
  'cozy',
  'industrial',
  'mystery',
  'magic',
  'neutral',
]);

const VALID_MOUNTS = new Set<CatalogMountKind>([
  'floor_rest',
  'table_rest',
  'wall_mount',
  'hang',
  'hand_only',
]);

function readCatalogFile(): PropCatalogFile {
  const raw = fs.readFileSync(CATALOG_PATH, 'utf-8');
  return JSON.parse(raw) as PropCatalogFile;
}

function writeCatalogFile(data: PropCatalogFile): void {
  fs.mkdirSync(path.dirname(CATALOG_PATH), { recursive: true });
  fs.writeFileSync(CATALOG_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
}

function readLibraryFile(): AssetLibraryFile {
  if (!fs.existsSync(LIBRARY_PATH)) {
    return { version: 1, updatedAt: new Date().toISOString(), maxBoxesPerModule: MAX_BOXES_PER_MODULE, assets: [] };
  }
  const raw = fs.readFileSync(LIBRARY_PATH, 'utf-8');
  return JSON.parse(raw) as AssetLibraryFile;
}

function writeLibraryFile(data: AssetLibraryFile): void {
  fs.mkdirSync(path.dirname(LIBRARY_PATH), { recursive: true });
  fs.writeFileSync(LIBRARY_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
}

function getMergedLibraryAssets(): LibraryAssetEntry[] {
  const byId = new Map<string, LibraryAssetEntry>();
  try {
    const props = readCatalogFile().props ?? [];
    for (const p of props) byId.set(p.id, propToLibraryAsset(p));
  } catch {
    // ignore missing props file
  }
  const lib = readLibraryFile();
  for (const a of lib.assets ?? []) byId.set(a.id, a);
  return Array.from(byId.values());
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(4))));
}

function sanitizeHexColor(v: unknown, fallback = '#9ca3af'): string {
  if (typeof v !== 'string') return fallback;
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^[0-9a-f]{6}$/.test(s)) return `#${s}`;
  if (/^0x[0-9a-f]{6}$/.test(s)) return `#${s.slice(2)}`;
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

function sanitizeSlug(v: string): string {
  const base = v
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return base || `prop_${Date.now().toString(36)}`;
}

function sanitizeBox(raw: unknown, maxExtent: [number, number, number]): CatalogBoxPart | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const w = clampNum(b.w, 0.02, maxExtent[0], 0.08);
  const h = clampNum(b.h, 0.02, maxExtent[1], 0.08);
  const d = clampNum(b.d, 0.02, maxExtent[2], 0.08);
  const x = clampNum(b.x, -maxExtent[0], maxExtent[0], 0);
  const y = clampNum(b.y, -maxExtent[1], maxExtent[1], 0);
  const z = clampNum(b.z, -maxExtent[2], maxExtent[2], 0);
  const part: CatalogBoxPart = {
    w,
    h,
    d,
    x,
    y,
    z,
    color: sanitizeHexColor(b.color),
  };
  if (b.emissive === true) part.emissive = true;
  if (typeof b.texture === 'string' && b.texture.trim()) {
    part.texture = b.texture.trim().slice(0, 40);
  }
  return part;
}

function sanitizePropEntry(
  raw: Record<string, unknown>,
  fallbackMeta?: { description?: string; nameRu?: string; nameEn?: string; category?: CatalogCategory; dimensionsBlocks?: [number, number, number] }
): { prop?: CatalogPropEntry; error?: string } {
  const nameRu =
    typeof raw.name_ru === 'string' && raw.name_ru.trim()
      ? raw.name_ru.trim().slice(0, 60)
      : fallbackMeta?.nameRu?.trim() || 'Новый предмет';
  const nameEn =
    typeof raw.name_en === 'string' && raw.name_en.trim()
      ? raw.name_en.trim().slice(0, 60)
      : fallbackMeta?.nameEn?.trim() || 'Custom Prop';

  const id = sanitizeSlug(
    typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : nameEn || nameRu
  );

  const catCandidate = String(raw.category ?? fallbackMeta?.category ?? 'decor') as CatalogCategory;
  const category: CatalogCategory = VALID_CATEGORIES.has(catCandidate) ? catCandidate : 'decor';

  const rawDims = Array.isArray(raw.dimensionsBlocks)
    ? raw.dimensionsBlocks
    : fallbackMeta?.dimensionsBlocks ?? [0.4, 0.4, 0.4];
  const dims: [number, number, number] = [
    clampNum(rawDims[0], 0.0625, 2.0, 0.4),
    clampNum(rawDims[1], 0.0625, 2.5, 0.4),
    clampNum(rawDims[2], 0.0625, 2.0, 0.4),
  ];

  const maxExtent: [number, number, number] = [
    Math.max(1.0, dims[0] * 1.15),
    Math.max(1.0, dims[1] * 1.15),
    Math.max(1.0, dims[2] * 1.15),
  ];

  const rawBoxes = Array.isArray(raw.boxes) ? raw.boxes.slice(0, CATALOG_MAX_BOXES) : [];
  const boxes: CatalogBoxPart[] = [];
  for (const item of rawBoxes) {
    const clean = sanitizeBox(item, maxExtent);
    if (clean) boxes.push(clean);
  }
  if (boxes.length === 0) {
    return { error: 'Модель должна содержать хотя бы 1 кубический элемент (boxes).' };
  }

  const rawGrips = (raw.gripPoints && typeof raw.gripPoints === 'object'
    ? raw.gripPoints
    : {}) as Record<string, unknown>;
  const rawOne = (rawGrips.oneHand && typeof rawGrips.oneHand === 'object'
    ? rawGrips.oneHand
    : {}) as Record<string, unknown>;
  const rawTwo = (rawGrips.twoHand && typeof rawGrips.twoHand === 'object'
    ? rawGrips.twoHand
    : null) as Record<string, unknown> | null;

  const vec3 = (val: unknown, fb: [number, number, number]): [number, number, number] => {
    if (!Array.isArray(val) || val.length < 3) return fb;
    return [
      clampNum(val[0], -2, 2, fb[0]),
      clampNum(val[1], -2, 2, fb[1]),
      clampNum(val[2], -2, 2, fb[2]),
    ];
  };

  const oneHand = {
    anchor: vec3(rawOne.anchor, [0, 0, 0]),
    pos: vec3(rawOne.pos, [0.02, -0.05, 0.08]),
    rot: vec3(rawOne.rot, [0, 0, 0]),
  };

  const twoHand = rawTwo
    ? {
        anchor: vec3(rawTwo.anchor, [0, 0, 0]),
        pos: vec3(rawTwo.pos, [0.0, -0.06, 0.16]),
        rot: vec3(rawTwo.rot, [0, 0, 0]),
        handSpacing: clampNum(rawTwo.handSpacing, 0.05, 0.6, 0.24),
      }
    : undefined;

  const rawMounts = Array.isArray(raw.mounts) ? raw.mounts : [];
  const mounts = rawMounts
    .map((m) => {
      if (!m || typeof m !== 'object') return null;
      const obj = m as Record<string, unknown>;
      const kind = String(obj.kind) as CatalogMountKind;
      if (!VALID_MOUNTS.has(kind)) return null;
      return {
        kind,
        offset: vec3(obj.offset, [0, 0, 0]),
        normal: vec3(obj.normal, [0, 1, 0]),
      };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  if (mounts.length === 0) {
    mounts.push({
      kind: category === 'furniture' ? 'floor_rest' : 'table_rest',
      offset: [0, -dims[1] / 2, 0],
      normal: [0, 1, 0],
    });
  }

  let light: CatalogPropEntry['light'] = null;
  if (raw.light && typeof raw.light === 'object') {
    const l = raw.light as Record<string, unknown>;
    const level = clampNum(l.level, 0, 15, 0);
    if (level > 0) {
      light = {
        color: sanitizeHexColor(l.color, '#ffcf86'),
        level: Math.round(level),
        flicker:
          l.flicker === 'subtle' || l.flicker === 'emergency' ? l.flicker : 'none',
      };
    }
  }

  const actions = (Array.isArray(raw.actions) ? raw.actions : ['hold', 'place_on'])
    .map((a) => String(a) as CatalogAction)
    .filter((a) => VALID_ACTIONS.has(a));
  if (actions.length === 0) actions.push('hold', 'place_on');

  const mood_tags = (Array.isArray(raw.mood_tags) ? raw.mood_tags : ['neutral'])
    .map((m) => String(m) as CatalogMoodTag)
    .filter((m) => VALID_MOODS.has(m));
  if (mood_tags.length === 0) mood_tags.push('neutral');

  const synonyms = Array.isArray(raw.synonyms)
    ? Array.from(
        new Set(
          raw.synonyms
            .map((s) => String(s).trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 16)
        )
      )
    : [];

  const distinctType =
    typeof raw.distinctType === 'string' && raw.distinctType.trim()
      ? sanitizeSlug(raw.distinctType)
      : `${category}_${id}`;

  const hands: CatalogPropEntry['hands'] =
    category === 'furniture' || category === 'container'
      ? 'both_only'
      : twoHand && !rawOne.anchor
        ? 'both_only'
        : 'either';

  const legacyCategoryMap: Record<CatalogCategory, NonNullable<CatalogPropEntry['legacyCategory']>> = {
    light: 'device',
    tool: 'tool',
    food: 'consumable',
    weapon: 'weapon',
    furniture: 'container',
    container: 'container',
    decor: 'device',
    document: 'device',
  };

  const defaultUses: CatalogPropEntry['uses'] =
    category === 'food'
      ? ['eat']
      : category === 'weapon'
        ? ['swing']
        : category === 'tool'
          ? ['inspect', 'swing']
          : ['inspect'];

  const prop: CatalogPropEntry = {
    id,
    name_ru: nameRu,
    name_en: nameEn,
    synonyms,
    category,
    distinctType,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 260)
        : fallbackMeta?.description?.trim().slice(0, 260) || nameRu,
    dimensionsBlocks: dims,
    boxes,
    gripPoints: {
      oneHand,
      ...(twoHand ? { twoHand } : {}),
    },
    mounts,
    light,
    actions: Array.from(new Set(actions)),
    mood_tags: Array.from(new Set(mood_tags)),
    legacyCategory: legacyCategoryMap[category],
    hands,
    defaultHand: 'right',
    supportedHands: hands === 'both_only' ? ['both'] : ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: hands === 'both_only' ? 'back' : 'belt_right',
    uses: defaultUses,
    orientationCheck: {
      kind: category === 'weapon' || category === 'tool' ? 'blade' : 'upright',
      localAxis: [0, 1, 0],
    },
    stowTransform: {
      pos: [0.18, -0.02, -0.14],
      rot: [0, 0, 0],
    },
    generated: true,
    createdAt: new Date().toISOString(),
  };

  return { prop };
}

const GENERATED_PROP_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'snake_case unique ASCII id' },
    name_ru: { type: 'string', description: 'Short Russian display name' },
    name_en: { type: 'string', description: 'Short English display name' },
    synonyms: {
      type: 'array',
      items: { type: 'string' },
      description: 'Russian and English synonyms',
    },
    category: {
      type: 'string',
      enum: ['light', 'tool', 'food', 'weapon', 'furniture', 'container', 'decor', 'document'],
    },
    distinctType: {
      type: 'string',
      description: 'Explicit silhouette archetype (e.g. metal_kitchen_knife, glass_desk_lamp)',
    },
    description: { type: 'string' },
    dimensionsBlocks: {
      type: 'array',
      items: { type: 'number' },
      description: 'Bounding size [width, height, depth] in Minecraft blocks (1 block = 1.0 = 16 px)',
    },
    boxes: {
      type: 'array',
      description: 'Strictly cubic axis-aligned boxes (max 64 boxes, each part fits within requested dimensions)',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          z: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          d: { type: 'number' },
          color: { type: 'string', description: 'Hex color #rrggbb' },
          emissive: { type: 'boolean' },
          texture: { type: 'string' },
        },
        required: ['x', 'y', 'z', 'w', 'h', 'd', 'color'],
      },
    },
    gripPoints: {
      type: 'object',
      properties: {
        oneHand: {
          type: 'object',
          properties: {
            anchor: { type: 'array', items: { type: 'number' } },
            pos: { type: 'array', items: { type: 'number' } },
            rot: { type: 'array', items: { type: 'number' } },
          },
          required: ['anchor', 'pos', 'rot'],
        },
        twoHand: {
          type: 'object',
          properties: {
            anchor: { type: 'array', items: { type: 'number' } },
            pos: { type: 'array', items: { type: 'number' } },
            rot: { type: 'array', items: { type: 'number' } },
            handSpacing: { type: 'number' },
          },
          required: ['anchor', 'pos', 'rot'],
        },
      },
      required: ['oneHand'],
    },
    mounts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['floor_rest', 'table_rest', 'wall_mount', 'hang', 'hand_only'] },
          offset: { type: 'array', items: { type: 'number' } },
          normal: { type: 'array', items: { type: 'number' } },
        },
        required: ['kind', 'offset', 'normal'],
      },
    },
    light: {
      type: 'object',
      properties: {
        color: { type: 'string' },
        level: { type: 'number' },
        flicker: { type: 'string', enum: ['none', 'subtle', 'emergency'] },
      },
      required: ['color', 'level'],
    },
    actions: {
      type: 'array',
      items: { type: 'string', enum: ['hold', 'use', 'place_on', 'hang', 'sit', 'store', 'read'] },
    },
    mood_tags: {
      type: 'array',
      items: {
        type: 'string',
        enum: ['warm', 'cold', 'danger', 'cozy', 'industrial', 'mystery', 'magic', 'neutral'],
      },
    },
  },
  required: [
    'id',
    'name_ru',
    'name_en',
    'synonyms',
    'category',
    'distinctType',
    'dimensionsBlocks',
    'boxes',
    'gripPoints',
    'mounts',
    'actions',
    'mood_tags',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/catalog', (_req: Request, res: Response) => {
    try {
      const catalog = readCatalogFile();
      res.json(catalog);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Не удалось прочитать каталог props.json',
      });
    }
  });

  app.post('/api/catalog/save', (req: Request, res: Response) => {
    try {
      const rawProp = req.body?.prop as Record<string, unknown> | undefined;
      if (!rawProp || typeof rawProp !== 'object') {
        res.status(400).json({ ok: false, error: 'Не передано поле prop.' });
        return;
      }
      const { prop, error } = sanitizePropEntry(rawProp);
      if (!prop || error) {
        res.status(400).json({ ok: false, error: error || 'Некорректная модель.' });
        return;
      }
      // Preserve explicit non-generated flag if updating an existing handcrafted item
      if (rawProp.generated === false) prop.generated = false;

      const catalog = readCatalogFile();
      const idx = catalog.props.findIndex((p) => p.id === prop.id);
      if (idx >= 0) catalog.props[idx] = prop;
      else catalog.props.push(prop);
      catalog.updatedAt = new Date().toISOString();
      catalog.maxBoxes = CATALOG_MAX_BOXES;
      catalog.maxPixelsPerAxis = CATALOG_MAX_PIXELS_PER_AXIS;
      writeCatalogFile(catalog);
      res.json({ ok: true, prop, catalog });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Не удалось сохранить модель в каталог.',
      });
    }
  });

  app.post('/api/catalog/generate', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      res.status(503).json({
        ok: false,
        error:
          'Серверный ключ GEMINI_API_KEY не настроен в окружении — генерация новых моделей Gemini недоступна.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      description?: string;
      nameRu?: string;
      nameEn?: string;
      category?: CatalogCategory;
      dimensionsBlocks?: [number, number, number];
      previousAttempt?: unknown;
      issues?: string[];
      attempt?: number;
    };

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!description) {
      res.status(400).json({ ok: false, error: 'Введите описание предмета.' });
      return;
    }

    const requestedDims: [number, number, number] =
      Array.isArray(body.dimensionsBlocks) && body.dimensionsBlocks.length === 3
        ? [
            clampNum(body.dimensionsBlocks[0], 0.08, 1.5, 0.35),
            clampNum(body.dimensionsBlocks[1], 0.08, 1.8, 0.35),
            clampNum(body.dimensionsBlocks[2], 0.08, 1.5, 0.35),
          ]
        : [0.35, 0.35, 0.35];

    const systemInstruction = [
      'You are a voxel prop modeler for Minecraft Story Player.',
      'Build STRICTLY cubic axis-aligned box models (no cylinders, no spheres, no rotations per box).',
      'Rules:',
      `- Total boxes MUST be between 3 and ${CATALOG_MAX_BOXES} (prefer 6–20 clean, recognizable boxes).`,
      `- Detail resolution fits within ${CATALOG_MAX_PIXELS_PER_AXIS}x${CATALOG_MAX_PIXELS_PER_AXIS}x${CATALOG_MAX_PIXELS_PER_AXIS} voxel pixels.`,
      '- Use meters / blocks where 1.0 = 1 Minecraft block = 16 px. Origin [0,0,0] is the center of the grip handle for handheld tools/weapons, or center of the object for lamps/decor/furniture.',
      '- Make the silhouette immediately recognizable from all 4 sides and top (e.g., lamp MUST have housing + glowing glass core + struts/cap, NEVER a torch stick; knife MUST have thin blade + guard + handle, NEVER a wrench).',
      '- Every box color must be a valid hex string #rrggbb with good contrast between parts.',
      '- Keep adjacent boxes connected (no floating disconnected pieces).',
      '- Place gripPoints.oneHand.anchor strictly on the handle/body of the prop inside its bounding box.',
      '- Set light.level=0 (or omit light) for non-emitting props.',
    ].join('\n');

    const promptParts: string[] = [
      `Create a cubic Minecraft-style prop model for: "${description}".`,
      body.nameRu ? `Russian name: ${body.nameRu}` : '',
      body.nameEn ? `English name: ${body.nameEn}` : '',
      body.category ? `Category: ${body.category}` : '',
      `Target bounding dimensions [width, height, depth] in blocks: [${requestedDims.join(', ')}].`,
    ].filter(Boolean);

    if (Array.isArray(body.issues) && body.issues.length > 0 && body.previousAttempt) {
      promptParts.push(
        `\nAUTO-FIX ATTEMPT #${body.attempt ?? 2}: The previous model failed verification with these issues:`,
        ...body.issues.map((i) => `- ${i}`),
        `Previous JSON:\n${JSON.stringify(body.previousAttempt).slice(0, 6000)}`,
        'Return a corrected complete JSON object fixing EVERY listed issue.'
      );
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptParts.join('\n'),
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GENERATED_PROP_SCHEMA,
        },
      } as Parameters<typeof ai.interactions.create>[0]);

      const outputText = (interaction as { output_text?: string }).output_text ?? '';
      if (!outputText.trim()) {
        res.status(502).json({ ok: false, error: 'Gemini вернул пустой ответ.' });
        return;
      }

      const parsed = JSON.parse(outputText) as Record<string, unknown>;
      const { prop, error } = sanitizePropEntry(parsed, {
        description,
        nameRu: body.nameRu,
        nameEn: body.nameEn,
        category: body.category,
        dimensionsBlocks: requestedDims,
      });

      if (!prop || error) {
        res.status(502).json({ ok: false, error: error || 'Не удалось разобрать сгенерированную модель.' });
        return;
      }

      res.json({ ok: true, prop });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Ошибка запроса к Gemini API.',
      });
    }
  });

  // --- Unified Asset Library endpoints (with mandatory search-first rule) ---
  app.get('/api/library', (_req: Request, res: Response) => {
    try {
      res.json(readLibraryFile());
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Не удалось прочитать библиотеку library.json',
      });
    }
  });

  app.post('/api/library/search', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        query?: string;
        kind?: AssetKind | 'all';
        tag?: string;
        era_style?: 'sci_fi' | 'medieval' | 'modern' | 'fantasy' | 'universal' | 'all';
      };
      const all = getMergedLibraryAssets();
      const matches = searchLibraryAssets(all, body.query ?? '', {
        kind: body.kind ?? 'all',
        tag: body.tag,
        era_style: body.era_style ?? 'all',
      });
      res.json({ ok: true, total: all.length, matches });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Ошибка поиска по библиотеке.',
      });
    }
  });

  app.post('/api/library/save', (req: Request, res: Response) => {
    try {
      const asset = req.body?.asset as LibraryAssetEntry | undefined;
      const allowOverwrite = Boolean(req.body?.allowOverwrite);
      if (!asset || typeof asset !== 'object' || !asset.id || !asset.name_ru) {
        res.status(400).json({ ok: false, error: 'Некорректный объект ассета (нужны id и name_ru).' });
        return;
      }
      if (Array.isArray(asset.modules)) {
        for (const m of asset.modules) {
          if (!Array.isArray(m.boxes) || m.boxes.length > MAX_BOXES_PER_MODULE) {
            res.status(400).json({
              ok: false,
              error: `Модуль «${m.id}» превышает лимит ${MAX_BOXES_PER_MODULE} кубов.`,
            });
            return;
          }
        }
      } else if (Array.isArray(asset.boxes) && asset.boxes.length > MAX_BOXES_PER_MODULE) {
        res.status(400).json({
          ok: false,
          error: `Простая модель превышает лимит ${MAX_BOXES_PER_MODULE} кубов — разбейте на modules.`,
        });
        return;
      }

      const lib = readLibraryFile();
      const all = getMergedLibraryAssets();
      if (!allowOverwrite) {
        const dup = isDuplicateAssetId(asset.id, all, asset.parent?.id ?? null);
        if (dup.duplicate) {
          res.status(409).json({ ok: false, error: dup.reason, conflictId: dup.conflictId });
          return;
        }
      }

      if (!asset.parent && !asset.createdReason) {
        asset.createdReason = 'Создано вручную в библиотеке.';
      }

      const idx = lib.assets.findIndex((a) => a.id === asset.id);
      if (idx >= 0) lib.assets[idx] = asset;
      else lib.assets.push(asset);
      lib.updatedAt = new Date().toISOString();
      writeLibraryFile(lib);
      res.json({ ok: true, asset, total: lib.assets.length });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Не удалось сохранить ассет в библиотеку.',
      });
    }
  });

  app.post('/api/library/generate', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      query?: string;
      description?: string;
      kind?: AssetKind;
      tags?: string[];
      parentId?: string;
      forceNew?: boolean;
      createdReason?: string;
      dimensionsBlocks?: [number, number, number];
    };
    const query = String(body.query ?? body.description ?? '').trim();
    if (!query) {
      res.status(400).json({ ok: false, error: 'Укажите название или описание ассета.' });
      return;
    }

    // Rule #2: ALWAYS SEARCH FIRST before creating a new asset with Gemini!
    const all = getMergedLibraryAssets();
    const tagMatches = searchLibraryAssets(all, `${query} ${(body.tags ?? []).join(' ')}`, {
      kind: body.kind ?? 'all',
    });

    const strongHit = tagMatches.find((m) => m.score >= 0.72);
    if (strongHit && !body.forceNew && !body.parentId) {
      res.json({
        ok: true,
        action: strongHit.score >= 0.9 ? 'reused' : 'variant_suggested',
        searchedCount: all.length,
        match: strongHit,
        candidates: tagMatches.slice(0, 5),
        message:
          strongHit.score >= 0.9
            ? `Найден точный ассет «${strongHit.asset.name_ru}» (${strongHit.asset.id}) — переиспользуем вместо создания дубля.`
            : `Найден похожий ассет «${strongHit.asset.name_ru}» (${strongHit.asset.id}, ${Math.round(strongHit.score * 100)}%). Рекомендуется сделать вариант (parent: ${strongHit.asset.id}).`,
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      res.status(503).json({
        ok: false,
        searchedCount: all.length,
        candidates: tagMatches.slice(0, 5),
        error:
          'Поиск по библиотеке выполнен (точных совпадений нет), но GEMINI_API_KEY не настроен — создание нового ассета через Gemini недоступно.',
      });
      return;
    }

    const reason =
      body.createdReason?.trim() ||
      (body.parentId
        ? `Вариант ассета ${body.parentId}: ${query}`
        : `В библиотеке (${all.length} ассетов) не найдено подходящего совпадения для «${query}».`);

    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = [
        `Create a strictly cubic Minecraft-style asset JSON for: "${query}".`,
        `Asset kind: ${body.kind ?? 'prop'}.`,
        body.parentId ? `Base it as a variant of parent asset id "${body.parentId}".` : '',
        body.tags?.length ? `Tags: ${body.tags.join(', ')}.` : '',
        `Max ${MAX_BOXES_PER_MODULE} cubes per module. Strictly BoxGeometry axis-aligned cubes.`,
        `Return JSON with id (no _1/_new/_copy suffixes), name_ru, name_en, synonyms, description, dimensionsBlocks, boxes (array of {x,y,z,w,h,d,color,emissive?}), and tags.`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a voxel asset modeler. Output strictly valid JSON describing a cubic Minecraft model (<= 64 boxes per module). No cylinders or spheres.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GENERATED_PROP_SCHEMA,
        },
      } as Parameters<typeof ai.interactions.create>[0]);

      const outputText = (interaction as { output_text?: string }).output_text ?? '';
      const parsed = JSON.parse(outputText) as Record<string, unknown>;
      const { prop, error } = sanitizePropEntry(parsed, { description: query, dimensionsBlocks: body.dimensionsBlocks });
      if (!prop || error) {
        res.status(502).json({ ok: false, error: error || 'Не удалось разобрать ответ Gemini.' });
        return;
      }

      const dup = isDuplicateAssetId(prop.id, all, body.parentId ?? null);
      if (dup.duplicate) {
        res.status(409).json({
          ok: false,
          error: dup.reason,
          conflictId: dup.conflictId,
          candidates: tagMatches.slice(0, 5),
        });
        return;
      }

      const entry: LibraryAssetEntry = {
        ...propToLibraryAsset(prop),
        kind: body.kind ?? 'prop',
        parent: body.parentId ? { id: body.parentId, changes: query } : null,
        status: 'draft',
        createdReason: reason,
      };
      res.json({
        ok: true,
        action: 'created',
        searchedCount: all.length,
        createdReason: reason,
        asset: entry,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Ошибка запроса к Gemini API.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.resolve(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Minecraft Story Player listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
