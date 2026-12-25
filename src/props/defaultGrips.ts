import type { GripProfile, GripsDatabase } from './gripTypes';

const RIGHT_SIDE_ARM = {
  shoulderX: -0.35,
  shoulderY: 0,
  shoulderZ: -0.06,
  elbowX: -0.95,
};

const LEFT_SIDE_ARM = {
  shoulderX: -0.35,
  shoulderY: 0,
  shoulderZ: 0.06,
  elbowX: -0.95,
};

const IDLE_LEFT_ARM = {
  shoulderX: -0.06,
  shoulderY: 0,
  shoulderZ: 0.06,
  elbowX: -0.1,
};

const IDLE_RIGHT_ARM = {
  shoulderX: -0.06,
  shoulderY: 0,
  shoulderZ: -0.06,
  elbowX: -0.1,
};

function makeRightProfile(
  name: GripProfile['mode'],
  description: string,
  diff: string,
  offset: [number, number, number],
  rotation: [number, number, number],
  itemAnchor: [number, number, number],
  arm = RIGHT_SIDE_ARM
): GripProfile {
  return {
    name,
    mode: name,
    hand: 'right',
    description,
    diff,
    offset,
    rotation,
    armPose: { right: { ...arm }, left: { ...IDLE_LEFT_ARM } },
    itemAnchor,
  };
}

function makeLeftProfile(
  name: GripProfile['mode'],
  description: string,
  diff: string,
  offset: [number, number, number],
  rotation: [number, number, number],
  itemAnchor: [number, number, number],
  arm = LEFT_SIDE_ARM
): GripProfile {
  return {
    name,
    mode: name,
    hand: 'left',
    description,
    diff,
    offset,
    rotation,
    armPose: { right: { ...IDLE_RIGHT_ARM }, left: { ...arm } },
    itemAnchor,
  };
}

/**
 * Clean, deduplicated starter grips.json database with semantic profile names.
 * Left-hand versions of right-hand profiles are generated automatically via mirrorGripProfileToLeft().
 */
export const DEFAULT_GRIPS_DATABASE: GripsDatabase = {
  sword: [
    makeRightProfile(
      'idle_down',
      'Обычное ношение вдоль тела',
      'Рука слегка согнута сбоку, клинок смотрит вверх-вперёд',
      [0, -0.02, -0.02],
      [1.24, 0, 0],
      [0, 0, 0],
      { shoulderX: -0.22, shoulderY: 0, shoulderZ: -0.08, elbowX: -0.65 }
    ),
    makeRightProfile(
      'carry_shoulder',
      'Несёт меч на правом плече',
      'Локоть поднят вперёд, лезвие лежит над правым плечом',
      [-0.1, 0.02, 0.04],
      [0.42, 0.0, 0.24],
      [0, 0, 0],
      { shoulderX: -0.78, shoulderY: 0, shoulderZ: -0.32, elbowX: -0.92 }
    ),
    makeRightProfile(
      'raised_strike',
      'Замах над головой перед ударом',
      'Плечо максимально поднято вверх, клинок нацелен на удар',
      [0, -0.02, -0.04],
      [1.35, 0, 0],
      [0, 0, 0],
      { shoulderX: -2.05, shoulderY: 0, shoulderZ: -0.08, elbowX: -0.45 }
    ),
    makeRightProfile(
      'point_forward',
      'Острие направлено прямо вперёд',
      'Рука вытянута вперёд, клинок почти горизонтален',
      [0, -0.02, -0.02],
      [1.68, 0, 0],
      [0, 0, 0],
      { shoulderX: -1.35, shoulderY: 0, shoulderZ: -0.05, elbowX: -0.22 }
    ),
    makeRightProfile(
      'sheathed_back',
      'Хранение меча за спиной по диагонали',
      'Позиция за спиной, клинок направлен вниз-наискосок',
      [0.06, 0.16, -0.44],
      [0.12, 0, -0.45],
      [0, 0, 0],
      { shoulderX: -0.08, shoulderY: 0, shoulderZ: -0.08, elbowX: -0.18 }
    ),
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Удержание меча двумя руками перед грудью',
      diff: 'Обе кисти сведены на рукояти, клинок поднят вперёд-вверх',
      offset: [0.06, -0.08, -0.04],
      rotation: [1.52, 0.08, 0.14],
      handSpacing: 0.24,
      armPose: {
        right: { shoulderX: -0.68, shoulderY: 0.12, shoulderZ: 0.22, elbowX: -0.78 },
        left: { shoulderX: -0.58, shoulderY: -0.16, shoulderZ: -0.42, elbowX: -0.82 },
      },
      itemAnchor: [0, 0.06, 0],
    },
    {
      name: 'two_hand_ready',
      mode: 'two_hand_ready',
      hand: 'both',
      description: 'Боевая стойка двумя руками с наклоном вперёд',
      diff: 'Более широкий и агрессивный угол вперёд, готово к взмаху',
      offset: [0.08, -0.1, -0.06],
      rotation: [1.74, 0.1, 0.18],
      handSpacing: 0.26,
      armPose: {
        right: { shoulderX: -0.88, shoulderY: 0.14, shoulderZ: 0.24, elbowX: -0.66 },
        left: { shoulderX: -0.74, shoulderY: -0.16, shoulderZ: -0.44, elbowX: -0.74 },
      },
      itemAnchor: [0, 0.06, 0],
    },
  ],

  greatsword: [
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Тяжёлый двуручник перед собой',
      diff: 'Устойчивый вертикальный угол, корпус не перекрывает лезвие',
      offset: [0.1, -0.12, -0.06],
      rotation: [1.72, 0.06, 0.16],
      handSpacing: 0.3,
      armPose: {
        right: { shoulderX: -0.76, shoulderY: 0.14, shoulderZ: 0.22, elbowX: -0.72 },
        left: { shoulderX: -0.58, shoulderY: -0.18, shoulderZ: -0.42, elbowX: -0.84 },
      },
      itemAnchor: [0, 0.02, 0],
    },
    {
      name: 'two_hand_ready',
      mode: 'two_hand_ready',
      hand: 'both',
      description: 'Замах двуручным мечом для широкого удара',
      diff: 'Руки подняты выше и чуть вперёд относительно two_hand_front',
      offset: [0.1, -0.14, -0.06],
      rotation: [1.85, 0.08, 0.18],
      handSpacing: 0.3,
      armPose: {
        right: { shoulderX: -1.12, shoulderY: 0.14, shoulderZ: 0.24, elbowX: -0.58 },
        left: { shoulderX: -0.92, shoulderY: -0.18, shoulderZ: -0.42, elbowX: -0.68 },
      },
      itemAnchor: [0, 0.02, 0],
    },
    {
      name: 'sheathed_back',
      mode: 'sheathed_back',
      hand: 'both',
      description: 'Большой меч закреплён за спиной',
      diff: 'Для хранения в покое вместо боевой стойки',
      offset: [0.1, 0.18, -0.46],
      rotation: [0.1, 0, -0.42],
      handSpacing: 0.26,
      armPose: {
        right: { shoulderX: -0.06, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.12 },
        left: { shoulderX: -0.06, shoulderY: 0, shoulderZ: 0.06, elbowX: -0.12 },
      },
      itemAnchor: [0, 0.0, 0],
    },
  ],

  mug: [
    makeRightProfile(
      'idle_down',
      'Держит кружку ровно на уровне пояса',
      'Кружка вертикальна, чтобы не пролить содержимое',
      [0, -0.06, 0.02],
      [1.3, 0, 0],
      [0, 0.08, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Протягивает кружку вперёд',
      'Рука вытянута вперёд — удобно для передачи или осмотра',
      [0, -0.06, 0.02],
      [1.22, 0, 0],
      [0, 0.08, 0],
      { shoulderX: -1.05, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.18 }
    ),
    makeRightProfile(
      'raised_strike',
      'Кружка поднята вверх (тост)',
      'Рука приподнята до уровня лица для показа или тоста',
      [0, -0.06, 0.02],
      [1.38, 0, 0.06],
      [0, 0.08, 0],
      { shoulderX: -1.35, shoulderY: -0.06, shoulderZ: -0.08, elbowX: -0.58 }
    ),
  ],

  bread: [
    makeRightProfile(
      'idle_down',
      'Держит буханку хлеба в правой руке',
      'Классическое спокойное удержание перед собой',
      [0, -0.04, 0.02],
      [1.3, 0.1, 0],
      [0, 0.07, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Протягивает хлеб вперёд',
      'Рука вытянута вперёд для передачи или осмотра',
      [0, -0.04, 0.02],
      [1.28, 0.06, 0],
      [0, 0.07, 0],
      { shoulderX: -1.08, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.18 }
    ),
    makeRightProfile(
      'raised_strike',
      'Поднимает хлеб вверх',
      'Приподнятая поза для демонстрации или укуса',
      [0, -0.04, 0.02],
      [1.38, 0.08, 0.04],
      [0, 0.07, 0],
      { shoulderX: -1.42, shoulderY: -0.04, shoulderZ: -0.08, elbowX: -0.52 }
    ),
  ],

  wrench: [
    makeRightProfile(
      'idle_down',
      'Ключ опущен сбоку в рабочей руке',
      'Спокойная поза между ударами или ремонтом',
      [0, -0.02, -0.02],
      [1.2, 0, 0],
      [0, 0.04, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Протягивает ключ вперёд для работы',
      'Рука вытянута вперёд — удобно для починки на уровне груди',
      [0, -0.03, -0.02],
      [1.52, 0, 0],
      [0, 0.04, 0],
      { shoulderX: -1.25, shoulderY: 0, shoulderZ: -0.05, elbowX: -0.24 }
    ),
    makeRightProfile(
      'raised_strike',
      'Замах ключом сверху',
      'Плечо поднято выше для резкого удара/закручивания',
      [0, -0.04, -0.04],
      [1.32, 0, 0],
      [0, 0.06, 0],
      { shoulderX: -1.75, shoulderY: 0, shoulderZ: -0.08, elbowX: -0.42 }
    ),
  ],

  shovel: [
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Лопата двумя руками перед корпусом',
      diff: 'Две точки опоры на черенке, удобна для работы',
      offset: [0.06, -0.12, -0.04],
      rotation: [1.58, 0, 0.16],
      handSpacing: 0.4,
      armPose: {
        right: { shoulderX: -0.68, shoulderY: 0.1, shoulderZ: 0.22, elbowX: -0.78 },
        left: { shoulderX: -0.48, shoulderY: -0.14, shoulderZ: -0.36, elbowX: -0.92 },
      },
      itemAnchor: [0, 0.1, 0],
    },
    makeRightProfile(
      'idle_down',
      'Лопата в одной руке вдоль тела',
      'Свободная левая рука, вертикальный черенок',
      [0, -0.04, -0.06],
      [1.15, 0, 0],
      [0, 0.12, 0]
    ),
    makeRightProfile(
      'carry_shoulder',
      'Лопата закинута на плечо',
      'Лезвие над правым плечом позади головы, удобно при ходьбе',
      [-0.1, 0.02, 0.04],
      [0.42, 0.0, 0.24],
      [0, 0.04, 0],
      { shoulderX: -0.78, shoulderY: 0, shoulderZ: -0.32, elbowX: -0.92 }
    ),
  ],

  tablet: [
    makeLeftProfile(
      'idle_down',
      'Планшет в левой руке сбоку',
      'Свободная правая рука, экран чуть развёрнут вверх',
      [0, -0.04, 0.02],
      [1.15, 0.18, 0],
      [0, 0.08, 0]
    ),
    makeLeftProfile(
      'point_forward',
      'Планшет поднят экраном к себе/вперёд',
      'Более высокий угол локтя для чтения и показа',
      [0.02, -0.04, 0.02],
      [1.35, 0.1, 0],
      [0, 0.08, 0],
      { shoulderX: -0.92, shoulderY: -0.12, shoulderZ: 0.08, elbowX: -0.58 }
    ),
    makeLeftProfile(
      'carry_shoulder',
      'Планшет поднят выше для обзора',
      'Вытянутый вверх угол экрана для демонстрации сцене',
      [0.04, -0.04, 0.02],
      [1.46, 0.08, -0.08],
      [0, 0.08, 0],
      { shoulderX: -1.25, shoulderY: -0.1, shoulderZ: 0.14, elbowX: -0.45 }
    ),
  ],

  blaster: [
    makeRightProfile(
      'idle_down',
      'Бластер опущен наготове',
      'Рука полусогнута сбоку, ствол направлен вперёд',
      [0, 0.0, 0.02],
      [1.3, 0, 0],
      [0, 0.0, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Прицеливание бластером вперёд',
      'Рука выпрямлена по линии прицела на уровне груди',
      [0, 0.0, 0.02],
      [1.56, 0, 0],
      [0, 0.0, 0],
      { shoulderX: -1.42, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.14 }
    ),
    makeRightProfile(
      'raised_strike',
      'Бластер поднят вверх (сигнал)',
      'Высокая поза с направленным вверх стволом',
      [0, 0.0, 0.02],
      [1.38, 0, 0],
      [0, 0.0, 0],
      { shoulderX: -1.85, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.32 }
    ),
  ],

  crate: [
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Переноска ящика двумя руками перед собой',
      diff: 'Симметричный обхват боковых стенок, локти согнуты',
      offset: [0.24, -0.12, -0.2],
      rotation: [1.5, 0, 0],
      handSpacing: 0.46,
      armPose: {
        right: { shoulderX: -0.45, shoulderY: 0, shoulderZ: 0.16, elbowX: -1.05 },
        left: { shoulderX: -0.45, shoulderY: 0, shoulderZ: -0.16, elbowX: -1.05 },
      },
      itemAnchor: [-0.21, 0.21, 0],
    },
    {
      name: 'two_hand_ready',
      mode: 'two_hand_ready',
      hand: 'both',
      description: 'Ящик приподнят выше перед грудью',
      diff: 'Руки подняты для передачи или установки на полку',
      offset: [0.24, -0.12, -0.2],
      rotation: [1.5, 0, 0],
      handSpacing: 0.46,
      armPose: {
        right: { shoulderX: -0.82, shoulderY: 0, shoulderZ: 0.16, elbowX: -0.78 },
        left: { shoulderX: -0.82, shoulderY: 0, shoulderZ: -0.16, elbowX: -0.78 },
      },
      itemAnchor: [-0.21, 0.21, 0],
    },
    {
      name: 'sheathed_back',
      mode: 'sheathed_back',
      hand: 'both',
      description: 'Ящик закреплён за спиной',
      diff: 'Свободные руки при переноске груза на спине',
      offset: [0.24, 0.18, -0.48],
      rotation: [0.05, 0, 0],
      handSpacing: 0.46,
      armPose: {
        right: { shoulderX: -0.06, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.12 },
        left: { shoulderX: -0.06, shoulderY: 0, shoulderZ: 0.06, elbowX: -0.12 },
      },
      itemAnchor: [-0.21, 0.21, 0],
    },
  ],

  large_crate: [
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Переноска большого ящика двумя руками',
      diff: 'Шире интервал между руками под корпус 56 см',
      offset: [0.3, -0.16, -0.24],
      rotation: [1.5, 0, 0],
      handSpacing: 0.58,
      armPose: {
        right: { shoulderX: -0.45, shoulderY: 0, shoulderZ: 0.08, elbowX: -1.05 },
        left: { shoulderX: -0.45, shoulderY: 0, shoulderZ: -0.08, elbowX: -1.05 },
      },
      itemAnchor: [-0.28, 0.26, 0],
    },
    {
      name: 'two_hand_ready',
      mode: 'two_hand_ready',
      hand: 'both',
      description: 'Большой ящик приподнят выше перед грудью',
      diff: 'Более высокий хват для погрузки и передачи',
      offset: [0.3, -0.16, -0.24],
      rotation: [1.5, 0, 0],
      handSpacing: 0.58,
      armPose: {
        right: { shoulderX: -0.78, shoulderY: 0, shoulderZ: 0.08, elbowX: -0.78 },
        left: { shoulderX: -0.78, shoulderY: 0, shoulderZ: -0.08, elbowX: -0.78 },
      },
      itemAnchor: [-0.28, 0.26, 0],
    },
    {
      name: 'sheathed_back',
      mode: 'sheathed_back',
      hand: 'both',
      description: 'Большой ящик закреплён за спиной',
      diff: 'Позиция за спиной с освобождением рук',
      offset: [0.3, 0.18, -0.62],
      rotation: [0.05, 0, 0],
      handSpacing: 0.58,
      armPose: {
        right: { shoulderX: -0.06, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.12 },
        left: { shoulderX: -0.06, shoulderY: 0, shoulderZ: 0.06, elbowX: -0.12 },
      },
      itemAnchor: [-0.28, 0.26, 0],
    },
  ],

  barrel: [
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Переноска бочки двумя руками',
      diff: 'Промежуточная ширина хвата (50 см) и вертикальный верх',
      offset: [0.26, -0.14, -0.22],
      rotation: [1.5, 0, 0],
      handSpacing: 0.5,
      armPose: {
        right: { shoulderX: -0.45, shoulderY: 0, shoulderZ: 0.14, elbowX: -1.05 },
        left: { shoulderX: -0.45, shoulderY: 0, shoulderZ: -0.14, elbowX: -1.05 },
      },
      itemAnchor: [-0.23, 0.23, 0],
    },
    {
      name: 'two_hand_ready',
      mode: 'two_hand_ready',
      hand: 'both',
      description: 'Бочка приподнята выше перед грудью',
      diff: 'Руки подняты для постановки или передачи',
      offset: [0.26, -0.14, -0.22],
      rotation: [1.5, 0, 0],
      handSpacing: 0.5,
      armPose: {
        right: { shoulderX: -0.8, shoulderY: 0, shoulderZ: 0.14, elbowX: -0.78 },
        left: { shoulderX: -0.8, shoulderY: 0, shoulderZ: -0.14, elbowX: -0.78 },
      },
      itemAnchor: [-0.23, 0.23, 0],
    },
    {
      name: 'sheathed_back',
      mode: 'sheathed_back',
      hand: 'both',
      description: 'Бочка закреплена за спиной',
      diff: 'Транспортная позиция за спиной',
      offset: [0.26, 0.18, -0.5],
      rotation: [0.05, 0, 0],
      handSpacing: 0.5,
      armPose: {
        right: { shoulderX: -0.06, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.12 },
        left: { shoulderX: -0.06, shoulderY: 0, shoulderZ: 0.06, elbowX: -0.12 },
      },
      itemAnchor: [-0.23, 0.23, 0],
    },
  ],

  staff: [
    {
      name: 'two_hand_front',
      mode: 'two_hand_front',
      hand: 'both',
      description: 'Посох двумя руками по диагонали',
      diff: 'Обе руки держат древко с кристаллом вверх-вперёд',
      offset: [0.08, -0.14, -0.08],
      rotation: [1.74, 0, 0.12],
      handSpacing: 0.42,
      armPose: {
        right: { shoulderX: -0.74, shoulderY: 0.1, shoulderZ: 0.22, elbowX: -0.74 },
        left: { shoulderX: -0.48, shoulderY: -0.14, shoulderZ: -0.38, elbowX: -0.9 },
      },
      itemAnchor: [0, 0.14, 0],
    },
    makeRightProfile(
      'idle_down',
      'Опора на посох одной рукой сбоку',
      'Вертикальное древко справа, левая рука свободна',
      [0, -0.04, -0.08],
      [1.18, 0, 0],
      [0, 0.14, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Посох выставлен кристаллом вперёд',
      'Боевая или магическая подача вперёд',
      [0, -0.04, -0.06],
      [1.64, 0, 0],
      [0, 0.14, 0],
      { shoulderX: -1.25, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.25 }
    ),
  ],

  dye_red: [
    makeRightProfile(
      'idle_down',
      'Стопка красного красителя веером',
      'До 4 штук раскрываются веером в одной руке',
      [0, -0.02, 0.02],
      [1.3, 0, 0],
      [0, 0.05, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Показ красного красителя вперёд',
      'Рука вытянута вперёд для передачи или осмотра',
      [0, -0.02, 0.02],
      [1.32, 0, 0],
      [0, 0.05, 0],
      { shoulderX: -1.08, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.2 }
    ),
    makeRightProfile(
      'raised_strike',
      'Красный краситель поднят вверх',
      'Приподнятая поза для демонстрации предмета',
      [0, -0.02, 0.02],
      [1.4, 0, 0.04],
      [0, 0.05, 0],
      { shoulderX: -1.5, shoulderY: -0.04, shoulderZ: -0.08, elbowX: -0.42 }
    ),
  ],

  dye_blue: [
    makeLeftProfile(
      'idle_down',
      'Стопка синего красителя веером',
      'По умолчанию в левой руке, до 4 штук веером',
      [0, -0.02, 0.02],
      [1.3, 0, 0],
      [0, 0.05, 0]
    ),
    makeLeftProfile(
      'point_forward',
      'Показ синего красителя вперёд',
      'Левая рука вытянута вперёд для передачи',
      [0, -0.02, 0.02],
      [1.32, 0, 0],
      [0, 0.05, 0],
      { shoulderX: -1.08, shoulderY: 0, shoulderZ: 0.04, elbowX: -0.2 }
    ),
    makeLeftProfile(
      'raised_strike',
      'Синий краситель поднят вверх',
      'Приподнятая левая рука для демонстрации',
      [0, -0.02, 0.02],
      [1.4, 0, -0.04],
      [0, 0.05, 0],
      { shoulderX: -1.5, shoulderY: 0.04, shoulderZ: 0.08, elbowX: -0.42 }
    ),
  ],

  gold_ingot: [
    makeRightProfile(
      'idle_down',
      'Стопка золотых слитков в руке',
      'До 3 слитков уложены вертикальной стопкой',
      [0, -0.02, 0.02],
      [1.3, 0, 0],
      [0, 0.03, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Протягивает слитки вперёд',
      'Рука вытянута вперёд для обмена или передачи',
      [0, -0.02, 0.02],
      [1.3, 0, 0],
      [0, 0.03, 0],
      { shoulderX: -1.08, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.2 }
    ),
    makeRightProfile(
      'raised_strike',
      'Поднимает золотые слитки вверх',
      'Приподнятая поза для демонстрации находки',
      [0, -0.02, 0.02],
      [1.38, 0, 0.04],
      [0, 0.03, 0],
      { shoulderX: -1.5, shoulderY: -0.04, shoulderZ: -0.08, elbowX: -0.42 }
    ),
  ],

  coin: [
    makeRightProfile(
      'idle_down',
      'Веер золотых монет в руке',
      'До 5 монет расходятся дугой в ладони',
      [0, -0.02, 0.02],
      [1.3, 0, 0],
      [0, 0.04, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Протягивает монеты вперёд',
      'Рука вытянута вперёд для оплаты или передачи',
      [0, -0.02, 0.02],
      [1.32, 0, 0],
      [0, 0.04, 0],
      { shoulderX: -1.08, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.2 }
    ),
    makeRightProfile(
      'raised_strike',
      'Поднимает монеты вверх',
      'Приподнятая рука для показа награды',
      [0, -0.02, 0.02],
      [1.4, 0, 0.04],
      [0, 0.04, 0],
      { shoulderX: -1.5, shoulderY: -0.04, shoulderZ: -0.08, elbowX: -0.42 }
    ),
  ],

  potion: [
    makeRightProfile(
      'idle_down',
      'Колба зелья ровно в руке',
      'Поддерживает до 3 флаконов веером',
      [0, -0.04, 0.02],
      [1.3, 0, 0],
      [0, 0.08, 0]
    ),
    makeRightProfile(
      'point_forward',
      'Протягивает зелье вперёд',
      'Рука вытянута вперёд для передачи или осмотра',
      [0, -0.04, 0.02],
      [1.24, 0, 0],
      [0, 0.08, 0],
      { shoulderX: -1.06, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.18 }
    ),
    makeRightProfile(
      'raised_strike',
      'Зелье поднято вверх (тост/приём)',
      'Колба поднята к уровню лица',
      [0, -0.04, 0.02],
      [1.38, 0, 0.04],
      [0, 0.08, 0],
      { shoulderX: -1.38, shoulderY: -0.06, shoulderZ: -0.08, elbowX: -0.54 }
    ),
  ],
};
