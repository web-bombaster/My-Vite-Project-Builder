# Структура вёрстки в проекте на verstka/vite: слои, стандарт, подражание, переиспользование

Содержание: 1. Слои · 2. Стандартная структура (scaffold) · 3. Эталоны и шаблон · 4. Подражание проекту · 5. Дерево решений · 6. Расширение без регрессий · 7. Антипаттерны

## 1. Слои

| Слой | Что это | Pug | Sass | JS |
|---|---|---|---|---|
| `base` | токены, шрифты, сброс, типографика, контейнер, утилиты | `blocks/head.pug` (мета, стили), `blocks/sourse.pug` | `base/_normalize`, `_fonts` (генерируется), `_vars`, `_mixins`, `_main` | — |
| `components` | примитивы и повторяющиеся элементы: кнопка, поле, тег, карточка, модалка | `components/<имя>.pug` (обычно `mixin`) | `components/_<имя>.scss` | `js/myscripts/<имя>.js` |
| `blocks` | самостоятельные части страницы: шапка, hero, отзывы, подвал | `blocks/<имя>.pug` (`include`) | `blocks/_<имя>.scss` | `js/myscripts/<имя>.js` |
| `data` | данные для миксинов и циклов (массивы/объекты) | `data/data-<тема>.pug` | — | — |
| `mixins` | Pug-миксины, рендерят разметку по данным | `mixins/<имя>.pug` | — | — |
| `pages` | карта страниц | `pages/index.pug` — ветки `if pageType` | `main.scss` подключает всё | — |

Слой `components` соответствует uikit/компонентам, `blocks` — секциям страниц. В `ivolga` именно так: `blocks/` (header, hero, reviews…), `components/` (button, burger, badges, slider-nav…), `data/` (data-reviews, data-faq…), `mixins/` (review-item, faq-item…).

## 2. Стандартная структура (создаёт `scripts/scaffold.py`)

Основа — шаблон `web-bombaster/simple-template-for-html-layout-on-gulp-and-pug`, приведённый к сборщику и эталону `ivolga`:

```
проект/
├─ .gitignore
├─ dist/                          ← результат --prod (не редактировать)
└─ src/
   ├─ assets/
   │  ├─ fonts/                   ← woff2: Семейство-Начертание.woff2 (один файл на все алфавиты)
   │  ├─ icons/                   ← svg для спрайта (id = имя файла, нужен viewBox)
   │  └─ images/                  ← jpg/png/webp/svg (продукт сам сделает webp+хеш)
   ├─ js/
   │  ├─ common.js                ← точка входа, // include модулей
   │  └─ myscripts/               ← свои модули
   ├─ libs/
   │  ├─ libs-includ.js           ← // include './../../dist/js/common.min.js' + склейка библиотек
   │  ├─ embla/ fslightbox/ inputmask/ (скачивает fetch_libs.py)
   │  └─ LIBS.json                ← зафиксированные версии (коммитить)
   ├─ pug/
   │  ├─ pages/index.pug          ← страницы через pageType
   │  ├─ blocks/                  ← head, header, footer, sourse, popup-form, video-modal, секции
   │  ├─ components/              ← button и др.
   │  ├─ data/                    ← данные миксинов
   │  └─ mixins/                  ← Pug-миксины
   └─ sass/
      ├─ main.scss                ← @use всех партиалов
      ├─ base/ (_normalize, _fonts, _vars, _mixins, _main)
      ├─ blocks/
      └─ components/ (_button, _popup, _form)
```

### Нейминг классов

- **Новый проект (стандарт скилла, `scaffold.py`) — БЭМ:** блок `hero`, элемент `hero__title`, модификатор `hero__title--accent` / `btn--ghost`; классы-утилиты (`.container`, `.visually-hidden`, `.h1`) отдельно. Селекторы по тегам в стилях блоков не используем.
- **Существующий проект — его нейминг.** `inventory.py` → `naming` (`bem` / `plain`) и примеры классов в `profile`. В проекте без БЭМ (например, `.reviews-title` вместо `.reviews__title`) пиши так же, как рядом; не переименовывай существующие классы и не смешивай две системы в одном проекте.
- **Заголовки** (`h1–h3`, `.h1–.h3`, заголовки карточек и секций) — с `text-wrap: balance;` (в базе `scaffold.py` уже у `.h1–.h3`; в эталоне `ivolga` — у `.h1` и `.h2`). Это убирает по одному «висячему» слову на последней строке; для длинных абзацев не применять.

Создание нового проекта:

```bash
python3 <SKILL_DIR>/scripts/scaffold.py <корень-сборщика>/<имя>            # + попапы/формы + embla, fslightbox, inputmask
python3 <SKILL_DIR>/scripts/scaffold.py <папка> --no-libs                  # без скачивания библиотек
python3 <SKILL_DIR>/scripts/scaffold.py <папка> --no-popups                # без слоя попапов/форм
python3 <SKILL_DIR>/scripts/add_popups.py <существующий проект>            # добавить слой попапов/форм в существующий
cd <сборщик> && node build.mjs --project=<имя>                             # dev
```

Скрипт не перезаписывает существующие файлы; лишнее из шаблона (ниже) не перенесено. Слой попапов и форм (`blocks/popup-form.pug`, `blocks/video-modal.pug`, `components/_popup.scss`, `components/_form.scss`, `js/myscripts/popups.js`) создаётся по умолчанию; его конвенции — `references/popups.md`.

### Отличия шаблона (simple-template-for-html-layout-on-gulp-and-pug) и что с ними сделано

Проверено сравнением файлов шаблона с `src` эталона `ivolga` и `lib/config.mjs` сборщика:

| В шаблоне | Проблема / несоответствие | В scaffold и правилах |
|---|---|---|
| `src/sass`, `main.scss`, партиалы `_` | соответствует сборщику | оставлено |
| `_var pageType = 'home';` и ветки `if pageType` в `index.pug` | сборщик это поддерживает | оставлено; добавлен комментарий про новую страницу |
| `src/sass/_mixins/_font-face.sass` (eot/woff/ttf) | устаревший миксин, шрифты генерирует сборщик | удалено |
| `src/sass/_mixins/_mixins.scss` с `@use "./../vars"` и `vars.$font-size-default` | нет такого файла/переменной — @use упадёт | удалено; миксины `hover`, `focus-ring` в `base/_mixins.scss` (брейкпоинты — явными числами в `@media`) |
| README: `src/assets/libs` для библиотек | сборщик копирует `src/libs` | только `src/libs` |
| README: `src/pug/bloks` | опечатка, папка `blocks` | `blocks` |
| нет `data/`, `mixins/` | эталон `ivolga` использует для карточек/списков | добавлены |
| desktop-first (`max-width: 992px`) | для новых проектов договорились mobile-first | база XS + `@media (min-width: …)` явными числами (без переменных/миксинов) |
| `main-home.pug` подключает `./../../../src/pug/components/button.pug` | хрупкий путь | `include ../components/button` из блока |
| `js/common.js` без `DOMContentLoaded` | ок; в `ivolga` инклюды внутри `DOMContentLoaded` | в scaffold — обёртка `DOMContentLoaded` как в `ivolga`; допустимы оба варианта, главное — единообразие в проекте |
| `libs-includ.js` с `// include './../../dist/js/common.min.js'` | верно | оставлено |

Шаблон в репозитории мы **не меняли** (по договорённости — доработки через scaffold; при желании пользователя можно синхронно поправить сам шаблон).

## 3. Эталоны и полезные приёмы

- **`ivolga` — основной образец**: BEM, `blocks/components/data/mixins`, CSS-переменные в `base/_vars.scss` (`:root { --color-…; --font-family }`), Sass-миксин (`_mixins.scss`), `.container` (`max-width: calc(1312px + 30px*2)`), утилиты `.h1/.h2/.h3`, `.sections-column`, `.section-grid`, `.visually-hidden`, `.no-scroll`, `head.pug` + `sourse.pug` отдельными блоками, `title` в head, слайдеры Swiper (в новых проектах — Embla), `src/js/myscripts/*.js` через `// include` в `common.js` внутри `DOMContentLoaded`.
- **`medvedi` — большой многостраничный проект на этом же сборщике**, полезные приёмы: слой попапов и форм обратной связи перенесён в скилл (`assets/popups/`, `references/popups.md` — `data-popup`, `data-form-*`, FetchIt, маска телефона);
  - `data/*.pug` и миксины подключаются в начале `index.pug` (`include ../data/site.pug`, `include ../mixins/icon.pug`) — доступны всем блокам;
  - карта мета `const pageMeta = { home: {title, desc}, … }` в `head.pug` по `pageType` — удобно для многих страниц;
  - отдельные модули `js/myscripts/*.js` с IIFE и `data-*` атрибутами, один `main.js` на интерактив;
  - `--no-webp` на этапе вёрстки (оговорено с заказчиком) — не дефолт;
  - свои аккуратные SVG-иконки инлайн-миксином `+icon(name)` — допустимая альтернатива спрайту для единичных иконок, но в новых проектах предпочитай спрайт сборщика.
  - **Не копировать**: шрифты с Google Fonts CDN в `head.pug` (временное решение, локальные лучше), `_fonts-custom.scss` в обход генератора.
- **`domra`** — вообще не проект сборщика (статический HTML/CSS/JS), брать оттуда структуру не нужно; могут пригодиться только идеи JS-поведения.

## 4. Подражание проекту (режим `project`)

1. `python3 <SKILL_DIR>/scripts/inventory.py <проект> --out spec/inventory.json` → `mode`, `profile`, `naming`, `importStyle`, `cssVars`, `js.commonIncludes`, `assets`.
2. Открой 2–3 существующих блока (`pug` + `sass` + js) и повтори: имена файлов, нейминг классов, подключение `@use`, медиазапросы (mobile-first или desktop-first), формат отступов, как оформлены данные и миксины.
3. Расхождение проекта со сборщиком (например, `src/scss`, libs в другом месте, странные шрифты) — **следуй проекту, а расхождение вынеси в отчёт**, не «исправляй» чужую структуру без просьбы.
4. Пустой проект (`mode: empty`) → создай каркас `scaffold.py` (или при наличии явного указания пользователя скопируй структуру другого проекта).

## 5. Дерево решений для блока макета

1. В проекте есть такой же компонент по назначению и виду → используй, ничего не создавай.
2. Есть похожий, отличия небольшие (цвет, размер, иконка, подпись, направление) → расширь его (модификатор/параметр), не копируй.
3. Явный примитив (кнопка, поле, тег, ссылка-стрелка, заголовок секции, модалка) → `components`.
4. Блок повторяется в макете 2+ раза или встречается на другой странице → `components`.
5. Уникальная секция страницы → `blocks`.
6. Повторяющиеся карточки/строки одного вида → `mixins/<item>.pug` + `data/<data-тема>.pug`; блок делает `each` и вызывает миксин (как `reviews.pug` + `review-item.pug` + `data-reviews.pug` в `ivolga`).

Компонент в Pug — `mixin button(text, href = '#', variant = '')`; параметры — данные/вариант, не CSS-значения. Стили компонента — `components/_button.scss` с модификатором `.btn--ghost`.

## 6. Расширение без регрессий

- Новый вид — модификатор или параметр со значением по умолчанию, сохраняющим прежний вид.
- Не меняй базовые значения общего партиала (отступы, цвета) — добавляй модификатор.
- Если блок из `blocks/` нужен второй странице — вынеси в `components/` целиком (pug + sass + js), обнови `@use` в `main.scss` и `include` в `index.pug`, поправь все места использования.
- После правки общего компонента открой 1–2 другие страницы и убедись, что вид не изменился.
- Макет в другой теме, чем проект (тёмный блок на светлом сайте): не перезаписывай глобальные токены — задай переменные блока в его партиале, общим компонентам добавь модификатор `--dark`.

## 7. Антипаттерны

- Копия компонента под другим именем вместо варианта.
- Новая страница отдельным `.pug` в `pages/` — сборщик её не соберёт.
- Правка `_fonts.scss` руками; шрифт-файл без начертания в имени; два файла одного начертания (Cyrillic/Latin).
- Стили секции в `main.scss` или в `_main.scss` вместо партиала блока; все медиазапросы пачкой в конце файла.
- Cсылки на Figma/CDN, base64-картинки в CSS, картинки `.webp` с тем же именем, что `.jpg`.
- `@import` вместо `@use` в новом проекте (в существующем — как принято в проекте).
- Правка файлов сборщика под проект (общий для всех проектов).
- `// include '…'` в JS-комментариях-примерах — сработает как настоящий include.
