import type { TimeOfDay } from './types';

export type ThemeId = 'space_station' | 'medieval';
export type WeatherKind = 'clear' | 'rain' | 'snow' | 'ash';

export interface SceneThemeDef {
  id: ThemeId;
  name_ru: string;
  description: string;
  palette: {
    groundHex: string;
    laneHex: string;
    fogHex: string;
    accentHex: string;
    skyTopHex: string;
    skyBottomHex: string;
    cloudHex: string;
    ambientHex: string;
    ambientIntensity: number;
    sunColorHex: string;
    sunIntensity: number;
  };
  /** Library asset IDs bound to template slots */
  assets: {
    transport: string;
    backgroundPool: string[];
    props: string[];
    effect?: string;
  };
  defaultWeather: WeatherKind;
  defaultTime: TimeOfDay;
  treadmill: {
    speed: number;
    density: number;
    safeCorridorHalfWidth: number;
    spawnDistanceZ: number;
    sideSpreadX: number;
    hasFloorTrack: boolean;
  };
  crowd: {
    shirtColors: string[];
    cloakColors: string[];
    skinColor: string;
  };
  soundCueTags: string[];
}

export const SCENE_THEMES: Record<ThemeId, SceneThemeDef> = {
  space_station: {
    id: 'space_station',
    name_ru: 'Космическая станция',
    description: 'Шаттл, звёзды, маяки трассы, холодный свет и стальной корпус.',
    palette: {
      groundHex: '#0b1120',
      laneHex: '#1e293b',
      fogHex: '#070b14',
      accentHex: '#38bdf8',
      skyTopHex: '#020617',
      skyBottomHex: '#0f172a',
      cloudHex: '#1e3a5f',
      ambientHex: '#7dd3fc',
      ambientIntensity: 0.72,
      sunColorHex: '#bae6fd',
      sunIntensity: 0.85,
    },
    assets: {
      transport: 'shuttle_space',
      backgroundPool: ['bg_star_cluster', 'bg_station_pylon'],
      props: ['tablet', 'sign_oak'],
      effect: 'fx_portal_vortex',
    },
    defaultWeather: 'clear',
    defaultTime: 'night',
    treadmill: {
      speed: 14.0,
      density: 1.0,
      safeCorridorHalfWidth: 3.8,
      spawnDistanceZ: 28,
      sideSpreadX: 16,
      hasFloorTrack: false,
    },
    crowd: {
      shirtColors: ['#334155', '#475569', '#0284c7'],
      cloakColors: ['#1e293b', '#0f172a'],
      skinColor: '#d9b391',
    },
    soundCueTags: ['engine_hum_low', 'hull_creak_space', 'beacon_ping'],
  },
  medieval: {
    id: 'medieval',
    name_ru: 'Средневековье',
    description: 'Деревянная карета, дорога, дубы, деревенские дома, фонари и тёплый рассвет.',
    palette: {
      groundHex: '#426b36',
      laneHex: '#8a6b48',
      fogHex: '#c8b89d',
      accentHex: '#fbbf24',
      skyTopHex: '#4f7aa3',
      skyBottomHex: '#e6c596',
      cloudHex: '#f8fafc',
      ambientHex: '#fde68a',
      ambientIntensity: 0.82,
      sunColorHex: '#ffedd5',
      sunIntensity: 1.05,
    },
    assets: {
      transport: 'carriage_medieval',
      backgroundPool: ['bg_oak_tree', 'bg_village_house', 'bg_lantern_post'],
      props: ['book_lectern', 'banner_cloth'],
      effect: 'fx_campfire',
    },
    defaultWeather: 'clear',
    defaultTime: 'dawn',
    treadmill: {
      speed: 7.5,
      density: 1.0,
      safeCorridorHalfWidth: 3.8,
      spawnDistanceZ: 26,
      sideSpreadX: 14,
      hasFloorTrack: true,
    },
    crowd: {
      shirtColors: ['#7c2d12', '#3f6212', '#78350f'],
      cloakColors: ['#57534e', '#44403c'],
      skinColor: '#d9b391',
    },
    soundCueTags: ['carriage_wheels_wood', 'wind_trees', 'distant_bell'],
  },
};

export function getSceneTheme(id: string | undefined): SceneThemeDef {
  if (id && id in SCENE_THEMES) {
    return SCENE_THEMES[id as ThemeId];
  }
  return SCENE_THEMES.space_station;
}
