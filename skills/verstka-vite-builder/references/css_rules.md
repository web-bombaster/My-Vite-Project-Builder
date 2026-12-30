# Figma → Sass в проекте verstka/vite: правила перевода

Содержание: 1. Таблица Figma → CSS/Sass · 2. Брейкпоинты и сетка · 3. Типовые блоки · 4. Порядок в партиале · 5. Частые ошибки · 6. Чек-лист

Спецификация секции (`export_spec.js`) — компактное дерево Figma. Переводи механически по таблице, а не «на глаз по скриншоту». Единицы в Sass-партиалах — как принято в проекте (в `ivolga` — px/rem; в новом проекте можно px и `clamp()`).

## 1. Таблица (переводи механически)

| Спецификация | CSS/Sass |
|---|---|
| `L: 'row'` / `'col'` | `display: flex; flex-direction: row / column` |
| `gap: 24` | `gap: var(--space-24)` или `gap: 24px` (если токена нет — добавь в `_vars.scss`) |
| `p: [t,r,b,l]` | `padding: t r b l` |
| `jc: min/center/max/space_between` | `justify-content: flex-start/center/flex-end/space-between` |
| `ai: min/center/max/baseline` | `align-items: flex-start/center/flex-end/baseline` (в Figma `stretch` = у детей `sh:'fill'` в row или `sw:'fill'` в col) |
| `wrap: 16` | `flex-wrap: wrap; row-gap: 16px` |
| ребёнок `sw:'fill'` в row | `flex: 1 1 0; min-width: 0` |
| ребёнок `sw:'fill'` в col | `align-self: stretch` (ширина 100%) |
| ребёнок `sh:'fill'` в row | `align-self: stretch` |
| ребёнок `sh:'fill'` в col | `flex: 1 1 0; min-height: 0` |
| `sw:'hug'` | ширина auto (`flex: 0 0 auto`) |
| `sw:'fixed'` | `width: Wpx; flex: none` (только иконки, аватары, логотипы, карточки слайдера) |
| `maxW` / `minW` / `minH` | `max-width` / `min-width` / `min-height` |
| `abs: [x,y]` | `position: absolute` от родителя (`position: relative` у родителя); только декор |
| `r` | `border-radius` (массив: tl tr br bl) |
| `bg: 'var(--…)'` / `#hex/NN%` | `background-color` (`color-mix(in srgb, X NN%, transparent)` или rgba) |
| `bg: 'image:fill'` | `<img>` с `object-fit: cover` (контент) или `background: url('../assets/images/…') center/cover` (фон секции) — в Sass путь исходный, сборщик сам сделает WebP+хеш |
| `bd: '1px var(--…)'` | `border: 1px solid …` |
| `sh2` | `box-shadow` |
| `clip: true` | `overflow: hidden` (слайдеры, скруглённые медиа) |
| текст `f: [семейство, начертание, кегль, интерлиньяж, трекинг]` | `font-family; font-weight (Regular 400, Medium 500, SemiBold 600, Bold 700); font-size; line-height; letter-spacing` |
| `al: center/right` | `text-align` |
| `seg` (цветные фрагменты) | `<span class="accent">` внутри текста, не отдельный блок |
| `fixedText: true` | ограничение строк только если задумано (превью отзыва): `display:-webkit-box; -webkit-line-clamp:N; overflow:hidden` |
| `icon: true` | одноцветная → `use(href="assets/icons/symbol/sprite.svg#имя")` + `fill: currentColor`; цветная/иллюстрация → `<img src="assets/images/…">` |
| экземпляр `comp: 'Card/Price'` | класс `.card-price`; варианты `props` → модификаторы `.card-price--pinned` |
| переносы строк `\n` / U+2028 | обычный пробел (переносит браузер); `<br>` только если перенос смысловой (адрес, стих) |

## 2. Брейкпоинты и сетка

- **Новый проект — mobile-first** (договорённость): база = XS, дальше только `@media (min-width: …)` для смены раскладки (колонки, направление, бургер). Брейкпоинты Dev-файла: 620 / 768 / 992 / 1200 / 1600. **Пиши их явными значениями прямо в медиазапросе** — `@media (min-width: 992px) { … }` — без Sass-переменных и миксинов-обёрток: разрешение сразу видно в коде.
- **Существующий проект — как в нём**: `ivolga` — desktop-first (`@media screen and (max-width: 992px/768px/600px)`), `medvedi` — clamp/переменные; не ломай конвенцию проекта.
- Брейкпоинт в макете — **момент переключения раскладки**, а не фиксированная ширина. Между брейкпоинтами страница тянется:

```scss
:root {
	--container: 1312px;                         // максимум контента (в ivolga 1312 + поля 30 = 1372)
	--gutter: clamp(16px, 4vw, 30px);            // поля плавно
	--h1: clamp(26px, 2vw + 16px, 40px);         // кегли заголовков плавно между кадрами
}
.container {
	width: 100%;
	max-width: calc(var(--container) + var(--gutter) * 2);
	margin-inline: auto;
	padding-inline: var(--gutter);
}
```

- Формула `clamp(min, a·vw + b, max)` — по двум кадрам: ширина кадра → размер, решить прямую. Так размеры совпадают на ширинах кадров и плавно меняются между ними.
- В медиазапросах **не переопределяй** `--container`, поля и кегли числами из кадра — только раскладку (`grid-template-columns`, `flex-direction`, показ/скрытие). Исключение — если в существующем проекте канон другой (ivolga).
- Ширины блоков — `%`, `fr`, `flex`, `max-width`; фиксированные px — у иконок, логотипов, карточек слайдера.
- **Заголовки — `text-wrap: balance;`** (`h1–h3`, `.h1–.h3`, заголовки карточек/секций): браузер сам балансирует длину строк, убирая «висячие» слова. В токенах/базе (`base/_main.scss`) правило уже стоит у `.h1–.h3`; на именованных заголовках блоков (`.hero__title`, `.reviews-top h2`) дублируй `text-wrap: balance`, если это не `.h1/.h2/.h3`. Для длинных абзацев balance не нужен (ограничение по числу строк), только заголовки.

## 3. Типовые блоки

- **Шапка:** `header` с логотипом (`a href="index.html"`/`"/"`), телефоном (`a href="tel:+7…"`), кнопкой. Бургер — `button` с `aria-expanded`, `aria-controls`; меню — отдельный блок (`blocks/mobile-menu.pug`), открытие классом/атрибутом на `body` или меню.
- **Hero:** один `h1` на страницу; фото `img(..., fetchpriority="high", alt="")` — сборщик не повесит на него `loading="lazy"`.
- **Сетки карточек:** `display: grid; grid-template-columns: repeat(N, 1fr)` по брейкпоинту или flex+wrap как в макете. Карточки одной высоты (`align-items: stretch`), кнопка у низа (`margin-top: auto` при `display:flex; flex-direction:column`).
- **Слайдер:** Embla (`js_patterns.md`), ширина слайда и `gap` — в Sass, не в JS; место под точки занято заранее.
- **Квиз и модалки:** разметка всех шагов/окон в Pug (скрыты `hidden`), тексты из страницы «Состояния». Модалка — `.modal[hidden]` или `<dialog>`.
- **Формы:** `form(data-form="callback", action="#", novalidate)`, поля с `name`, `autocomplete`, `type="tel"`, `required`; чекбокс согласия со ссылкой на политику; кнопка `type="submit"`.
- **Видео:** превью-картинка + кнопка play; ссылка в `data-video` (нет в макете — `#` и в отчёт).
- **Иконки:** спрайт сборщика (`use`), цвет — `fill: currentColor`; для цветных логотипов — `<img>` из `assets/images`.

## 4. Порядок в партиале блока

```scss
@use '../base/vars' as *;
@use '../base/mixins' as *;

.hero { … }
.hero__title { … }
.hero__pic { … }

// медиазапросы этого блока — сразу после его правил, по возрастанию min-width
@media (min-width: 768px) {
	.hero__row { … }
}
@media (min-width: 1200px) {
	.hero__title { … }
}
```

- Один блок макета = `blocks/_<имя>.scss`, компонент = `components/_<имя>.scss`. Все партиалы подключаются в `src/sass/main.scss` через `@use` в порядке базы → компоненты → блоки страницы.
- Медиазапросы блока — рядом с ним, по возрастанию, а не пачкой в конце файла.
- Вложенность Sass — не глубже 3 уровней; `!important` не нужен (кроме сброса/утилит).
- Токены: цвета/шрифты/радиусы/отступы из `_vars.scss` (в `ivolga` — CSS-переменные `--color-*`, `--font-family`). Нет токена под значение макета — добавь в `_vars.scss`, не пиши магическое число в партиале.
- Сброс стилей — `base/_normalize.scss` (в сборщике нет автоподключения; если проекта нет — `scaffold.py` создаёт сброс с `:where()`, чтобы не перебивать классы). Недостающее допиши туда, оборачивая селекторы со специфичностью в `:where()`.

## 5. Частые ошибки

| Ошибка | Как правильно |
|---|---|
| Кегль/интерлиньяж из XS остался на десктопе (16/20 вместо 19/24) | на каждом брейкпоинте, где `f` текста меняется, переопредели `font-size`/`line-height` или `clamp()` |
| `line-height: normal` / в `em` | интерлиньяж в px из `f[3]` (Figma «auto» ≈ 1.2–1.3; сверь `pp_diff`) |
| `min-height`/`height` карточки из Figma | высота от содержимого; одна высота ряда — `align-items: stretch` |
| Кнопка HUG растянута (`flex: 1`, `width: 100%`) | `flex: none`, ширина от паддингов и текста |
| Фото с фиксированной высотой из одного кадра | `aspect-ratio: w / h` кадра, на других брейкпоинтах свой |
| Паддинг + `width` без `box-sizing: border-box` | глобально `*, *::before, *::after { box-sizing: border-box }` (или `inherit` при `html {box-sizing:border-box}`) |
| Иконка 24 в обёртке 28 | размер из `B … icon` геометрии |
| Рамка 1px + паддинг 20 из макета | фактический паддинг = макет − толщина рамки (иначе блок на 2px выше) |
| Общие медиазапросы в конце файла | у каждого блока сразу после его правил |
| Путь к картинке в Sass «от партиала» (`../../assets/...`) | В итоговом CSS `url()` остаётся как написан: CSS лежит в `/css/main.min.css`, поэтому пиши `url('../assets/images/x.jpg')` (как в `ivolga`), даже если партиал во вложенной папке. Dev сам развернёт в `/assets/...`, prod подставит WebP+хеш |

## 6. Чек-лист перед сдачей вёрстки

- [ ] `check_build.py <проект>` без ошибок (исходники + prod `dist`).
- [ ] На каждом брейкпоинте макета: нет горизонтальной прокрутки, битых картинок, текста за пределами блока (`browser_checks.js`).
- [ ] `pp_diff` / `pp_all` (если есть Dev-файл Figma): расхождения ≤ 2px или объяснены в отчёте; сначала правятся кегли/интерлиньяжи, потом поля контейнера, потом отступы блоков сверху вниз.
- [ ] Prod-вид на 2–3 ширинах совпадает с dev (группировка медиазапросов и Lightning CSS не поменяли каскад).
- [ ] Интерактив пройден кликами по списку «компонент → поведение».
- [ ] Нет ссылок `figma.com`, CDN-картинок/шрифтов, временных файлов; `spec/` и рабочие папки не в коммите.
