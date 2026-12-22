import type { ScenarioData } from './types';

export type TestSceneGroup = 'Движение' | 'Предметы' | 'Жесты' | 'Свет' | 'Камера';

export interface TestScenePreset {
  id: string;
  group: TestSceneGroup;
  title: string;
  mapId: string;
  scenario: ScenarioData;
}

export const TEST_SCENES: TestScenePreset[] = [
  // --- ДВИЖЕНИЕ ---
  {
    id: 'T1',
    group: 'Движение',
    title: 'T1 · Ходьба вперёд, назад, боком, бег',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T1 · Ходьба и бег',
      scenes: [
        {
          id: 't1',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'walk_to', args: { x: 4.9, z: 4.6, mode: 'walk' }, duration: 2.0, subtitle: 'Вперёд (обычная ходьба)' },
            { actor: 'mark', action: 'walk_to', args: { x: 4.9, z: 2.8, mode: 'backward' }, duration: 2.0, subtitle: 'Назад' },
            { actor: 'mark', action: 'walk_to', args: { x: 2.0, z: 3.0, mode: 'strafe_left' }, duration: 2.2, subtitle: 'Боком влево' },
            { actor: 'mark', action: 'walk_to', args: { x: 4.8, z: 3.0, mode: 'strafe_right' }, duration: 2.2, subtitle: 'Боком вправо' },
            { actor: 'mark', action: 'walk_to', args: { x: 1.4, z: 4.8, mode: 'run' }, duration: 1.8, subtitle: 'Бег с обходом мебели (A*)' },
          ],
        },
      ],
    },
  },
  {
    id: 'T2',
    group: 'Движение',
    title: 'T2 · Повороты 45–360° и дуга на ходу',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T2 · Повороты и дуга',
      scenes: [
        {
          id: 't2',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'turn', args: { angle: 45 }, duration: 0.7, subtitle: 'Поворот +45°' },
            { actor: 'mark', action: 'turn', args: { angle: -45 }, duration: 0.7, subtitle: 'Поворот -45°' },
            { actor: 'mark', action: 'turn', args: { angle: 90 }, duration: 0.8, subtitle: 'Поворот +90°' },
            { actor: 'mark', action: 'turn', args: { angle: -90 }, duration: 0.8, subtitle: 'Поворот -90°' },
            { actor: 'mark', action: 'turn', args: { angle: 135 }, duration: 0.9, subtitle: 'Поворот +135°' },
            { actor: 'mark', action: 'turn', args: { angle: 180 }, duration: 0.9, subtitle: 'Поворот 180°' },
            { actor: 'mark', action: 'turn', args: { angle: 270 }, duration: 1.1, subtitle: 'Поворот 270°' },
            { actor: 'mark', action: 'turn', args: { angle: 360 }, duration: 1.2, subtitle: 'Поворот 360°' },
            { actor: 'mark', action: 'walk_to', args: { x: 2.0, z: 4.5, mode: 'arc' }, duration: 2.8, subtitle: 'Дуга на ходу' },
          ],
        },
      ],
    },
  },
  {
    id: 'T3',
    group: 'Движение',
    title: 'T3 · Прыжки (на месте, стороны, ступенька)',
    mapId: 'step_room',
    scenario: {
      chapter: 1,
      title: 'T3 · Прыжки и ступенька',
      scenes: [
        {
          id: 't3',
          map: 'step_room',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'jump', args: { mode: 'place' }, duration: 0.8, subtitle: 'Прыжок на месте' },
            { actor: 'mark', action: 'jump', args: { mode: 'left', distance: 0.8 }, duration: 0.85, subtitle: 'Влево' },
            { actor: 'mark', action: 'jump', args: { mode: 'right', distance: 0.8 }, duration: 0.85, subtitle: 'Вправо' },
            { actor: 'mark', action: 'jump', args: { mode: 'backward', distance: 0.6 }, duration: 0.85, subtitle: 'Назад' },
            { actor: 'mark', action: 'jump', args: { mode: 'step_up', distance: 1.4 }, duration: 0.95, subtitle: 'Прыжок на ступеньку (+0.5)' },
            { actor: 'mark', action: 'jump', args: { mode: 'forward', distance: 0.6 }, duration: 0.8, subtitle: 'Вперёд по ступеньке' },
            { actor: 'mark', action: 'turn', args: { angle: 180 }, duration: 0.7 },
            { actor: 'mark', action: 'jump', args: { mode: 'step_down', distance: 1.2 }, duration: 0.95, subtitle: 'Прыжок вниз со ступеньки' },
          ],
        },
      ],
    },
  },

  // --- ПРЕДМЕТЫ ---
  {
    id: 'T4',
    group: 'Предметы',
    title: 'T4 · Все 9 предметов (правильный хват)',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T4 · Набор из 9 предметов',
      scenes: [
        {
          id: 't4',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'pick_up', args: { item: 'sword', hand: 'right' }, duration: 0.9, subtitle: 'Меч (right)' },
            { actor: 'mark', action: 'put_down', args: { item: 'sword', x: 4.1, y: 0, z: 1.6 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'mug', hand: 'left' }, duration: 0.9, subtitle: 'Кружка (left)' },
            { actor: 'mark', action: 'put_down', args: { item: 'mug' }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'bread', hand: 'right' }, duration: 0.9, subtitle: 'Хлеб (right)' },
            { actor: 'mark', action: 'put_down', args: { item: 'bread', x: 4.5, y: 0, z: 1.6 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'wrench', hand: 'left' }, duration: 0.9, subtitle: 'Гаечный ключ (left)' },
            { actor: 'mark', action: 'put_down', args: { item: 'wrench', x: 4.9, y: 0, z: 1.6 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'tablet', hand: 'left' }, duration: 0.9, subtitle: 'Планшет (left)' },
            { actor: 'mark', action: 'put_down', args: { item: 'tablet', x: 4.1, y: 0, z: 2.2 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'blaster', hand: 'right' }, duration: 0.9, subtitle: 'Бластер (right)' },
            { actor: 'mark', action: 'put_down', args: { item: 'blaster', x: 4.5, y: 0, z: 2.2 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'greatsword', hand: 'both' }, duration: 0.9, subtitle: 'Двуручный меч (both)' },
            { actor: 'mark', action: 'put_down', args: { item: 'greatsword', x: 4.9, y: 0, z: 2.2 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'crate', hand: 'both' }, duration: 0.9, subtitle: 'Ящик (both)' },
            { actor: 'mark', action: 'put_down', args: { item: 'crate', x: 4.1, y: 0, z: 4.5 }, duration: 0.35 },
            { actor: 'mark', action: 'pick_up', args: { item: 'staff', hand: 'left' }, duration: 0.9, subtitle: 'Посох (left)' },
          ],
        },
      ],
    },
  },
  {
    id: 'T5',
    group: 'Предметы',
    title: 'T5 · Двуручные предметы (both)',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T5 · Двуручный хват',
      scenes: [
        {
          id: 't5',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'pick_up', args: { item: 'greatsword', hand: 'both' }, duration: 1.4, subtitle: 'Двуручный меч (both)' },
            { actor: 'mark', action: 'use', args: { item: 'greatsword', mode: 'swing', hand: 'both' }, duration: 1.4, subtitle: 'Замах двуручным мечом' },
            { actor: 'mark', action: 'put_down', args: { item: 'greatsword', x: 4.3, y: 0, z: 2.1 }, duration: 0.4, subtitle: 'Кладу двуручный меч' },
            { actor: 'mark', action: 'pick_up', args: { item: 'crate', hand: 'both' }, duration: 1.5, subtitle: 'Ящик двумя руками' },
            { actor: 'mark', action: 'put_down', args: { item: 'crate', x: 4.3, y: 0, z: 4.3 }, duration: 0.4, subtitle: 'Ставлю ящик' },
            { actor: 'mark', action: 'pick_up', args: { item: 'staff', hand: 'both' }, duration: 1.5, subtitle: 'Посох двумя руками' },
          ],
        },
      ],
    },
  },
  {
    id: 'T6',
    group: 'Предметы',
    title: 'T6 · transfer, stow, put_down, pick_up',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T6 · Перекладывание и хранение',
      scenes: [
        {
          id: 't6',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'pick_up', args: { item: 'sword', hand: 'right' }, duration: 1.2, subtitle: 'Взял меч в правую руку' },
            { actor: 'mark', action: 'transfer', args: { item: 'sword', to: 'left' }, duration: 1.1, subtitle: 'transfer → левая рука' },
            { actor: 'mark', action: 'stow', args: { item: 'sword', slot: 'back' }, duration: 1.2, subtitle: 'stow → за спину' },
            { actor: 'mark', action: 'pick_up', args: { item: 'mug', hand: 'right' }, duration: 1.2, subtitle: 'Взял кружку со стола' },
            { actor: 'mark', action: 'put_down', args: { item: 'mug', surface: 'floor' }, duration: 1.1, subtitle: 'put_down → на пол' },
            { actor: 'mark', action: 'pick_up', args: { item: 'mug', hand: 'left' }, duration: 1.1, subtitle: 'Поднял с пола в левую руку' },
            { actor: 'mark', action: 'put_down', args: { item: 'mug' }, duration: 1.0, subtitle: 'put_down → обратно на стол' },
          ],
        },
      ],
    },
  },
  {
    id: 'T7',
    group: 'Предметы',
    title: 'T7 · use: пить, есть, замах, прицел',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T7 · Использование предметов',
      scenes: [
        {
          id: 't7',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'close_up' },
            { actor: 'mark', action: 'pick_up', args: { item: 'mug', hand: 'right' }, duration: 0.9, subtitle: 'Пьёт из кружки' },
            { actor: 'mark', action: 'use', args: { item: 'mug', mode: 'drink', hand: 'right' }, duration: 2.0 },
            { actor: 'mark', action: 'put_down', args: { item: 'mug' }, duration: 0.4 },
            { actor: 'mark', action: 'pick_up', args: { item: 'bread', hand: 'right' }, duration: 0.8, subtitle: 'Ест хлеб (уменьшается с каждым укусом)' },
            { actor: 'mark', action: 'use', args: { item: 'bread', mode: 'eat', hand: 'right' }, duration: 2.6 },
            { actor: 'mark', action: 'put_down', args: { item: 'bread', x: 4.4, y: 0, z: 1.8 }, duration: 0.4 },
            { actor: 'mark', action: 'pick_up', args: { item: 'sword', hand: 'right' }, duration: 0.7, subtitle: 'Замах мечом' },
            { actor: 'mark', action: 'use', args: { item: 'sword', mode: 'swing', hand: 'right' }, duration: 1.6 },
            { actor: 'mark', action: 'put_down', args: { item: 'sword', x: 4.8, y: 0, z: 1.8 }, duration: 0.4 },
            { actor: 'mark', action: 'pick_up', args: { item: 'blaster', hand: 'right' }, duration: 0.7, subtitle: 'Прицеливание из бластера' },
            { actor: 'mark', action: 'use', args: { item: 'blaster', mode: 'aim', hand: 'right' }, duration: 1.8 },
          ],
        },
      ],
    },
  },
  {
    id: 'T8',
    group: 'Предметы',
    title: 'T8 · Движение, поворот, sit/stand с предметом',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T8 · Движение с предметом',
      scenes: [
        {
          id: 't8',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'pick_up', args: { item: 'tablet', hand: 'left' }, duration: 1.0, subtitle: 'Держит планшет в левой руке' },
            { actor: 'mark', action: 'walk_to', args: { x: 3.0, z: 3.2 }, duration: 2.6, subtitle: 'Идёт к стулу с планшетом' },
            { actor: 'mark', action: 'turn', args: { angle: 90 }, duration: 0.8 },
            { actor: 'mark', action: 'sit', args: { seat: 'chair' }, duration: 1.4, subtitle: 'Садится (мгновенно в точку сидения)' },
            { actor: 'mark', action: 'use', args: { item: 'tablet', mode: 'inspect', hand: 'left' }, duration: 1.8, subtitle: 'Изучает планшет сидя' },
            { actor: 'mark', action: 'stand', args: { seat: 'chair' }, duration: 1.2, subtitle: 'Встаёт в точку выхода перед стулом' },
          ],
        },
      ],
    },
  },

  // --- ЖЕСТЫ ---
  {
    id: 'T9',
    group: 'Жесты',
    title: 'T9 · Все жесты и выражения лица',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'T9 · Жесты и эмоции',
      scenes: [
        {
          id: 't9',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'close_up' },
            { actor: 'mark', action: 'expression', args: { type: 'smile' }, duration: 0.2, parallel: true },
            { actor: 'mark', action: 'gesture', args: { type: 'nod' }, duration: 1.6, subtitle: 'Кивок + smile' },
            { actor: 'mark', action: 'expression', args: { type: 'angry' }, duration: 0.2, parallel: true },
            { actor: 'mark', action: 'gesture', args: { type: 'shake_head' }, duration: 1.6, subtitle: 'Отрицание + angry' },
            { actor: 'mark', action: 'expression', args: { type: 'surprised' }, duration: 0.2, parallel: true },
            { actor: 'mark', action: 'gesture', args: { type: 'point' }, duration: 1.6, subtitle: 'Указание рукой + surprised' },
            { actor: 'mark', action: 'expression', args: { type: 'neutral' }, duration: 0.2, parallel: true },
            { actor: 'mark', action: 'gesture', args: { type: 'wave' }, duration: 1.6, subtitle: 'Взмах + neutral' },
            { actor: 'mark', action: 'expression', args: { type: 'sad' }, duration: 0.2, parallel: true },
            { actor: 'mark', action: 'gesture', args: { type: 'shrug' }, duration: 1.6, subtitle: 'Пожатие плечами + sad' },
            { actor: 'mark', action: 'talk', subtitle: 'Проверка речи: рот открывается и закрывается.', duration: 2.6 },
          ],
        },
      ],
    },
  },

  // --- СВЕТ ---
  {
    id: 'L1',
    group: 'Свет',
    title: 'L1 · День, закат, ночь в одной комнате',
    mapId: 'room_01',
    scenario: {
      chapter: 1,
      title: 'L1 · Время суток',
      scenes: [
        {
          id: 'l1_day',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            { t: 0, camera: 'wide' },
            { subtitle: 'День: максимальный небесный свет из окна.', narrator: true, duration: 2.6 },
          ],
        },
        {
          id: 'l1_sunset',
          map: 'room_01',
          time_of_day: 'sunset',
          steps: [
            { t: 0, camera: 'wide' },
            { subtitle: 'Закат: тёплый оранжевый небесный свет.', narrator: true, duration: 2.6 },
          ],
        },
        {
          id: 'l1_night',
          map: 'room_01',
          time_of_day: 'night',
          steps: [
            { t: 0, camera: 'wide' },
            { subtitle: 'Ночь: тусклый синий свет окна и тёплый фонарь.', narrator: true, duration: 2.8 },
          ],
        },
      ],
    },
  },
  {
    id: 'L2',
    group: 'Свет',
    title: 'L2 · Тёмный коридор с факелами',
    mapId: 'dark_corridor',
    scenario: {
      chapter: 1,
      title: 'L2 · Коридор с факелами',
      scenes: [
        {
          id: 'l2',
          map: 'dark_corridor',
          time_of_day: 'night',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'walk_to', args: { x: 7.4, z: 1.5 }, duration: 4.5, subtitle: 'Проход по тёмному коридору с факелами (блочный свет 0–15).' },
            { actor: 'mark', action: 'look_at', args: { target: 'door' }, duration: 1.6 },
          ],
        },
      ],
    },
  },
  {
    id: 'L3',
    group: 'Свет',
    title: 'L3 · Красный аварийный свет (мигающий)',
    mapId: 'emergency_room',
    scenario: {
      chapter: 1,
      title: 'L3 · Аварийное освещение',
      scenes: [
        {
          id: 'l3',
          map: 'emergency_room',
          time_of_day: 'night',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'expression', args: { type: 'surprised' }, duration: 0.2, parallel: true },
            { actor: 'mark', action: 'look_at', args: { target: 'door' }, duration: 2.5, subtitle: 'Мигающий красный аварийный свет (заливка + AO).' },
            { actor: 'mark', action: 'gesture', args: { type: 'shake_head' }, duration: 2.5, subtitle: 'Проверяем пересчёт яркости вершин.' },
          ],
        },
      ],
    },
  },
  {
    id: 'L4',
    group: 'Свет',
    title: 'L4 · Свет из окна + лампа + холодный свет',
    mapId: 'window_lamp_room',
    scenario: {
      chapter: 1,
      title: 'L4 · Смешанное освещение',
      scenes: [
        {
          id: 'l4',
          map: 'window_lamp_room',
          time_of_day: 'sunset',
          steps: [
            { t: 0, camera: 'wide' },
            { actor: 'mark', action: 'walk_to', args: { x: 4.8, z: 3.4 }, duration: 2.5, subtitle: 'Смешение закатного окна, тёплой и холодной ламп.' },
            { actor: 'mark', action: 'look_at', args: { target: 'window' }, duration: 2.5 },
          ],
        },
      ],
    },
  },
  {
    id: 'CAM1',
    group: 'Камера',
    title: 'CAM1 · Оценка камеры (2 актёра + авто)',
    mapId: 'bakery_room',
    scenario: {
      chapter: 1,
      title: 'CAM1 · Тест системы оценки камеры',
      scenes: [
        {
          id: 'cam1',
          map: 'bakery_room',
          time_of_day: 'day',
          steps: [
            { t: 0, actor: 'mark', action: 'stand_at', args: { x: 2.2, z: 3.1, facing: 'east' }, duration: 0.2, parallel: true },
            { t: 0, actor: 'oldman', action: 'stand_at', args: { x: 4.1, z: 3.1, facing: 'west' }, duration: 0.2, parallel: true },
            { t: 0, camera: { mode: 'two_shot', actor: 'mark', actor2: 'oldman', focus: ['mark', 'oldman'], mood: 'calm', shot: 'wide' }, duration: 3.0, subtitle: 'Calm / wide: оба актёра видны ≥ 80%, симметрия.' },
            { t: 3.0, camera: { mode: 'auto', focus: ['mark', 'oldman'], mood: 'tension', shot: 'medium' }, duration: 3.0, subtitle: 'Tension / auto: подбор ракурса и лёгкая асимметрия.' },
            { t: 6.0, camera: { mode: 'close_up', actor: 'mark', focus: ['mark'], mood: 'emotion', shot: 'close_up' }, duration: 3.0, subtitle: 'Emotion / close_up: лицо, трети, запас над головой.' },
            { t: 9.0, camera: { mode: 'auto', focus: ['oldman', 'mark'], mood: 'reveal', shot: 'medium' }, duration: 3.0, subtitle: 'Reveal / auto: чистые лучи и читаемое лицо.' },
            { t: 12.0, camera: { mode: 'auto', focus: ['mark', 'oldman'], mood: 'action', shot: 'medium' }, duration: 3.0, subtitle: 'Action / auto: боковой ракурс и глубина.' },
            { t: 15.0, camera: { mode: 'static', x: 0.12, y: 1.5, z: 0.15, look_at: [3.2, 1.2, 3.1], fov: 50, focus: ['mark', 'oldman'], mood: 'calm', shot: 'wide' }, duration: 2.5, subtitle: 'Намеренно плохой кадр у стены (safety < 1).' },
          ],
        },
      ],
    },
  },
];

export const TEST_SCENE_GROUPS: TestSceneGroup[] = ['Движение', 'Предметы', 'Жесты', 'Свет', 'Камера'];
