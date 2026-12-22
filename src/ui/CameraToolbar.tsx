import { Crosshair, Maximize2, RotateCcw } from 'lucide-react';
import type {
  ControlCameraMode,
  SideReference,
  SideViewPreset,
} from '../camera/cameraController';

interface CameraToolbarProps {
  controlMode: ControlCameraMode;
  orbitFollowActor: boolean;
  sidePreset: SideViewPreset;
  sideReference: SideReference;
  showFloorGrid: boolean;
  showActorOutline: boolean;
  isRecording: boolean;
  onSelectMode: (mode: ControlCameraMode) => void;
  onToggleOrbitFollow: (follow: boolean) => void;
  onSelectSidePreset: (preset: SideViewPreset) => void;
  onSelectSideReference: (ref: SideReference) => void;
  onResetCamera: () => void;
  onFrameEntireScene: () => void;
  onToggleFloorGrid: (show: boolean) => void;
  onToggleActorOutline: (show: boolean) => void;
}

const MODE_BUTTONS: Array<{ id: ControlCameraMode; label: string; key: string }> = [
  { id: 'auto', label: 'Auto', key: '1' },
  { id: 'orbit', label: 'Orbit', key: '2' },
  { id: 'free', label: 'Free', key: '3' },
  { id: 'side', label: 'Side', key: '4' },
];

const SIDE_PRESETS: Array<{ id: SideViewPreset; label: string }> = [
  { id: 'front', label: 'Спереди' },
  { id: 'back', label: 'Сзади' },
  { id: 'left', label: 'Слева' },
  { id: 'right', label: 'Справа' },
  { id: 'top', label: 'Сверху' },
  { id: 'three_quarter', label: '3/4' },
];

export function CameraToolbar({
  controlMode,
  orbitFollowActor,
  sidePreset,
  sideReference,
  showFloorGrid,
  showActorOutline,
  isRecording,
  onSelectMode,
  onToggleOrbitFollow,
  onSelectSidePreset,
  onSelectSideReference,
  onResetCamera,
  onFrameEntireScene,
  onToggleFloorGrid,
  onToggleActorOutline,
}: CameraToolbarProps) {
  return (
    <div className="bg-[#14171e] border border-[#232833] rounded-md px-3 py-2 flex flex-col gap-2 text-xs">
      {/* Row 1: Camera modes (1-4) + quick framing actions + debug checkboxes */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#0e1014] p-0.5 rounded-md">
          {MODE_BUTTONS.map((btn) => {
            const active = controlMode === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                disabled={isRecording && btn.id !== 'auto'}
                onClick={() => onSelectMode(btn.id)}
                title={`Горячая клавиша: ${btn.key}`}
                className={`px-2.5 py-1 rounded-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                  active
                    ? 'bg-amber-500 text-[#111318]'
                    : 'text-[#cbd5e1] hover:bg-[#1f2430]'
                }`}
              >
                <span className="opacity-70 mr-1 font-mono text-[11px]">{btn.key}</span>
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRecording}
            onClick={onFrameEntireScene}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#e5e7eb] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Показать всю сцену</span>
          </button>

          <button
            type="button"
            disabled={isRecording}
            onClick={onResetCamera}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#e5e7eb] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Сброс камеры</span>
          </button>

          <label className="inline-flex items-center gap-1.5 text-[#cbd5e1] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showFloorGrid}
              onChange={(e) => onToggleFloorGrid(e.target.checked)}
              className="accent-amber-500 cursor-pointer"
            />
            <span>Сетка</span>
          </label>

          <label className="inline-flex items-center gap-1.5 text-[#cbd5e1] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showActorOutline}
              onChange={(e) => onToggleActorOutline(e.target.checked)}
              className="accent-amber-500 cursor-pointer"
            />
            <span>Контур</span>
          </label>
        </div>
      </div>

      {/* Row 2: Contextual controls per mode */}
      {controlMode === 'orbit' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#232833] text-[11px] text-[#9ca3af]">
          <button
            type="button"
            onClick={() => onToggleOrbitFollow(!orbitFollowActor)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
              orbitFollowActor
                ? 'bg-[#262116] border-amber-500/60 text-amber-200'
                : 'bg-[#101319] border-[#2a3140] text-[#cbd5e1]'
            }`}
          >
            <Crosshair className="w-3 h-3" />
            <span>Следить за персонажем: {orbitFollowActor ? 'вкл' : 'выкл'}</span>
          </button>
          <span>ЛКМ — вращение · колесо — зум · ПКМ — сдвиг цели</span>
        </div>
      )}

      {controlMode === 'free' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#232833] text-[11px] text-[#9ca3af]">
          <span>WASD — движение · Q/E — вниз/вверх · Shift — быстрее · ЛКМ — поворот взгляда</span>
        </div>
      )}

      {controlMode === 'side' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#232833]">
          <div className="flex flex-wrap items-center gap-1">
            {SIDE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectSidePreset(p.id)}
                className={`px-2 py-1 rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                  sidePreset === p.id
                    ? 'bg-[#252b38] border-amber-500/60 text-amber-200'
                    : 'bg-[#101319] border-[#252b37] text-[#cbd5e1] hover:bg-[#1c212c]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[#0e1014] p-0.5 rounded-sm">
            <button
              type="button"
              onClick={() => onSelectSideReference('actor')}
              className={`px-2 py-0.5 rounded-sm cursor-pointer whitespace-nowrap ${
                sideReference === 'actor'
                  ? 'bg-[#252b38] text-[#f3f4f6]'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              Персонаж
            </button>
            <button
              type="button"
              onClick={() => onSelectSideReference('room')}
              className={`px-2 py-0.5 rounded-sm cursor-pointer whitespace-nowrap ${
                sideReference === 'room'
                  ? 'bg-[#252b38] text-[#f3f4f6]'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              Комната
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
