# Vite-Builder

Сборщик для верстки сайтов на Vite. В основе — Pug и Sass, с поддержкой
многостраничности, include-скриптов и автоматической подготовки ассетов.

Подходит для:
- верстки лендингов;
- многостраничных сайтов;
- подготовки верстки к интеграции в CMS;
- небольших production-проектов.

## Основная идея

Один сборщик для всех проектов. Проекты лежат рядом с папкой `vite` в общей
папке-воркспейсе. Сборщик не зависит от их расположения и не требует
добавлять в проекты `package.json`, конфиги или менять исходники.

## Возможности

- ✔ Dev-режим с Vite dev-сервером и watch
- ✔ Live-reload при изменении pug/js/иконок и картинок
- ✔ CSS HMR: стили обновляются без перезагрузки страницы
- ✔ Компиляция Pug
- ✔ Автосборка всех страниц из одного `index.pug` через `pageType`
- ✔ SCSS/Sass и последняя версия `sass`
- ✔ Autoprefixer и PostCSS через пайплайн Vite
- ✔ Sourcemaps в dev
- ✔ Минификация CSS средствами Vite (Lightning CSS)
- ✔ Группировка одинаковых media queries
- ✔ Текстовая склейка JS-инклюдов и минификация через terser
- ✔ Автоматическая конвертация картинок в WebP с хешем в имени
- ✔ Подмена путей к картинкам в HTML и CSS по манифесту
- ✔ SVG-спрайт из отдельных иконок
- ✔ Автогенерация `@font-face` по файлам шрифтов
- ✔ Копирование сторонних библиотек

## Требования

- Node.js 20.19+ или 22.12+ (требование Vite 8)
- Установленные зависимости сборщика:

```bash
cd vite
npm install
```

## Запуск

Все команды выполняются из папки `vite`.

```bash
# dev-сервер + watch (по умолчанию http://localhost:3000)
node build.mjs --project=ivolga

# production-сборка в <проект>/dist
node build.mjs --project=ivolga --prod

# очистить <проект>/dist
node build.mjs --project=ivolga --clean
```

То же через npm-скрипты:

```bash
npm run dev -- --project=ivolga
npm run prod -- --project=ivolga
npm run clean -- --project=ivolga
```

Опции:

| Опция | Назначение |
|---|---|
| `--project=<имя>` | имя папки проекта (обязательно) |
| `--prod` | production-сборка |
| `--clean` | удалить `dist` |
| `--port=3000` | порт dev-сервера |
| `--host` | слушать на `0.0.0.0` |
| `--root=<папка>` | папка с проектами; по умолчанию — родитель папки `vite` |

Пример с другим корнем:

```bash
node build.mjs --project=my-site --root=/home/user/projects
```

### Корень проектов

Жёстко зашитого пути к папке с проектами нет. Корень вычисляется в
`vite/lib/config.mjs` от расположения самой папки `vite`.
По умолчанию проекты ищутся рядом с папкой `vite`.

`--project=my-site` задаёт только имя папки проекта внутри корня. Если проекты
лежат в другом месте (не рядом с vite), корень можно указать явно:

```bash
node build.mjs --project=my-site --root=/путь/к/папке/с/проектами
```

## Многостраничность (pageType)

Все страницы описываются в одном файле `src/pug/pages/index.pug`. Каждая
страница — отдельная ветка `if pageType === '...'`:

```pug
doctype html
html(lang="ru-RU")
	include ../blocks/head
	body#top
		//- Общие блоки — попадут на все страницы
		include ../blocks/header

		//- home - главная страница
		if pageType === 'home'
			include ../blocks/hero
			include ../blocks/advantages
			.sections-column
				include ../blocks/qa

		//- price - прайс
		if pageType === 'price'
			include ../blocks/hero-price
			.sections-column
				include ../blocks/price-tabs

		//- Общие блоки для всех страниц
		include ../blocks/footer
		include ../blocks/mobile-menu
		include ../blocks/popup-form
		include ../blocks/sourse
```

Объявлять `pageType` вручную не нужно: сборщик сам находит все ветки
`if pageType === '...'` и для каждой подставляет свой `pageType`, собирая
отдельный HTML.

Для примера выше на выходе получится:

```text
home  → dist/index.html
price → dist/price.html
```

Если в `index.pug` нет ни одной ветки `pageType`, файл собирается как одна
страница `dist/index.html`.

### Правила

- **Общие блоки** (`header`, `footer`, `mobile-menu`, `popup-form`, `sourse`)
  держите **вне** `if` — тогда они попадут на каждую страницу.
- **Блоки конкретной страницы** держите **внутри** её `if` — они попадут
  только в этот вариант.
- Закомментированная ветка (`//- if pageType === 'about'`) не собирается.
- В консоли при сборке выводится список собранных файлов:

```text
PAGES: index.html, price.html
```

### Как добавить новую страницу

1. Добавьте в `index.pug` ветку с новым типом:

```pug
//- contacts - контакты
if pageType === 'contacts'
	include ../blocks/hero-contacts
```

2. При необходимости задайте имя выходного файла в `vite/lib/config.mjs`
   (`html.pageNames`). По умолчанию `home` → `index.html`, остальные
   типы → `<pageType>.html`.

3. Запустите сборку — новая страница появится в `dist` автоматически.

### Заголовки и мета

Блок `head` общий для всех страниц. Чтобы у страниц были разные заголовки,
добавьте в `head.pug` условие по `pageType`:

```pug
title= pageType === 'price' ? 'Прайс — «Компания»' : '«Компания» — главная'
```

Длинное выражение можно вынести в отдельный блок:

```pug
-
	const title = pageType === 'price'
		? 'Прайс — «Компания»'
		: '«Компания» — главная';
title= title
```

## Режимы сборки

### DEV (без `--prod`)

- Запускается Vite dev-сервер, по умолчанию на `http://localhost:3000`.
- Файлы раздаются из `src/`; `dist/` не создаётся и не изменяется.
- Pug компилируется на лету при запросе страницы.
- CSS собирается через Vite `preprocessCSS`: Sass + PostCSS (autoprefixer,
  группировка media queries) + sourcemap.
- JS-инклюды склеиваются на лету.
- Картинки, шрифты и библиотеки раздаются из `src/`.
- SVG-спрайт генерируется и раздаётся по тому же пути, что и в prod.
- Работает watch. Изменения Sass и шрифтов обновляют CSS без перезагрузки
  страницы (CSS HMR). Изменения Pug, JS, библиотек, иконок и картинок
  вызывают полную перезагрузку.
- При изменении шрифтов автоматически обновляется `src/sass/base/_fonts.scss`,
  при изменении иконок — SVG-спрайт.
- URL в разметке остаются обычными: `css/main.min.css`, `js/scripts.min.js`,
  `libs/...`, `assets/...`. Dev-сервер отдаёт их по этим адресам, поэтому
  менять пути в проекте не нужно.

### PROD (`--prod`)

- Полностью пересоздаёт `<проект>/dist`.
- Порядок сборки:
  1. очистка `dist`;
  2. генерация `@font-face` (`src/sass/base/_fonts.scss`);
  3. SVG-спрайт, шрифты, библиотеки;
  4. картинки: WebP + хеш + манифест;
  5. CSS: Sass → Vite PostCSS (autoprefixer, группировка media queries) →
     минификация Lightning CSS;
  6. JS: склейка include-файлов → terser;
  7. HTML: Pug для всех страниц + подмена путей к WebP/хешам.
- Sourcemaps в prod не создаются.
- После сборки всё содержимое `dist` готово к выкладке.

## CSS

- Исходник: `src/sass/main.scss`. Партиалы подключаются через `@use`.
- Sass компилируется актуальной установленной версией `sass` (в проекте
  сейчас 1.108.2).
- В dev CSS собирается через Vite (`preprocessCSS`), поэтому работает
  SCSS-sourcemap.
- В prod CSS проходит через Vite build: PostCSS + минификация Lightning CSS.
- Autoprefixer и группировка медиазапросов настроены в `vite/lib/vite-css.mjs`
  и работают внутри `css.postcss` Vite.
- Встроенной группировки медиазапросов у Vite нет, поэтому используется
  PostCSS-плагин `postcss-sort-media-queries`. Он объединяет одинаковые
  медиазапросы и сохраняет их исходный порядок.
- `build.cssTarget` задан консервативно (`chrome100`, `firefox100`,
  `safari15`, `edge100`): Lightning CSS не переводит `max-width` в
  современный синтаксис `width<=...` и сохраняет нужные префиксы.
- CSS может быть оптимизирован минификатором: объединение одинаковых правил,
  замена длинных записей короткими, удаление устаревших префиксов. Это
  нормально и не меняет результат отображения.

## JS

- Подключение своих скриптов: `src/js/common.js`.
- Подключение библиотек: `src/libs/libs-includ.js`.
- Директивы включения — только в таком виде:

```js
// include './../js/myscripts/helpers.js'
```

- Строки `//- include '...'` **не обрабатываются** и остаются в коде как
  обычный комментарий.
- Файлы склеиваются текстом, а не как ES-модули. Не используйте `import` /
  `export` во включаемых скриптах: код попадает в один общий файл.
- При сборке сначала собирается `common.min.js`. Если `libs-includ.js`
  подключает `dist/js/common.min.js`, сборщик подставляет свежий результат,
  а не старый файл из `dist`.
- В dev включённые файлы не минифицируются.
- В prod результат минифицируется terser.
- Выходные файлы:
  - `dist/js/common.min.js`
  - `dist/js/scripts.min.js`
- В разметке обычно подключается `js/scripts.min.js`.

## Изображения

- Исходники: `src/assets/images/`.
- В dev раздаются как есть.
- В prod:
  - `jpg`, `jpeg`, `png` конвертируются в `webp` с качеством 80;
  - к имени добавляется md5-хеш (10 символов), например
    `hero-a8c365f96b.webp`;
  - создаётся `dist/rev/rev-manifest.json`;
  - пути в HTML и CSS заменяются на хешированные WebP-файлы.
- В Pug и Sass указывайте обычные исходные пути:

```pug
img(src="assets/images/hero.jpg", alt="")
```

```scss
.hero {
	background-image: url('../assets/images/hero.jpg');
}
```

В prod оба пути будут заменены на `assets/images/hero-<hash>.webp`.

**Важно:** не используйте одинаковые имена для разных форматов в
`src/assets/images/`. Например, `hero.jpg` и `hero.webp` одновременно дадут
один ключ `assets/images/hero.webp` в манифесте и конфликт.

## SVG-спрайт

- Иконки складываются в `src/assets/icons/`.
- Из них собирается символьный спрайт
  `dist/assets/icons/symbol/sprite.svg`.
- В dev спрайт генерируется и раздаётся по тому же адресу.
- Если добавили `basket.svg`, в Pug используйте:

```pug
svg.icon
	use(href="assets/icons/symbol/sprite.svg#basket")
```

## Шрифты

- Шрифты складываются в `src/assets/fonts/` в формате `woff2`.
- Сборщик сканирует папку и автоматически генерирует
  `src/sass/base/_fonts.scss` с правилами `@font-face`.
- Имя файла определяет семейство, насыщенность и стиль:
  `OpenSans-SemiBold.woff2` → `font-family: "OpenSans"`, `font-weight: 600`.
- Поддерживаются `Thin`, `ExtraLight`, `Light`, `Regular`, `Medium`,
  `SemiBold`, `Bold`, `ExtraBold`, `Black`, а также `Italic`.
- Файл `_fonts.scss` генерируется сборкой — не редактируйте его вручную.
- В prod копируются только `woff2`-файлы.

## Библиотеки

- Сторонние библиотеки лежат в `src/libs/`.
- В prod папка целиком копируется в `dist/libs/`.
- В dev файлы раздаются по адресам `/libs/...`.
- В разметке подключайте их обычными тегами:

```pug
link(href="libs/swiper/swiper-bundle.min.css" rel="stylesheet")
script(src="libs/swiper/swiper-bundle.min.js")
```

- Для склейки нескольких библиотечных скриптов используйте
  `src/libs/libs-includ.js` с директивами `// include`.

## Структура dist

```text
dist/
├─ index.html
├─ price.html
├─ css/
│   └─ main.min.css
├─ js/
│   ├─ common.min.js
│   └─ scripts.min.js
├─ assets/
│   ├─ fonts/
│   ├─ icons/
│   │   └─ symbol/sprite.svg
│   └─ images/
├─ libs/
└─ rev/
    └─ rev-manifest.json
```

## Рекомендуемая структура проекта

```text
├─ dist/    ← сюда собирается production
├─ src/
│   ├─ assets/
│   │   ├─ fonts/      ← woff2-шрифты
│   │   ├─ icons/      ← svg-иконки для спрайта
│   │   └─ images/     ← обычные картинки
│   ├─ js/
│   │   ├─ myscripts/  ← отдельные скрипты
│   │   └─ common.js   ← подключает скрипты через // include
│   ├─ libs/
│   │   └─ libs-includ.js  ← подключает библиотечные скрипты
│   ├─ pug/
│   │   ├─ blocks/      ← самостоятельные блоки страниц (header, hero, footer…)
│   │   ├─ components/  ← переиспользуемые компоненты (button, badge, burger…)
│   │   ├─ data/        ← данные для миксинов: массивы и объекты
│   │   ├─ mixins/      ← pug-миксины, рендерят разметку по данным
│   │   └─ pages/
│   │       └─ index.pug   ← все страницы через pageType
│   └─ sass/
│       ├─ base/
│       │   ├─ _fonts.scss
│       │   ├─ _main.scss
│       │   ├─ _normalize.scss
│       │   └─ _vars.scss
│       ├─ blocks/      ← стили блоков
│       ├─ components/  ← стили компонентов
│       └─ main.scss
├─ .gitignore
└─ README.md
```

### Папки Pug

- `blocks/` — самостоятельные части страницы: `header`, `hero`, `footer`,
  `reviews`. Подключаются в `pages/index.pug`; могут быть как общими для всех
  страниц, так и относиться к конкретной ветке `pageType`.
- `components/` — небольшие переиспользуемые элементы: кнопки, бейджи,
  бургер, теги. Внутри блоков и миксинов подключаются через `include`.
- `data/` — данные для шаблонов: массивы и объекты. Подключаются через
  `include ../data/...` и перебираются в блоках или миксинах через `each`.
- `mixins/` — Pug-миксины: функции, которые принимают данные и возвращают
  разметку. Позволяют не дублировать однотипные карточки и элементы.

Обычно `data/` и `mixins/` работают в связке: в `data/` лежит массив, в
`mixins/` — миксин для одного элемента, а блок подключает данные и вызывает
миксин в цикле.

## Как устроен сборщик

```text
vite/
├─ build.mjs        ← CLI: dev / prod / clean
├─ lib/
│   ├─ config.mjs   ← пути, имена файлов, pageNames
│   ├─ dev.mjs      ← dev-сервер, раздача CSS/JS/ассетов, watch
│   ├─ prod.mjs     ← production-пайплайн
│   ├─ pages.mjs    ← поиск pageType и компиляция Pug
│   ├─ css.mjs      ← Sass и обработка URL в CSS
│   ├─ vite-css.mjs ← PostCSS-настройки Vite (autoprefixer, media queries)
│   ├─ js.mjs       ← склейка include-скриптов и terser
│   ├─ images.mjs   ← WebP, хеши, манифест, подмена путей
│   ├─ sprite.mjs   ← SVG-спрайт
│   ├─ fonts.mjs    ← генерация @font-face
│   └─ utils.mjs    ← вспомогательные функции
├─ package.json
└─ README.md
```

- В dev Vite-сервер используется как основа: к нему добавлены обработчики
  страниц, CSS, JS, библиотек, картинок и спрайта. Для live-reload и
  CSS HMR используется штатный клиент Vite.
- В prod запускается Vite build: он собирает CSS через PostCSS и Lightning CSS.
  Pug, include-скрипты, WebP, хеши и SVG-спрайт выполняются отдельными
  шагами сборщика.
- Служебный кеш сборщика хранится в `vite/.cache/` и не попадает в проекты.
- В проекте не требуется `package.json`, `vite.config.*` или другие файлы
  сборки.

## Важные замечания

- В dev `dist/` не пишется: страницы и ассеты отдаются из `src/`.
  Если нужен готовый `dist`, запускайте `--prod`.
- В dev CSS обновляется без перезагрузки страницы: Vite подменяет
  `<link>` на `/css/main.min.css` с новым timestamp. Это работает потому,
  что все Sass-партиалы собираются в один `main.min.css`. Отдельных
  CSS-модулей на каждый блок нет; при необходимости стили можно разбить
  на несколько CSS-входов, но это изменит структуру проекта.
- Для Pug, JS, иконок и картинок HMR-границ нет: эти изменения вызывают
  полную перезагрузку страницы.
- В исходники проекта сборка пишет только `src/sass/base/_fonts.scss`
  (и только когда меняется набор шрифтов). Это сгенерированный файл.
- Все страницы собираются в корень `dist`. Пути в разметке
  (`css/...`, `js/...`, `libs/...`, `assets/...`) рассчитаны на страницы
  в корне.
- `//- include` в JS — обычный комментарий, он не склеивает файлы.
- Не используйте ES-модули (`import`/`export`) в склеиваемых скриптах:
  это обычная текстовая сборка, а не бандлинг модулей.
- Если меняете имена выходных файлов (`css/main.min.css`, `js/scripts.min.js`),
  обновите их в `vite/lib/config.mjs` и в разметке проекта.
- CSS в prod может отличаться от dev не только минификацией, но и
  оптимизациями Lightning CSS (объединение правил, короткие записи).
  Это ожидаемое поведение.
