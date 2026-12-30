# Попапы и формы обратной связи (готовый слой скилла)

Содержание: 1. Файлы и подключение · 2. Разметка и триггеры · 3. Контекст из кнопки (data-form-*) · 4. Ядро и события · 5. Второй попап, вторая форма, видео · 6. Стили и токены · 7. FetchIt / FormIt (интеграция) · 8. Правила и ограничения

Слой лежит в `<SKILL_DIR>/assets/popups/`. В новом проекте его создаёт `scaffold.py` (отключается `--no-popups`), в существующий добавляет `python3 <SKILL_DIR>/scripts/add_popups.py <проект>` (файлы не перезаписывает, подключения добавляет один раз).

## 1. Файлы и подключение

| Файл в проекте | Что это |
|---|---|
| `src/pug/blocks/popup-form.pug` | попап с формой (`.popup`), включается в `pages/index.pug` вне веток `pageType` |
| `src/pug/blocks/video-modal.pug` | попап с видео (`.video-modal`) — пример второго попапа |
| `src/sass/components/_popup.scss` | раскладка `.popup` и `.video-modal`, мобильный нижний лист, скроллбар, `prefers-reduced-motion` |
| `src/sass/components/_form.scss` | `.field`, `.checkbox`, `.honeypot`, `.form__error`, `.form-success` — работают и вне попапа |
| `src/js/myscripts/popups.js` | один файл, секции: ядро попапов · форма · маска телефона · видео · FetchIt |

Подключение (это же делает `scaffold.py` / `add_popups.py`):

- `pages/index.pug`: `include ../blocks/popup-form` и `include ../blocks/video-modal` — после `footer`, до `sourse`, **вне** веток `pageType`;
- `sass/main.scss`: `@use "components/popup";` и `@use "components/form";`;
- `js/common.js`: `// include './myscripts/popups.js'` (внутри `DOMContentLoaded` или вне — модуль сам дожидается DOM для генерации id).

## 2. Разметка и триггеры

Триггер открытия — любой элемент (обычно `button` или `a`):

```pug
button.btn(type="button", data-popup="form", data-form-topic="Заявка из шапки", data-form-source="header", data-form-button="header-cta") Заказать звонок
```

| Атрибут | Где | Назначение |
|---|---|---|
| `data-popup="<id>"` | триггер | id попапа; ищется `[data-popup-id="<id>"]` |
| `data-popup-id="<id>"` | контейнер попапа | однозначный id попапа (без HTML-`id`) |
| `data-popup-close` | оверлей, крестик, кнопка «Отмена» | закрывает ближайший `[data-popup-id]` |
| `data-popup-class="popup--wide"` | триггер | класс(ы) через пробел, добавляются попапу при открытии и снимаются при закрытии |
| `data-video="https://…/embed/…"` | триггер | src для `iframe[data-video-frame]` в попапе |
| `data-form-<поле>="…"` | триггер | значения скрытых полей формы (см. §3) |
| `data-popup-title` | заголовок в диалоге | JS выдаст ему `id` и свяжет с `role="dialog"` через `aria-labelledby` |
| `data-autofocus` | поле/кнопка | куда поставить фокус при открытии (иначе — первое поле формы, потом первый фокусируемый) |

Попап в разметке (упрощённо; полностью — `assets/popups/popup-form.pug`):

```pug
.popup(data-popup-id="form", aria-hidden="true")
	.popup__overlay(data-popup-close)
	.popup__dialog(role="dialog", aria-modal="true")
		button.popup__close(type="button", aria-label="Закрыть", data-popup-close) ×
		.popup__body
			h2.popup__title(data-popup-title) Оставить заявку
			form.form(action="#", method="post", data-form, novalidate)
				…
```

- В разметке **нет фиксированных `id`** (`popup-name`, `popup-title`, `popup-form` и т. п.): попап адресуется `data-popup-id`, поля — `data-field`/`data-error`. При загрузке JS сам выдаёт уникальные `id` полям, ошибкам, `.form__error` и заголовку диалога и прописывает `aria-describedby` / `aria-labelledby` (`field-1`, `field-1-error`, `popup-title-1`, `form-error-1`).
- Связь label с полем — обёрткой `<label class="field" data-field="name">…<input …></label>` (без `for`/`id`). `name` у полей обязателен — его читают FormIt/FetchIt.
- Поля формы: `[data-field="<имя>"]` (обёртка `.field` или `.checkbox`), внутри `input/textarea/select` и ошибка `[data-error="<имя>"]` с `aria-live="polite"`. Общая ошибка — `[data-validation-error]`, экран успеха — `.form-success[data-success]`.
- Honeypot: `input[name="website"]` в `.honeypot` (`tabindex="-1"`, `autocomplete="off"`).

## 3. Контекст из кнопки (`data-form-*`)

Скрытые поля формы помечены `data-form-field="<имя>"`. При каждом открытии попапа JS проходит по ним и подставляет значения:

| Поле | Как заполняется |
|---|---|
| любое `data-form-field="source"` | `data-form-source="…"` на триггере (`data-form-<имя>` → `dataset.form<Имя>`); нет атрибута — значение не трогается |
| `topic` | `data-form-topic` на триггере, иначе `«Заявка с сайта»` |
| `page` | `window.location.href` (авто) |
| `ts` | ISO-время: при открытии и **заново на `submit`** (capture-фаза, раньше FetchIt) — это время отправки |

- Встроенные авто-поля распознаются по имени (`topic`, `page`, `ts`); можно задать явно `data-form-auto="page|ts|topic"` (например, для поля `url` с `data-form-auto="page"`).
- Дополнительные поля: в форме `<input type="hidden" name="source" data-form-field="source">`, на кнопке `data-form-source="header"`, `data-form-button="header-cta"`. Имя с дефисом (`data-form-field="utm-source"`) маппится на `data-form-utm-source`.
- При каждом открытии форма сбрасывается: `form.reset()`, снятие `is-invalid`/`aria-invalid`, очистка ошибок и `.form__error.is-visible`, снятие `is-success` с попапа; затем заполняются скрытые поля.
- `.form` вне попапа (например, на странице контактов) работает так же по стилям и FetchIt; для экрана успеха оберните форму и `.form-success` в `.form-wrap` (ему добавится `is-success`).

## 4. Ядро и события

- Один открытый попап за раз: открытие нового закрывает предыдущий. `is-open` + `aria-hidden` на попапе, `body.is-locked` держится, пока открыт попап или `.mobile-menu.is-open`.
- Focus trap по `Tab`, закрытие по `Escape`, возврат фокуса на триггер (при переключении попапов — на исходный триггер).
- При открытии попапа, если открыто `.mobile-menu.is-open`, ядро нажимает `[data-menu-close]` внутри него (или снимает класс) — меню и попап не открыты одновременно.
- События (всплывают от элемента попапа): `popup:open` и `popup:close`, `detail: { popup, trigger }`. На них подписаны фичи (форма, видео); новую фичу (например, карту или календарь) подключай так же — `document.addEventListener('popup:open', …)` и проверка разметки внутри `detail.popup`, ядро не трогай.
- Legacy-атрибуты (`data-popup-open`, `data-video-open`, `data-video-close`) не поддерживаются.

## 5. Второй попап, вторая форма, видео

- **Второй попап:** скопируй разметку с другим `data-popup-id="callback"` (и, при желании, другой формой) и вызывай `data-popup="callback"`. Ядро и формы ищут всё внутри своего попапа/формы, поэтому две формы на странице не конфликтуют (id генерируются уникальные).
- **Видео:** `blocks/video-modal.pug` + кнопка `button(type="button", data-popup="video", data-video="https://www.youtube.com/embed/ID")`. При открытии в `iframe[data-video-frame]` ставится `src`, при закрытии атрибут снимается (видео останавливается). В модалке есть оверлей с `data-popup-close`, крестик, `aria-label` — доступность как у формы.
- **Свой тип контента:** не добавляй ветки в ядро — подпишись на `popup:open`/`popup:close`.

## 6. Стили и токены

- Два независимых партиала: `_popup.scss` (попапы, `.video-modal`) и `_form.scss` (форма — переиспользуется вне попапа). `_popup.scss` не зависит от `_form.scss`; `_form.scss` можно подключать без попапов.
- Токены заданы локально и берут значения из общих с fallback:

```scss
--popup-overlay / --popup-bg / --popup-text / --popup-muted / --popup-border / --popup-accent
--popup-radius / --popup-shadow / --popup-z / --popup-transition
--form-text / --form-muted / --form-bg / --form-border / --form-accent / --form-error
--form-radius / --form-field-height / --form-font-size
```

Они ссылаются на `--color-text`, `--color-bg`, `--color-accent`, `--color-gray`, `--color-divider`, `--color-error`, `--radius`, `--radius-sm` (в `scaffold.py` эти переменные есть в `base/_vars.scss`) и имеют нейтральные значения по умолчанию. Переопредели `--popup-*` / `--form-*` в своём партиале или на конкретном попапе/форме, не трогая общие токены.
- Mobile-first: база — нижний лист (`align-items: end`, скруглённые верхние углы, `max-height: 94dvh`), с `768px` — центрированный диалог (`min-width: 768px`). Прокрутка внутри `.popup__body` (`overscroll-behavior: contain`, тонкий скроллбар).
- Успех: `.popup.is-success` (или `.form-wrap.is-success`) скрывает `.form[data-form]`, показывает `.form-success`; у попапа дополнительно скрывается `.popup__descr`.

## 7. FetchIt / FormIt (MODX Revo) — интеграция

В стартере разметка чистая (без Fenom), `action="#"`, `novalidate`, клиентской валидации нет. Для интеграции:

1. В `form` подставьте `action="[[~[[*id]]]]"` (или адрес обработчика FetchIt), подключите FetchIt на странице; в Pug-чанке можно добавить плейсхолдеры `value="[[!+fi.name]]"` и `[[!+fi.error.name]]` внутри `.field__error` (сервер вернёт значения и ошибки FormIt).
2. Для чекбокса согласия в FormIt нужен скрытый `input(type="hidden", name="consent", value="")` перед чекбоксом `name="consent" value="1"` и `checked` из `[[!+fi.consent:is=`1`:then=` checked`]]` (JS-слой только исключает hidden-инпуты из поиска ошибок и не трогает эту разметку).
3. Обработчики событий уже в `popups.js` (работают для любой `form[data-form]`, не только в попапе):
   - `fetchit:error`, `detail = { form, response: { data: { <name>: "текст" }, message } }` — перерисовывает ошибки: `.field/.checkbox.is-invalid`, `aria-invalid="true"`, текст в `[data-error]` нужного поля, общее сообщение в `[data-validation-error].is-visible`;
   - `fetchit:success`, `detail = { form }` — добавляет `is-success` попапу (или ближайшему `.form-wrap`), форма скрывается, показывается `.form-success`.
4. Поля ищутся только внутри `detail.form` (по `name`), без глобальных селекторов — две формы на странице не мешают друг другу.
5. `action="#"` и `novalidate` без FetchIt: браузер отправит форму обычным POST на текущий URL — ожидаемо для вёрстки; поведение без бэкенда проект добавляет сам.

## 8. Правила и ограничения

- Не добавляй фиксированные `id` в разметку попапов/форм (они генерируются JS); JS-хуки — только через `data-*`.
- Не дублируй стили формы в партиал попапа — правь `components/_form.scss`.
- `data-form-field` работает для скрытых полей при открытии попапа; видимые поля не заполняются (значения пользователя не перетираем).
- Маска телефона в `popups.js` включается атрибутом `data-phone-mask` на любом `input[type="tel"]` (в т.ч. вне попапа): `+7 (999) 123-45-67`, сохранение каретки при вставке/удалении, очистка при потере фокуса, если номер не набран.
- `ts` обновляется на `submit` в capture-фазе документа — значение успевает попасть в FormData, которую собирает FetchIt.
- Генерируемые `id` создаются один раз при загрузке страницы для форм, уже присутствующих в DOM. Формы, вставленные динамически, получат `id` только если продублировать разметку с уже заданными `id` или добавить вызов инициализации в свой модуль.
