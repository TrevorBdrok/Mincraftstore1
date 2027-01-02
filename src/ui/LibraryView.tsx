import {
  CheckCircle2,
  GitBranch,
  Layers,
  Loader2,
  Play,
  RotateCw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  assetLibrary,
  countAssetBoxes,
  flattenAssetBoxes,
  getAssetFamilyTree,
  searchLibraryAssets,
  verifyLibraryAsset,
  type ModularVerificationReport,
} from '../catalog/assetLibrary';
import {
  ASSET_ERA_LABELS,
  ASSET_KIND_LABELS,
  ASSET_STATUS_LABELS,
  type AssetEraStyle,
  type AssetKind,
  type AssetStatus,
  type LibraryAssetEntry,
} from '../catalog/libraryTypes';
import type { CatalogPropEntry } from '../catalog/types';
import { buildAutoPassport } from '../world/autoPassport';
import { getLocationTemplate } from '../world/locationTemplates';
import { getSceneTheme, type ThemeId } from '../world/themes';
import { buildTreadmillEnvironment } from '../world/treadmillPath';

interface LibraryViewProps {
  propsList: CatalogPropEntry[];
  onNotice?: (msg: string) => void;
}

function AssetOrbitCanvas({ asset }: { asset: LibraryAssetEntry }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [autoSpin, setAutoSpin] = useState(true);
  const yawRef = useRef(0.65);
  const pitchRef = useRef(0.32);
  const draggingRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const width = host.clientWidth || 260;
    const height = 180;
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f131a');
    scene.add(new THREE.AmbientLight('#ffffff', 0.8));
    const dir = new THREE.DirectionalLight('#ffffff', 0.9);
    dir.position.set(4, 6, 5);
    scene.add(dir);

    const group = new THREE.Group();
    const boxes = flattenAssetBoxes(asset);
    const bounds = new THREE.Box3();
    for (const b of boxes) {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const mat = b.emissive
        ? new THREE.MeshBasicMaterial({ color: b.color })
        : new THREE.MeshLambertMaterial({ color: b.color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      group.add(mesh);
      bounds.expandByObject(mesh);
    }
    scene.add(group);

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (!bounds.isEmpty()) {
      bounds.getCenter(center);
      bounds.getSize(size);
    } else {
      size.set(1, 1, 1);
    }
    const radius = Math.max(size.x, size.y, size.z, 0.4) * 1.9 + 0.5;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 80);

    let raf = 0;
    const render = () => {
      if (autoSpin && !draggingRef.current) yawRef.current += 0.012;
      const cp = Math.cos(pitchRef.current);
      camera.position.set(
        center.x + Math.sin(yawRef.current) * cp * radius,
        center.y + Math.sin(pitchRef.current) * radius,
        center.z + Math.cos(yawRef.current) * cp * radius
      );
      camera.lookAt(center);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
    };
  }, [asset, autoSpin]);

  return (
    <div className="space-y-1">
      <div
        ref={hostRef}
        onPointerDown={(e) => {
          draggingRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const dx = e.clientX - draggingRef.current.x;
          const dy = e.clientY - draggingRef.current.y;
          draggingRef.current = { x: e.clientX, y: e.clientY };
          yawRef.current -= dx * 0.015;
          pitchRef.current = Math.max(-1.0, Math.min(1.2, pitchRef.current + dy * 0.012));
        }}
        onPointerUp={() => {
          draggingRef.current = null;
        }}
        onPointerLeave={() => {
          draggingRef.current = null;
        }}
        className="w-full rounded-sm overflow-hidden border border-[#2a3140] cursor-grab active:cursor-grabbing select-none"
      />
      <div className="flex items-center justify-between text-[10px] text-[#8b94a7]">
        <span>360° осмотр (тяните мышью)</span>
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#1c212b] hover:bg-[#252b38] text-[#cbd5e1] cursor-pointer"
        >
          <RotateCw className="w-2.5 h-2.5" />
          <span>{autoSpin ? 'Стоп' : 'Вращать'}</span>
        </button>
      </div>
    </div>
  );
}

function DualThemePreview({ themeId, library }: { themeId: ThemeId; library: LibraryAssetEntry[] }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);

  const info = useMemo(() => {
    const tpl = getLocationTemplate('path');
    const theme = getSceneTheme(themeId);
    const auto = buildAutoPassport({
      roomId: `path_${themeId}`,
      template: 'path',
      theme: themeId,
      spawnedAssets: [{ assetId: theme.assets.transport, slotId: 'transport' }],
      crowdCount: themeId === 'medieval' ? 2 : 0,
    });
    return { tpl, theme, auto };
  }, [themeId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const width = host.clientWidth || 260;
    const height = 155;
    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(info.theme.palette.skyTopHex);
    scene.fog = new THREE.Fog(info.theme.palette.fogHex, 12, 34);

    const byId = new Map(library.map((a) => [a.id, a]));
    const treadmill = buildTreadmillEnvironment({
      template: info.tpl,
      theme: info.theme,
      libraryById: byId,
      crowdCount: themeId === 'medieval' ? 2 : 0,
      seed: 42,
    });
    scene.add(treadmill.group);

    // Add two stationary cubic stand-in actors (Mark + Oldman) inside the vehicle
    const actorGroup = new THREE.Group();
    const mkActor = (x: number, shirt: string) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.62, 0.24),
        new THREE.MeshLambertMaterial({ color: shirt })
      );
      body.position.y = 0.85;
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.4, 0.4),
        new THREE.MeshLambertMaterial({ color: '#d9b391' })
      );
      head.position.y = 1.4;
      g.add(body, head);
      g.position.set(x, 0.35, 0.1);
      return g;
    };
    actorGroup.add(mkActor(-0.72, '#2f5d7a'), mkActor(0.72, '#edeae1'));
    scene.add(actorGroup);

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 80);
    camera.position.set(4.8, 2.35, 5.2);
    camera.lookAt(0, 1.35, 0);

    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      if (!paused) {
        treadmill.update((performance.now() - t0) / 1000);
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      treadmill.dispose();
      actorGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
    };
  }, [info, library, paused, themeId]);

  return (
    <div className="rounded-sm border border-[#2a3140] bg-[#101319] overflow-hidden">
      <div className="px-2.5 py-1.5 border-b border-[#232833] flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#e5e7eb]">{info.theme.name_ru}</span>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] text-[10px] text-[#d1d5db] cursor-pointer"
        >
          <Play className="w-2.5 h-2.5" />
          <span>{paused ? 'Пуск' : 'Пауза'}</span>
        </button>
      </div>
      <div ref={hostRef} className="w-full" />
      <div className="px-2.5 py-1.5 text-[10px] text-[#9ca3af] flex flex-wrap gap-x-3 gap-y-0.5">
        <span>Транспорт: <b className="text-[#e5e7eb]">{info.theme.assets.transport}</b></span>
        <span>Коридор камеры: <b className="text-emerald-300">±{info.theme.treadmill.safeCorridorHalfWidth} м</b></span>
        <span>Паспорт: {info.auto.validation.valid ? <b className="text-emerald-300">валиден</b> : <b className="text-rose-300">{info.auto.validation.errors.length} ош.</b>}</span>
      </div>
    </div>
  );
}

export function LibraryView({ propsList, onNotice }: LibraryViewProps) {
  const [assets, setAssets] = useState<LibraryAssetEntry[]>(() => assetLibrary.getAssets());
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<AssetKind | 'all'>('all');
  const [eraFilter, setEraFilter] = useState<AssetEraStyle | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<AssetStatus | 'all'>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string>('shuttle_space');
  const [verifyReport, setVerifyReport] = useState<ModularVerificationReport | null>(null);
  const [showDualTest, setShowDualTest] = useState(false);

  // Search-first AI creation form
  const [aiQuery, setAiQuery] = useState('');
  const [aiKind, setAiKind] = useState<AssetKind>('prop');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{ kind: string; text: string } | null>(null);

  useEffect(() => {
    void assetLibrary.load(propsList).then(setAssets);
    return assetLibrary.subscribe(() => setAssets(assetLibrary.getAssets()));
  }, [propsList]);

  const matches = useMemo(
    () =>
      searchLibraryAssets(assets, query, {
        kind: kindFilter,
        era_style: eraFilter,
        status: statusFilter,
        tag: tagFilter || undefined,
      }),
    [assets, query, kindFilter, eraFilter, statusFilter, tagFilter]
  );

  const selected = useMemo(
    () => assets.find((a) => a.id === selectedId) ?? matches[0]?.asset ?? null,
    [assets, selectedId, matches]
  );

  const family = useMemo(
    () => (selected ? getAssetFamilyTree(selected.id, assets) : null),
    [selected, assets]
  );

  const handleVerify = () => {
    if (!selected) return;
    const rep = verifyLibraryAsset(selected);
    setVerifyReport(rep);
    onNotice?.(
      rep.ok
        ? `Ассет «${selected.name_ru}» проверен (${Math.round(rep.overallScore * 100)}%, ${rep.totalBoxes} куб.)`
        : `Найдены замечания: ${rep.issues.length}`
    );
  };

  const handleSearchFirstGenerate = async () => {
    if (!aiQuery.trim()) return;
    setAiBusy(true);
    setAiFeedback(null);
    try {
      const resp = await fetch('/api/library/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: aiQuery.trim(), kind: aiKind }),
      });
      const data = await resp.json();
      if (data.action === 'reused' || data.action === 'variant_suggested') {
        setAiFeedback({ kind: 'reuse', text: data.message });
        if (data.match?.asset?.id) setSelectedId(data.match.asset.id);
      } else if (data.ok && data.asset) {
        assetLibrary.upsertLocal(data.asset);
        setSelectedId(data.asset.id);
        setAiFeedback({ kind: 'created', text: `Создан ассет «${data.asset.name_ru}». Причина: ${data.createdReason}` });
      } else {
        setAiFeedback({ kind: 'warn', text: data.error || 'Не удалось создать ассет.' });
      }
    } catch (err) {
      setAiFeedback({ kind: 'warn', text: err instanceof Error ? err.message : 'Ошибка сети.' });
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 space-y-3">
      {/* Header stats + dual-theme toggle */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[11px] text-[#9ca3af]">
          Ассетов: <b className="text-[#e5e7eb]">{assets.length}</b> · найдено:{' '}
          <b className="text-[#e5e7eb]">{matches.length}</b>
        </div>
        <button
          type="button"
          onClick={() => setShowDualTest((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-[11px] cursor-pointer border ${
            showDualTest
              ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
              : 'bg-[#1f2430] text-[#d1d5db] border-[#2f3646] hover:bg-[#2a3140]'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>{showDualTest ? 'Скрыть тест тем' : 'Тест 2 тем (дорожка)'}</span>
        </button>
      </div>

      {showDualTest && (
        <div className="space-y-2">
          <div className="text-[11px] text-[#cbd5e1]">
            Один и тот же сценарий «двое едут и молча переглядываются» (4 плана, 18 с), меняется только тема:
          </div>
          <div className="grid grid-cols-1 gap-2">
            <DualThemePreview themeId="space_station" library={assets} />
            <DualThemePreview themeId="medieval" library={assets} />
          </div>
        </div>
      )}

      {/* Search + filters */}
      <div className="space-y-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по названию, синонимам, тегам…"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-sm bg-[#0e1014] border border-[#2a3140] text-xs text-[#e5e7eb] placeholder:text-[#6b7280]"
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as AssetKind | 'all')}
            className="px-2 py-1 rounded-sm bg-[#0e1014] border border-[#2a3140] text-[11px] text-[#e5e7eb]"
          >
            <option value="all">Все виды</option>
            {Object.entries(ASSET_KIND_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
          <select
            value={eraFilter}
            onChange={(e) => setEraFilter(e.target.value as AssetEraStyle | 'all')}
            className="px-2 py-1 rounded-sm bg-[#0e1014] border border-[#2a3140] text-[11px] text-[#e5e7eb]"
          >
            <option value="all">Все стили/эпохи</option>
            {Object.entries(ASSET_ERA_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AssetStatus | 'all')}
            className="px-2 py-1 rounded-sm bg-[#0e1014] border border-[#2a3140] text-[11px] text-[#e5e7eb]"
          >
            <option value="all">Любой статус</option>
            {Object.entries(ASSET_STATUS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
          <input
            type="text"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            placeholder="Тег (treadmill, text…)"
            className="px-2 py-1 rounded-sm bg-[#0e1014] border border-[#2a3140] text-[11px] text-[#e5e7eb] placeholder:text-[#6b7280]"
          />
        </div>
      </div>

      {/* Asset list */}
      <div className="max-h-40 overflow-y-auto border border-[#232833] rounded-sm divide-y divide-[#1f2430] bg-[#0e1014]">
        {matches.map(({ asset, score }) => {
          const active = selected?.id === asset.id;
          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => {
                setSelectedId(asset.id);
                setVerifyReport(null);
              }}
              className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                active ? 'bg-[#252b38] text-[#f3f4f6]' : 'text-[#cbd5e1] hover:bg-[#171b24]'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate font-medium">{asset.name_ru}</div>
                <div className="text-[10px] text-[#6b7280] truncate">
                  {ASSET_KIND_LABELS[asset.kind]} · {asset.id}
                  {asset.parent ? ` ← ${asset.parent.id}` : ''}
                </div>
              </div>
              <div className="shrink-0 text-[10px] text-[#9ca3af] text-right">
                <div>{countAssetBoxes(asset)} куб.</div>
                {query.trim() && <div>{Math.round(score * 100)}%</div>}
              </div>
            </button>
          );
        })}
        {matches.length === 0 && (
          <div className="p-3 text-center text-[11px] text-[#6b7280]">Ничего не найдено.</div>
        )}
      </div>

      {/* Selected asset detail + 360° preview + family tree + usage */}
      {selected && (
        <div className="space-y-2.5 border border-[#2a3140] rounded-sm bg-[#12161f] p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#f3f4f6]">{selected.name_ru}</div>
              <div className="text-[10px] text-[#8b94a7]">
                {selected.name_en} · {ASSET_KIND_LABELS[selected.kind]} · {ASSET_STATUS_LABELS[selected.status]}
              </div>
            </div>
            <button
              type="button"
              onClick={handleVerify}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-[10px] text-emerald-200 cursor-pointer"
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>Проверить</span>
            </button>
          </div>

          <AssetOrbitCanvas asset={selected} />

          <p className="text-[11px] text-[#cbd5e1] leading-snug">{selected.description}</p>

          <div className="flex flex-wrap gap-1 text-[10px]">
            <span className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#93c5fd]">{selected.tags.standard.era_style}</span>
            <span className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#cbd5e1]">{selected.tags.standard.size}</span>
            <span className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#cbd5e1]">{selected.tags.standard.placement}</span>
            {selected.tags.standard.holdable && (
              <span className="px-1.5 py-0.5 rounded-sm bg-amber-500/15 text-amber-200">holdable</span>
            )}
            {selected.tags.standard.emissive && (
              <span className="px-1.5 py-0.5 rounded-sm bg-sky-500/15 text-sky-200">emissive</span>
            )}
            {selected.tags.free.map((ft) => (
              <span key={ft} className="px-1.5 py-0.5 rounded-sm bg-[#1a1f29] text-[#9ca3af]">#{ft}</span>
            ))}
          </div>

          {selected.modules && selected.modules.length > 0 && (
            <div className="text-[10px] text-[#9ca3af] space-y-0.5">
              <div className="font-medium text-[#d1d5db]">Модули ({selected.modules.length}, лимит ≤ 64 кубов/модуль):</div>
              <div className="flex flex-wrap gap-1">
                {selected.modules.map((m) => (
                  <span key={m.id} className="px-1.5 py-0.5 rounded-sm bg-[#0e1014] border border-[#232833]">
                    {m.id} ({m.role}, {m.boxes.length})
                  </span>
                ))}
              </div>
            </div>
          )}

          {family && (family.ancestors.length > 0 || family.children.length > 0 || selected.parent) && (
            <div className="text-[10px] text-[#9ca3af] space-y-1 border-t border-[#232833] pt-2">
              <div className="inline-flex items-center gap-1 font-medium text-[#d1d5db]">
                <GitBranch className="w-3 h-3" />
                <span>Семейство (parent → варианты)</span>
              </div>
              {selected.parent && (
                <div>Родитель: <b className="text-[#e5e7eb]">{selected.parent.id}</b> — {selected.parent.changes}</div>
              )}
              {family.children.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <span>Варианты:</span>
                  {family.children.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedId(ch.id)}
                      className="underline text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      {ch.id}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {selected.usageHistory.length > 0 && (
            <div className="text-[10px] text-[#9ca3af] border-t border-[#232833] pt-2 space-y-0.5">
              <div className="font-medium text-[#d1d5db]">Где использован:</div>
              {selected.usageHistory.map((u, idx) => (
                <div key={idx}>
                  {u.part} / {u.scene}
                  {u.with?.length ? ` (${u.with.join(', ')})` : ''}
                </div>
              ))}
            </div>
          )}

          {verifyReport && (
            <div className={`p-2 rounded-sm border text-[10px] space-y-1 ${
              verifyReport.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}>
              <div className="flex items-center gap-1 font-medium">
                {verifyReport.ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                <span>Проверка: {Math.round(verifyReport.overallScore * 100)}% ({verifyReport.totalBoxes} куб.)</span>
              </div>
              {verifyReport.issues.map((i, idx) => <div key={idx}>• {i}</div>)}
            </div>
          )}
        </div>
      )}

      {/* Search-first rule panel */}
      <div className="border border-[#2a3140] rounded-sm bg-[#101319] p-2.5 space-y-2">
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-200">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Создать с правилом «сначала искать»</span>
        </div>
        <div className="flex gap-1.5">
          <select
            value={aiKind}
            onChange={(e) => setAiKind(e.target.value as AssetKind)}
            className="px-2 py-1 rounded-sm bg-[#0e1014] border border-[#2a3140] text-[11px] text-[#e5e7eb]"
          >
            {Object.entries(ASSET_KIND_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
          <input
            type="text"
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            placeholder="Например: корабль, карета, телескоп…"
            className="flex-1 px-2 py-1 rounded-sm bg-[#0e1014] border border-[#2a3140] text-[11px] text-[#e5e7eb] placeholder:text-[#6b7280]"
          />
          <button
            type="button"
            disabled={aiBusy || !aiQuery.trim()}
            onClick={handleSearchFirstGenerate}
            className="px-2.5 py-1 rounded-sm bg-amber-600/80 hover:bg-amber-500 disabled:opacity-40 text-[11px] text-white cursor-pointer inline-flex items-center gap-1"
          >
            {aiBusy && <Loader2 className="w-3 h-3 animate-spin" />}
            <span>Найти / создать</span>
          </button>
        </div>
        {aiFeedback && (
          <div className={`text-[10px] p-1.5 rounded-sm border ${
            aiFeedback.kind === 'reuse'
              ? 'bg-sky-500/10 border-sky-500/30 text-sky-200'
              : aiFeedback.kind === 'created'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}>
            {aiFeedback.text}
          </div>
        )}
      </div>
    </div>
  );
}
