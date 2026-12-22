import { FolderOpen, Map, User } from 'lucide-react';
import { useRef } from 'react';
import type { SkinArmModel } from '../actors/types';
import { BUILT_IN_TEXTURE_PACKS } from '../world/texturePacks';
import type { TimeOfDay } from '../world/types';

interface AssetToolbarProps {
  selectedPackId: string;
  customPackName: string | null;
  armModel: SkinArmModel;
  activeTimeOfDay: TimeOfDay;
  activeMapName: string;
  onSelectBuiltInPack: (packId: string) => void;
  onUploadTextureFolder: (files: FileList) => void;
  onUploadSkin: (file: File) => void;
  onSelectArmModel: (model: SkinArmModel) => void;
  onUploadMapJson: (file: File) => void;
  onSelectTimeOfDay: (t: TimeOfDay) => void;
}

export function AssetToolbar({
  selectedPackId,
  customPackName,
  armModel,
  activeTimeOfDay,
  activeMapName,
  onSelectBuiltInPack,
  onUploadTextureFolder,
  onUploadSkin,
  onSelectArmModel,
  onUploadMapJson,
  onSelectTimeOfDay,
}: AssetToolbarProps) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const skinInputRef = useRef<HTMLInputElement>(null);
  const mapInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-[#9ca3af] whitespace-nowrap" htmlFor="pack-select">
          Текстуры:
        </label>
        <select
          id="pack-select"
          value={selectedPackId}
          onChange={(e) => onSelectBuiltInPack(e.target.value)}
          className="bg-[#181c24] border border-[#2a303d] rounded-md px-2.5 py-1.5 text-xs text-[#e5e7eb] focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
        >
          {BUILT_IN_TEXTURE_PACKS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          {customPackName && <option value="custom">{customPackName}</option>}
        </select>

        <button
          type="button"
          onClick={() => folderInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181c24] hover:bg-[#232936] border border-[#2a303d] text-xs text-[#d1d5db] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Папка текстур</span>
        </button>
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadTextureFolder(e.target.files);
            }
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => skinInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181c24] hover:bg-[#232936] border border-[#2a303d] text-xs text-[#d1d5db] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <User className="w-3.5 h-3.5" />
          <span>Скин PNG</span>
        </button>
        <input
          ref={skinInputRef}
          type="file"
          accept="image/png"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadSkin(file);
            e.target.value = '';
          }}
        />

        {/* Classic / Slim arm model toggle */}
        <div
          className="flex items-center gap-0.5 bg-[#14171e] border border-[#232833] p-0.5 rounded-md"
          title="Ширина рук модели персонажа"
        >
          {(['classic', 'slim'] as SkinArmModel[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSelectArmModel(m)}
              className={`px-2 py-1 text-xs rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                armModel === m
                  ? 'bg-[#2a303e] text-amber-300 font-medium'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              {m === 'classic' ? 'Classic' : 'Slim'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => mapInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181c24] hover:bg-[#232936] border border-[#2a303d] text-xs text-[#d1d5db] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title={`Текущая карта: ${activeMapName}`}
        >
          <Map className="w-3.5 h-3.5" />
          <span>Карта JSON</span>
        </button>
        <input
          ref={mapInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadMapJson(file);
            e.target.value = '';
          }}
        />
      </div>

      {/* Time of day quick preview buttons */}
      <div className="flex items-center gap-1 bg-[#14171e] border border-[#232833] p-0.5 rounded-md">
        {(
          [
            ['day', 'День'],
            ['sunset', 'Закат'],
            ['dawn', 'Рассвет'],
            ['night', 'Ночь'],
          ] as [TimeOfDay, string][]
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => onSelectTimeOfDay(val)}
            className={`px-2.5 py-1 text-xs rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTimeOfDay === val
                ? 'bg-[#2a303e] text-amber-300 font-medium'
                : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
