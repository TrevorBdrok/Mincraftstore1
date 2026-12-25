import { buildRoomFromCommands } from './roomBuilder';
import type { RoomBuildSpec, ScenePassport } from './types';

/**
 * Declarative spec for the Director Quality Test Room:
 * - Two distinct chairs: chair_sit (lounging/sitting) and chair_eat (at dining table)
 * - Table (table_01)
 * - Corridor door (door_01)
 * - Controllable lamp (lamp_01)
 * - Bread loaf (bread_01) as the primary important prop
 */
export const DIRECTOR_TEST_ROOM_SPEC: RoomBuildSpec = {
  roomId: 'director_test_room',
  name: 'Тестовая комната режиссёра',
  width: 8,
  depth: 6,
  height: 4,
  spawnPoint: { x: 4.0, y: 0, z: 3.9, rotationY: Math.PI },
  windowWall: { wall: 'north', xStart: 2, xEnd: 5 },
  timeOfDay: 'dawn',
  hasOpenSky: true,
  commands: [
    { cmd: 'set_lighting', timeOfDay: 'dawn', hasOpenSky: true },
    { cmd: 'add_object', id: 'table_01', kind: 'table', label: 'Стол', x: 4.0, y: 0, z: 2.2, rotationDeg: 0 },
    { cmd: 'add_object', id: 'chair_eat', kind: 'chair_eat', label: 'Стул у стола', x: 3.25, y: 0, z: 3.2, rotationDeg: 180, tableId: 'table_01' },
    { cmd: 'add_object', id: 'chair_sit', kind: 'chair_sit', label: 'Стул у стены', x: 1.45, y: 0, z: 3.6, rotationDeg: 115 },
    { cmd: 'add_object', id: 'door_01', kind: 'door', label: 'Дверь', x: 7.94, y: 0, z: 3.0, rotationDeg: -90 },
    { cmd: 'add_object', id: 'lamp_01', kind: 'lamp', label: 'Лампа', x: 1.2, y: 1.4, z: 0.45, lightLevel: 12, lightColor: 'warm' },
    { cmd: 'add_object', id: 'bread_01', kind: 'food', label: 'Буханка хлеба', x: 3.95, y: 0.9, z: 2.18, defaultImportance: 0.95, tags: ['eat', 'important'], mounted: true },
    { cmd: 'add_object', id: 'shelf_01', kind: 'shelf', label: 'Полка', x: 0.72, y: 0, z: 0.85, rotationDeg: 90 },
    { cmd: 'add_object', id: 'crate_01', kind: 'crate', label: 'Ящик', x: 6.8, y: 0, z: 0.85, rotationDeg: 0 },

    { cmd: 'add_zone', id: 'dining', name: 'Столовая', minX: 0.5, maxX: 5.8, minZ: 0.5, maxZ: 5.4 },
    { cmd: 'add_zone', id: 'entry', name: 'Вход', minX: 5.8, maxX: 7.5, minZ: 0.5, maxZ: 5.4 },

    { cmd: 'add_anchor', id: 'wide_main', zoneId: 'dining', role: 'wide', label: 'Общий план комнаты', position: [6.4, 2.0, 5.1], lookAt: [3.2, 1.15, 2.6], fov: 56, targets: ['table_01', 'bread_01', 'chair_eat', 'chair_sit'] },
    { cmd: 'add_anchor', id: 'medium_dining', zoneId: 'dining', role: 'medium', label: 'Средний план стола', position: [5.4, 1.72, 4.75], lookAt: [3.4, 1.12, 2.65], fov: 46, targets: ['chair_eat', 'table_01', 'bread_01'] },
    { cmd: 'add_anchor', id: 'table_close', zoneId: 'dining', role: 'table_close', label: 'Крупный на стол и хлеб', position: [3.95, 1.56, 3.85], lookAt: [3.95, 1.0, 2.18], fov: 40, targets: ['bread_01', 'table_01'] },
    { cmd: 'add_anchor', id: 'seat_closeup', zoneId: 'dining', role: 'close_up', label: 'Крупный на лицо у стола', position: [2.25, 1.48, 1.15], lookAt: [3.25, 1.15, 3.15], fov: 40, targets: ['chair_eat', 'bread_01'] },
    { cmd: 'add_anchor', id: 'corner_left', zoneId: 'dining', role: 'corner', label: 'Из левого угла', position: [1.05, 1.85, 5.05], lookAt: [4.2, 1.15, 2.45], fov: 52, targets: ['table_01', 'bread_01', 'door_01'] },
    { cmd: 'add_anchor', id: 'from_door', zoneId: 'entry', role: 'door', label: 'От двери', position: [6.95, 1.75, 3.0], lookAt: [3.35, 1.12, 2.6], fov: 52, targets: ['table_01', 'bread_01', 'chair_eat', 'chair_sit'] },
  ],
};

const builtTestRoom = buildRoomFromCommands(DIRECTOR_TEST_ROOM_SPEC);
export const DIRECTOR_TEST_ROOM_MAP = builtTestRoom.map;
export const DIRECTOR_TEST_ROOM_PASSPORT = builtTestRoom.passport;

export const STATION_DINING_PASSPORT_SPEC: RoomBuildSpec = {
  roomId: 'station_dining',
  name: 'Столовая станции',
  width: 8,
  depth: 6,
  height: 4,
  spawnPoint: { x: 4.0, y: 0, z: 4.2, rotationY: Math.PI },
  windowWall: { wall: 'north', xStart: 2, xEnd: 5 },
  timeOfDay: 'dawn',
  hasOpenSky: true,
  commands: [
    { cmd: 'set_lighting', timeOfDay: 'dawn', hasOpenSky: true },
    { cmd: 'add_object', id: 'desk', kind: 'table', label: 'Стол столовой', x: 4.0, y: 0, z: 2.2, rotationDeg: 0 },
    { cmd: 'add_object', id: 'chair', kind: 'chair_eat', label: 'Стул Марка', x: 3.2, y: 0, z: 3.2, rotationDeg: 180, tableId: 'desk' },
    { cmd: 'add_object', id: 'seat_2', kind: 'chair_eat', label: 'Второй стул', x: 4.9, y: 0, z: 3.2, rotationDeg: 180, tableId: 'desk' },
    { cmd: 'add_object', id: 'door', kind: 'door', label: 'Дверь в коридор', x: 7.94, y: 0, z: 3.0, rotationDeg: -90 },
    { cmd: 'add_object', id: 'lamp_corner', kind: 'lamp', label: 'Угловая лампа', x: 1.2, y: 1.5, z: 0.35, lightLevel: 6, lightColor: 'warm' },
    { cmd: 'add_object', id: 'bread', kind: 'food', label: 'Последняя буханка', x: 4.05, y: 0.9, z: 2.15, defaultImportance: 0.95, tags: ['eat', 'important'], mounted: true },
    { cmd: 'add_object', id: 'mug', kind: 'tool', label: 'Кружка', x: 3.25, y: 0.9, z: 2.05, defaultImportance: 0.55, mounted: true },

    { cmd: 'add_zone', id: 'dining', name: 'Столовая', minX: 0.5, maxX: 6.0, minZ: 0.5, maxZ: 5.4 },
    { cmd: 'add_zone', id: 'entry', name: 'Вход', minX: 6.0, maxX: 7.5, minZ: 0.5, maxZ: 5.4 },

    { cmd: 'add_anchor', id: 'wide_main', zoneId: 'dining', role: 'wide', label: 'Общий план столовой', position: [6.15, 1.98, 5.1], lookAt: [2.95, 1.16, 2.95], fov: 56, targets: ['desk', 'bread', 'chair'] },
    { cmd: 'add_anchor', id: 'medium_dining', zoneId: 'dining', role: 'medium', label: 'Средний на стол', position: [5.55, 1.8, 5.15], lookAt: [3.35, 1.14, 3.1], fov: 52, targets: ['chair', 'seat_2', 'bread'] },
    { cmd: 'add_anchor', id: 'table_close', zoneId: 'dining', role: 'table_close', label: 'Крупный на стол', position: [4.05, 1.56, 3.85], lookAt: [4.05, 1.02, 2.15], fov: 40, targets: ['bread', 'mug', 'desk'] },
    { cmd: 'add_anchor', id: 'corner_west', zoneId: 'dining', role: 'corner', label: 'От западной стены', position: [1.65, 1.8, 5.15], lookAt: [4.25, 1.14, 3.25], fov: 56, targets: ['desk', 'chair', 'door'] },
    { cmd: 'add_anchor', id: 'from_door', zoneId: 'entry', role: 'door', label: 'От двери', position: [6.9, 1.75, 3.0], lookAt: [3.2, 1.12, 2.8], fov: 52, targets: ['desk', 'bread', 'chair'] },
  ],
};

export const STATION_CORRIDOR_PASSPORT_SPEC: RoomBuildSpec = {
  roomId: 'station_corridor',
  name: 'Коридор станции',
  width: 9,
  depth: 4,
  height: 3,
  spawnPoint: { x: 1.8, y: 0, z: 2.0, rotationY: Math.PI / 2 },
  timeOfDay: 'dawn',
  hasOpenSky: false,
  commands: [
    { cmd: 'set_lighting', timeOfDay: 'dawn', hasOpenSky: false },
    { cmd: 'add_object', id: 'door', kind: 'door', label: 'Дверь в столовую', x: 0.45, y: 0, z: 2.0, rotationDeg: 90 },
    { cmd: 'add_object', id: 'door_east', kind: 'door', label: 'Дверь в мастерскую', x: 8.55, y: 0, z: 2.0, rotationDeg: -90 },
    { cmd: 'add_object', id: 'lamp_w', kind: 'lamp', label: 'Лампа (запад)', x: 2.5, y: 2.3, z: 2.0, lightLevel: 11, lightColor: 'cool' },
    { cmd: 'add_object', id: 'lamp_e', kind: 'lamp', label: 'Лампа (восток)', x: 6.5, y: 2.3, z: 2.0, lightLevel: 10, lightColor: 'cool' },
    { cmd: 'add_object', id: 'torch_mid', kind: 'lamp', label: 'Настенный факел', x: 4.5, y: 1.5, z: 0.55, lightLevel: 10, lightColor: 'warm' },
    { cmd: 'add_object', id: 'crate_w', kind: 'crate', label: 'Ящик у стены', x: 3.1, y: 0, z: 0.9, rotationDeg: 0 },

    { cmd: 'add_zone', id: 'west_hall', name: 'Запад коридора', minX: 0.5, maxX: 4.5, minZ: 0.5, maxZ: 3.5 },
    { cmd: 'add_zone', id: 'east_hall', name: 'Восток коридора', minX: 4.5, maxX: 8.5, minZ: 0.5, maxZ: 3.5 },

    { cmd: 'add_anchor', id: 'wide_corridor', zoneId: 'west_hall', role: 'wide', label: 'Вдоль коридора (запад)', position: [1.1, 1.8, 3.15], lookAt: [6.4, 1.15, 1.9], fov: 56, targets: ['door', 'door_east', 'torch_mid'] },
    { cmd: 'add_anchor', id: 'from_dining', zoneId: 'west_hall', role: 'door', label: 'От двери столовой', position: [1.4, 1.65, 2.0], lookAt: [5.5, 1.2, 2.0], fov: 52, targets: ['torch_mid', 'door_east'] },
    { cmd: 'add_anchor', id: 'mid_angle', zoneId: 'west_hall', role: 'medium', label: 'Средний на центр', position: [3.2, 1.6, 3.25], lookAt: [5.2, 1.15, 1.7], fov: 50, targets: ['torch_mid', 'crate_w'] },
    { cmd: 'add_anchor', id: 'from_workshop', zoneId: 'east_hall', role: 'door', label: 'От двери мастерской', position: [7.6, 1.7, 2.0], lookAt: [3.0, 1.15, 2.0], fov: 52, targets: ['door', 'torch_mid'] },
    { cmd: 'add_anchor', id: 'corner_east', zoneId: 'east_hall', role: 'corner', label: 'Восточный угол', position: [7.85, 1.82, 3.15], lookAt: [2.8, 1.15, 1.85], fov: 54, targets: ['door', 'crate_w'] },
  ],
};

export const STATION_WORKSHOP_PASSPORT_SPEC: RoomBuildSpec = {
  roomId: 'station_workshop',
  name: 'Мастерская станции',
  width: 7,
  depth: 5,
  height: 4,
  spawnPoint: { x: 2.8, y: 0, z: 3.4, rotationY: Math.PI },
  timeOfDay: 'dawn',
  hasOpenSky: false,
  commands: [
    { cmd: 'set_lighting', timeOfDay: 'dawn', hasOpenSky: false },
    { cmd: 'add_object', id: 'desk', kind: 'table', label: 'Верстак', x: 3.5, y: 0, z: 1.3, rotationDeg: 0 },
    { cmd: 'add_object', id: 'chair', kind: 'chair_eat', label: 'Стул у верстака', x: 2.75, y: 0, z: 2.45, rotationDeg: 180, tableId: 'desk' },
    { cmd: 'add_object', id: 'shelf_1', kind: 'shelf', label: 'Стеллаж', x: 0.78, y: 0, z: 0.95, rotationDeg: 90 },
    { cmd: 'add_object', id: 'crate_stash', kind: 'crate', label: 'Ящик-тайник', x: 1.25, y: 0, z: 3.65, rotationDeg: 0, defaultImportance: 0.8 },
    { cmd: 'add_object', id: 'lamp_bench', kind: 'lamp', label: 'Лампа на верстаке', x: 4.4, y: 0.9, z: 1.2, lightLevel: 14, lightColor: 'warm' },
    { cmd: 'add_object', id: 'lamp', kind: 'lamp', label: 'Потолочная лампа', x: 2.5, y: 3.2, z: 2.8, lightLevel: 10, lightColor: 'cool' },
    { cmd: 'add_object', id: 'door', kind: 'door', label: 'Дверь в коридор', x: 6.55, y: 0, z: 3.0, rotationDeg: -90 },

    { cmd: 'add_zone', id: 'bench', name: 'Зона верстака', minX: 0.5, maxX: 5.0, minZ: 0.5, maxZ: 4.5 },
    { cmd: 'add_zone', id: 'entry', name: 'Вход', minX: 5.0, maxX: 6.5, minZ: 0.5, maxZ: 4.5 },

    { cmd: 'add_anchor', id: 'wide_workshop', zoneId: 'bench', role: 'wide', label: 'Общий план мастерской', position: [5.95, 2.05, 4.15], lookAt: [2.8, 1.05, 1.8], fov: 56, targets: ['desk', 'chair', 'crate_stash'] },
    { cmd: 'add_anchor', id: 'medium_bench', zoneId: 'bench', role: 'medium', label: 'Средний на верстак', position: [4.9, 1.68, 3.85], lookAt: [3.2, 1.1, 1.85], fov: 48, targets: ['desk', 'chair'] },
    { cmd: 'add_anchor', id: 'stash_close', zoneId: 'bench', role: 'table_close', label: 'Крупный на тайник', position: [3.15, 1.52, 3.95], lookAt: [1.25, 1.02, 3.65], fov: 42, targets: ['desk'] },
    { cmd: 'add_anchor', id: 'corner_west', zoneId: 'bench', role: 'corner', label: 'Из левого угла', position: [1.05, 1.85, 4.15], lookAt: [3.9, 1.1, 2.1], fov: 54, targets: ['desk', 'door'] },
    { cmd: 'add_anchor', id: 'from_door', zoneId: 'entry', role: 'door', label: 'От двери мастерской', position: [5.85, 1.72, 3.0], lookAt: [2.7, 1.1, 2.15], fov: 52, targets: ['desk', 'crate_stash', 'chair'] },
  ],
};

export const STATION_BALCONY_PASSPORT_SPEC: RoomBuildSpec = {
  roomId: 'station_balcony',
  name: 'Балкон с окном',
  width: 7,
  depth: 4,
  height: 3,
  spawnPoint: { x: 3.4, y: 0, z: 2.4, rotationY: Math.PI },
  timeOfDay: 'dawn',
  hasOpenSky: true,
  commands: [
    { cmd: 'set_lighting', timeOfDay: 'dawn', hasOpenSky: true },
    { cmd: 'add_object', id: 'door', kind: 'door', label: 'Дверь внутрь', x: 6.55, y: 0, z: 2.5, rotationDeg: -90 },
    { cmd: 'add_object', id: 'lamp', kind: 'lamp', label: 'Фонарь балкона', x: 1.2, y: 1.1, z: 0.55, lightLevel: 12, lightColor: 'warm' },
    { cmd: 'add_object', id: 'chair_sit', kind: 'chair_sit', label: 'Стул на балконе', x: 2.1, y: 0, z: 2.1, rotationDeg: 180 },

    { cmd: 'add_zone', id: 'terrace', name: 'Балкон', minX: 0.5, maxX: 5.2, minZ: 0.5, maxZ: 3.5 },
    { cmd: 'add_zone', id: 'entry', name: 'Выход на балкон', minX: 5.2, maxX: 6.5, minZ: 0.5, maxZ: 3.5 },

    { cmd: 'add_anchor', id: 'wide_balcony', zoneId: 'terrace', role: 'wide', label: 'Общий вид балкона', position: [5.9, 1.9, 3.25], lookAt: [2.8, 1.1, 1.4], fov: 56, targets: ['chair_sit', 'lamp'] },
    { cmd: 'add_anchor', id: 'medium_rail', zoneId: 'terrace', role: 'medium', label: 'Средний у перил', position: [4.5, 1.65, 3.15], lookAt: [2.9, 1.2, 1.4], fov: 48, targets: ['chair_sit', 'lamp'] },
    { cmd: 'add_anchor', id: 'corner_west', zoneId: 'terrace', role: 'corner', label: 'С западного края', position: [1.05, 1.72, 3.15], lookAt: [4.0, 1.15, 2.0], fov: 54, targets: ['door'] },
    { cmd: 'add_anchor', id: 'from_door', zoneId: 'entry', role: 'door', label: 'От двери', position: [5.85, 1.68, 2.5], lookAt: [2.5, 1.15, 1.8], fov: 52, targets: ['chair_sit', 'lamp'] },
  ],
};

export const BUILT_IN_PASSPORTS: Record<string, ScenePassport> = {
  director_test_room: DIRECTOR_TEST_ROOM_PASSPORT,
  station_dining: buildRoomFromCommands(STATION_DINING_PASSPORT_SPEC).passport,
  station_corridor: buildRoomFromCommands(STATION_CORRIDOR_PASSPORT_SPEC).passport,
  station_workshop: buildRoomFromCommands(STATION_WORKSHOP_PASSPORT_SPEC).passport,
  station_balcony: buildRoomFromCommands(STATION_BALCONY_PASSPORT_SPEC).passport,
};
