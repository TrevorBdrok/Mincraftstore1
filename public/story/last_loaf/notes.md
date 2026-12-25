# Журнал истории «Последняя буханка»

## Состояние проекта
- Формат: немая история (~20 минут, 40 частей по ~30 секунд).
- Правило тишины: **нет речи, нет субтитров, нет действия `talk`**. Звук задан только заготовками `sound_cue`.
- Готово сейчас: **Акт 1 «Утро» (`part_01.json` … `part_08.json`)** и **Акт 2 «Исчезновение» (`part_09.json` … `part_16.json`)**.

## Привязка частей к паспортам комнат
- `part_01.json` … `part_08.json` (Акт 1) → `station_dining` (`public/rooms/station_dining.scene.json`)
- `part_09.json` … `part_14.json` (Акт 2) → `station_dining` (`public/rooms/station_dining.scene.json`)
- `part_15.json` … `part_16.json` (Акт 2) → `station_corridor` (`public/rooms/station_corridor.scene.json`)
- Подготовлены для Актов 3–5: `station_workshop.scene.json` (мастерская) и `station_balcony.scene.json` (балкон). Все 5 паспортов (включая `director_test_room.scene.json`) проходят валидатор с `0` ошибок и `0` предупреждений.

## Введённые персонажи и объекты (Акт 1–2)
- Персонажи:
  - `mark` (scale 1.0, механик)
  - `oldman` (scale 0.96, повар/хранитель столовой)
  - `girl` (scale 0.75, младшая сестра; появляется у двери в части 6–7)
- Подготовлены для следующих актов: `brother` (0.9), `guard` (1.04, кубическая броня).
- Предметы: `mug` (поставлена Марком обратно на стол в части 9), `bread` (исчезает со стола к части 10), `wrench` (на `belt_right` у Марка).

## Точное состояние на конец Акта 1 (конец part_08.json)
- `map`: `station_dining`
- `oldman`: `(5.9, 0, 3.7)`, `rotationY: 3.14`, стоит, руки пусты.
- `mark`: `(3.2, 0.5, 3.2)`, `rotationY: 3.14`, сидит на `chair`, `right_hand: "mug"`, `belt_right: "wrench"`.
- Поверхности: `bread` на `desk`.
- Освещение: `dawn`, `lamp: 12`, `table_lamp: 11`, `lamp_corner: 14` (починена!).
- Дверь: `door: 0` (закрыта).

## Точное состояние на конец Акта 2 (конец part_16.json)
- `map`: `station_corridor` (`station_corridor.scene.json`)
- `mark`: `(7.65, 0, 2.0)`, `rotationY: 1.57`, стоит у восточной двери в мастерскую, `belt_right: "wrench"`.
- Освещение: `dawn`, `lamp_w: 11`, `lamp_e: 10`, `torch_mid: 10`.
- Двери: `door: 0.25`, `door_east: 0.5` (приоткрыта в мастерскую для Акта 3).
- Стыки `end_state → start_state` для всех 15 переходов `01→02 … 15→16`: **100% (0 расхождений)**.

## Чего избегать в следующих частях (Топ-5 ошибок из `director_log.json`)
1. `emotion_plan_mismatch`: не ставить `medium/сзади` или узкий `close_up` на спокойные моменты (`calm`).
2. `important_occluded`: не отмечать мелкую настенную лампу (`lamp_corner`) или перекрываемый стулом `desk` одновременно с актёрами, если они не центр кадра.
3. `important_hidden`: не включать предмет в `important` на шаге, где он ещё в руках или далеко за кадром.
4. `important_tiny`: приближать камеру или исключать мелкий реквизит из `important` на общих планах.
5. `lighting_mismatch`: для `tension` и `fear` затемнять/охлаждать свет вместо ровного нейтрального рассвета.

## Известные ограничения / что требует внимания
- Ожидается команда «продолжай» для Акта 3 «Погоня» (`part_17.json` … `part_24.json`, коридор → мастерская, ввод `brother` и `guard`).
- Эмоции `hug`, `fear_tremble`, `facepalm`: без IK кисти могут чуть перекрывать торс при `scale` 0.75 (`girl`).
