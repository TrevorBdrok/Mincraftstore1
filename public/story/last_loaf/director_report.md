# Отчёт режиссёра — «Последняя буханка» (Акты 1–3, части 01–24, ID-проход 192×108)

Дата прогона: 2026-12-26 · Порог «готова»: **общий балл ≥ 80% И ни одного шага < 50% И 0 ошибок высокой тяжести**.
Оценка по картинке: **WebGL ID-проход 192×108** (`readPixels`), проверка пустоты за стенами (>3%), яркости, крупности одного объекта (>40%), затылка/спины (>30% дольше 1с), дистанции до головы (<0.8м), видимости лица в `reaction`/`close_up` (≥70%) и явная проверка перекрытия стола актёром.

## Уровень 0 — Сводка (до и после ID-прохода)

- **До ID-прохода (01–24)**: средний балл **75.67%**, **готова: 4/24** (01, 10, 11, 17).
- **После ID-прохода (01–24)**: до авто-фикса **65.80%**, после авто-фикса **69.80%**, **готова: 2/24** (03, 15).
- **Ошибки консоли в браузере**: `0` (`pageErrors: 0`).
- **Валидация замкнутости комнат**: `station_corridor`, `station_workshop`, `dark_corridor`, `emergency_room` — **OK (стены закрыты)**; тестовая `void_test_room` — поймано **15 отсутствующих блоков северной стены**.
- **Калибровка**: добавлена вкладка **«Эталоны»**, засеяны 9 кадров `public/references.json` (по 3 из ч.01, ч.10, ч.21 со статусом «Плохо»).

### 6 тестов режиссёра

- `test_tragedy_tears`: **83.9% · готова** (ошибок: 0, предупр.: 3) — lighting_mismatch×3
- `test_tragedy_laugh`: **52% · требует правок** (ошибок: 5, предупр.: 4) — tone_conflict×4, lighting_mismatch×3, emotion_plan_mismatch×1, framing×1
- `test_bread_occluded`: **58.8% · требует правок** (ошибок: 9, предупр.: 5) — important_hidden×2, important_occluded×5, back_to_camera_blocking×3, emotion_plan_mismatch×2, framing×2
- `test_big_back`: **4.2% · требует правок** (ошибок: 12, предупр.: 10) — important_hidden×2, too_dark×2, object_too_large×2, important_occluded×4, back_too_large×2, too_close_to_head×2, back_to_camera_blocking×2, emotion_plan_mismatch×2, lighting_mismatch×2, framing×2
- `test_void_in_frame`: **35.9% · требует правок** (ошибок: 4, предупр.: 2) — void_detected×2, too_dark×2, framing×2
- `test_table_blocked`: **39.1% · требует правок** (ошибок: 7, предупр.: 4) — important_hidden×1, important_occluded×4, back_to_camera_blocking×2, emotion_plan_mismatch×2, back_too_large×1, framing×1

## Уровень 1 — Таблица частей 01–24 и срабатывания новых проверок

| Часть | Локация | Было (без ID) | ID-проход (до) | ID-проход (после) | Статус | Новые срабатывания (после авто-фикса) |
|---:|---|---:|---:|---:|---|---|
| 01 | `station_dining` | 81% (готова) | 70.1% | **70.9%** | **требует правок** | important_occluded@6.75s |
| 02 | `station_dining` | 79% (требует правок) | 63.8% | **72.9%** | **требует правок** | — |
| 03 | `station_dining` | 79% (требует правок) | 66.8% | **81.8%** | **готова** | too_dark@2.48s |
| 04 | `station_dining` | 69% (требует правок) | 63.9% | **63.8%** | **требует правок** | — |
| 05 | `station_dining` | 72% (требует правок) | 66.5% | **73.9%** | **требует правок** | important_occluded@26.25s |
| 06 | `station_dining` | 77% (требует правок) | 78.9% | **80.8%** | **требует правок** | — |
| 07 | `station_dining` | 72% (требует правок) | 58.2% | **63.3%** | **требует правок** | important_occluded@10.75s, important_occluded@17.25s, important_occluded@22.88s |
| 08 | `station_dining` | 79% (требует правок) | 69.1% | **70.9%** | **требует правок** | object_too_large@6.75s, important_occluded@6.75s, important_occluded@12.5s |
| 09 | `station_dining` | 73% (требует правок) | 77.1% | **77.1%** | **требует правок** | important_occluded@27s |
| 10 | `station_dining` | 86% (готова) | 59.4% | **75.9%** | **требует правок** | important_occluded@27.59s, back_too_large@27.59s |
| 11 | `station_dining` | 83% (готова) | 71.3% | **76.1%** | **требует правок** | important_occluded@14.88s, important_occluded@20.25s |
| 12 | `station_dining` | 73% (требует правок) | 56.5% | **62.1%** | **требует правок** | important_occluded@7.13s, important_occluded@12.91s, important_occluded@26.59s |
| 13 | `station_dining` | 71% (требует правок) | 52.2% | **64.9%** | **требует правок** | back_too_large@26.5s |
| 14 | `station_dining` | 81% (требует правок) | 66.3% | **74.9%** | **требует правок** | important_occluded@6.75s |
| 15 | `station_corridor` | 77% (требует правок) | 79.8% | **81.1%** | **готова** | important_occluded@2.5s, too_dark@2.5s, too_dark@26.66s |
| 16 | `station_corridor` | 71% (требует правок) | 51.8% | **57.3%** | **требует правок** | important_occluded@13.25s, important_occluded@19.09s, back_too_large@19.09s, reaction_face_hidden@19.09s |
| 17 | `station_corridor` | 82% (готова) | 77.8% | **77.8%** | **требует правок** | important_occluded@9s |
| 18 | `station_corridor` | 62% (требует правок) | 69.2% | **69.2%** | **требует правок** | — |
| 19 | `station_corridor` | 80% (требует правок) | 74.6% | **74.6%** | **требует правок** | — |
| 20 | `station_corridor` | 73% (требует правок) | 57.9% | **57.9%** | **требует правок** | too_close_to_head@15s, important_occluded@21s, important_occluded@27s |
| 21 | `station_workshop` | 71% (требует правок) | 61.5% | **61.5%** | **требует правок** | object_too_large@15s, back_too_large@15s |
| 22 | `station_workshop` | 72% (требует правок) | 54.4% | **54.4%** | **требует правок** | important_occluded@3s, object_too_large@15s, important_occluded@15s, important_occluded@21s |
| 23 | `station_workshop` | 78% (требует правок) | 65.2% | **65.2%** | **требует правок** | important_occluded@3s, important_occluded@9s, important_occluded@15s |
| 24 | `station_workshop` | 75% (требует правок) | 66.8% | **66.8%** | **требует правок** | important_occluded@3s, important_occluded@9s, important_occluded@21s, important_occluded@27s |

## Уровень 1 — Топ-5 проблем (после авто-фикса, по всем 24 частям)

1. `emotion_plan_mismatch` — ×46
2. `important_occluded` — ×31
3. `important_hidden` — ×22
4. `back_to_camera_blocking` — ×18
5. `drama_underplayed` — ×17

## Все коды проблем (после авто-фикса)

- `emotion_plan_mismatch`: ×46
- `important_occluded`: ×31
- `important_hidden`: ×22
- `back_to_camera_blocking`: ×18
- `drama_underplayed`: ×17
- `framing`: ×15
- `lighting_mismatch`: ×12
- `important_tiny`: ×4
- `back_too_large`: ×4
- `too_dark`: ×3
- `object_too_large`: ×3
- `reaction_face_hidden`: ×1
- `too_close_to_head`: ×1

## Срабатывания новых проверок по кадрам (до авто-фикса)

- **Часть 01**: `important_occluded` (шаг 2, 6.75с); `important_occluded` (шаг 5, 11.5с)
- **Часть 02**: `important_occluded` (шаг 7, 21.75с)
- **Часть 03**: `too_dark` (шаг 1, 2.48с); `important_occluded` (шаг 3, 13с); `important_occluded` (шаг 7, 19с); `important_occluded` (шаг 9, 27.75с)
- **Часть 05**: `important_occluded` (шаг 9, 26.25с)
- **Часть 07**: `important_occluded` (шаг 2, 4с); `important_occluded` (шаг 4, 10.75с); `important_occluded` (шаг 6, 17.25с); `important_occluded` (шаг 8, 22.88с)
- **Часть 08**: `important_occluded` (шаг 1, 2.25с); `object_too_large` (шаг 2, 6.75с); `important_occluded` (шаг 2, 6.75с)
- **Часть 09**: `important_occluded` (шаг 8, 27с)
- **Часть 10**: `object_too_large` (шаг 3, 8.38с); `important_occluded` (шаг 3, 8.38с); `too_close_to_head` (шаг 3, 8.38с); `important_occluded` (шаг 6, 17.91с); `important_occluded` (шаг 8, 27.59с); `back_too_large` (шаг 8, 27.59с)
- **Часть 11**: `important_occluded` (шаг 3, 10.63с); `important_occluded` (шаг 3, 14.88с); `important_occluded` (шаг 5, 20.25с)
- **Часть 12**: `important_occluded` (шаг 1, 2.38с); `important_occluded` (шаг 2, 7.13с); `important_occluded` (шаг 4, 12.91с); `important_occluded` (шаг 7, 26.59с)
- **Часть 13**: `important_occluded` (шаг 1, 2.25с); `important_occluded` (шаг 3, 12.5с); `back_too_large` (шаг 6, 26.5с)
- **Часть 14**: `important_occluded` (шаг 1, 2.25с); `important_occluded` (шаг 2, 6.75с); `important_occluded` (шаг 3, 11.13с); `important_occluded` (шаг 5, 20.63с)
- **Часть 15**: `too_dark` (шаг 1, 2.5с); `too_dark` (шаг 6, 26.66с)
- **Часть 16**: `back_too_large` (шаг 1, 2.25с); `important_occluded` (шаг 2, 13.25с); `important_occluded` (шаг 4, 19.09с); `back_too_large` (шаг 4, 19.09с); `reaction_face_hidden` (шаг 4, 19.09с)
- **Часть 17**: `important_occluded` (шаг 2, 9с)
- **Часть 20**: `too_close_to_head` (шаг 4, 15с); `important_occluded` (шаг 5, 21с); `important_occluded` (шаг 6, 27с)
- **Часть 21**: `object_too_large` (шаг 3, 15с); `back_too_large` (шаг 3, 15с)
- **Часть 22**: `important_occluded` (шаг 1, 3с); `object_too_large` (шаг 3, 15с); `important_occluded` (шаг 3, 15с); `important_occluded` (шаг 4, 21с)
- **Часть 23**: `important_occluded` (шаг 1, 3с); `important_occluded` (шаг 2, 9с); `important_occluded` (шаг 3, 15с)
- **Часть 24**: `important_occluded` (шаг 1, 3с); `important_occluded` (шаг 2, 9с); `important_occluded` (шаг 5, 21с); `important_occluded` (шаг 7, 27с)
