# JS в проекте verstka/vite: подключение, шаблоны, библиотеки

Содержание: 1. Куда писать и как подключать · 2. Шаблоны поведения · 3. Библиотеки (Embla, FsLightbox, Inputmask) · 4. Слайдер на Embla · 5. Подводные камни

## 1. Куда писать и как подключать

- Сборщик — не бандлер. Он **текстово** склеивает `src/js/common.js` → `js/common.min.js` и `src/libs/libs-includ.js` → `js/scripts.min.js` по директиве `// include 'путь'` (путь относительно файла с директивой). `import`/`export` не работают.
- Свой код — в `src/js/myscripts/<тема>.js` (один файл на компонент/блок), подключение — в `common.js`.

В `ivolga` `common.js` оборачивает инклюды в `DOMContentLoaded` — модули можно писать как код, выполняемый сразу:

```js
document.addEventListener("DOMContentLoaded", function () {
	// include './myscripts/popup.js'
	// include './myscripts/mobile-menu.js'
});
```

В `medvedi` `common.js` просто включает модули, а каждый модуль — самостоятельный IIFE (`(function () { ... })();`). Оба варианта рабочие; в проекте следуй существующему. В новом проекте (`scaffold.py`) — вариант `ivolga`.

- Никогда не пиши `//- include` (не сработает) и не оставляй в JS-комментариях/строках текст вида `// include 'файл'` — сборщик попытается его включить и упадёт.
- `blocks/sourse.pug` подключает `script(src="js/scripts.min.js")` (в нём библиотеки + common, т.к. `libs-includ.js` инклюдит `./../../dist/js/common.min.js`). Библиотеки отдельными тегами — там же, **до** `scripts.min.js`.
- Поведение навешивай по `data-*` атрибутам и классам, чтобы разметку из миксинов можно было дублировать без правки JS.

## 2. Шаблоны поведения

Каркас шаблонов ниже — как в `figma-to-html` (`references/js_patterns.md` того скилла), но с учётом подключения через `common.js`. Классы `.is-locked`, `.modal`, `.is-error` оформи в Sass своего проекта/компонента.

**Модалки** (разметка в `blocks/popup-form.pug` или `components/modal.pug`):

```pug
button(type="button", data-modal-open="callback") Заказать звонок
.modal#modal-callback(hidden, role="dialog", aria-modal="true", aria-labelledby="callback-title")
	.modal__overlay(data-modal-close)
	.modal__content
		button.modal__close(type="button", data-modal-close, aria-label="Закрыть") ×
		h2#callback-title.modal__title Обратная связь
		…
```

```js
let lastFocus = null;
const openModal = id => {
	const m = document.getElementById('modal-' + id);
	if (!m) return;
	lastFocus = document.activeElement;
	m.hidden = false;
	document.body.classList.add('is-locked');
	(m.querySelector('input, button, [tabindex]') || m).focus();
};
const closeModal = m => {
	m.hidden = true;
	if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('is-locked');
	if (lastFocus) lastFocus.focus();
};
document.addEventListener('click', e => {
	const o = e.target.closest('[data-modal-open]');
	if (o) { e.preventDefault(); openModal(o.dataset.modalOpen); return; }
	const c = e.target.closest('[data-modal-close]');
	if (c) { closeModal(c.closest('.modal')); return; }
	if (e.target.classList.contains('modal')) closeModal(e.target);
});
document.addEventListener('keydown', e => {
	if (e.key === 'Escape') document.querySelectorAll('.modal:not([hidden])').forEach(closeModal);
});
```

**Бургер / мобильное меню:**

```js
document.querySelectorAll('.burger').forEach(b => b.addEventListener('click', () => {
	const on = b.getAttribute('aria-expanded') !== 'true';
	b.setAttribute('aria-expanded', String(on));
	const target = document.getElementById(b.getAttribute('aria-controls'));
	if (target) target.hidden = !on;
	document.body.classList.toggle('is-locked', on);
}));
```

**Вкладки / переключатели:** кнопки с `role="tab"`/`aria-selected` или `aria-pressed`, панели скрываются атрибутом `hidden`; повторный клик по пилюле-фильтру снимает выбор. Состояние «выбрана одна» держи в JS (сними active с соседей).

**Выпадашки / аккордеоны:** открытие по клику, закрытие по клику снаружи и `Escape`, `aria-expanded`; для аккордеона — `aria-controls`, высота анимируется через `grid-template-rows: 0fr → 1fr` или `max-height` (если в проекте так принято).

**Квиз:** шаги — `[data-step]` внутри формы, все кроме первого `hidden`. Кнопки `[data-next]`/`[data-prev]`, проверка обязательного выбора на шаге, счётчик шагов, на последнем шаге — `type="submit"`.

**Формы:**

```js
document.querySelectorAll('form[data-form]').forEach(f => f.addEventListener('submit', e => {
	e.preventDefault();
	let ok = true;
	f.querySelectorAll('[required]').forEach(x => {
		const bad = x.type === 'checkbox' ? !x.checked
			: x.type === 'tel' ? x.value.replace(/\D/g, '').length < 11
			: !x.value.trim();
		x.classList.toggle('is-error', bad);
		if (bad) ok = false;
	});
	if (!ok) return;
	// TODO разработчикам: fetch(f.action, { method: 'POST', body: new FormData(f) })
	f.reset();
	const modal = f.closest('.modal');
	if (modal) modal.hidden = true;
	openModal('success');
}));
```

- Маска телефона: Inputmask (`references/js_patterns.md` → «Библиотеки»), но не требуй её наличия — если скрипта нет, оставь простую нормализацию из шаблона `figma-to-html`.
- Данных, которых нет в макете (адрес отправки, варианты выпадашки, календарь), не выдумывай: оставь рабочее состояние и вынеси в отчёт «требует согласования».

## 3. Библиотеки

Скачивание свежих версий в проект:

```bash
python3 <SKILL_DIR>/scripts/fetch_libs.py <проект> --all --wire      # embla, embla-autoplay, fslightbox, inputmask
python3 <SKILL_DIR>/scripts/fetch_libs.py <проект> --libs embla,fslightbox,inputmask --wire
```

`--wire` раскомментирует/вставит теги в `src/pug/blocks/sourse.pug`:

```pug
script(src="libs/embla/embla-carousel.umd.js")
script(src="libs/fslightbox/fslightbox.js")
script(src="libs/inputmask/inputmask.min.js")
script(src="js/scripts.min.js")
```

Версии фиксируются в `src/libs/LIBS.json` (коммитить). Файлы библиотек лежат в `src/libs/…` и копируются в `dist/libs/…` без хеша. Если библиотека нужна как один скрипт со своими — подключай её в `libs-includ.js` директивой `// include './../libs/…'` (тогда тег `<script>` для неё не нужен).

| Библиотека | Глобальная переменная / API | Назначение |
|---|---|---|
| Embla Carousel 8 | `EmblaCarousel(viewport, options, plugins)` | слайдеры, карусели |
| Embla Autoplay | `EmblaCarouselAutoplay(options)` | автопрокрутка (плагин Embla) |
| FsLightbox 3 | авто-инициализация по `data-fslightbox`; `window.FsLightbox`, `refreshFsLightbox()` | лайтбокс фото/видео |
| Inputmask 5 | `Inputmask("+7 (999) 999-99-99").mask(el)` | маски полей |

**FsLightbox** — просто атрибуты на ссылках (отдельный JS не нужен):

```pug
a.gallery__link(href="assets/images/photo-1.jpg", data-fslightbox="gallery")
	img(src="assets/images/photo-1.jpg", alt="", loading="lazy")
```

Если галерея строится динамически (JS/фильтры), после вставки элементов вызови `refreshFsLightbox()`.

**Inputmask** (в `ivolga` был отдельный модуль `myscripts/inputmask.js`):

```js
document.querySelectorAll('input[type="tel"], [data-phone-mask]').forEach(input => {
	Inputmask('+7 (999) 999-99-99').mask(input);
});
```

Проверь, что `Inputmask` определён (`typeof Inputmask !== 'undefined'`), иначе оставь fallback-форматирование.

## 4. Слайдер на Embla

Раскладку и `gap` задаёт **Sass**, JS только листает — без прыжков до инициализации. Не используй `style.width`/`marginRight` из JS (и не тащи Swiper ради `spaceBetween`).

Разметка:

```pug
.slider(data-slider, data-slider-until="768")
	.slider__viewport
		.slider__track
			each item in items
				article.slider__slide.card= item.title
	.slider__nav
		button.slider__prev(type="button", aria-label="Назад")
		button.slider__next(type="button", aria-label="Вперёд")
	.slider__dots(aria-label="Слайды")
```

Sass (пример mobile-first):

```scss
.slider__viewport { overflow: hidden; }
.slider__track {
	display: flex;
	gap: 16px;
	touch-action: pan-y pinch-zoom;
}
.slider__slide { flex: 0 0 280px; min-width: 0; }   // ширина слайда из макета
.slider__dots { display: flex; justify-content: center; gap: 8px; min-height: 8px; margin-top: 16px; }

@media (min-width: 768px) {
	.slider__track {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 20px;
		transform: none !important;   // слайдер выключен, сбрасываем сдвиг Embla
	}
	.slider__dots { display: none; }
	.slider__nav { display: none; }
}
```

JS (модуль `myscripts/slider.js` или общий `myscripts/sliders.js`):

```js
document.querySelectorAll('[data-slider]').forEach(root => {
	const viewport = root.querySelector('.slider__viewport');
	if (!viewport) return;
	const off = root.dataset.sliderUntil;   // ширина, с которой слайдер выключается (сетка из CSS)
	const api = EmblaCarousel(viewport, {
		align: 'start',
		containScroll: 'trimSnaps',
		breakpoints: off ? { [`(min-width: ${off}px)`]: { active: false } } : {},
	});
	const dots = root.querySelector('.slider__dots');
	if (dots) {
		const render = () => {
			dots.innerHTML = api.scrollSnapList()
				.map((_, k) => `<button type="button" aria-label="Слайд ${k + 1}"></button>`).join('');
			[...dots.children].forEach((b, k) => b.addEventListener('click', () => api.scrollTo(k)));
			sync();
		};
		const sync = () => [...dots.children].forEach((b, k) => b.classList.toggle('is-active', k === api.selectedScrollSnap()));
		render();
		api.on('reInit', render).on('select', sync);
	}
	const prev = root.querySelector('.slider__prev');
	const next = root.querySelector('.slider__next');
	if (prev) prev.addEventListener('click', () => api.scrollPrev());
	if (next) next.addEventListener('click', () => api.scrollNext());
	const updateNav = () => {
		if (prev) prev.disabled = !api.canScrollPrev();
		if (next) next.disabled = !api.canScrollNext();
	};
	api.on('select', updateNav).on('reInit', updateNav);
	updateNav();
});
```

- Автопрокрутка (если есть `libs/embla/embla-carousel-autoplay.umd.js`):
  `const plugins = root.dataset.autoplay ? [EmblaCarouselAutoplay({ delay: +root.dataset.autoplay, stopOnInteraction: false })] : [];`
  затем `EmblaCarousel(viewport, options, plugins)`.
- Проверка: выключи JS / открой до инициализации — раскладка должна совпадать со скриншотом после (ширина и gap в CSS).
- На `scrollPrev`/`scrollNext` у Embla есть методы; кнопки-стрелки из макета (`slider-nav__prev`) — обычные `button`.

## 5. Подводные камни

- `display: flex/grid` перебивает атрибут `hidden` — добавь `.x[hidden] { display: none; }` (в scaffold есть глобальное `[hidden] { display: none !important; }`).
- Кнопка не может лежать внутри кнопки (крестик сброса — соседний элемент).
- У ссылок-«кнопок» с `href="#"` делай `e.preventDefault()`.
- Включаемые файлы не модули: всё в одной глобальной области видимости — избегай одинаковых `const`/`function` в разных модулях (или оборачивай модуль в IIFE).
- В dev ошибки JS видны overlay'ем Vite; sourcemap указывает на `src/js/myscripts/*.js`.
- После правки JS dev делает полную перезагрузку страницы; не открывай страницу в момент пересборки, если `pp_runner` ловит ложные сдвиги.
- `refreshFsLightbox()` нужен только после динамического добавления ссылок с `data-fslightbox`.
