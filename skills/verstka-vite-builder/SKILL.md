---
name: verstka-vite-builder
description: Вёрстка макетов на сборщике verstka/vite (My-Vite-Project-Builder, Pug + Sass + Vite). Учит ИИ работать со сборщиком и проектом — структура src/pug (blocks, components, data, mixins, pages) и src/sass, страницы через pageType в pages/index.pug, JS через `// include`, WebP/хеши/rev-manifest, SVG-спрайт, автогенерация @font-face, библиотеки в src/libs (Embla, FsLightbox, Inputmask), mobile-first, скрипты проверки сборки и pixel perfect. Используй всегда, когда нужно «сверстать на vite-сборщике», «сделать страницу/секцию/блок по макету» в проекте с `src/pug/pages/index.pug` и рядом сборщик `vite/` (build.mjs, lib/config.mjs), «создать новый проект под сборщик», «скачать библиотеки в проект», «проверить сборку на билдере», даже если слово «vite» не прозвучало. Макет — Figma (MCP), скриншот или словесное описание. Есть готовый слой попапов и форм обратной связи (data-popup/data-form-*, FetchIt, маска телефона). Для Gulp-билдера — figma-to-gulp, статики без сборки — figma-to-html, React/Next — figma-to-react.
---

# Вёрстка на verstka/vite (My-Vite-Project-Builder)

Результат — Pug-разметка, Sass-стили и JS внутри проекта, который собирает `vite/` (`build.mjs`). Сборщик не трогаем, проект важнее скилла, проверяет скрипт, а не глаз.

Обозначения: `<SKILL_DIR>` — папка этого скилла, `<BUILDER>` — папка сборщика (`build.mjs`, `lib/config.mjs`), `<PROJECT>` — папка проекта (`src/`).

## Принципы

- **Проект главнее скилла.** Существующие имена файлов, нейминг, `@use`/`@import`, медиазапросы, формат данных — из проекта (`mode: project`). В новом проекте — каркас `scaffold.py`: mobile-first, классы по БЭМ (`block__element--modifier`), `_vars`/`_mixins`/`_normalize` в `base/`. В существующем проекте БЭМ не навязывай: держись его нейминга (`naming` в инвентаре).
- **Сборщик не редактируем** (`build.mjs`, `lib/*`) без просьбы пользователя: он общий для всех проектов. Проект не должен получать `package.json`/`vite.config`.
- **Сначала найти, потом писать.** До нового компонента/миксина/токена проверь существующие (`inventory.py` → `profile`, `cssVars`).
- **Проверяет скрипт.** Сборка, `check_build.py`, `browser_checks.js`, `pp_diff`/`pp_summary`; скриншот — только для цвета/фото/иконок. «Готово» — только после чистой проверки или перечня объяснённых остатков.
- **Рабочие файлы — в `spec/`** (создаётся с `.gitignore` «*»); временные папки с именем `figma-to-site-*` удаляются после проверки. Скачанные библиотеки и `src/libs/LIBS.json` — часть проекта.
- **Тексты только из макета.** Чего нет — по смыслу, в отчёт «требует согласования».

## Порядок работы

### 0. Разведка (до чтения макета)
1. `python3 <SKILL_DIR>/scripts/inventory.py <PROJECT> --out <PROJECT>/spec/inventory.json` — проект, билдер (`found`, `rootMatches`, `installed`, `nodeOk`), `mode`, `pageTypes`, слои Pug/Sass, токены, naming, JS-инклюды, ассеты и ассет-проблемы.
2. Билдер:
   - `found: false` — найди папку сборщика (`--builder <папка>`) или спроси у пользователя; запомни `inventory.py <PROJECT> --set-builder <папка>`.
   - `rootMatches: false` — запускай с `--root=<папка с проектами>` (или объясни пользователю).
   - `installed: false` — попроси/выполни `npm install` в `<BUILDER>` (после согласия).
3. Прочитай `references/builder_rules.md` (как устроен сборщик, ловушки) и `references/structure.md` (слои, стандарт, дерево решений).
4. **Пустой проект** → `python3 <SKILL_DIR>/scripts/scaffold.py <PROJECT>` (структура шаблона, доработанная под сборщик, mobile-first; по умолчанию создаёт слой попапов/форм из `assets/popups/` — отключается `--no-popups`, и скачивает Embla, FsLightbox, Inputmask — отключается `--no-libs`). Существующий — подражай ему, открой 2–3 блока целиком; нужен слой попапов/форм — `python3 <SKILL_DIR>/scripts/add_popups.py <PROJECT>` (файлы не перезаписывает, подключения добавляет, конвенции — `references/popups.md`).

### 1. Вход и скоуп
Макет: ссылка Figma (fileKey, страница с брейкпоинтами, «Состояния»/UI Kit), скриншоты или описание. Скоуп: новая страница (новая ветка `if pageType === '…'` в `pages/index.pug`), секция в существующей, компонент. Без Dev-файла промежуточные ширины достраиваются по `references/css_rules.md`.

### 2. Токены и шрифты
- Figma: `use_figma` с `<SKILL_DIR>/scripts/export_tokens.js` → `return await exportTokens('<id фрейма>')`. Сравни с `src/sass/base/_vars.scss`; недостающее добавь в его формате (в `ivolga` — CSS-переменные в `:root`), брейкпоинты — Sass-переменными.
- Шрифты: `src/assets/fonts/<Семейство>-<Начертание>.woff2`, **один файл на начертание со всеми алфавитами** (кириллица+латиница; рецепт fonttools — `references/builder_rules.md` §7). `_fonts.scss` не редактировать — генерирует сборщик. Проверь `fontIssues` из инвентаря.

### 3. Спецификация (Figma)
`use_figma` с `<SKILL_DIR>/scripts/export_spec.js`: `specOf('<id секции>')`, промежуточные — `diffSpec`. ≤2 секций за вызов (лимит ~48 КБ). В `spec/` — только заметки, `texts.json`, `component-map.md`.

### 4. Карта «блок макета → решение → файлы»
До первой строки кода запиши в `spec/component-map.md` и список «компонент → поведение». Дерево решений — `references/structure.md` §5: есть такой же → используй; похож → расширь (модификатор/параметр); примитив или повтор 2+ → `components/`; уникальная секция → `blocks/`; повторяющиеся карточки → `mixins/` + `data/`. Если меняешь общий компонент — покажи карту пользователю одним сообщением.

### 5. Ассеты
- Картинки → `src/assets/images/<имя>.<fmt>`; в Pug/Sass ссылайся на исходный путь (`assets/images/hero.jpg`), WebP+хеш сделает prod. Не запускай ручную конвертацию; одно имя — один формат; GIF не поддерживается.
- Иконки → `src/assets/icons/<имя>.svg` (id = имя файла, нужен `viewBox`), использование `use(href="assets/icons/symbol/sprite.svg#<имя>")`; одноцветные — `currentColor`, цветные логотипы/иллюстрации → `images/`.
- Hero/LCP: `img(src="assets/images/hero.jpg", alt="", fetchpriority="high")` (сборщик не повесит lazy). Остальные `<img>` без ручных width/height/lazy — prod добавит сам.
- Видео/шрифты/картинки — локально; ссылки `figma.com` и CDN запрещены.
- Библиотеки: `python3 <SKILL_DIR>/scripts/fetch_libs.py <PROJECT> --all --wire` (Embla, FsLightbox, Inputmask → `src/libs/…`, теги в `sourse.pug`).

### 6. Код — снизу вверх
Порядок: токены → `components` → `blocks` → ветка `pageType` в `pages/index.pug` → `@use` партиалов в `src/sass/main.scss` → JS.
- Pug: `include ../blocks/<имя>`, `include ../mixins/…`, данные в `data/`. Общие блоки — вне веток `pageType`.
- Sass: один блок = `blocks/_<имя>.scss` (+ `components/_<имя>.scss`), медиазапросы блока сразу после его правил. Новый проект — mobile-first, брейкпоинты явными числами в `@media (min-width: 992px)`, без переменных/миксинов; существующий — как в нём (в `ivolga` desktop-first `max-width`). Заголовки — с `text-wrap: balance`. Таблица Figma→CSS — `references/css_rules.md`.
- JS: модуль `src/js/myscripts/<имя>.js`, подключение в `common.js` директивой `// include './myscripts/<имя>.js'` (никаких `import/export`, `//- include` не работает, пример `// include '…'` в комментарии сломает сборку). Попапы и формы обратной связи — готовый слой `assets/popups/` (`blocks/popup-form.pug`, `blocks/video-modal.pug`, `components/_popup.scss`, `components/_form.scss`, `js/myscripts/popups.js`), см. `references/popups.md`; ядро не переписывай, подключай фичи через `popup:open`/`popup:close`. Остальное (меню, вкладки, Embla, FsLightbox, Inputmask) — `references/js_patterns.md`.
- **Оживляй компоненты в том же заходе**: вкладки, переключатели, выпадашки, сброс, бургер, модалки, формы, слайдеры. Нет данных — рабочее состояние без данных + в отчёт.

### 7. Проверка
1. Dev: из `<BUILDER>` `node build.mjs --project=<имя>` (фоном; порт 3000 или из вывода; остановить в конце).
2. Prod: `node build.mjs --project=<имя> --prod` → в выводе `PAGES: …` содержит новые страницы.
3. `python3 <SKILL_DIR>/scripts/check_build.py <PROJECT>` — ошибок 0.
4. Браузер на ширинах 375/620/768/1024/1440/1920 (+ границы): `browser_checks.js` → `ok: true`.
5. Pixel perfect скриптом (`references/verification.md` §3): `export_geom.js` → `save_geom.py` → `pp_runner.py --serve-dir <PROJECT>/src/assets --url-prefix /assets/figma-to-site-geom` → `pp_diff.js` / `pp_all.js` → `pp_summary.py`. Допуск 2px, сверху вниз. Prod-вид проверь отдельно на 2–3 ширинах.
6. Интерактив: кликни каждый пункт списка «компонент → поведение» на узкой и широкой ширине.
7. Убери `src/assets/figma-to-site-geom`, `spec/pp-runners` и прочие временные папки.

### 8. Отчёт
Что сделано (страницы, секции, брейкпоинты); карта компонентов (взято/создано/расширено); `PAGES`/`ASSETS` prod-сборки; `check_build` (ошибок 0); `browser_checks` и `pp` числами по кадрам (было → осталось + объяснение остатков); пройденный интерактив; требует согласования; как запустить; скачанные библиотеки и версии; отличия шаблона/проекта от сборщика, если заметил.

## Роли агентов (если работаете командой)
Дешёвая модель (Haiku): `inventory`, скачивание ассетов, выгрузка `geom`, сборки, `check_build`, `pp_all`. Сильная (Sonnet): карта, код, правки общих компонентов, приёмка. Автор не принимает свою работу сам. Не больше 3 агентов параллельно (лимит Figma MCP).

## Справочники и скрипты
- `references/builder_rules.md` — запуск, Pug/Sass/JS/картинки/спрайт/шрифты/библиотеки, dev vs prod, ловушки.
- `references/structure.md` — слои, стандарт из шаблона, отличия шаблона, подражание проекту, дерево решений, антипаттерны.
- `references/css_rules.md` — таблица Figma→CSS/Sass, сетка и брейкпоинты, типовые блоки, частые ошибки.
- `references/popups.md` — слой «попапы + формы»: разметка, триггеры `data-popup`/`data-form-*`, скрытые поля, события, второй попап, стили и токены, интеграция FetchIt/FormIt.
- `references/js_patterns.md` — подключение модулей, меню, вкладки, квиз, Embla, FsLightbox, Inputmask.
- `references/verification.md` — `check_build`, браузер, pixel perfect, prod против dev, отчёт.
- `assets/popups/` — исходники слоя попапов и форм (копирует `scaffold.py` / `add_popups.py`).
- `scripts/inventory.py`, `scaffold.py`, `add_popups.py`, `fetch_libs.py`, `check_build.py`; pixel perfect: `export_tokens.js`, `export_spec.js`, `export_geom.js`, `save_geom.py`, `pp_diff.js`, `pp_all.js`, `pp_summary.py`, `pp_runner.py`, `browser_checks.js`.
