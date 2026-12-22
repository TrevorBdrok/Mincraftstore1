import {
  CheckCircle2,
  Copy,
  Download,
  FlipHorizontal2,
  RotateCcw,
  Save,
  Upload,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  downloadGripReportJson,
  type GripSelfCheckReport,
} from '../diagnostics/gripSelfCheck';
import { downloadGripsJson, gripStore } from '../props/gripStore';
import {
  CATEGORY_LABELS,
  GRIP_MODE_LABELS,
  mirrorGripProfileToLeft,
  type ArmPoseSpec,
  type GripProfile,
} from '../props/gripTypes';
import { ITEM_DEFINITIONS, STARTER_ITEM_LIST } from '../props/itemDefinitions';
import {
  GRIP_MODE_PLACEMENT_GUIDE,
  ITEM_PLACEMENT_GUIDES,
} from './gripPlacementGuides';

interface GripEditorPanelProps {
  selectedItemId: string;
  selectedProfileName: string;
  profile: GripProfile;
  stackCount: number;
  showGripMarker: boolean;
  gripReport: GripSelfCheckReport | null;
  onSelectItem: (itemId: string) => void;
  onSelectProfile: (profileName: string) => void;
  onChangeProfile: (next: GripProfile) => void;
  onChangeStackCount: (count: number) => void;
  onToggleGripMarker: (show: boolean) => void;
  onRunGripSelfCheck: () => void;
  onNotice: (msg: string) => void;
}

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

interface NumSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (val: number) => void;
}

function NumSlider({ label, value, min, max, step, unit = '', onChange }: NumSliderProps) {
  return (
    <div className="grid grid-cols-[62px_1fr_62px] items-center gap-2 text-[11px]">
      <span className="text-[#9ca3af] truncate">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-amber-500 cursor-pointer h-1.5"
      />
      <input
        type="number"
        step={step}
        value={Number(value.toFixed(step >= 1 ? 0 : 3))}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className="w-full bg-[#0b0d11] border border-[#252b37] rounded-sm px-1.5 py-0.5 text-right font-mono text-[11px] text-[#e5e7eb]"
        aria-label={`${label}${unit ? ` (${unit})` : ''}`}
      />
    </div>
  );
}

export function GripEditorPanel({
  selectedItemId,
  selectedProfileName,
  profile,
  stackCount,
  showGripMarker,
  gripReport,
  onSelectItem,
  onSelectProfile,
  onChangeProfile,
  onChangeStackCount,
  onToggleGripMarker,
  onRunGripSelfCheck,
  onNotice,
}: GripEditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const itemDef = ITEM_DEFINITIONS[selectedItemId];
  const itemProfiles = gripStore.getProfilesForItem(selectedItemId);
  const itemGuide = ITEM_PLACEMENT_GUIDES[selectedItemId];
  const modeGuide = GRIP_MODE_PLACEMENT_GUIDE[profile.mode];
  const hasSavedEdits = gripStore.hasLocalEdits();
  const activeCheck = gripReport?.results.find(
    (r) => r.itemId === selectedItemId && r.profileName === selectedProfileName
  );

  const updateOffset = (idx: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...profile.offset];
    next[idx] = val;
    onChangeProfile({ ...profile, offset: next });
  };

  const updateRotDeg = (idx: 0 | 1 | 2, deg: number) => {
    const next: [number, number, number] = [...profile.rotation];
    next[idx] = deg * DEG_TO_RAD;
    onChangeProfile({ ...profile, rotation: next });
  };

  const updateItemAnchor = (idx: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...profile.itemAnchor];
    next[idx] = val;
    onChangeProfile({ ...profile, itemAnchor: next });
  };

  const updateArm = (side: 'right' | 'left', field: keyof ArmPoseSpec, deg: number) => {
    onChangeProfile({
      ...profile,
      armPose: {
        ...profile.armPose,
        [side]: {
          ...profile.armPose[side],
          [field]: deg * DEG_TO_RAD,
        },
      },
    });
  };

  const handleMirrorLeft = () => {
    const mirrored = mirrorGripProfileToLeft(profile, `${profile.mode}_left`);
    gripStore.upsertProfile(selectedItemId, mirrored);
    onSelectProfile(mirrored.name);
    onChangeProfile(mirrored);
    onNotice(`Создано зеркало «${mirrored.name}» для левой руки.`);
  };

  const handleReset = () => {
    const factory = gripStore.resetItemProfile(selectedItemId, selectedProfileName);
    if (factory) {
      onChangeProfile(factory);
      onNotice(`Профиль «${selectedProfileName}» сброшен к значениям по умолчанию.`);
    } else {
      onNotice('Для этого профиля нет заводского шаблона.');
    }
  };

  const handleResetAll = () => {
    if (!confirmResetAll) {
      setConfirmResetAll(true);
      window.setTimeout(() => setConfirmResetAll(false), 4000);
      return;
    }
    setConfirmResetAll(false);
    gripStore.resetAll();
    const refreshed = gripStore.getProfile(selectedItemId, selectedProfileName);
    onChangeProfile(refreshed);
    onNotice('Все сохранённые хваты сброшены к значениям по умолчанию.');
  };

  const handleCopyCategory = () => {
    const updated = gripStore.copyProfileToCategory(selectedItemId, profile);
    onNotice(
      updated.length > 0
        ? `Скопировано на похожие предметы (${CATEGORY_LABELS[itemDef.category]}): ${updated.join(', ')}.`
        : 'Нет других совместимых предметов в этой категории.'
    );
  };

  const handleSaveDownload = () => {
    gripStore.upsertProfile(selectedItemId, profile);
    downloadGripsJson();
    onNotice('Профили сохранены в grips.json (файл скачан).');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = gripStore.importFromJson(text);
      if (res.ok) {
        const refreshed = gripStore.getProfile(selectedItemId, selectedProfileName);
        onChangeProfile(refreshed);
        onNotice(`Импортировано профилей из ${file.name}: ${res.count}.`);
      } else {
        onNotice(res.error ?? 'Ошибка импорта grips.json.');
      }
    } catch {
      onNotice('Не удалось прочитать файл grips.json.');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {/* Item & Profile selectors */}
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[11px] text-[#8b95a7]">Предмет</span>
            <select
              value={selectedItemId}
              onChange={(e) => onSelectItem(e.target.value)}
              className="w-full bg-[#0b0d11] border border-[#252b37] rounded-sm px-2 py-1.5 text-xs text-[#e5e7eb]"
            >
              {STARTER_ITEM_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] text-[#8b95a7]">Профиль хвата</span>
            <select
              value={selectedProfileName}
              onChange={(e) => onSelectProfile(e.target.value)}
              className="w-full bg-[#0b0d11] border border-[#252b37] rounded-sm px-2 py-1.5 text-xs text-[#e5e7eb]"
            >
              {itemProfiles.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.hand})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Quick 3-position switcher */}
        <div className="space-y-1">
          <span className="text-[11px] text-[#8b95a7]">Быстрый выбор позиции (1–3)</span>
          <div className="grid grid-cols-3 gap-1.5">
            {itemProfiles.slice(0, 3).map((p, idx) => {
              const isActive = p.name === selectedProfileName;
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => onSelectProfile(p.name)}
                  className={`px-1.5 py-1.5 rounded-sm border text-center cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-[#101319] hover:bg-[#1a1f2b] border-[#252b37] text-[#cbd5e1]'
                  }`}
                  title={p.description}
                >
                  <span className="block text-[11px] font-semibold">Позиция {idx + 1}</span>
                  <span className="block text-[10px] text-[#9ca3af] truncate">
                    {GRIP_MODE_LABELS[p.mode]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Placement guide card */}
        <div className="px-2.5 py-2 rounded-sm bg-[#101319] border border-[#252d3c] space-y-1.5 text-[11px] leading-snug">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-300">Как должен стоять предмет</span>
            <span className="text-[10px] text-[#8b95a7]">{GRIP_MODE_LABELS[profile.mode]}</span>
          </div>
          {itemGuide && (
            <p className="text-[#e5e7eb]">{itemGuide.howToHold}</p>
          )}
          <p className="text-[#cbd5e1]">{modeGuide}</p>
          {itemGuide && (
            <p className="text-[#9ca3af]">{itemGuide.checkTip}</p>
          )}
          <p className="pt-1 border-t border-[#1e2430] text-[10px] text-[#8b95a7]">
            Ориентиры: <strong className="text-[#cbd5e1]">Offset X/Y/Z</strong> двигают предмет относительно ладони ·{' '}
            <strong className="text-[#cbd5e1]">Rot Z &gt; 0</strong> (прав. рука) отводит верх наружу от головы ·{' '}
            голубой кубик <strong className="text-[#cbd5e1]">Anchor</strong> должен сидеть внутри кулака.
          </p>
        </div>

        {/* Meta strip + marker toggle + autosave status */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-sm bg-[#101319] border border-[#222834] text-[11px]">
          <span className={hasSavedEdits ? 'text-emerald-400' : 'text-[#9ca3af]'}>
            {hasSavedEdits ? 'Автосохранено в браузере' : 'Значения по умолчанию'}
            <span className="text-[#6b7280] mx-1">·</span>
            <strong className="text-[#e5e7eb] font-mono">{itemDef?.hands}</strong>
          </span>

          <label className="inline-flex items-center gap-1.5 text-[#cbd5e1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showGripMarker}
              onChange={(e) => onToggleGripMarker(e.target.checked)}
              className="accent-amber-500 cursor-pointer"
            />
            <span>Маркер хвата</span>
          </label>
        </div>

        {itemDef?.stackable && (
          <div className="space-y-1 px-2.5 py-2 rounded-sm bg-[#101319] border border-[#222834]">
            <NumSlider
              label="Стопка"
              value={stackCount}
              min={1}
              max={itemDef.maxStack ?? 4}
              step={1}
              onChange={(v) => onChangeStackCount(Math.round(v))}
            />
          </div>
        )}

        <p className="text-[11px] text-[#8b95a7]">
          Shift + ЛКМ на холсте двигает предмет по X/Y · Shift + ПКМ — по глубине Z.
        </p>

        {/* Offset sliders */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
            Смещение (м)
          </h4>
          <NumSlider label="Offset X" value={profile.offset[0]} min={-0.6} max={0.6} step={0.01} onChange={(v) => updateOffset(0, v)} />
          <NumSlider label="Offset Y" value={profile.offset[1]} min={-0.6} max={0.6} step={0.01} onChange={(v) => updateOffset(1, v)} />
          <NumSlider label="Offset Z" value={profile.offset[2]} min={-0.6} max={0.6} step={0.01} onChange={(v) => updateOffset(2, v)} />
        </section>

        {/* Rotation sliders */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
            Поворот предмета (°)
          </h4>
          <NumSlider label="Rot X" value={profile.rotation[0] * RAD_TO_DEG} min={-180} max={180} step={1} unit="°" onChange={(v) => updateRotDeg(0, v)} />
          <NumSlider label="Rot Y" value={profile.rotation[1] * RAD_TO_DEG} min={-180} max={180} step={1} unit="°" onChange={(v) => updateRotDeg(1, v)} />
          <NumSlider label="Rot Z" value={profile.rotation[2] * RAD_TO_DEG} min={-180} max={180} step={1} unit="°" onChange={(v) => updateRotDeg(2, v)} />
        </section>

        {/* Item anchor sliders */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
            Точка хвата (itemAnchor, м)
          </h4>
          <NumSlider label="Anchor X" value={profile.itemAnchor[0]} min={-0.5} max={0.5} step={0.01} onChange={(v) => updateItemAnchor(0, v)} />
          <NumSlider label="Anchor Y" value={profile.itemAnchor[1]} min={-0.5} max={0.5} step={0.01} onChange={(v) => updateItemAnchor(1, v)} />
          <NumSlider label="Anchor Z" value={profile.itemAnchor[2]} min={-0.5} max={0.5} step={0.01} onChange={(v) => updateItemAnchor(2, v)} />
        </section>

        {/* Two-hand spacing */}
        {profile.hand === 'both' && (
          <section className="space-y-1.5 pt-2 border-t border-[#232833]">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
              Двуручный интервал (м)
            </h4>
            <NumSlider
              label="Руки"
              value={profile.handSpacing ?? 0.3}
              min={0.08}
              max={0.8}
              step={0.01}
              onChange={(v) => onChangeProfile({ ...profile, handSpacing: v })}
            />
          </section>
        )}

        {/* Right arm */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
            Правая рука (°)
          </h4>
          <NumSlider label="Плечо X" value={profile.armPose.right.shoulderX * RAD_TO_DEG} min={-140} max={60} step={1} onChange={(v) => updateArm('right', 'shoulderX', v)} />
          <NumSlider label="Плечо Y" value={profile.armPose.right.shoulderY * RAD_TO_DEG} min={-60} max={60} step={1} onChange={(v) => updateArm('right', 'shoulderY', v)} />
          <NumSlider label="Плечо Z" value={profile.armPose.right.shoulderZ * RAD_TO_DEG} min={-60} max={60} step={1} onChange={(v) => updateArm('right', 'shoulderZ', v)} />
          <NumSlider label="Локоть X" value={profile.armPose.right.elbowX * RAD_TO_DEG} min={-130} max={15} step={1} onChange={(v) => updateArm('right', 'elbowX', v)} />
        </section>

        {/* Left arm */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
            Левая рука (°)
          </h4>
          <NumSlider label="Плечо X" value={profile.armPose.left.shoulderX * RAD_TO_DEG} min={-140} max={60} step={1} onChange={(v) => updateArm('left', 'shoulderX', v)} />
          <NumSlider label="Плечо Y" value={profile.armPose.left.shoulderY * RAD_TO_DEG} min={-60} max={60} step={1} onChange={(v) => updateArm('left', 'shoulderY', v)} />
          <NumSlider label="Плечо Z" value={profile.armPose.left.shoulderZ * RAD_TO_DEG} min={-60} max={60} step={1} onChange={(v) => updateArm('left', 'shoulderZ', v)} />
          <NumSlider label="Локоть X" value={profile.armPose.left.elbowX * RAD_TO_DEG} min={-130} max={15} step={1} onChange={(v) => updateArm('left', 'elbowX', v)} />
        </section>

        {/* Grip profiles table */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
            Таблица профилей ({itemDef?.label})
          </h4>
          <div className="overflow-x-auto rounded-sm border border-[#222834] bg-[#0d1015]">
            <table className="w-full text-left border-collapse text-[10px]">
              <thead>
                <tr className="border-b border-[#222834] text-[#8b95a7]">
                  <th className="py-1.5 px-2 font-medium">Профиль</th>
                  <th className="py-1.5 px-2 font-medium">Назначение</th>
                  <th className="py-1.5 px-2 font-medium">Отличие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b202b]">
                {itemProfiles.map((p) => {
                  const isActive = p.name === selectedProfileName;
                  return (
                    <tr
                      key={p.name}
                      onClick={() => onSelectProfile(p.name)}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-[#202633] text-[#f8fafc]' : 'hover:bg-[#151922] text-[#cbd5e1]'
                      }`}
                    >
                      <td className="py-1.5 px-2 font-mono whitespace-nowrap align-top">
                        <span className={isActive ? 'text-amber-300 font-semibold' : ''}>{p.name}</span>
                        <span className="block text-[9px] text-[#6b7280]">{p.hand}</span>
                      </td>
                      <td className="py-1.5 px-2 align-top">{p.description}</td>
                      <td className="py-1.5 px-2 text-[#9ca3af] align-top">{p.diff ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Active profile numerical check readout */}
        <section className="space-y-1.5 pt-2 border-t border-[#232833]">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
              Самопроверка хватов
            </h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRunGripSelfCheck}
                className="px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#e5e7eb] cursor-pointer"
              >
                Проверить все
              </button>
              {gripReport && (
                <button
                  type="button"
                  onClick={() => downloadGripReportJson(gripReport)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#e5e7eb] cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>JSON</span>
                </button>
              )}
            </div>
          </div>

          {gripReport && (
            <div className="px-2.5 py-2 rounded-sm bg-[#101319] border border-[#222834] space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span>Всего профилей: {gripReport.totalProfiles}</span>
                <span className={gripReport.problemCount === 0 ? 'text-emerald-400' : 'text-amber-300'}>
                  Ок: {gripReport.okCount} · Проблем: {gripReport.problemCount}
                </span>
              </div>
              {activeCheck && (
                <div className="pt-1 border-t border-[#232833] space-y-0.5 font-mono text-[10px] text-[#9ca3af]">
                  <div className="flex items-center gap-1.5 font-sans text-[11px]">
                    {activeCheck.status === 'ok' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span className="text-[#e5e7eb]">
                      Текущий профиль: {activeCheck.status === 'ok' ? 'ок' : 'проблема'}
                    </span>
                  </div>
                  <p>
                    якорь: {(activeCheck.metrics.anchorToHandDistM * 100).toFixed(1)} см · тело:{' '}
                    {(activeCheck.metrics.bodyPenetrationM * 100).toFixed(1)} см · зазор:{' '}
                    {(activeCheck.metrics.handOverlapM * 100).toFixed(1)} см · cos:{' '}
                    {activeCheck.metrics.orientationDot}
                  </p>
                  {activeCheck.metrics.twoHandSpacingM !== null && (
                    <p>
                      интервал рук: {(activeCheck.metrics.twoHandSpacingM * 100).toFixed(1)} см · симметрия:{' '}
                      {((activeCheck.metrics.symmetryErrorM ?? 0) * 100).toFixed(1)} см · лев. зазор:{' '}
                      {((activeCheck.metrics.secondaryHandGapM ?? 0) * 100).toFixed(1)} см
                    </p>
                  )}
                  {activeCheck.issues.length > 0 && (
                    <p className="text-amber-300 font-sans">{activeCheck.issues.join('; ')}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Action footer */}
      <div className="p-2.5 border-t border-[#232833] bg-[#111319] flex flex-wrap gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={handleMirrorLeft}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#e5e7eb] cursor-pointer"
        >
          <FlipHorizontal2 className="w-3.5 h-3.5" />
          <span>Зеркало (лев.)</span>
        </button>

        <button
          type="button"
          onClick={handleCopyCategory}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#e5e7eb] cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>На похожие</span>
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#e5e7eb] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Сбросить</span>
        </button>

        {hasSavedEdits && (
          <button
            type="button"
            onClick={handleResetAll}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border cursor-pointer ${
              confirmResetAll
                ? 'bg-red-900/70 border-red-500/70 text-red-100'
                : 'bg-[#1f2430] hover:bg-[#2a3140] border-[#2f3646] text-[#cbd5e1]'
            }`}
            title="Сбросить все сохранённые изменения к заводским значениям"
          >
            <span>{confirmResetAll ? 'Точно сбросить всё?' : 'Сбросить всё'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleSaveDownload}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-[#111318] font-semibold cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Сохранить grips.json</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#e5e7eb] cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Импорт</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => void handleImportFile(e)}
        />
      </div>
    </div>
  );
}
