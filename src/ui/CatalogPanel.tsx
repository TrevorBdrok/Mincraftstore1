import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  Lightbulb,
  Loader2,
  Move,
  Plus,
  RotateCw,
  Save,
  Search,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  verifyCatalogModel,
  type ModelVerificationResult,
  type ModelViewName,
} from '../catalog/modelVerifier';
import { findProp, propCatalog } from '../catalog/propCatalog';
import type { ScenePropAuditReport } from '../catalog/scenePropAudit';
import {
  CATALOG_CATEGORY_LABELS,
  CATALOG_MAX_BOXES,
  type CatalogCategory,
  type CatalogPropEntry,
} from '../catalog/types';

import { LibraryView } from './LibraryView';

interface CatalogPanelProps {
  onAuditSceneProps?: () => ScenePropAuditReport | null;
  onSnapSceneProps?: () => number;
  onNotice?: (msg: string) => void;
}

type CatalogSubMode = 'library' | 'browse' | 'create';

const MATCH_BADGE: Record<string, { label: string; cls: string }> = {
  exact: { label: 'точное', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  synonym: { label: 'синоним', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  semantic: { label: 'близкое', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  not_in_catalog: { label: 'нет в каталоге', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
};

const VIEW_LABELS: Record<ModelViewName, string> = {
  front: 'Спереди',
  back: 'Сзади',
  left: 'Слева',
  right: 'Справа',
  top: 'Сверху',
};

function colorIdForIndex(idx: number): number {
  const n = idx + 1;
  const r = (n * 73) % 210 + 35;
  const g = (n * 151) % 210 + 35;
  const b = (n * 211) % 210 + 35;
  return (r << 16) | (g << 8) | b;
}

function PropViewer360({ prop }: { prop: CatalogPropEntry | null }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showMarkers, setShowMarkers] = useState(true);
  const [idMode, setIdMode] = useState(false);

  const stateRef = useRef({
    yaw: 0.72,
    pitch: 0.42,
    dist: 1.5,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoRotate: true,
    showMarkers: true,
    idMode: false,
  });

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    stateRef.current.showMarkers = showMarkers;
  }, [showMarkers]);

  useEffect(() => {
    stateRef.current.idMode = idMode;
  }, [idMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !prop) return;

    const width = Math.max(240, container.clientWidth || 360);
    const height = 210;

    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e14);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 30);

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xfff1d6, 0.9);
    key.position.set(2.5, 4, 2.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9bc4ff, 0.45);
    rim.position.set(-2.5, 1.5, -2.5);
    scene.add(rim);

    // Cubic boxes of the prop
    const propGroup = new THREE.Group();
    const idGroup = new THREE.Group();
    const bounds = new THREE.Box3();
    const disposables: Array<{ dispose: () => void }> = [];

    prop.boxes.forEach((b, idx) => {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const mat = b.emissive
        ? new THREE.MeshBasicMaterial({ color: b.color })
        : new THREE.MeshLambertMaterial({ color: b.color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      propGroup.add(mesh);

      const idMat = new THREE.MeshBasicMaterial({ color: colorIdForIndex(idx) });
      const idMesh = new THREE.Mesh(geo, idMat);
      idMesh.position.set(b.x, b.y, b.z);
      idGroup.add(idMesh);

      bounds.expandByObject(mesh);
      disposables.push(geo, mat, idMat);
    });

    scene.add(propGroup);
    scene.add(idGroup);

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (!bounds.isEmpty()) {
      bounds.getCenter(center);
      bounds.getSize(size);
    } else {
      size.set(0.5, 0.5, 0.5);
    }

    const maxSpan = Math.max(size.x, size.y, size.z, 0.25);
    stateRef.current.dist = maxSpan * 2.4 + 0.35;

    // Grid floor at prop bottom
    const grid = new THREE.GridHelper(Math.max(1.2, maxSpan * 2.6), 8, 0x334155, 0x1e293b);
    grid.position.y = bounds.isEmpty() ? 0 : bounds.min.y;
    scene.add(grid);

    // Strictly cubic grip & mount markers
    const markersGroup = new THREE.Group();
    const markerSize = Math.max(0.025, maxSpan * 0.055);
    const gripGeo = new THREE.BoxGeometry(markerSize, markerSize, markerSize);
    const oneMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b }); // amber = oneHand grip
    const oneMesh = new THREE.Mesh(gripGeo, oneMat);
    oneMesh.position.set(...prop.gripPoints.oneHand.anchor);
    markersGroup.add(oneMesh);
    disposables.push(gripGeo, oneMat);

    const mountGeo = new THREE.BoxGeometry(markerSize * 0.85, markerSize * 0.45, markerSize * 0.85);
    const mountMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 }); // sky = mounts
    for (const m of prop.mounts) {
      const mm = new THREE.Mesh(mountGeo, mountMat);
      mm.position.set(m.offset[0], m.offset[1], m.offset[2]);
      markersGroup.add(mm);
    }
    disposables.push(mountGeo, mountMat);
    scene.add(markersGroup);

    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.dragging = true;
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!stateRef.current.dragging) return;
      const dx = e.clientX - stateRef.current.lastX;
      const dy = e.clientY - stateRef.current.lastY;
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
      stateRef.current.yaw -= dx * 0.012;
      stateRef.current.pitch = Math.max(-1.25, Math.min(1.4, stateRef.current.pitch + dy * 0.012));
    };
    const onPointerUp = () => {
      stateRef.current.dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stateRef.current.dist = Math.max(
        maxSpan * 1.1,
        Math.min(maxSpan * 6 + 1.5, stateRef.current.dist + e.deltaY * 0.002)
      );
    };

    const el = renderer.domElement;
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    let lastTs = performance.now();
    const renderLoop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (stateRef.current.autoRotate && !stateRef.current.dragging) {
        stateRef.current.yaw += dt * 0.65;
      }

      const { yaw, pitch, dist } = stateRef.current;
      const cx = center.x + dist * Math.cos(pitch) * Math.sin(yaw);
      const cy = center.y + dist * Math.sin(pitch);
      const cz = center.z + dist * Math.cos(pitch) * Math.cos(yaw);
      camera.position.set(cx, cy, cz);
      camera.lookAt(center);

      const useId = stateRef.current.idMode;
      propGroup.visible = !useId;
      idGroup.visible = useId;
      grid.visible = !useId;
      markersGroup.visible = !useId && stateRef.current.showMarkers;
      scene.background = new THREE.Color(useId ? 0x000000 : 0x0b0e14);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [prop]);

  return (
    <div className="space-y-1.5">
      <div
        ref={mountRef}
        className="w-full h-[210px] rounded-md border border-[#252b37] bg-[#0b0e14] overflow-hidden cursor-grab active:cursor-grabbing"
      />
      <div className="flex items-center justify-between gap-1.5 text-[10px]">
        <span className="text-[#6b7280]">Тяните мышью — 360° · колесо — масштаб</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-1.5 py-0.5 rounded-sm border cursor-pointer ${
              autoRotate
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#171b24] border-[#262d3b] text-[#9ca3af]'
            }`}
            title="Автовращение"
          >
            <RotateCw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setShowMarkers((v) => !v)}
            className={`px-1.5 py-0.5 rounded-sm border cursor-pointer ${
              showMarkers
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'bg-[#171b24] border-[#262d3b] text-[#9ca3af]'
            }`}
            title="Показать точки хвата (янтарный) и крепления (голубой)"
          >
            Точки
          </button>
          <button
            type="button"
            onClick={() => setIdMode((v) => !v)}
            className={`px-1.5 py-0.5 rounded-sm border cursor-pointer ${
              idMode
                ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                : 'bg-[#171b24] border-[#262d3b] text-[#9ca3af]'
            }`}
            title="ID-проход (плоские цвета)"
          >
            ID
          </button>
        </div>
      </div>
    </div>
  );
}

export function CatalogPanel({ onAuditSceneProps, onSnapSceneProps, onNotice }: CatalogPanelProps) {
  const [propsList, setPropsList] = useState<CatalogPropEntry[]>(() => propCatalog.getProps());
  const [subMode, setSubMode] = useState<CatalogSubMode>('browse');
  const [categoryFilter, setCategoryFilter] = useState<CatalogCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => {
    const all = propCatalog.getProps();
    return all.find((p) => p.id === 'wall_lamp')?.id ?? all[0]?.id ?? '';
  });

  // Verification for currently selected prop
  const [selectedVerification, setSelectedVerification] = useState<ModelVerificationResult | null>(
    null
  );

  // Scene placement audit
  const [sceneAudit, setSceneAudit] = useState<ScenePropAuditReport | null>(null);

  // Model creator state (Gemini + up to 3 auto-fix attempts)
  const [genDescription, setGenDescription] = useState('');
  const [genNameRu, setGenNameRu] = useState('');
  const [genNameEn, setGenNameEn] = useState('');
  const [genCategory, setGenCategory] = useState<CatalogCategory>('tool');
  const [genDims, setGenDims] = useState<[number, number, number]>([0.2, 0.4, 0.12]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [genCandidate, setGenCandidate] = useState<CatalogPropEntry | null>(null);
  const [genVerification, setGenVerification] = useState<ModelVerificationResult | null>(null);
  const [genHistory, setGenHistory] = useState<
    Array<{ attempt: number; ok: boolean; score: number; issues: string[] }>
  >([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    void propCatalog.loadFromServer();
    return propCatalog.subscribe(() => {
      setPropsList([...propCatalog.getProps()]);
    });
  }, []);

  const searchResult = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return null;
    return findProp(q);
  }, [searchQuery, propsList]);

  const filteredProps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return propsList.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        p.name_ru.toLowerCase().includes(q) ||
        p.name_en.toLowerCase().includes(q) ||
        p.distinctType.toLowerCase().includes(q) ||
        p.synonyms.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [propsList, categoryFilter, searchQuery]);

  const selectedProp = useMemo(() => {
    return propsList.find((p) => p.id === selectedId) ?? filteredProps[0] ?? null;
  }, [propsList, selectedId, filteredProps]);

  useEffect(() => {
    setSelectedVerification(null);
  }, [selectedProp?.id]);

  const handleVerifySelected = useCallback(() => {
    if (!selectedProp) return;
    const res = verifyCatalogModel(selectedProp, selectedProp.dimensionsBlocks);
    setSelectedVerification(res);
    onNotice?.(
      res.ok
        ? `Модель «${selectedProp.name_ru}» прошла 5-видовую проверку (${Math.round(res.score * 100)}%).`
        : `Проверка «${selectedProp.name_ru}»: замечаний — ${res.issues.length}.`
    );
  }, [selectedProp, onNotice]);

  const handleAuditScene = useCallback(() => {
    if (!onAuditSceneProps) return;
    const report = onAuditSceneProps();
    setSceneAudit(report);
    if (report) {
      onNotice?.(
        report.issueCount === 0
          ? `Сцена: все предметы (${report.checkedCount}) проверены, ошибок нет.`
          : `Сцена: проверено ${report.checkedCount}, проблем — ${report.issueCount}.`
      );
    }
  }, [onAuditSceneProps, onNotice]);

  const handleSnapScene = useCallback(() => {
    if (!onSnapSceneProps) return;
    const count = onSnapSceneProps();
    const report = onAuditSceneProps?.() ?? null;
    setSceneAudit(report);
    onNotice?.(
      count > 0
        ? `Сдвинуто к ближайшей опоре: ${count} предм.`
        : 'Смещать нечего — все предметы стоят на опорах.'
    );
  }, [onSnapSceneProps, onAuditSceneProps, onNotice]);

  const handleOpenCreateFromMissing = useCallback((missingName: string) => {
    setGenNameRu(missingName);
    setGenDescription(`Кубическая модель предмета «${missingName}» в стиле Minecraft`);
    setGenCandidate(null);
    setGenVerification(null);
    setGenError(null);
    setGenHistory([]);
    setSubMode('create');
  }, []);

  const handleGenerate = useCallback(async () => {
    const desc = genDescription.trim();
    if (!desc) {
      setGenError('Введите описание предмета.');
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    setGenHistory([]);
    setGenCandidate(null);
    setGenVerification(null);

    let bestProp: CatalogPropEntry | null = null;
    let bestVer: ModelVerificationResult | null = null;
    let prevAttempt: CatalogPropEntry | null = null;
    let prevIssues: string[] = [];
    const maxAttempts = 3;

    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        setGenStatus(
          attempt === 1
            ? 'Попытка 1/3: генерация кубической модели Gemini…'
            : `Авто-фикс ${attempt}/${maxAttempts}: исправление замечаний проверки…`
        );

        const res = await fetch('/api/catalog/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            description: desc,
            nameRu: genNameRu.trim() || undefined,
            nameEn: genNameEn.trim() || undefined,
            category: genCategory,
            dimensionsBlocks: genDims,
            previousAttempt: prevAttempt ?? undefined,
            issues: prevIssues.length > 0 ? prevIssues : undefined,
            attempt,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          prop?: CatalogPropEntry;
          error?: string;
        };

        if (!res.ok || !data.ok || !data.prop) {
          setGenError(data.error || `Ошибка сервера (HTTP ${res.status})`);
          break;
        }

        const candidate = data.prop;
        const ver = verifyCatalogModel(candidate, genDims);
        setGenHistory((prev) => [
          ...prev,
          { attempt, ok: ver.ok, score: ver.score, issues: ver.issues },
        ]);

        if (!bestVer || ver.score > bestVer.score || (ver.ok && !bestVer.ok)) {
          bestProp = candidate;
          bestVer = ver;
        }

        setGenCandidate(bestProp);
        setGenVerification(bestVer);

        if (ver.ok) {
          setGenStatus(`Готово с попытки ${attempt}/${maxAttempts} — все проверки пройдены.`);
          break;
        }

        prevAttempt = candidate;
        prevIssues = ver.issues;

        if (attempt === maxAttempts) {
          setGenStatus(
            `Выбран лучший вариант из ${maxAttempts} попыток (${Math.round((bestVer?.score ?? 0) * 100)}%).`
          );
        }
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Сетевая ошибка при обращении к /api/catalog/generate.');
    } finally {
      setIsGenerating(false);
    }
  }, [genDescription, genNameRu, genNameEn, genCategory, genDims]);

  const handleSaveGenerated = useCallback(async () => {
    if (!genCandidate) return;
    setIsSaving(true);
    try {
      const res = await propCatalog.saveToCatalog(genCandidate);
      if (!res.ok) {
        setGenError(res.error || 'Не удалось сохранить модель.');
        return;
      }
      setSelectedId(genCandidate.id);
      setSubMode('browse');
      onNotice?.(
        res.persisted
          ? `Модель «${genCandidate.name_ru}» сохранена в public/catalog/props.json.`
          : `Модель «${genCandidate.name_ru}» добавлена локально (${res.error || 'без записи на диск'}).`
      );
    } finally {
      setIsSaving(false);
    }
  }, [genCandidate, onNotice]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Sub-mode switcher */}
      <div className="px-3 py-2.5 border-b border-[#232833] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#0e1014] p-0.5 rounded-sm">
          <button
            type="button"
            onClick={() => setSubMode('library')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs cursor-pointer ${
              subMode === 'library'
                ? 'bg-sky-500/20 text-sky-200 font-medium'
                : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            <span>Библиотека</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('browse')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs cursor-pointer ${
              subMode === 'browse'
                ? 'bg-[#252b38] text-[#f3f4f6] font-medium'
                : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>Предметы ({propsList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('create')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs cursor-pointer ${
              subMode === 'create'
                ? 'bg-amber-500/20 text-amber-200 font-medium'
                : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Создать</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleAuditScene}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#d1d5db] cursor-pointer whitespace-nowrap"
          title="Проверить размещение предметов в текущей сцене"
        >
          <Wrench className="w-3 h-3" />
          <span>Сцена</span>
        </button>
      </div>

      {subMode === 'library' && (
        <LibraryView propsList={propsList} onNotice={onNotice} />
      )}

      {subMode === 'browse' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 space-y-3">
          {/* Search bar + strict findProp() status */}
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск: лампочка, факел, ключ, нож…"
                className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#0b0d11] border border-[#252b37] text-xs text-[#f3f4f6] placeholder:text-[#6b7280] focus:outline-none focus:border-amber-500/70"
              />
            </div>

            {searchResult && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-[#101319] border border-[#222834] text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 rounded-sm border text-[10px] shrink-0 ${MATCH_BADGE[searchResult.matchKind].cls}`}
                  >
                    {MATCH_BADGE[searchResult.matchKind].label}
                  </span>
                  {searchResult.found && searchResult.prop ? (
                    <button
                      type="button"
                      onClick={() => setSelectedId(searchResult.prop!.id)}
                      className="text-[#f3f4f6] hover:text-amber-300 truncate cursor-pointer text-left"
                    >
                      {searchResult.prop.name_ru} ({searchResult.prop.id})
                    </button>
                  ) : (
                    <span className="text-rose-200 truncate">
                      {searchResult.missingRequest || `нужна модель: ${searchQuery}`}
                    </span>
                  )}
                </div>
                {!searchResult.found && (
                  <button
                    type="button"
                    onClick={() => handleOpenCreateFromMissing(searchQuery.trim())}
                    className="px-2 py-0.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-[#111318] font-medium text-[10px] shrink-0 cursor-pointer"
                  >
                    Создать
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Category chips */}
          <div className="flex flex-wrap gap-1">
            {(['all', ...Object.keys(CATALOG_CATEGORY_LABELS)] as Array<CatalogCategory | 'all'>).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2 py-0.5 rounded-sm text-[10px] border cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#252b38] border-amber-500/50 text-amber-200'
                      : 'bg-[#101319] border-[#222834] text-[#9ca3af] hover:text-[#e5e7eb]'
                  }`}
                >
                  {cat === 'all' ? 'Все' : CATALOG_CATEGORY_LABELS[cat]}
                </button>
              )
            )}
          </div>

          {/* Selected prop 360° viewer & specs */}
          {selectedProp && (
            <div className="p-2.5 rounded-md bg-[#101319] border border-[#222834] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-semibold text-[#f3f4f6] truncate">
                      {selectedProp.name_ru}
                    </h3>
                    {selectedProp.light && (
                      <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-[#6b7280] truncate">
                    {selectedProp.id} · {selectedProp.distinctType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleVerifySelected}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[10px] text-[#e5e7eb] cursor-pointer shrink-0"
                >
                  <Eye className="w-3 h-3" />
                  <span>5 ракурсов</span>
                </button>
              </div>

              <PropViewer360 prop={selectedProp} />

              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#9ca3af]">
                <div>
                  Категория:{' '}
                  <span className="text-[#e5e7eb]">
                    {CATALOG_CATEGORY_LABELS[selectedProp.category]}
                  </span>
                </div>
                <div>
                  Кубов:{' '}
                  <span className="text-[#e5e7eb] font-mono">
                    {selectedProp.boxes.length}/{CATALOG_MAX_BOXES}
                  </span>
                </div>
                <div>
                  Размер (бл.):{' '}
                  <span className="text-[#e5e7eb] font-mono">
                    {selectedProp.dimensionsBlocks.map((n) => n.toFixed(2)).join('×')}
                  </span>
                </div>
                <div>
                  Свет:{' '}
                  <span className="text-[#e5e7eb] font-mono">
                    {selectedProp.light ? `${selectedProp.light.level} (${selectedProp.light.color})` : 'нет'}
                  </span>
                </div>
              </div>

              {selectedProp.synonyms.length > 0 && (
                <p className="text-[10px] text-[#6b7280]">
                  Синонимы: <span className="text-[#cbd5e1]">{selectedProp.synonyms.join(', ')}</span>
                </p>
              )}

              <div className="flex flex-wrap gap-1 text-[10px]">
                {selectedProp.actions.map((a) => (
                  <span key={a} className="px-1.5 py-0.5 rounded-sm bg-[#171c26] text-[#cbd5e1] border border-[#262e3d]">
                    {a}
                  </span>
                ))}
                {selectedProp.mood_tags.map((m) => (
                  <span key={m} className="px-1.5 py-0.5 rounded-sm bg-amber-500/10 text-amber-200 border border-amber-500/20">
                    #{m}
                  </span>
                ))}
              </div>

              {selectedVerification && (
                <div className="pt-2 border-t border-[#222834] space-y-2">
                  <div className="grid grid-cols-5 gap-1">
                    {(['front', 'back', 'left', 'right', 'top'] as ModelViewName[]).map((v) => {
                      const vm = selectedVerification.views[v];
                      return (
                        <div key={v} className="space-y-0.5 text-center">
                          {vm.dataUrl ? (
                            <img
                              src={vm.dataUrl}
                              alt={VIEW_LABELS[v]}
                              className="w-full aspect-square rounded-sm border border-[#2a3140] bg-black"
                            />
                          ) : (
                            <div className="w-full aspect-square rounded-sm border border-[#2a3140] bg-black" />
                          )}
                          <p className="text-[9px] text-[#8b95a7]">{VIEW_LABELS[v]}</p>
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-0.5 text-[10px]">
                    {selectedVerification.checks.map((chk) => (
                      <div key={chk.id} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[#cbd5e1] min-w-0">
                          {chk.ok ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
                          )}
                          <span className="truncate">{chk.label}</span>
                        </span>
                        <span className="font-mono text-[#6b7280] shrink-0">{chk.detail}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scene placement audit results */}
          {sceneAudit && (
            <div className="p-2.5 rounded-md bg-[#101319] border border-[#252b37] space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#f3f4f6]">
                  Проверка сцены «{sceneAudit.mapId}»: {sceneAudit.okCount}/{sceneAudit.checkedCount} OK
                </span>
                {sceneAudit.issueCount > 0 && onSnapSceneProps && (
                  <button
                    type="button"
                    onClick={handleSnapScene}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-[#111318] font-medium text-[10px] cursor-pointer"
                  >
                    <Move className="w-3 h-3" />
                    <span>Прижать к опоре</span>
                  </button>
                )}
              </div>
              {sceneAudit.issues.length === 0 ? (
                <p className="text-emerald-300">
                  Все предметы на опорах, не пересекают мебель и найдены в каталоге.
                </p>
              ) : (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {sceneAudit.issues.map((iss, idx) => (
                    <div
                      key={`${iss.propId}_${iss.kind}_${idx}`}
                      className="flex items-start gap-1.5 text-amber-200"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{iss.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Prop list */}
          <div className="space-y-1">
            {filteredProps.map((p) => {
              const active = selectedProp?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm border text-left text-xs cursor-pointer ${
                    active
                      ? 'bg-[#202633] border-amber-500/60 text-[#f8fafc]'
                      : 'bg-[#101319] border-[#222834] text-[#d1d5db] hover:bg-[#191d27]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {p.name_ru}
                      {p.generated && (
                        <span className="ml-1.5 text-[9px] text-amber-300 font-normal">AI</span>
                      )}
                    </p>
                    <p className="text-[10px] font-mono text-[#6b7280] truncate">
                      {p.id} · {p.boxes.length} куб.
                    </p>
                  </div>
                  <span className="text-[10px] text-[#8b95a7] shrink-0">
                    {CATALOG_CATEGORY_LABELS[p.category]}
                  </span>
                </button>
              );
            })}
            {filteredProps.length === 0 && (
              <p className="text-xs text-[#6b7280] text-center py-4">
                Ничего не найдено. Попробуйте создать новую модель.
              </p>
            )}
          </div>
        </div>
      )}

      {subMode === 'create' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-[#9ca3af]">Описание модели</span>
              <textarea
                value={genDescription}
                onChange={(e) => setGenDescription(e.target.value)}
                rows={3}
                placeholder="Например: кухонный нож с тёмной деревянной ручкой, металлической гардой и прямым лезвием"
                className="w-full px-2.5 py-2 rounded-md bg-[#0b0d11] border border-[#252b37] text-xs text-[#f3f4f6] focus:outline-none focus:border-amber-500/70 resize-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[#9ca3af]">Название (RU)</span>
                <input
                  type="text"
                  value={genNameRu}
                  onChange={(e) => setGenNameRu(e.target.value)}
                  placeholder="Кухонный нож"
                  className="w-full px-2 py-1.5 rounded-sm bg-[#0b0d11] border border-[#252b37] text-xs text-[#f3f4f6]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9ca3af]">Name (EN)</span>
                <input
                  type="text"
                  value={genNameEn}
                  onChange={(e) => setGenNameEn(e.target.value)}
                  placeholder="Kitchen knife"
                  className="w-full px-2 py-1.5 rounded-sm bg-[#0b0d11] border border-[#252b37] text-xs text-[#f3f4f6]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[#9ca3af]">Категория</span>
                <select
                  value={genCategory}
                  onChange={(e) => setGenCategory(e.target.value as CatalogCategory)}
                  className="w-full px-2 py-1.5 rounded-sm bg-[#0b0d11] border border-[#252b37] text-xs text-[#f3f4f6]"
                >
                  {(Object.keys(CATALOG_CATEGORY_LABELS) as CatalogCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {CATALOG_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-[#9ca3af]">Габариты Ш×В×Г (бл.)</span>
                <div className="grid grid-cols-3 gap-1">
                  {[0, 1, 2].map((i) => (
                    <input
                      key={i}
                      type="number"
                      step={0.05}
                      min={0.08}
                      max={1.8}
                      value={genDims[i]}
                      onChange={(e) => {
                        const next: [number, number, number] = [...genDims];
                        next[i] = Number(e.target.value) || 0.2;
                        setGenDims(next);
                      }}
                      className="w-full px-1.5 py-1.5 rounded-sm bg-[#0b0d11] border border-[#252b37] text-[11px] font-mono text-[#f3f4f6]"
                    />
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={isGenerating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#111318] font-semibold cursor-pointer"
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isGenerating ? 'Генерация и проверка…' : 'Сгенерировать (до 3 попыток)'}</span>
            </button>
          </div>

          {genStatus && (
            <div className="px-2.5 py-2 rounded-sm bg-[#101319] border border-[#252b37] text-[11px] text-[#d1d5db]">
              {genStatus}
            </div>
          )}

          {genError && (
            <div className="flex items-start gap-2 px-2.5 py-2 rounded-sm bg-[#241416] border border-rose-500/40 text-[11px] text-rose-200">
              <XCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{genError}</span>
            </div>
          )}

          {genHistory.length > 0 && (
            <div className="space-y-1 text-[10px]">
              <p className="text-[#8b95a7]">История попыток авто-фикса:</p>
              {genHistory.map((h) => (
                <div
                  key={h.attempt}
                  className="px-2 py-1 rounded-sm bg-[#101319] border border-[#222834] flex items-center justify-between"
                >
                  <span>Попытка {h.attempt}</span>
                  <span className={h.ok ? 'text-emerald-300' : 'text-amber-300'}>
                    {h.ok ? 'OK' : `${h.issues.length} замеч.`} · {Math.round(h.score * 100)}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {genCandidate && genVerification && (
            <div className="p-2.5 rounded-md bg-[#101319] border border-[#252b37] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-[#f3f4f6]">{genCandidate.name_ru}</h4>
                  <p className="text-[10px] font-mono text-[#6b7280]">
                    {genCandidate.id} · {genCandidate.boxes.length} куб. · {genCandidate.distinctType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveGenerated()}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0c1210] font-semibold text-[11px] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Сохранение…' : 'В каталог'}</span>
                </button>
              </div>

              <PropViewer360 prop={genCandidate} />

              <div className="grid grid-cols-5 gap-1">
                {(['front', 'back', 'left', 'right', 'top'] as ModelViewName[]).map((v) => {
                  const vm = genVerification.views[v];
                  return (
                    <div key={v} className="space-y-0.5 text-center">
                      {vm.dataUrl ? (
                        <img
                          src={vm.dataUrl}
                          alt={VIEW_LABELS[v]}
                          className="w-full aspect-square rounded-sm border border-[#2a3140] bg-black"
                        />
                      ) : (
                        <div className="w-full aspect-square rounded-sm border border-[#2a3140] bg-black" />
                      )}
                      <p className="text-[9px] text-[#8b95a7]">{VIEW_LABELS[v]}</p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1 text-[10px]">
                {genVerification.checks.map((chk) => (
                  <div key={chk.id} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[#cbd5e1] min-w-0">
                      {chk.ok ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
                      )}
                      <span className="truncate">{chk.label}</span>
                    </span>
                    <span className="font-mono text-[#6b7280] shrink-0">{chk.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
