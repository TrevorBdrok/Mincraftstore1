import type { CameraAnchor, SceneActorMark, SceneZone } from '../rooms/types';
import type { RoomBounds } from './types';

export type LocationTemplateId =
  | 'interior_room'
  | 'path'
  | 'open_area'
  | 'window_view'
  | 'vehicle_interior';

export type LocationSlotKind = 'transport' | 'background' | 'props';

export interface LocationSlotDef {
  id: string;
  kind: LocationSlotKind;
  position: [number, number, number];
  rotationY?: number;
  label: string;
}

export interface LocationTemplateDef {
  id: LocationTemplateId;
  name_ru: string;
  description: string;
  hasOpenSky: boolean;
  bounds: RoomBounds;
  zones: SceneZone[];
  marks: SceneActorMark[];
  cameraAnchors: CameraAnchor[];
  slots: LocationSlotDef[];
  /** Region kept 100% free of treadmill/background props so the camera is never blocked */
  cameraClearZone: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Movement direction of incoming background in treadmill mode ([dx, dy, dz]) */
  travelDirection: [number, number, number] | null;
}

export const LOCATION_TEMPLATES: Record<LocationTemplateId, LocationTemplateDef> = {
  interior_room: {
    id: 'interior_room',
    name_ru: 'Комната',
    description: 'Закрытое помещение для диалогов, быта и камерных сцен.',
    hasOpenSky: false,
    bounds: { minX: 0, maxX: 7, minY: 0, maxY: 3.4, minZ: 0, maxZ: 6 },
    zones: [{ id: 'main', name: 'Основной зал', bounds: { minX: 0.4, maxX: 6.6, minZ: 0.4, maxZ: 5.6 } }],
    marks: [
      { id: 'mark_left', zoneId: 'main', label: 'Слева', position: [2.2, 0, 3.2], lookYaw: 1.57, visibleFromAnchors: ['wide', 'medium_front'] },
      { id: 'mark_right', zoneId: 'main', label: 'Справа', position: [4.6, 0, 3.2], lookYaw: -1.57, visibleFromAnchors: ['wide', 'medium_front'] },
    ],
    cameraAnchors: [
      { id: 'wide', zoneId: 'main', role: 'wide', label: 'Общий', position: [3.5, 1.85, 5.4], lookAt: [3.5, 1.15, 3.0], fov: 62 },
      { id: 'medium_front', zoneId: 'main', role: 'medium', label: 'Средний', position: [3.5, 1.65, 5.0], lookAt: [3.5, 1.25, 3.2], fov: 50 },
    ],
    slots: [
      { id: 'center_prop', kind: 'props', position: [3.5, 0, 3.0], label: 'Центр комнаты' },
      { id: 'wall_text', kind: 'props', position: [3.5, 1.5, 0.25], label: 'Табличка/рамка' },
    ],
    cameraClearZone: { minX: 1.2, maxX: 5.8, minZ: 4.0, maxZ: 5.8 },
    travelDirection: null,
  },
  path: {
    id: 'path',
    name_ru: 'Путь / дорога (беговая дорожка)',
    description: 'Транспорт и герои стоят на месте, а окружение пролетает навстречу вне коридора камеры.',
    hasOpenSky: true,
    bounds: { minX: -12, maxX: 12, minY: 0, maxY: 6.5, minZ: -18, maxZ: 18 },
    zones: [
      { id: 'vehicle_bay', name: 'Платформа транспорта', bounds: { minX: -3.2, maxX: 3.2, minZ: -3.2, maxZ: 3.2 } },
      { id: 'camera_corridor', name: 'Коридор камеры', bounds: { minX: -3.6, maxX: 3.6, minZ: -12, maxZ: 12 } },
    ],
    marks: [
      { id: 'seat_left', zoneId: 'vehicle_bay', label: 'Левое место', position: [-0.82, 0.55, 0.1], lookYaw: 0.45, near: 'transport', visibleFromAnchors: ['wide_side', 'two_shot', 'close_left'] },
      { id: 'seat_right', zoneId: 'vehicle_bay', label: 'Правое место', position: [0.82, 0.55, 0.1], lookYaw: -0.45, near: 'transport', visibleFromAnchors: ['wide_side', 'two_shot', 'close_right'] },
    ],
    cameraAnchors: [
      { id: 'wide_side', zoneId: 'camera_corridor', role: 'wide', label: 'Общий сбоку', position: [5.4, 2.25, 4.8], lookAt: [0, 1.35, 0], fov: 56 },
      { id: 'two_shot', zoneId: 'camera_corridor', role: 'medium', label: 'Двое в салоне', position: [0, 1.78, 3.95], lookAt: [0, 1.4, 0.05], fov: 52 },
      { id: 'close_left', zoneId: 'camera_corridor', role: 'close_up', label: 'Взгляд левого', position: [0.45, 1.72, 2.35], lookAt: [-0.82, 1.52, 0.1], fov: 44 },
      { id: 'close_right', zoneId: 'camera_corridor', role: 'close_up', label: 'Взгляд правого', position: [-0.45, 1.72, 2.35], lookAt: [0.82, 1.52, 0.1], fov: 44 },
    ],
    slots: [
      { id: 'transport', kind: 'transport', position: [0, 0, 0], label: 'Главный транспорт' },
      { id: 'bg_left', kind: 'background', position: [-6.5, 0, 0], label: 'Фон слева' },
      { id: 'bg_right', kind: 'background', position: [6.5, 0, 0], label: 'Фон справа' },
      { id: 'prop_dash', kind: 'props', position: [0, 0.9, 1.1], label: 'Приборка/узелок' },
    ],
    cameraClearZone: { minX: -3.6, maxX: 3.6, minZ: -12, maxZ: 12 },
    travelDirection: [0, 0, -1],
  },
  open_area: {
    id: 'open_area',
    name_ru: 'Открытая площадка',
    description: 'Площадь, поляна или двор под открытым кубическим небом с жителями на фоне.',
    hasOpenSky: true,
    bounds: { minX: -7, maxX: 7, minY: 0, maxY: 6.5, minZ: -7, maxZ: 7 },
    zones: [{ id: 'plaza', name: 'Центр площадки', bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 } }],
    marks: [
      { id: 'center_a', zoneId: 'plaza', label: 'Точка A', position: [-1.4, 0, 0], lookYaw: 1.57, visibleFromAnchors: ['wide', 'medium'] },
      { id: 'center_b', zoneId: 'plaza', label: 'Точка B', position: [1.4, 0, 0], lookYaw: -1.57, visibleFromAnchors: ['wide', 'medium'] },
    ],
    cameraAnchors: [
      { id: 'wide', zoneId: 'plaza', role: 'wide', label: 'Общий', position: [0, 2.5, 6.2], lookAt: [0, 1.2, 0], fov: 60 },
      { id: 'medium', zoneId: 'plaza', role: 'medium', label: 'Средний', position: [2.8, 1.7, 4.4], lookAt: [0, 1.25, 0], fov: 50 },
    ],
    slots: [
      { id: 'campfire_slot', kind: 'props', position: [0, 0, 0.8], label: 'Костёр/эффект' },
      { id: 'bg_ring', kind: 'background', position: [0, 0, -5.5], label: 'Фоновые объекты' },
    ],
    cameraClearZone: { minX: -3.2, maxX: 3.2, minZ: 3.0, maxZ: 6.8 },
    travelDirection: null,
  },
  window_view: {
    id: 'window_view',
    name_ru: 'Вид из окна / балкон',
    description: 'Интерьер или балкон, обращённый к широкому окну с видом на небо и фон.',
    hasOpenSky: true,
    bounds: { minX: -3, maxX: 3, minY: 0, maxY: 3.5, minZ: -2, maxZ: 2 },
    zones: [{ id: 'lookout', name: 'У окна', bounds: { minX: -2.6, maxX: 2.6, minZ: -1.6, maxZ: 1.6 } }],
    marks: [
      { id: 'window_left', zoneId: 'lookout', label: 'У левой рамы', position: [-0.9, 0, -0.5], lookYaw: 3.14, visibleFromAnchors: ['two_shot'] },
      { id: 'window_right', zoneId: 'lookout', label: 'У правой рамы', position: [0.9, 0, -0.5], lookYaw: 3.14, visibleFromAnchors: ['two_shot'] },
    ],
    cameraAnchors: [
      { id: 'two_shot', zoneId: 'lookout', role: 'medium', label: 'На фоне окна', position: [0, 1.65, 1.85], lookAt: [0, 1.35, -0.6], fov: 56 },
    ],
    slots: [
      { id: 'window_bg', kind: 'background', position: [0, 0, -8], label: 'Пейзаж за окном' },
      { id: 'sill_prop', kind: 'props', position: [0, 0.9, -1.6], label: 'Подоконник' },
    ],
    cameraClearZone: { minX: -2.2, maxX: 2.2, minZ: 0.4, maxZ: 2.0 },
    travelDirection: null,
  },
  vehicle_interior: {
    id: 'vehicle_interior',
    name_ru: 'Салон транспорта',
    description: 'Камерный вид внутри едущего транспорта: двое сидят рядом, за окнами идёт поток фона.',
    hasOpenSky: true,
    bounds: { minX: -2.6, maxX: 2.6, minY: 0, maxY: 2.8, minZ: -2.8, maxZ: 4.5 },
    zones: [{ id: 'cabin', name: 'Салон', bounds: { minX: -1.9, maxX: 1.9, minZ: -2.0, maxZ: 2.0 } }],
    marks: [
      { id: 'seat_left', zoneId: 'cabin', label: 'Левое кресло', position: [-0.82, 0.55, 0.1], lookYaw: 0.4, near: 'transport', visibleFromAnchors: ['two_shot', 'close_left'] },
      { id: 'seat_right', zoneId: 'cabin', label: 'Правое кресло', position: [0.82, 0.55, 0.1], lookYaw: -0.4, near: 'transport', visibleFromAnchors: ['two_shot', 'close_right'] },
    ],
    cameraAnchors: [
      { id: 'two_shot', zoneId: 'cabin', role: 'medium', label: 'Общий салона', position: [0, 1.75, 3.8], lookAt: [0, 1.4, 0.05], fov: 50 },
      { id: 'close_left', zoneId: 'cabin', role: 'close_up', label: 'Крупный левый', position: [0.55, 1.68, 2.3], lookAt: [-0.82, 1.5, 0.1], fov: 44 },
      { id: 'close_right', zoneId: 'cabin', role: 'close_up', label: 'Крупный правый', position: [-0.55, 1.68, 2.3], lookAt: [0.82, 1.5, 0.1], fov: 44 },
    ],
    slots: [
      { id: 'transport', kind: 'transport', position: [0, 0, 0], label: 'Оболочка транспорта' },
      { id: 'dash_prop', kind: 'props', position: [0, 0.85, 1.25], label: 'Панель' },
      { id: 'window_bg', kind: 'background', position: [-6.0, 0, 0], label: 'Пролетающий фон' },
    ],
    cameraClearZone: { minX: -2.2, maxX: 2.2, minZ: -2.0, maxZ: 4.5 },
    travelDirection: [0, 0, -1],
  },
};

export function getLocationTemplate(id: string | undefined): LocationTemplateDef {
  if (id && id in LOCATION_TEMPLATES) {
    return LOCATION_TEMPLATES[id as LocationTemplateId];
  }
  return LOCATION_TEMPLATES.path;
}
