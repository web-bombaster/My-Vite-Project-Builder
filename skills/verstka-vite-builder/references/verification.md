# Проверка вёрстки на verstka/vite: сборка, браузер, pixel perfect, интерактив

Содержание: 1. Сборка и check_build · 2. Браузерные проверки · 3. Pixel perfect по Figma · 4. Интерактив · 5. Prod против dev · 6. Отчёт

`<SKILL_DIR>` — папка этого скилла. Инструменты браузера: chrome-devtools MCP (`new_page`/`navigate_page`, `resize_page`, `evaluate_script`, `take_screenshot`) или Playwright. Инструменты Figma: `use_figma` (Claude Code) / `figma.*` (Codex).

## 1. Сборка и `check_build.py`

Из папки сборщика:

```bash
node build.mjs --project=<имя>                 # dev на :3000 (+ --port=... при занятом порте)
node build.mjs --project=<имя> --prod          # prod → <проект>/dist; в выводе PAGES: …
node build.mjs --project=<имя> --prod --no-webp     # если пользователь просит без WebP
```

- Ошибка Pug/Sass/JS/спрайта = не готово. В dev она видна и в консоли, и overlay'ем Vite/страницей ошибки с номером строки.
- После `--prod`:

```bash
python3 <SKILL_DIR>/scripts/check_build.py <проект>          # исходники + dist
python3 <SKILL_DIR>/scripts/check_build.py <проект> --src-only
```

Проверяет: обязательные файлы, `src/sass` (не `scss`), `@use` в `main.scss`, имена и дубли шрифтов (Cyrillic/Latin — ошибка), `viewBox` и дубли id иконок, конфликт `hero.jpg`+`hero.webp`, GIF, ссылки на несуществующие картинки/иконки, `// include` и ES-модули в скриптах, `figma.com`, существование всех файлов из `rev-manifest.json` и всех локальных ссылок в HTML/CSS `dist`, `alt`/`width`/`height` у `<img>`, собранные страницы `pageType`, остатки рабочих папок в `dist`. Нужно `ИТОГО: ошибок 0`.

## 2. Браузерные проверки

1. Dev-сервер в фоне (остановить после проверки), страница `http://localhost:3000/index.html` (и другие страницы — `/<тип>.html`).
2. Для каждой ширины 375, 620, 768, 1024, 1440, 1920 (и границ 320, 1199): `resize_page` на ширину, затем `evaluate_script` с `sourcePath: <SKILL_DIR>/scripts/browser_checks.js` (это функция). Ждём `ok: true`: нет горизонтальной прокрутки, битых картинок, текста, вылезающего из блока.
3. Окно chrome-devtools не сужается ниже ~500 px — для 320–499 открой страницу в iframe нужной ширины (`border: 0`) и запускай ту же функцию внутри `iframe.contentWindow`.
4. Скриншот — только для того, что скрипт не видит: цвет, обрезка фото, иконка.

## 3. Pixel perfect по Figma (скрипты из figma-to-html, лежат в `scripts/`)

Порядок (адаптирован под Pug + сборщик):

1. **Токены.** `use_figma` с кодом `export_tokens.js`: `return await exportTokens('<id фрейма>')`. Сравни с `src/sass/base/_vars.scss` — существующие не дублируй, недостающие добавь в том же формате.
2. **Спецификация секции.** `use_figma` с `export_spec.js`: `return await specOf('<id секции>')` (≤2 секций за вызов, лимит ответа ~48 КБ). Промежуточные брейкпоинты — `diffSpec('<id базы>', '<id кадра>')`. В `spec/` сохраняй только `texts.json`, `geom-*.tsv`, `component-map.md` — сырой JSON не перепечатывай.
3. **Геометрия кадров.** `use_figma` с `export_geom.js`: `return await geomOf('<id кадра>')`, затем `geomOf(id, 120)`, `geomOf(id, 240)`… порциями по 120 строк (сверь, что собраны все строки из заголовка «строки a–b из N»). Склей в `spec/geom/geom-<кадр>.tsv` (одна строка `W`). Из журнала сессии Claude Code: `python3 <SKILL_DIR>/scripts/save_geom.py <журнал.jsonl> spec/geom/geom-L.tsv 1440 [--name <часть имени кадра>]`.
4. **Геометрия доступна dev-серверу.** Dev отдаёт `src/assets` по `/assets/...`, поэтому положи геометрию в `src/assets/figma-to-site-geom/` (папка с `.gitignore` «*», удалить после проверки):

```bash
python3 <SKILL_DIR>/scripts/pp_runner.py spec/pp-runners XL L M Tablet S XS \
  --geom-from spec/geom --serve-dir <проект>/src/assets --url-prefix /assets/figma-to-site-geom
```

`pp_runner.py` копирует `geom-*.tsv` и `pp_diff.js` в `src/assets/figma-to-site-geom/` и делает обёртки `spec/pp-runners/run-<кадр>.js` (настройка `window.__pp` не слетает после HMR).

5. **Сверка на одном кадре.** Открой страницу на нужной ширине (≥500 — окно; уже — iframe с `border:0`) и выполни `evaluate_script` с `sourcePath: <проект>/spec/pp-runners/run-L.js`. Отчёт: `fonts` (не загружен файл начертания), `texts` (кегль/вес/интерлиньяж/строки/сдвиг), `blocks` (ширина/высота/`x`), `missingTexts`, `unmatchedBlocks`.
6. **Все кадры разом:**

```js
// отдельным evaluate_script:
window.__ppAll = { page: '/index.html', geomPrefix: '/assets/figma-to-site-geom' };
```

затем `evaluate_script` с `sourcePath: <SKILL_DIR>/scripts/pp_all.js` и `filePath: <проект>/spec/pp-report.json`; сводка:

```bash
python3 <SKILL_DIR>/scripts/pp_summary.py <проект>/spec/pp-report.json [--bp L] [--full]
```

7. **Правила правок.** Иди сверху вниз: сдвиг по y ниже — обычно следствие выросшего блока выше. Допуск 2px. Сначала кегли/интерлиньяжи (группы «кегль 16→19 ×8»), потом поля контейнера, потом отступы блоков. Каждая группа — одна правка Sass.
8. **После проверки** удали `<проект>/src/assets/figma-to-site-geom/` и `spec/pp-runners` (если `spec/` не нужен — целиком, он в `.gitignore`).

Нормальные остатки (перечисли в отчёте, не гоняйся): ±3px ширины текста (сглаживание), живой таймер, тексты слайдера за краем кадра (`extraTexts`), перенос строки, который Figma делает иначе при совпадающих ширинах глифов, явные огрехи макета.

**Prod-сверка.** Собери `--prod`, подними статический сервер из `dist` (`python3 -m http.server 8090 --directory <проект>/dist`), открой `http://localhost:8090/index.html` на 2–3 ширинах; для PP скопируй `geom-*.tsv` и `pp_diff.js` в `dist/figma-to-site-geom/` и сравни (`geomPrefix: '/figma-to-site-geom'`), после — удали папку. Отличия prod от dev = дефект порядка правил или подмены хешей.

## 4. Интерактив

Составь список «компонент → поведение» в `spec/component-map.md` ещё при планировании и закрой его целиком кликами через `evaluate_script` в браузере (на узкой и широкой ширине): модалки (открыть/закрыть крестиком, фоном, Esc; фокус возвращается), бургер/меню, вкладки/переключатели/пилюли, выпадашки, аккордеоны, сброс полей, формы (пустая/заполненная, успех), слайдер (стрелки/точки/свайп-эмуляция), лайтбокс (`data-fslightbox`). Не работает хотя бы одно — не готово.

## 5. Остатки окружения

- `chrome-devtools` MCP может быть не подключён — используй Playwright (`page.evaluate(fn)` с тем же кодом) или сообщи пользователю; не подменяй проверку «глазами».
- Dev-сервер и статический сервер проверок остановить в конце (`Ctrl+C`/kill по PID, который запускал ты).
- Не оставляй в проекте `spec/`, `src/assets/figma-to-site-geom`, `dist/figma-to-site-geom`, `dist/spec/pp-runners`; `src/assets/figma-to-site-geom` ещё и попадёт в `--prod` как картинка-мусор.

## 6. Отчёт пользователю

Что сделано (страницы, секции, брейкпоинты); карта «компонент → файлы» (что взято, что создано, что расширено); вывод `node build.mjs --prod` (`PAGES`, `ASSETS`); `check_build.py` (0 ошибок); `browser_checks.js` (ok: true по ширинам); `pp_diff`/`pp_summary` числами по кадрам (было → осталось, объяснение остатков); интерактив (список пройденного); что требует согласования (тексты, отсутствующие данные, решения по дизайну); как запустить (`node build.mjs --project=<имя>` из папки сборщика); какие библиотеки и версии скачаны (`src/libs/LIBS.json`).
