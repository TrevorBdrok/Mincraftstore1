import type { ScenarioData, ScenarioStep } from './types';

function makeItemDemoBlock(
  itemId: string,
  label: string,
  hand: 'right' | 'left' | 'both',
  grip?: string
): ScenarioStep[] {
  return [
    {
      actor: 'mark',
      action: 'pick_up',
      args: grip ? { item: itemId, hand, grip } : { item: itemId, hand },
      duration: 0.65,
      subtitle: `${label} (${hand}${grip ? `, ${grip}` : ''})`,
    },
    { actor: 'mark', action: 'turn', args: { angle: 90 }, duration: 0.55 },
    { actor: 'mark', action: 'turn', args: { angle: -90 }, duration: 0.55 },
    { actor: 'mark', action: 'put_down', args: { item: itemId }, duration: 0.45 },
  ];
}

/**
 * Full "Витрина предметов" scenario exercising:
 * 1) Every item in its available hand mode(s) (right, left, both) + turn + return
 * 2) Separate stackable block (fanned dyes in right hand, then both hands)
 * 3) Separate error block trying to pick up crate with ONE hand (must emit warning)
 */
export const SHOWCASE_SCENARIO: ScenarioData = {
  chapter: 0,
  title: 'Витрина предметов',
  scenes: [
    {
      id: 'showcase',
      map: 'showcase_room',
      time_of_day: 'day',
      steps: [
        { t: 0, camera: 'wide' },
        ...makeItemDemoBlock('sword', 'Одноручный меч', 'right', 'idle_down'),
        ...makeItemDemoBlock('sword', 'Меч (левая)', 'left', 'idle_down'),
        ...makeItemDemoBlock('sword', 'Меч (обе)', 'both', 'two_hand_front'),
        ...makeItemDemoBlock('greatsword', 'Двуручный меч', 'both', 'two_hand_front'),
        ...makeItemDemoBlock('mug', 'Кружка', 'right', 'idle_down'),
        ...makeItemDemoBlock('bread', 'Хлеб', 'right', 'idle_down'),
        ...makeItemDemoBlock('wrench', 'Гаечный ключ', 'right', 'idle_down'),
        ...makeItemDemoBlock('shovel', 'Лопата (древко)', 'both', 'two_hand_front'),
        ...makeItemDemoBlock('tablet', 'Планшет', 'left', 'idle_down'),
        ...makeItemDemoBlock('blaster', 'Бластер', 'right', 'point_forward'),
        ...makeItemDemoBlock('staff', 'Посох (древко)', 'both', 'two_hand_front'),
        ...makeItemDemoBlock('crate', 'Ящик', 'both', 'two_hand_front'),
        ...makeItemDemoBlock('large_crate', 'Большой ящик', 'both', 'two_hand_front'),
        ...makeItemDemoBlock('barrel', 'Бочка', 'both', 'two_hand_front'),

        // Stackable block: dyes fanned in one hand, then in both hands
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'dye_red', hand: 'right', count: 3 },
          duration: 0.9,
          subtitle: 'Stackable: 3 красных красителя в правой руке',
        },
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'dye_blue', hand: 'left', count: 2 },
          duration: 0.9,
          subtitle: 'Stackable: красители в обеих руках одновременно',
        },
        { actor: 'mark', action: 'turn', args: { angle: 120 }, duration: 0.7 },
        { actor: 'mark', action: 'walk_to', args: { x: 5.4, z: 2.8 }, duration: 0.9 },
        { actor: 'mark', action: 'walk_to', args: { x: 4.6, z: 2.8 }, duration: 0.9 },
        { actor: 'mark', action: 'put_down', args: { item: 'dye_red' }, duration: 0.45 },
        { actor: 'mark', action: 'put_down', args: { item: 'dye_blue' }, duration: 0.45 },

        // Stackable ingot & coin & potion check
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'gold_ingot', hand: 'right', count: 3 },
          duration: 0.75,
          subtitle: 'Стопка золотых слитков ×3',
        },
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'coin', hand: 'left', count: 5 },
          duration: 0.75,
          subtitle: 'Веер монет ×5 в левой руке',
        },
        { actor: 'mark', action: 'put_down', args: { item: 'gold_ingot' }, duration: 0.4 },
        { actor: 'mark', action: 'put_down', args: { item: 'coin' }, duration: 0.4 },
        ...makeItemDemoBlock('potion', 'Зелье', 'right', 'idle_down'),

        // Error test block: attempting to pick up crate (both_only) with ONE hand!
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'crate', hand: 'right' },
          duration: 1.4,
          subtitle: 'Тест ошибки: ящик одной рукой (ожидается предупреждение both_only)',
        },

        // Error test block: occupied slot refusal (no silent doubling!)
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'mug', hand: 'right' },
          duration: 0.65,
          subtitle: 'Тест ошибки: берём кружку в правую руку...',
        },
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'wrench', hand: 'right' },
          duration: 1.3,
          subtitle: '...пробуем ключ в ту же руку (ожидается «слот занят: mug»)',
        },
        { actor: 'mark', action: 'put_down', args: { item: 'mug' }, duration: 0.5 },
      ],
    },
  ],
};
