import type { ScenarioData } from './types';

/**
 * Built-in ~32-second demo scenario showcasing all 9 actions, parallel steps,
 * subtitles (narrator + dialogue), and all 4 camera modes (wide, follow, close_up, static).
 */
export const DEFAULT_SCENARIO: ScenarioData = {
  chapter: 1,
  title: 'Три прыжка до рассвета',
  scenes: [
    {
      id: 's1',
      map: 'room_01',
      time_of_day: 'night',
      steps: [
        { t: 0, camera: 'wide' },
        {
          actor: 'mark',
          action: 'idle',
          subtitle: 'Поздняя ночь. За окном станции медленно плывут звёзды.',
          narrator: true,
          duration: 3.0,
        },
        {
          actor: 'mark',
          action: 'walk_to',
          args: { x: 3.0, z: 2.55 },
          duration: 3.2,
        },
        {
          camera: 'follow',
          parallel: true,
        },
        {
          actor: 'mark',
          action: 'sit',
          duration: 1.4,
        },
        {
          subtitle: 'Марк устало опустился на стул.',
          narrator: true,
          duration: 2.8,
        },
        {
          camera: { mode: 'static', x: 5.2, y: 1.75, z: 1.75, look_at: 'mark' },
          parallel: true,
        },
        {
          actor: 'mark',
          action: 'look_at',
          args: { target: 'window' },
          duration: 1.8,
        },
        {
          actor: 'mark',
          action: 'pick_up',
          args: { item: 'mug' },
          subtitle: 'Кофе почти остыл, но ночь ещё длинная.',
          narrator: true,
          duration: 2.2,
        },
        {
          actor: 'mark',
          action: 'drink',
          duration: 2.8,
        },
        {
          actor: 'mark',
          action: 'think',
          subtitle: 'Он ещё раз проверил расчёты в голове...',
          narrator: true,
          duration: 2.8,
        },
        {
          camera: 'close_up',
          parallel: true,
        },
        {
          actor: 'mark',
          action: 'talk',
          subtitle: 'Топлива хватит ровно на три прыжка.',
          duration: 4.0,
        },
        {
          actor: 'mark',
          action: 'talk',
          subtitle: 'Если ошибёмся с курсом — останемся здесь навсегда.',
          duration: 3.8,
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
          action: 'look_at',
          args: { target: 'window' },
          subtitle: 'Где-то там, за стеклом, начинался новый путь.',
          narrator: true,
          duration: 3.2,
        },
      ],
    },
  ],
};

export const DEFAULT_SCENARIO_JSON = JSON.stringify(DEFAULT_SCENARIO, null, 2);
