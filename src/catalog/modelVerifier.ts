import * as THREE from 'three';
import {
  CATALOG_MAX_BOXES,
  CATALOG_MAX_PIXELS_PER_AXIS,
  type CatalogPropEntry,
} from './types';

export type ModelViewName = 'front' | 'back' | 'left' | 'right' | 'top';

export interface ModelCheckItem {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface ModelViewMetrics {
  view: ModelViewName;
  fillPct: number;
  borderClippedPx: number;
  visibleBoxes: number;
  dataUrl: string;
}

export interface ModelVerificationResult {
  ok: boolean;
  score: number;
  bounds: { width: number; height: number; depth: number; min: [number, number, number]; max: [number, number, number] };
  boxCount: number;
  checks: ModelCheckItem[];
  issues: string[];
  views: Record<ModelViewName, ModelViewMetrics>;
}

const VIEW_SIZE = 128;

function computeBounds(prop: CatalogPropEntry): THREE.Box3 {
  const box = new THREE.Box3();
  if (prop.boxes.length === 0) {
    box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0));
    return box;
  }
  const tmp = new THREE.Box3();
  const min = new THREE.Vector3();
  const max = new THREE.Vector3();
  for (const p of prop.boxes) {
    min.set(p.x - p.w / 2, p.y - p.h / 2, p.z - p.d / 2);
    max.set(p.x + p.w / 2, p.y + p.h / 2, p.z + p.d / 2);
    tmp.set(min, max);
    box.union(tmp);
  }
  return box;
}

function colorIdForIndex(idx: number): number {
  const n = idx + 1;
  const r = (n * 73) % 210 + 35;
  const g = (n * 151) % 210 + 35;
  const b = (n * 211) % 210 + 35;
  return (r << 16) | (g << 8) | b;
}

/**
 * Verifies a cubic catalog prop from 4 side views + top view using flat-color ID pass,
 * checks requested dimensions, box count budget, and hand grip / actor torso clearance.
 */
export function verifyCatalogModel(
  prop: CatalogPropEntry,
  expectedDimensions?: [number, number, number]
): ModelVerificationResult {
  const boundsBox = computeBounds(prop);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  boundsBox.getSize(size);
  boundsBox.getCenter(center);

  const checks: ModelCheckItem[] = [];
  const issues: string[] = [];

  // 1. Box budget check
  const boxCountOk = prop.boxes.length >= 2 && prop.boxes.length <= CATALOG_MAX_BOXES;
  checks.push({
    id: 'box_budget',
    label: `Число кубов (2–${CATALOG_MAX_BOXES})`,
    ok: boxCountOk,
    detail: `${prop.boxes.length} куб.`,
  });
  if (!boxCountOk) {
    issues.push(
      `Число кубов (${prop.boxes.length}) выходит за допустимый предел 2–${CATALOG_MAX_BOXES}.`
    );
  }

  // 2. Pixel detail budget (each box coordinate/size max 1 block relative to prop scale)
  const maxAxis = Math.max(size.x, size.y, size.z, 0.001);
  const targetMaxDim = expectedDimensions
    ? Math.max(...expectedDimensions)
    : Math.max(...prop.dimensionsBlocks);
  const dimLimit = Math.max(targetMaxDim * 1.45, CATALOG_MAX_PIXELS_PER_AXIS / 16);
  const sizeLimitOk = maxAxis <= Math.max(dimLimit, 2.6);
  checks.push({
    id: 'voxel_budget',
    label: `Габарит в рамках ${CATALOG_MAX_PIXELS_PER_AXIS}×${CATALOG_MAX_PIXELS_PER_AXIS}×${CATALOG_MAX_PIXELS_PER_AXIS} пкс`,
    ok: sizeLimitOk,
    detail: `${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} бл.`,
  });
  if (!sizeLimitOk) {
    issues.push(
      `Модель слишком велика (${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} блока).`
    );
  }

  // 3. Requested dimensions match
  const target = expectedDimensions ?? prop.dimensionsBlocks;
  const dw = Math.abs(size.x - target[0]) / Math.max(0.12, target[0]);
  const dh = Math.abs(size.y - target[1]) / Math.max(0.12, target[1]);
  const dd = Math.abs(size.z - target[2]) / Math.max(0.12, target[2]);
  const dimsOk = Math.max(dw, dh, dd) <= 0.55;
  checks.push({
    id: 'dimensions',
    label: 'Совпадение размеров с описанием',
    ok: dimsOk,
    detail: `факт ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} vs план ${target.map((v) => v.toFixed(2)).join('×')}`,
  });
  if (!dimsOk) {
    issues.push(
      `Фактические размеры ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} сильно расходятся с ожидаемыми ${target.map((v) => v.toFixed(2)).join('×')}.`
    );
  }

  // 4. Grip anchor inside / near prop bounds
  const anchor = prop.gripPoints.oneHand.anchor;
  const anchorVec = new THREE.Vector3(anchor[0], anchor[1], anchor[2]);
  const distToBounds = boundsBox.distanceToPoint(anchorVec);
  const gripOk = distToBounds <= 0.14;
  checks.push({
    id: 'grip_anchor',
    label: 'Точка хвата подходит под ладонь',
    ok: gripOk,
    detail: distToBounds === 0 ? 'внутри корпуса/ручки' : `зазор ${(distToBounds * 100).toFixed(1)} см`,
  });
  if (!gripOk) {
    issues.push(
      `Точка хвата [${anchor.map((n) => n.toFixed(2)).join(', ')}] слишком далеко от геометрии (${(distToBounds * 100).toFixed(1)} см).`
    );
  }

  // 5. Actor body clearance check (virtual right hand at [0.32, 0.90, 0.28], torso [-0.25..0.25, 0.75..1.50, -0.14..0.14])
  const torsoBox = new THREE.Box3(
    new THREE.Vector3(-0.25, 0.75, -0.14),
    new THREE.Vector3(0.25, 1.5, 0.14)
  );
  const handWorld = new THREE.Vector3(0.32, 0.9, 0.28);
  const onePos = prop.gripPoints.oneHand.pos;
  const propWorldOffset = handWorld
    .clone()
    .add(new THREE.Vector3(onePos[0], onePos[1], onePos[2]))
    .sub(anchorVec);
  const propWorldBox = boundsBox.clone().translate(propWorldOffset);
  const interBox = propWorldBox.clone().intersect(torsoBox);
  let overlapVol = 0;
  if (!interBox.isEmpty()) {
    const isz = new THREE.Vector3();
    interBox.getSize(isz);
    overlapVol = isz.x * isz.y * isz.z;
  }
  const propVol = Math.max(0.0001, size.x * size.y * size.z);
  const overlapPct = overlapVol / propVol;
  const clearanceOk = prop.category === 'furniture' || prop.category === 'container' || overlapPct <= 0.12;
  checks.push({
    id: 'body_clearance',
    label: 'Не пересекает тело персонажа в руке',
    ok: clearanceOk,
    detail:
      prop.category === 'furniture' || prop.category === 'container'
        ? 'крупный объект (двуручный/напольный)'
        : `пересечение ${(overlapPct * 100).toFixed(1)}%`,
  });
  if (!clearanceOk) {
    issues.push(
      `Модель пересекает торс персонажа на ${(overlapPct * 100).toFixed(1)}% объёма — сдвиньте gripPoints.oneHand.pos или anchor вперёд/наружу.`
    );
  }

  // 6. Distinctness guard (prevent bare single-stick torch masquerading as lamp)
  let distinctOk = true;
  if (prop.category === 'light' && /lamp|lantern|bulb|светиль|ламп/i.test(`${prop.distinctType} ${prop.name_ru} ${prop.name_en}`)) {
    const hasEmissive = prop.boxes.some((b) => b.emissive);
    distinctOk = prop.boxes.length >= 4 && hasEmissive;
    if (!distinctOk) {
      issues.push('Лампа должна иметь корпус (≥4 кубов) и светящийся элемент (emissive: true).');
    }
  }
  checks.push({
    id: 'distinct_silhouette',
    label: 'Узнаваемый тип модели',
    ok: distinctOk,
    detail: prop.distinctType,
  });

  // 7. 5-view offscreen flat-ID render check (front, back, left, right, top)
  const views = {} as Record<ModelViewName, ModelViewMetrics>;
  const emptyView = (view: ModelViewName): ModelViewMetrics => ({
    view,
    fillPct: 0,
    borderClippedPx: 0,
    visibleBoxes: 0,
    dataUrl: '',
  });

  const canvas = document.createElement('canvas');
  canvas.width = VIEW_SIZE;
  canvas.height = VIEW_SIZE;
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
    renderer.setSize(VIEW_SIZE, VIEW_SIZE, false);
    renderer.setPixelRatio(1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];
    const knownColors = new Set<number>();
    prop.boxes.forEach((p, idx) => {
      const hex = colorIdForIndex(idx);
      knownColors.add(hex);
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.x, p.y, p.z);
      group.add(mesh);
      disposables.push(geo, mat);
    });
    scene.add(group);

    const span = Math.max(size.x, size.y, size.z, 0.2);
    const half = span * 0.72;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.05, 10);
    const dist = span * 2.5 + 0.5;

    const viewDirs: Record<ModelViewName, { pos: [number, number, number]; up: [number, number, number] }> = {
      front: { pos: [0, 0, dist], up: [0, 1, 0] },
      back: { pos: [0, 0, -dist], up: [0, 1, 0] },
      left: { pos: [-dist, 0, 0], up: [0, 1, 0] },
      right: { pos: [dist, 0, 0], up: [0, 1, 0] },
      top: { pos: [0, dist, 0.001], up: [0, 0, -1] },
    };

    const gl = renderer.getContext();
    const pixels = new Uint8Array(VIEW_SIZE * VIEW_SIZE * 4);

    for (const viewName of ['front', 'back', 'left', 'right', 'top'] as ModelViewName[]) {
      const spec = viewDirs[viewName];
      camera.position.set(center.x + spec.pos[0], center.y + spec.pos[1], center.z + spec.pos[2]);
      camera.up.set(spec.up[0], spec.up[1], spec.up[2]);
      camera.lookAt(center);
      camera.updateProjectionMatrix();

      renderer.render(scene, camera);
      gl.readPixels(0, 0, VIEW_SIZE, VIEW_SIZE, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

      let nonBg = 0;
      let borderClipped = 0;
      const seenBoxes = new Set<number>();
      for (let y = 0; y < VIEW_SIZE; y++) {
        for (let x = 0; x < VIEW_SIZE; x++) {
          const i = (y * VIEW_SIZE + x) * 4;
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          if (r > 5 || g > 5 || b > 5) {
            nonBg++;
            if (x === 0 || x === VIEW_SIZE - 1 || y === 0 || y === VIEW_SIZE - 1) {
              borderClipped++;
            }
            const rgb = (r << 16) | (g << 8) | b;
            if (knownColors.has(rgb)) seenBoxes.add(rgb);
          }
        }
      }

      views[viewName] = {
        view: viewName,
        fillPct: Number((nonBg / (VIEW_SIZE * VIEW_SIZE)).toFixed(4)),
        borderClippedPx: borderClipped,
        visibleBoxes: seenBoxes.size,
        dataUrl: canvas.toDataURL('image/png'),
      };
    }

    for (const d of disposables) d.dispose();
    renderer.dispose();

    const minFill = Math.min(...Object.values(views).map((v) => v.fillPct));
    const maxClipped = Math.max(...Object.values(views).map((v) => v.borderClippedPx));
    const minVisibleBoxes = Math.min(...Object.values(views).map((v) => v.visibleBoxes));

    const notEmptyOk = minFill >= 0.03;
    checks.push({
      id: 'views_not_empty',
      label: 'Не пустой на 5 ракурсах (ID-проход)',
      ok: notEmptyOk,
      detail: `мин. площадь ${(minFill * 100).toFixed(1)}%`,
    });
    if (!notEmptyOk) {
      issues.push(`На одном из 5 ракурсов модель слишком мелкая/пустая (мин. ${(minFill * 100).toFixed(1)}%).`);
    }

    const notClippedOk = maxClipped === 0;
    checks.push({
      id: 'views_not_clipped',
      label: 'Не обрезан краями кадра',
      ok: notClippedOk,
      detail: maxClipped === 0 ? 'чисто' : `${maxClipped} пкс на границе`,
    });
    if (!notClippedOk) {
      issues.push(`На 5-видовом рендере модель касается края кадра (${maxClipped} пкс).`);
    }

    const recognizableOk = prop.boxes.length < 2 || minVisibleBoxes >= 2;
    checks.push({
      id: 'views_recognizable',
      label: 'Читаемость частей (≥2 куба в кадре)',
      ok: recognizableOk,
      detail: `мин. ${minVisibleBoxes} куб.`,
    });
    if (!recognizableOk) {
      issues.push(`На одном из ракурсов виден только ${minVisibleBoxes} куб — силуэт неразборчив.`);
    }
  } catch (err) {
    renderer?.dispose();
    for (const v of ['front', 'back', 'left', 'right', 'top'] as ModelViewName[]) {
      views[v] = emptyView(v);
    }
    const msg = err instanceof Error ? err.message : 'WebGL недоступен для ID-прохода';
    checks.push({
      id: 'views_render',
      label: 'ID-проход с 5 ракурсов',
      ok: false,
      detail: msg,
    });
    issues.push(`Ошибка 5-видового рендера: ${msg}`);
  }

  const passedCount = checks.filter((c) => c.ok).length;
  const score = checks.length > 0 ? Number((passedCount / checks.length).toFixed(2)) : 0;

  return {
    ok: issues.length === 0,
    score,
    bounds: {
      width: Number(size.x.toFixed(3)),
      height: Number(size.y.toFixed(3)),
      depth: Number(size.z.toFixed(3)),
      min: [Number(boundsBox.min.x.toFixed(3)), Number(boundsBox.min.y.toFixed(3)), Number(boundsBox.min.z.toFixed(3))],
      max: [Number(boundsBox.max.x.toFixed(3)), Number(boundsBox.max.y.toFixed(3)), Number(boundsBox.max.z.toFixed(3))],
    },
    boxCount: prop.boxes.length,
    checks,
    issues,
    views,
  };
}
