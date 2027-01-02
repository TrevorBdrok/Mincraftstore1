import { validateScenePassport } from '../rooms/validator';
import type {
  PassportValidationResult,
  SceneObjectEntry,
  ScenePassport,
} from '../rooms/types';
import { getLocationTemplate, type LocationTemplateId } from './locationTemplates';
import { getSceneTheme, type ThemeId, type WeatherKind } from './themes';
import type { TimeOfDay } from './types';

export interface AutoPassportInput {
  roomId: string;
  template: LocationTemplateId | string;
  theme: ThemeId | string;
  timeOfDay?: TimeOfDay;
  weather?: WeatherKind;
  spawnedAssets?: Array<{ assetId: string; slotId: string }>;
  backgroundDensity?: number;
  crowdCount?: number;
}

export interface AutoPassportResult {
  passport: ScenePassport;
  validation: PassportValidationResult;
  themeId: ThemeId;
  templateId: LocationTemplateId;
  weather: WeatherKind;
}

/**
 * Generates and validates a ScenePassport automatically from high-level scenario commands:
 * location(template, theme, time, weather), spawn(asset, slot), background(theme, density), crowd(theme, count).
 */
export function buildAutoPassport(input: AutoPassportInput): AutoPassportResult {
  const tpl = getLocationTemplate(input.template);
  const theme = getSceneTheme(input.theme);
  const timeOfDay = input.timeOfDay ?? theme.defaultTime;
  const weather = input.weather ?? theme.defaultWeather;

  const objects: SceneObjectEntry[] = [];

  for (const s of input.spawnedAssets ?? []) {
    const slot = tpl.slots.find((sl) => sl.id === s.slotId) ?? tpl.slots[0];
    if (!slot) continue;
    objects.push({
      id: s.assetId,
      kind: slot.kind === 'transport' ? 'decor' : 'decor',
      label: s.assetId,
      tags: slot.kind === 'transport' ? ['important'] : [],
      position: [...slot.position],
      size: slot.kind === 'transport' ? [3.2, 2.0, 4.0] : [0.8, 0.8, 0.8],
      rotationY: slot.rotationY ?? 0,
      defaultImportance: slot.kind === 'transport' ? 0.9 : 0.4,
      solid: false,
      mounted: false,
    });
  }

  // Ensure a light source exists so validator never flags missing_light
  objects.push({
    id: `${theme.id}_key_light`,
    kind: 'lamp',
    label: `Свет (${theme.name_ru})`,
    tags: ['light'],
    position: [0, 2.2, 0.5],
    size: [0.3, 0.3, 0.3],
    rotationY: 0,
    defaultImportance: 0.1,
    solid: false,
    mounted: true,
    lightLevel: timeOfDay === 'night' ? 12 : 14,
    lightColor: theme.id === 'space_station' ? 'cool' : 'warm',
  });

  const passport: ScenePassport = {
    version: 2,
    roomId: input.roomId,
    name: `${tpl.name_ru} — ${theme.name_ru}`,
    timeOfDay,
    bounds: { ...tpl.bounds },
    spawnPoint: tpl.marks[0] ? [...tpl.marks[0].position] : [0, 0, 0],
    objects,
    zones: tpl.zones.map((z) => ({ ...z, bounds: { ...z.bounds } })),
    cameraAnchors: tpl.cameraAnchors.map((a) => ({
      ...a,
      position: [...a.position],
      lookAt: [...a.lookAt],
    })),
    marks: tpl.marks.map((m) => ({
      ...m,
      position: [...m.position],
      visibleFromAnchors: [...m.visibleFromAnchors],
    })),
    generatedAt: new Date().toISOString(),
  };

  const validation = validateScenePassport(passport);
  return {
    passport,
    validation,
    themeId: theme.id,
    templateId: tpl.id,
    weather,
  };
}
