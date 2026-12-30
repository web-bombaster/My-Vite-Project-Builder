# Сборщик verstka/vite (My-Vite-Project-Builder): правила и ловушки

Содержание: 1. Запуск · 2. Pug · 3. Sass · 4. JS · 5. Картинки · 6. SVG-спрайт · 7. Шрифты · 8. Библиотеки · 9. Dev и prod · 10. Ловушки

Источник — `build.mjs`, `lib/*.mjs` и README папки сборщика. Если проект форкнут или сборщик обновляли — **код сборщика главнее этого файла**: при сомнении открой `lib/config.mjs` (пути, имена выходных файлов) и `lib/pages.mjs`, `lib/js.mjs`.

## 1. Запуск

Все команды — **из папки сборщика** (`vite/`):

```bash
cd <папка-сборщика>
node build.mjs --project=<имя>              # dev-сервер http://localhost:3000 + watch
node build.mjs --project=<имя> --prod       # production → <проект>/dist
node build.mjs --project=<имя> --clean      # удалить dist
npm run dev -- --project=<имя>              # то же через npm-скрипты
```

- Проект = папка `<корень>/<имя>`, где `<корень>` — родитель папки сборщика. Проект должен уже существовать (`getProject` не создаёт папки).
- Если проект лежит в другом месте: добавь `--root=/путь/к/папке/с/проектами`.
- Опции: `--port=3000`, `--host` (слушать 0.0.0.0), `--no-precompress` (без `.gz`/`.br`), `--no-webp` (не конвертировать jpg/png в WebP), `--no-minify-html`.
- Нужен Node.js 20.19+ или 22.12+ (Vite 8), у сборщика установлены зависимости (`npm install` в его папке).
- В проекте **нет** `package.json`, `vite.config.*` — сборщик обслуживает все проекты сразу. В `src` он пишет только `src/sass/base/_fonts.scss` (сгенерированный).

Структура проекта (подробно — `structure.md`):

```
проект/
├─ dist/                  ← результат --prod (пересоздаётся целиком)
└─ src/
   ├─ assets/fonts/       ← woff2 (имя = Семейство-Начертание)
   ├─ assets/icons/       ← svg для спрайта (id = имя файла)
   ├─ assets/images/      ← картинки (в prod → webp + хеш)
   ├─ js/common.js        ← свои скрипты через // include
   ├─ js/myscripts/*.js
   ├─ libs/libs-includ.js ← склейка библиотек; сама папка src/libs копируется в dist/libs
   ├─ pug/pages/index.pug ← все страницы через pageType
   ├─ pug/blocks/ components/ data/ mixins/
   └─ sass/main.scss      ← точка входа, @use партиалов
```

## 2. Pug

- Компилируется только `src/pug/pages/index.pug`. Отдельные `.pug` в `pages/` не собираются.
- Все страницы — ветки `if pageType === '<тип>'`. Сборщик сам находит типы в коде (строки `//-` игнорирует) и значение по умолчанию `- var pageType = 'home'`; для каждого типа подставляет своё значение и собирает HTML.
- Имена: `home` → `index.html`, остальные → `<тип>.html`. Меняются в `html.pageNames` в `lib/config.mjs` (только с согласия пользователя — сборщик общий).
- Общие блоки (`header`, `footer`, `mobile-menu`, `popup-form`, `sourse`) — **вне** веток; блоки страницы — внутри её ветки.
- Подключение: `include ../blocks/<имя>`, `include ../components/<имя>`, `include ../data/<файл>`, `include ../mixins/<файл>`. Функции включения вроде nunjucks нет — только Pug.
- Заголовок/мета по странице — в `blocks/head.pug` через объект `titles[pageType]` или тернарник (см. эталон `ivolga` и `medvedi`).
- Запуск новой страницы: добавить ветку `if pageType === 'about'` в `index.pug`; `--prod` выведет `PAGES: index.html, about.html`.

## 3. Sass

- Компилируется только `src/sass/main.scss` (путь зашит в `config.styles.src`). Партиалы с `_` подключаются через `@use` в `main.scss`; стили в `src/scss` сборщик не увидит.
- Партиалы `blocks/_<блок>.scss`, `components/_<компонент>.scss`; `base/`: `_normalize`, `_fonts` (генерируется), `_vars`, `_mixins`, `_main`.
- `@use 'vars' as *;` / `@use '../base/vars' as *;` в партиалах, если нужны переменные/миксины.
- Медиазапросы: брейкпоинты пиши явными значениями — `@media (min-width: 992px) { … }`, без Sass-переменных и миксинов-обёрток. В новых проектах — mobile-first (база XS, `min-width`), в существующих — как в проекте (в `ivolga` desktop-first `max-width: 992 / 768 / 600`).
- Сборщик сам делает: autoprefixer + `postcss-preset-env` (stage 3, nesting и т. п.), группировку одинаковых медиазапросов (`postcss-sort-media-queries`, порядок сохраняется), в prod — минификацию Lightning CSS. Префиксы руками не пиши.
- `browserslist` — в `package.json` сборщика, не в проекте. Не дублируй его.
- Dev: исходники Sass + sourcemap; prod: Sass → PostCSS → Lightning CSS; Lightning CSS может объединить правила, сократить значения и переписать `max-width` в range-синтаксис — визуально то же, но сравнивать prod-вид с dev нужно осознанно.
- URL в Sass пиши относительным путём к картинке/шрифту: `url('../assets/images/hero.jpg')`; dev сам развернёт в `/assets/...`, prod заменит на `.webp` и хеш.
- CSS сторонних библиотек подключай тегом `<link>` в `head.pug` из `libs/...`, а не `@use` (Sass не любит plain CSS из `src/libs`).

## 4. JS

- Склеиваются текстом два входа:
  - `src/js/common.js` → `js/common.min.js` (твои скрипты);
  - `src/libs/libs-includ.js` → `js/scripts.min.js` (библиотеки + при необходимости common).
- Директива включения — **ровно** `// include 'путь'` или `// include "путь"`, путь относительно файла, в котором стоит строка. Регулярка сборщика: `/\/\/\s*include\s*['"]([^'"]*)['"]\s*/g`.
  - `//- include '...'` **не работает** (остаётся комментарием);
  - `import`/`export` не поддерживаются — это текстовая склейка, не бандл. Модули пиши как обычные скрипты/IIFE;
  - **не пиши `// include '...'` даже в комментариях-примерах внутри JS** — сборщик попытается включить файл и упадёт;
  - отсутствующий файл — ошибка сборки `Include не найден: "..."`.
- `libs-includ.js` может инклюдить `./../../dist/js/common.min.js`: сборщик подставит свежий `common` (даже без старого `dist`). `dist/js/scripts.min.js` = содержимое `libs-includ.js`.
- В `blocks/sourse.pug` обычно подключают только `script(src="js/scripts.min.js")` (в нём и библиотеки, и common — если common включён в `libs-includ.js`). Либо подключай `js/common.min.js` отдельно, если не инклюдишь его.
- В dev `js/common.min.js` и `js/scripts.min.js` отдаются с sourcemap на исходные `src/js/myscripts/*.js`; в prod — terser, без sourcemap.
- Оба файла (`common.js`, `libs-includ.js`) должны существовать — сборщик читает их безусловно.

## 5. Картинки

- Исходники: `src/assets/images/` (подпапки разрешены: `gallery/01.jpg` → ключ `assets/images/gallery/01.webp`).
- В Pug и Sass ссылайся **на исходный путь**: `img(src="assets/images/hero.jpg", alt="")`, `url('../assets/images/bg.png')`. В prod сборщик сам заменит на WebP и хеш по `dist/rev/rev-manifest.json`.
- Prod: `jpg/jpeg/png` → WebP (качество 80), имя `<имя>-<hash10>.webp`; `.svg` и `.webp` копируются как есть с хешем; результат кешируется в `<сборщик>/.cache/<проект>/images`.
- Автоатрибуты `<img>` в prod (если их ещё нет): `width`/`height` из реальных размеров, `decoding="async"`, `loading="lazy"`. Исключения для lazy: `fetchpriority="high"` или `data-no-lazy`. Hero/LCP — `img(src="assets/images/hero.jpg", alt="", fetchpriority="high")`.
- **Одно имя — один формат**: `hero.jpg` и `hero.webp` в одной папке дают один ключ манифеста и конфликт. Не держи рядом `.webp`-копии.
- `.gif` не входит в `config.images.extensions` — в prod не скопируется. Конвертируй в WebP/видео или добавь расширение с согласия (правка сборщика).
- Ручная конвертация в WebP не нужна: сборщик сделает сам. Крупные фото заранее ужимай по размерам (2× от макета), но формат оставляй исходный (jpg/png).
- `--no-webp` отключает конвертацию (jpg/png копируются с хешем) — бывает на промежуточном этапе (так в `medvedi`).
- Ссылки на `figma.com` и CDN картинок запрещены — всё локально в `src/assets/images`.

## 6. SVG-спрайт

- Иконки: `src/assets/icons/**/*.svg`, id символа = имя файла без `.svg` (`basket.svg` → `#basket`). Одинаковые имена в разных подпапках — ошибка сборки.
- Требуется `viewBox` (или `width`/`height` — из них сделается viewBox), иначе сборка падает с `[sprite] ... нет viewBox`.
- svgo (`preset-default`, `removeDimensions`) чистит иконку; внутренние `id` изолируются (`<файл>__<id>`).
- Использование в Pug:

```pug
svg.icon(aria-hidden="true")
	use(href="assets/icons/symbol/sprite.svg#basket")
```

- В prod путь в `href` заменяется на хешированный автоматически. В dev спрайт отдаётся по `/assets/icons/symbol/sprite.svg`.
- Одноцветные иконки: `fill="currentColor"` (цвет через CSS `color`). Многоцветные логотипы и иллюстрации — в `src/assets/images/` как `<img>`, не в спрайт.
- Иконки, используемые один раз как иллюстрация, тоже допустимо держать в `images/`.

## 7. Шрифты

- Только `woff2` в `src/assets/fonts/`. Сборщик генерирует `src/sass/base/_fonts.scss` (не редактировать руками!) и подключает `_fonts.scss` из `main.scss`.
- Имя файла: `Семейство-Начертание.woff2`. Разбор: `family = часть до первого '-'`, начертание = `часть после первого '-'` (остальные части игнорируются). Начертания: `Thin` 100, `ExtraLight` 200, `Light` 300, `Regular` 400, `Medium` 500, `SemiBold` 600, `Bold` 700, `ExtraBold` 800, `Black` 900; `Italic` в имени → `font-style: italic` (вес при этом 400, если другого слова нет: `OpenSans-Italic.woff2` или `OpenSans-BoldItalic.woff2`). Неизвестное слово → вес 400 (молча).
- **Ловушка:** `RussoOne-Cyrillic.woff2` и `RussoOne-Latin.woff2` дадут два одинаковых `@font-face` с весом 400 (второй перебьёт первый, часть символов уйдёт в fallback). Один файл на начертание со всеми алфавитами (кириллица + латиница).
- Шрифт из Google Fonts / fontsource отдаёт кириллицу и латиницу отдельными файлами и не подходит напрямую. Собрать один файл на начертание: полный TTF → `fonttools varLib.instancer` по `wght`, затем `pyftsubset --unicodes=... --flavor=woff2` (рецепт из `figma-to-site/skills/figma-to-gulp/references/gulp_rules.md`, раздел «Шрифты»); готовый файл переименовать по правилу и положить в `src/assets/fonts/`.
- Не вариативные/локальные файлы просто переименуй `Семейство-Начертание.woff2`.
- В prod копируются только `.woff2` с хешем; ссылки в CSS подменяются по манифесту. Для начертаний из `config.fonts.preloadWeights` (по умолчанию `[400]`, style normal) в `<head>` в prod добавляется `<link rel="preload" ... as="font" ... crossorigin>`.
- Подключение в CSS: имя семейства — то, что сгенерировано в `_fonts.scss` (`font-family: "OpenSans"`), токен `--font-family` в `_vars.scss` должен совпадать.
- CDN шрифтов (Google Fonts) — нежелателен: лучше локально (в `medvedi` остался как временный костыль — не копируй это в новые проекты без согласования).

## 8. Библиотеки

- Папка `src/libs/` целиком копируется в `dist/libs/` (кроме служебного `libs-includ.js`), **не хешируется** — внутри библиотек бывают относительные ссылки.
- В dev раздаётся по `/libs/...`.
- Способы подключения:
  1. Обычный `<script src="libs/...">` в `blocks/sourse.pug` (перед `js/scripts.min.js`) и `<link href="libs/...css">` в `head.pug` — так в `ivolga`/`medvedi`.
  2. Склейка со своими скриптами: `// include './../libs/<папка>/<файл>.js'` в `src/libs/libs-includ.js` (текст, без ES-модулей).
- Рекомендуемый набор: **Embla Carousel** (`embla-carousel` UMD, при нужде `embla-carousel-autoplay` UMD), **FsLightbox** (файл `index.js` пакета, работает через `data-fslightbox`), **Inputmask 5** (`dist/inputmask.min.js`). Вместо Swiper — Embla.
- Скачать свежие версии в проект: `python3 <SKILL_DIR>/scripts/fetch_libs.py <проект> --libs embla,fslightbox,inputmask --wire` (`--all` добавляет autoplay; `--wire` раскомментирует теги в `sourse.pug`; версии пишутся в `src/libs/LIBS.json` — коммитить).
- Как пользоваться — `js_patterns.md`.

## 9. Dev и prod

| | dev (`node build.mjs --project=…`) | prod (`--prod`) |
|---|---|---|
| dist | не пишется; всё из `src` | `dist/` пересоздаётся целиком |
| HTML | Pug на лету, с отступами, `compileDebug` (ошибка с номером строки) | все страницы, минификация, автоатрибуты `<img>`, preload шрифтов, подмена путей |
| CSS | Vite `preprocessCSS` + PostCSS + sourcemap | Sass → PostCSS → Lightning CSS → `.webp`/хеши → `css/main.<hash>.min.css` |
| JS | склейка, sourcemaps | terser, `js/common.<hash>.min.js`, `js/scripts.<hash>.min.js` |
| Картинки | как есть | WebP + хеш, кеш в `.cache/<проект>/images` |
| Спрайт | генерируется при запросе | `assets/icons/symbol/sprite.<hash>.svg` |
| Шрифты | `_fonts.scss` генерируется при старте и изменении | копия с хешем + preload |
| Ещё | watch, CSS HMR (Sass/шрифты), полная перезагрузка на Pug/JS/иконки/картинки, overlay ошибок | `.gz`/`.br` рядом с текстовыми файлами, `dist/rev/rev-manifest.json` |

- Порядок prod: очистка → `_fonts.scss` → спрайт / шрифты / libs → картинки → CSS → JS → HTML → манифест → precompress.
- В prod имена с хешами, в исходниках — логические (`css/main.min.css`, `js/scripts.min.js`, `assets/icons/symbol/sprite.svg`, `assets/images/hero.jpg`). Подмена идёт по подстрокам манифеста в HTML и CSS.
- Dev-порт по умолчанию 3000; если занят, Vite возьмёт следующий и напечатает URL. Ошибки Pug/JS/CSS/спрайта видны overlay'ем или страницей ошибки.
- `rev/rev-manifest.json` — для CMS/деплоя и проверок; `.gz`/`.br` отключаются `--no-precompress`.

## 10. Ловушки (короткий список)

- `src/scss` вместо `src/sass` — стили не собираются (сборщик читает `src/sass`).
- Отдельный `.pug`-файл страницы в `pages/` — не собирается; нужна ветка `pageType` в `index.pug`.
- Правка `_fonts.scss` руками — перезапишется.
- `RussoOne-Cyrillic.woff2` + `RussoOne-Latin.woff2` — два `@font-face` 400. Имена только `Семейство-Начертание.woff2`.
- `hero.jpg` и `hero.webp` рядом — один ключ манифеста.
- GIF в `src/assets/images` — в prod не попадёт.
- `//- include '…'` в JS не работает; `import/export` в склеиваемых файлах — ошибка/мусор; `// include '…'` в комментарии-примере — попытка включить несуществующий файл и падение сборки.
- Ручная конвертация картинок в WebP и ссылки на хешированные имена в исходниках — не нужны.
- Ссылки на `figma.com`/CDN — запрещены.
- Свойство `css.main.scss` с `@use` на plain CSS из `src/libs` — Sass его не съест; CSS-библиотеки через `<link>`.
- Правки в папке сборщика (config, libs) — только с согласия пользователя: сборщик общий для всех проектов.
- Prod может отличаться от dev из-за группировки медиазапросов и Lightning CSS — проверяй обе сборки.
- `dist/` в prod пересоздаётся: рабочие файлы проверок (`figma-to-site-geom` и т.п.) класть в `dist` нельзя насовсем, удалять после проверки.
- Проект вне корня сборщика: без `--root=<папка проектов>` сборщик его не найдёт.
