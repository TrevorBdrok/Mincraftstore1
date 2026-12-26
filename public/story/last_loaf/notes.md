# Журнал истории «Последняя буханка»

## Состояние проекта
- Формат: немая история (~20 минут, 40 частей по ~30 секунд).
- Правило тишины: **нет речи, нет субтитров, нет действия `talk`**. Звук задан только заготовками `sound_cue`.
- Готово сейчас:
  - **Акт 1 «Утро» (`part_01.json` … `part_08.json`)**
  - **Акт 2 «Исчезновение» (`part_09.json` … `part_16.json`)**
  - **Акт 3 «Подозрение» (`part_17.json` … `part_24.json`)** — очищенные `important`, ровно по 30.0 с, строго немые.

## Привязка частей к паспортам комнат
- `part_01.json` … `part_08.json` (Акт 1) → `station_dining` (`public/rooms/station_dining.scene.json`)
- `part_09.json` … `part_14.json` (Акт 2) → `station_dining` (`public/rooms/station_dining.scene.json`)
- `part_15.json` … `part_20.json` (Акт 2–3) → `station_corridor` (`public/rooms/station_corridor.scene.json`)
- `part_21.json` … `part_24.json` (Акт 3) → `station_workshop` (`public/rooms/station_workshop.scene.json`)
- Подготовлен для финала: `station_balcony.scene.json` (балкон).
- Во всех 5 паспортах добавлены метки мизансцены (`marks`) с `lookYaw` и `visibleFromAnchors` (в `station_workshop.scene.json` исправлены координаты меток `stash_side` и `door_inside`).

## Введённые персонажи и объекты (Акты 1–3)
- `mark` (1.0, механик)
- `oldman` (0.96, повар/хранитель столовой)
- `girl` (0.75, младшая сестра)
- `brother` (0.9, старший брат — введён в `part_21.json`)
- `guard` (1.04, охранник в кубической броне — введён в `part_18.json`)
- Предметы: `mug` (на `desk` в столовой), `bread` (исчезла к `part_10.json`), `wrench` (на `belt_right` у Марка).

## Точное состояние на конец Акта 2 (конец part_16.json)
- `map`: `station_corridor`
- `mark`: `(7.65, 0, 2.0)`, `rotationY: 1.57`, стоит у `door_east`, `belt_right: "wrench"`.
- Двери: `door: 0.25`, `door_east: 0.5`.

## Точное состояние на конец Акта 3 (конец part_24.json)
- `map`: `station_workshop` (`station_workshop.scene.json`)
- `mark`: `(5.45, 0, 3.0)`, `rotationY: 1.57`, закрывает дверь в коридор, `belt_right: "wrench"`.
- `brother`: `(3.65, 0, 2.65)`, `rotationY: 1.57`, стоит у верстака, руки пусты.
- `girl`: `(1.9, 0, 2.25)`, `rotationY: 1.57`, прячется слева у верстака/стеллажа, руки пусты.
- Освещение: `dawn`, `lamp_bench: 12`, `lamp: 10`.
- Дверь: `door: 0.0` (плотно закрыта на пороге Акта 4).
- Стыки `01→02 … 23→24`: 2 плановых перехода комнат (`14→15`, `20→21`), 1 ввод нового персонажа (`17→18`: `guard`), 0 расхождений позиций/слотов/дверей/света внутри одной комнаты.

## Очистка `important` (правило без шума)
- Из `part_01.json` … `part_16.json` удалены все ссылки на мебель (`desk`, `chair`, `seat_2`, `shelf_1`) и статические лампы (`lamp_corner`, `lamp_w`, `lamp_e`, `torch_mid`, `lamp`).
- Проверено по всем 24 частям: `0` запрещённых мебельных/ламповых ID в `important`, `0` нарушений тишины (`talk`/субтитры).

## Топ-5 оставшихся проблем (`director_log.json`, после 49 прогонов)
1. `emotion_plan_mismatch` (×94) — автопокрытие не всегда подбирает ракурс спереди/сзади/в профиль под эмоцию шага.
2. `back_to_camera_blocking` (×59) — актёры периодически оказываются спиной к камере перед столом/дверью.
3. `important_hidden` (×53) — во время движения или смены фокуса между двумя актёрами один из них оказывается за краем кадра.
4. `drama_underplayed` (×48) — при `drama >= 0.75` автокамера не всегда дожимает крупность до `close_up`.
5. `lighting_mismatch` (×38) — в отдельных шагах `tension`/`fear`/`tragedy` тёплая лампа конкурирует с холодным контрастом.

## Известные ограничения
- Ожидается Акт 4 «Тайник» (`part_25.json` … `part_32.json`).
- В `part_21`–`part_24` (мастерская) тесно: трое актёров между `desk` и `chair` дают частые предупреждения `back_to_camera_blocking`.
- Эмоции `hug`, `fear_tremble`, `facepalm`: без IK кисти могут чуть перекрывать торс при `scale` 0.75 (`girl`).
