// Вставляется в evaluate_script (chrome-devtools) как функция. Проверяет страницу на текущей ширине окна.
// Сначала resize_page до нужной ширины, потом evaluate_script с этим кодом.
() => {
  const W = document.documentElement.clientWidth, out = { width: W, overflowX: [], brokenImages: [], textOverflow: [], tinyTargets: [], hiddenOverflow: [], distorted: [] };
  const vis = el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length; };
  const path = el => { const p = []; for (let e = el; e && e !== document.body && p.length < 4; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '')); return p.join(' > '); };
  const inSlider = el => !!el.closest('[data-slider], .slider, .swiper, [class*="slider"], [class*="carousel"]');
  const inModal = el => !!el.closest('dialog:not([open]), [hidden], [aria-hidden="true"]');
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el) || inModal(el)) continue;
    const r = el.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !inSlider(el)) out.overflowX.push(path(el) + ` ${Math.round(r.left)}..${Math.round(r.right)}`);
    if (el.tagName === 'IMG' && el.complete && el.naturalWidth === 0) out.brokenImages.push(el.getAttribute('src'));
    // искажённая картинка/иконка: пропорции на странице не совпадают с файлом (типично: flex растянул img с height:auto из сброса)
    if (el.tagName === 'IMG' && el.naturalWidth && r.width && r.height && getComputedStyle(el).objectFit !== 'cover' && getComputedStyle(el).objectFit !== 'contain') {
      const k = (r.width / r.height) / (el.naturalWidth / el.naturalHeight); if (k < 0.95 || k > 1.05) out.distorted.push(path(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    const cs = getComputedStyle(el);
    if (el.children.length === 0 && el.textContent.trim() && (el.scrollWidth > el.clientWidth + 1) && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') out.textOverflow.push(path(el) + ' «' + el.textContent.trim().slice(0, 30) + '»');
    if (['A', 'BUTTON'].includes(el.tagName) && W < 768 && (r.height < 32 || r.width < 32) && r.width > 0) out.tinyTargets.push(path(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // одинаковые картинки в однотипных карточках одной сетки должны быть одного размера
  // (ловит сброс, перебивший height класса: фото в карточках цен вышли разной высоты)
  out.inconsistent = [];
  const groups = {};
  for (const img of document.querySelectorAll('img[class]')) {
    if (!vis(img) || inModal(img)) continue;
    const card = img.parentElement && img.parentElement.closest('[class]'), grid = card && card.parentElement;
    if (!grid) continue;
    const k = img.className + '|' + [...grid.children].indexOf(card) * 0 + '|' + (grid.className || grid.tagName);
    (groups[k] = groups[k] || []).push(img.getBoundingClientRect());
  }
  for (const [k, rs] of Object.entries(groups)) {
    if (rs.length < 2) continue;
    const hs = rs.map(r => Math.round(r.height));
    if (Math.max(...hs) - Math.min(...hs) > 2) out.inconsistent.push(`img.${k.split('|')[0]}: высоты ${[...new Set(hs)].join('/')}`);
  }
  out.pageScrollX = document.documentElement.scrollWidth > W + 1;
  for (const k of ['overflowX', 'brokenImages', 'textOverflow', 'tinyTargets', 'distorted']) out[k] = [...new Set(out[k])].slice(0, 15);
  out.ok = !out.pageScrollX && !out.overflowX.length && !out.brokenImages.length && !out.textOverflow.length && !out.distorted.length && !out.inconsistent.length;
  return out;
}
