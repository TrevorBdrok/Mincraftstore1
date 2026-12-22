import type { ScenarioData } from './types';

/**
 * 28-second test scene verifying base character locomotion and props:
 * idle + look at window -> walk_to desk (follow cam) -> pick_up mug -> drink ->
 * sit -> smile + talk (close_up cam) -> stand -> put_down mug -> walk_to door (wide cam).
 */
export const DEFAULT_SCENARIO: ScenarioData = {
  chapter: 1,
  title: 'Проверка движения и реквизита',
  scenes: [
    {
      id: 's1',
      map: 'room_01',
      time_of_day: 'night',
      steps: [
        { t: 0, camera: 'wide' },
        {
          actor: 'mark',
          action: 'look_at',
          args: { target: 'window' },
          subtitle: 'Поздняя ночь. Марк смотрит в окно.',
          narrator: true,
          duration: 3.0,
        },
        {
          actor: 'mark',
          action: 'walk_to',
          args: { x: 3.65, z: 2.0 },
          duration: 3.6,
        },
        {
          camera: 'follow',
          parallel: true,
        },
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'mug' },
          subtitle: 'Он подходит к столу и берёт кружку.',
          narrator: true,
          duration: 1.6,
        },
        {
          actor: 'mark',
          action: 'drink',
          duration: 2.6,
        },
        {
          actor: 'mark',
          action: 'sit',
          subtitle: 'Марк садится на стул.',
          narrator: true,
          duration: 1.8,
        },
        {
          actor: 'mark',
          action: 'expression',
          args: { type: 'smile' },
          duration: 1.0,
        },
        {
          camera: 'close_up',
          parallel: true,
        },
        {
          actor: 'mark',
          action: 'talk',
          subtitle: 'Кофе остыл, но расчёты сошлись. Пора в путь.',
          duration: 4.2,
        },
        {
          actor: 'mark',
          action: 'expression',
          args: { type: 'smile' },
          duration: 1.2,
        },
        {
          actor: 'mark',
          action: 'expression',
          args: { type: 'neutral' },
          duration: 0.3,
        },
        {
          actor: 'mark',
          action: 'stand',
          duration: 1.2,
        },
        {
          camera: 'wide',
          parallel: true,
        },
        {
          actor: 'mark',
          action: 'put_down',
          args: { item: 'mug' },
          subtitle: 'Кружка возвращается на стол.',
          narrator: true,
          duration: 1.4,
        },
        {
          actor: 'mark',
          action: 'walk_to',
          args: { x: 5.9, z: 4.1 },
          subtitle: 'Марк направляется к двери.',
          narrator: true,
          duration: 4.2,
        },
      ],
    },
  ],
};

export const DEFAULT_SCENARIO_JSON = JSON.stringify(DEFAULT_SCENARIO, null, 2);
