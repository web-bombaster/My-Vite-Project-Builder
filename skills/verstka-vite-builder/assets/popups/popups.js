/**
 * Слой «попапы + формы обратной связи» (один файл, секции независимы).
 *
 * Секции:
 *   1. Ядро попапов — data-popup / data-popup-id / data-popup-close / data-popup-class,
 *      один открытый попап, is-open, aria-hidden, блокировка скролла, focus trap, Escape,
 *      возврат фокуса, события popup:open / popup:close.
 *   2. Форма — сброс при открытии, скрытые поля из data-form-field + data-form-* на кнопке,
 *      авто-поля topic/page/ts (ts обновляется на submit), генерация уникальных id для a11y.
 *   3. Маска телефона — на любых input[data-phone-mask] (не только в попапах).
 *   4. Видео — [data-video-frame] внутри попапа, src из data-video кнопки, очистка при закрытии.
 *   5. FetchIt (MODX Revo) — fetchit:error / fetchit:success по detail.form.
 *
 * Разметка и конвенции — references/popups.md.
 */
(function () {
	"use strict";

	/* =========================================================
	   1. Ядро попапов
	   ========================================================= */
	const POPUP_SELECTOR = "[data-popup-id]";
	const OPEN_CLASS = "is-open";
	const LOCK_CLASS = "is-locked";
	const FOCUSABLE_SELECTOR =
		"a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

	const popupAppliedClasses = new WeakMap();
	let currentPopup = null;
	let lastFocused = null;

	function getPopupById(id) {
		if (!id) return null;
		const popups = document.querySelectorAll(POPUP_SELECTOR);
		for (let i = 0; i < popups.length; i += 1) {
			if (popups[i].dataset.popupId === id) return popups[i];
		}
		return null;
	}

	function isFocusableVisible(el) {
		if (!el) return false;
		const style = window.getComputedStyle(el);
		return el.getClientRects().length > 0 && style.visibility !== "hidden";
	}

	function trapFocus(container, event) {
		if (!container || event.key !== "Tab") return;
		const nodes = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isFocusableVisible);
		if (!nodes.length) return;
		const first = nodes[0];
		const last = nodes[nodes.length - 1];

		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}

	function focusFirst(popupEl) {
		const run = () => {
			if (!popupEl.classList.contains(OPEN_CLASS)) return;
			const preferred =
				popupEl.querySelector("[data-autofocus]") ||
				popupEl.querySelector(
					"form[data-form] input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not([type='submit']):not([disabled]):not([tabindex='-1']), " +
					"form[data-form] textarea:not([disabled]):not([tabindex='-1']), form[data-form] select:not([disabled]):not([tabindex='-1'])"
				) ||
				Array.from(popupEl.querySelectorAll(FOCUSABLE_SELECTOR)).find(isFocusableVisible);
			if (preferred) preferred.focus({ preventScroll: true });
		};
		window.setTimeout(run, 0);
	}

	function applyTriggerClass(popupEl, trigger) {
		const previous = popupAppliedClasses.get(popupEl);
		if (previous) {
			previous.forEach((cls) => popupEl.classList.remove(cls));
			popupAppliedClasses.delete(popupEl);
		}
		const raw = trigger && trigger.dataset ? (trigger.dataset.popupClass || "").trim() : "";
		if (!raw) return;
		const classes = raw.split(/\s+/).filter(Boolean);
		classes.forEach((cls) => popupEl.classList.add(cls));
		if (classes.length) popupAppliedClasses.set(popupEl, classes);
	}

	// Закрывает мобильное меню по конвенции .mobile-menu.is-open + [data-menu-close]
	function closeOpenMenu() {
		document.querySelectorAll(".mobile-menu." + OPEN_CLASS).forEach((menu) => {
			const closeBtn = menu.querySelector("[data-menu-close]");
			if (closeBtn) closeBtn.click();
			else menu.classList.remove(OPEN_CLASS);
		});
	}

	function updateScrollLock() {
		const locked = Boolean(document.querySelector(POPUP_SELECTOR + "." + OPEN_CLASS + ", .mobile-menu." + OPEN_CLASS));
		document.body.classList.toggle(LOCK_CLASS, locked);
	}

	function dispatchPopupEvent(popupEl, name, trigger) {
		popupEl.dispatchEvent(
			new CustomEvent(name, {
				bubbles: true,
				detail: { popup: popupEl, trigger: trigger || null },
			})
		);
	}

	function openPopup(popupEl, trigger) {
		if (!popupEl) return;

		const switching = Boolean(currentPopup && currentPopup !== popupEl);
		if (switching) closePopup(currentPopup, false);

		if (!currentPopup && !switching) {
			lastFocused = trigger || document.activeElement;
			closeOpenMenu();
		}

		currentPopup = popupEl;
		applyTriggerClass(popupEl, trigger);

		// Событие до показа: фичи (форма, видео) успевают подготовить содержимое
		dispatchPopupEvent(popupEl, "popup:open", trigger);

		popupEl.classList.add(OPEN_CLASS);
		popupEl.setAttribute("aria-hidden", "false");
		updateScrollLock();
		focusFirst(popupEl);
	}

	function closePopup(popupEl, restoreFocus = true) {
		if (!popupEl) return;

		dispatchPopupEvent(popupEl, "popup:close", null);

		popupEl.classList.remove(OPEN_CLASS);
		popupEl.setAttribute("aria-hidden", "true");

		const applied = popupAppliedClasses.get(popupEl);
		if (applied) {
			applied.forEach((cls) => popupEl.classList.remove(cls));
			popupAppliedClasses.delete(popupEl);
		}

		if (currentPopup === popupEl) currentPopup = null;
		updateScrollLock();

		if (restoreFocus) {
			const target = lastFocused;
			lastFocused = null;
			if (target && !currentPopup && typeof target.focus === "function") {
				target.focus({ preventScroll: true });
			}
		}
	}

	document.addEventListener("click", (event) => {
		if (!(event.target instanceof Element)) return;

		const openTrigger = event.target.closest("[data-popup]");
		if (openTrigger) {
			event.preventDefault();
			openPopup(getPopupById(openTrigger.dataset.popup), openTrigger);
			return;
		}

		const closeTrigger = event.target.closest("[data-popup-close]");
		if (closeTrigger) {
			event.preventDefault();
			const popupEl = closeTrigger.closest(POPUP_SELECTOR);
			if (popupEl) closePopup(popupEl);
		}
	});

	document.addEventListener("keydown", (event) => {
		const openPopupEl = currentPopup || document.querySelector(POPUP_SELECTOR + "." + OPEN_CLASS);
		if (!openPopupEl) return;

		if (event.key === "Tab") {
			trapFocus(openPopupEl, event);
			return;
		}

		if (event.key === "Escape") {
			event.preventDefault();
			closePopup(openPopupEl);
		}
	});

	/* =========================================================
	   2. Форма: уникальные id, сброс, скрытые поля, ts на submit
	   ========================================================= */
	const DEFAULT_TOPIC = "Заявка с сайта";
	const AUTO_FIELDS = ["topic", "page", "ts"];
	let uidCounter = 0;

	function nextId(prefix) {
		uidCounter += 1;
		return prefix + "-" + uidCounter;
	}

	function escapeAttr(value) {
		if (window.CSS && typeof window.CSS.escape === "function") {
			return window.CSS.escape(String(value));
		}
		return String(value).replace(/["\\]/g, "\\$&");
	}

	// Генерирует id полей/ошибок/заголовков, чтобы в разметке не было фиксированных id
	function initAccessibilityIds() {
		document.querySelectorAll(POPUP_SELECTOR + " [role='dialog']").forEach((dialog) => {
			if (dialog.hasAttribute("aria-label") || dialog.hasAttribute("aria-labelledby")) return;
			const title = dialog.querySelector("[data-popup-title]");
			if (!title) return;
			if (!title.id) title.id = nextId("popup-title");
			dialog.setAttribute("aria-labelledby", title.id);
		});

		document.querySelectorAll("form[data-form]").forEach((form) => {
			form.querySelectorAll("[data-field]").forEach((field) => {
				const control = field.querySelector(
					"input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select"
				);
				if (!control) return;

				if (!control.id) control.id = nextId("field");

				const error = field.querySelector("[data-error]");
				if (!error) return;
				if (!error.id) error.id = control.id + "-error";

				const described = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
				if (!described.includes(error.id)) {
					described.push(error.id);
					control.setAttribute("aria-describedby", described.join(" "));
				}
			});

			const formError = form.querySelector("[data-validation-error]");
			if (!formError) return;
			if (!formError.id) formError.id = nextId("form-error");

			const described = (form.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
			if (!described.includes(formError.id)) {
				described.push(formError.id);
				form.setAttribute("aria-describedby", described.join(" "));
			}
		});
	}

	function resetErrors(scope) {
		scope.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
		scope.querySelectorAll(".field, .checkbox").forEach((el) => el.classList.remove("is-invalid"));
		scope.querySelectorAll("[data-error]").forEach((el) => {
			el.textContent = "";
		});
		const formError = scope.querySelector("[data-validation-error]");
		if (formError) {
			formError.textContent = "";
			formError.classList.remove("is-visible");
		}
	}

	function fillHiddenFields(form, trigger) {
		form.querySelectorAll("[data-form-field]").forEach((input) => {
			const field = (input.dataset.formField || input.name || "").trim();
			if (!field) return;

			const auto = (input.dataset.formAuto || (AUTO_FIELDS.includes(field) ? field : "")).trim();
			const camel = field.replace(/-([a-z])/g, (_, char) => char.toUpperCase());
			const triggerKey = "form" + camel.charAt(0).toUpperCase() + camel.slice(1);
			const fromTrigger = trigger && trigger.dataset ? trigger.dataset[triggerKey] : undefined;

			if (fromTrigger !== undefined && fromTrigger !== "") {
				input.value = fromTrigger;
			} else if (auto === "page") {
				input.value = window.location.href;
			} else if (auto === "ts") {
				input.value = new Date().toISOString();
			} else if (auto === "topic") {
				input.value = DEFAULT_TOPIC;
			}
		});
	}

	document.addEventListener("popup:open", (event) => {
		const popupEl = event.detail && event.detail.popup;
		const trigger = event.detail && event.detail.trigger;
		if (!popupEl) return;

		const form = popupEl.querySelector("form[data-form]");
		if (!form) return;

		form.reset();
		popupEl.classList.remove("is-success");
		resetErrors(form);
		fillHiddenFields(form, trigger);
	});

	// ts — время отправки: обновляем в capture-фазе, раньше обработчиков формы (в т.ч. FetchIt)
	document.addEventListener(
		"submit",
		(event) => {
			const form = event.target;
			if (!form || !form.matches || !form.matches("form[data-form]")) return;
			const now = new Date().toISOString();
			form.querySelectorAll("[data-form-field]").forEach((input) => {
				const field = (input.dataset.formField || input.name || "").trim();
				const auto = (input.dataset.formAuto || (field === "ts" ? "ts" : "")).trim();
				if (auto === "ts") input.value = now;
			});
		},
		true
	);

	/* =========================================================
	   3. Маска телефона: любые input[data-phone-mask]
	   ========================================================= */
	function normalizePhoneDigits(value) {
		let digits = value.replace(/\D/g, "");
		if (digits.startsWith("8")) digits = "7" + digits.slice(1);
		else if (digits && !digits.startsWith("7")) digits = "7" + digits;
		return digits.slice(0, 11);
	}

	function formatPhone(value) {
		const digits = normalizePhoneDigits(value);
		const rest = digits.slice(1);
		let out = "+7";
		if (rest.length) out += " (" + rest.slice(0, 3);
		if (rest.length >= 3) out += ")";
		if (rest.length > 3) out += " " + rest.slice(3, 6);
		if (rest.length > 6) out += "-" + rest.slice(6, 8);
		if (rest.length > 8) out += "-" + rest.slice(8, 10);
		return out;
	}

	function caretForDigits(formatted, digitCount) {
		if (digitCount <= 0) return formatted.startsWith("+7") ? 2 : 0;
		let seen = 0;
		for (let i = 0; i < formatted.length; i += 1) {
			if (/\d/.test(formatted[i])) {
				seen += 1;
				if (seen >= digitCount) return i + 1;
			}
		}
		return formatted.length;
	}

	function applyPhoneMask(input) {
		const value = input.value;
		const caret = typeof input.selectionStart === "number" ? input.selectionStart : value.length;
		const oldDigits = value.replace(/\D/g, "");
		let digitsBefore = value.slice(0, caret).replace(/\D/g, "").length;
		if (oldDigits !== "" && !oldDigits.startsWith("7") && !oldDigits.startsWith("8")) {
			digitsBefore += 1; // форматтер добавит +7
		}
		const formatted = formatPhone(value);
		input.value = formatted;
		const nextCaret = oldDigits === "" ? formatted.length : caretForDigits(formatted, digitsBefore);
		try {
			input.setSelectionRange(nextCaret, nextCaret);
		} catch (err) {
			/* некоторых типах input/браузерах setSelectionRange недоступен */
		}
	}

	function phoneInputFrom(target) {
		return target instanceof Element ? target.closest("[data-phone-mask]") : null;
	}

	document.addEventListener("focusin", (event) => {
		const input = phoneInputFrom(event.target);
		if (input && input.value === "") input.value = "+7 (";
	});

	document.addEventListener("input", (event) => {
		const input = phoneInputFrom(event.target);
		if (input) applyPhoneMask(input);
	});

	document.addEventListener("focusout", (event) => {
		const input = phoneInputFrom(event.target);
		if (input && input.value.replace(/\D/g, "").length <= 1) input.value = "";
	});

	/* =========================================================
	   4. Видео: [data-video-frame] + data-video на кнопке
	   ========================================================= */
	document.addEventListener("popup:open", (event) => {
		const popupEl = event.detail && event.detail.popup;
		const trigger = event.detail && event.detail.trigger;
		if (!popupEl) return;
		const frame = popupEl.querySelector("[data-video-frame]");
		if (!frame) return;
		const src = trigger && trigger.dataset ? trigger.dataset.video : "";
		if (src) frame.setAttribute("src", src);
	});

	document.addEventListener("popup:close", (event) => {
		const popupEl = event.detail && event.detail.popup;
		if (!popupEl) return;
		popupEl.querySelectorAll("[data-video-frame]").forEach((frame) => {
			frame.removeAttribute("src");
		});
	});

	/* =========================================================
	   5. FetchIt (MODX Revo): ошибки и успех по detail.form
	   ========================================================= */
	function formScope(formEl) {
		return formEl.closest(POPUP_SELECTOR) || formEl.closest(".form-wrap") || formEl.parentElement;
	}

	document.addEventListener("fetchit:error", (event) => {
		const detail = event.detail || {};
		const formEl = detail.form;
		if (!formEl || !formEl.querySelectorAll) return;

		resetErrors(formEl);

		const errors = (detail.response && detail.response.data) || {};
		Object.keys(errors).forEach((name) => {
			const controls = Array.from(formEl.querySelectorAll('[name="' + escapeAttr(name) + '"]')).filter((el) => {
				return el.type !== "hidden" && el.type !== "submit" && el.type !== "button";
			});
			const control = controls[0];
			if (!control) return;

			const wrapper = control.closest(".field, .checkbox") || control.closest("[data-field]");
			if (!wrapper) return;

			wrapper.classList.add("is-invalid");
			control.setAttribute("aria-invalid", "true");

			const errorEl =
				wrapper.querySelector('[data-error="' + escapeAttr(name) + '"]') || wrapper.querySelector("[data-error]");
			if (errorEl) errorEl.textContent = errors[name];
		});

		const scope = formScope(formEl) || formEl;
		const formError = formEl.querySelector("[data-validation-error]") || scope.querySelector("[data-validation-error]");
		if (formError) {
			const message =
				detail.response && detail.response.message
					? detail.response.message
					: "Не удалось отправить заявку. Проверьте поля и попробуйте ещё раз.";
			formError.textContent = message;
			formError.classList.add("is-visible");
		}
	});

	document.addEventListener("fetchit:success", (event) => {
		const detail = event.detail || {};
		const formEl = detail.form;
		if (!formEl) return;
		const scope = formScope(formEl);
		if (scope) scope.classList.add("is-success");
	});

	/* =========================================================
	   Инициализация
	   ========================================================= */
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", initAccessibilityIds);
	} else {
		initAccessibilityIds();
	}
})();
