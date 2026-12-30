// Pixel-perfect сверка вёрстки с макетом. Вставляется в evaluate_script (chrome-devtools) как функция.
// Запуск без вставки кода: evaluate_script с sourcePath=<SKILL_DIR>/scripts/pp_diff.js.
// Параметры (до запуска, отдельным evaluate_script): window.__pp = { geom: '/spec/geom-XS.tsv', frame: 'iframe' }
//   geom  — путь к spec/geom-<бп>.tsv от корня сервера (сервер запускай из папки проекта, а не из папки сайта);
//   frame — не задан, если окно шириной с кадр; иначе CSS-селектор iframe нужной ширины (для узких кадров).
// Возвращает только расхождения, отсортированные сверху вниз. Правь самое верхнее: сдвиг ниже часто его следствие.
async () => {
  const cfg = window.__pp || {}, GEOM = cfg.geom || '/spec/geom-L.tsv', FRAME = cfg.frame || null;
  const TOL = 2;                                     // допуск в px
  const win = FRAME ? document.querySelector(FRAME).contentWindow : window, doc = win.document;
  const rows = (await (await fetch(GEOM, { cache: 'no-store' })).text()).trim().split('\n').map(l => l.split('\t'));
  const head = rows.find(r => r[0] === 'W'), FW = +head[1];
  const WS = new RegExp('[' + String.fromCharCode(0x2028, 0x2029, 10, 13, 9, 0xa0) + ']+', 'g'), SHY = new RegExp(String.fromCharCode(0xad), 'g');
  const norm = s => s.replace(WS, ' ').replace(SHY, '').replace(/\s+/g, ' ').trim();
  const WEIGHT = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, normal: 400, book: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 };
  const wOf = st => { const k = st.toLowerCase().replace(/italic|oblique|[\s-]/g, ''); return WEIGHT[k] || 400; };
  const vis = el => { const s = win.getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && el.getClientRects().length > 0; };
  const hidden = el => !!el.closest('[hidden], dialog:not([open]), [aria-hidden="true"], template');
  const path = el => { const p = []; for (let e = el; e && e !== doc.body && p.length < 3; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '')); return p.join(' > '); };
  const sx = win.scrollX, sy = win.scrollY, VW = doc.documentElement.clientWidth;
  const r0 = n => Math.round(n);

  // --- Тексты: самый глубокий видимый элемент с тем же текстом
  const byText = new Map();
  for (const el of doc.body.querySelectorAll('*')) {
    if (['SCRIPT', 'STYLE', 'SVG', 'svg'].includes(el.tagName) || hidden(el) || !vis(el)) continue;
    const t = norm(el.textContent); if (!t || t.length > 2000) continue;
    if ([...el.children].some(c => norm(c.textContent) === t)) continue;   // есть ребёнок с тем же текстом — берём его
    const k = t.slice(0, 40) + '|' + t.length; (byText.get(k) || byText.set(k, []).get(k)).push(el);
  }
  const textBox = el => {
    // только текстовые узлы: иконка/бейдж внутри элемента не входят в ширину текста (в Figma это отдельные слои)
    const rs = []; const tw = doc.createTreeWalker(el, 4);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const bd = n.parentElement.closest('[class*="badge"]');
      if (!n.textContent.trim() || (bd && bd !== el && el.contains(bd))) continue;
      const rg = doc.createRange(); rg.selectNodeContents(n); rs.push(...[...rg.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5));
    }
    if (!rs.length) return null;
    const cs = win.getComputedStyle(el), fs = parseFloat(cs.fontSize);
    const lh = cs.lineHeight === 'normal' ? null : parseFloat(cs.lineHeight);
    const tops = []; rs.forEach(r => { if (!tops.some(t => Math.abs(t - r.top) < (lh || fs) / 2)) tops.push(r.top); });
    const L = Math.min(...rs.map(r => r.left)), Rr = Math.max(...rs.map(r => r.right)), T = Math.min(...rs.map(r => r.top)), Bm = Math.max(...rs.map(r => r.bottom));
    const lead = lh ? (lh - rs[0].height) / 2 : 0;
    return { x: L + sx, r: Rr + sx, y: T - lead + sy, h: lh ? tops.length * lh : Bm - T, lines: tops.length, fs, fw: +cs.fontWeight, lh: lh || 'normal', ls: parseFloat(cs.letterSpacing) || 0, fam: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() };
  };
  const used = {}, texts = [], seen = {};
  for (const r of rows.filter(r => r[0] === 'T')) {
    const [, x, y, w, h, hug, al, fam, style, size, lh, ls, len, pre] = r;
    const k = pre + '|' + len, i = seen[k] = (seen[k] || 0) + 1;
    let el = (byText.get(k) || [])[i - 1];
    if (!el) {   // текст разбит span-ами или отличается хвостом: больше всего общих первых символов, длина близка к макету (иначе это контейнер)
      let best = null, bs = -1;
      for (const [kk, els] of byText) {
        const [kp, kl] = [kk.slice(0, kk.lastIndexOf('|')), +kk.split('|').pop()]; if (kl > +len * 1.3 + 5) continue;
        let c = 0; while (c < 40 && kp[c] === pre[c]) c++; if (c < 15) continue;
        const sc = c * 100 - Math.abs(kl - +len); const e = els.find(x => !x.__pp); if (e && sc > bs) { best = e; bs = sc; }
      }
      el = best;
    }
    if (el) el.__pp = 1;
    const f = { x: +x, y: +y, w: +w, h: +h, hug: hug === '1', al, fam, style, fs: +size, lh: lh === 'auto' ? null : +lh, ls: +ls, tx: pre };
    if (!el) { texts.push({ f, miss: true }); continue; }
    const d = textBox(el); if (!d) { texts.push({ f, miss: true }); continue; }
    used[f.fam + ' ' + wOf(style)] = 1; texts.push({ f, d, el });
  }
  texts.sort((a, b) => a.f.y - b.f.y);

  // --- Шрифты: загружен ли нужный файл и стоит ли он первым в font-family
  const loaded = new Set(); doc.fonts.forEach(ff => { if (ff.status !== 'loaded') return; const [a, b = a] = String(ff.weight).split(' ').map(n => parseInt(n) || 400); for (let w = a; w <= b; w += 100) loaded.add(ff.family.replace(/["']/g, '') + ' ' + w); });
  const fonts = Object.keys(used).filter(k => !loaded.has(k)).map(k => 'не загружен файл шрифта: ' + k);

  // --- Сравнение текстов
  const out = { frame: head[3], frameW: FW, viewportW: VW, fonts, texts: [], blocks: [], missingTexts: [] };
  if (Math.abs(VW - FW) > 1) out.warning = `ширина окна ${VW} ≠ кадр ${FW}: сделай resize_page на ${FW + (win.innerWidth - VW)} или открой в iframe width=${FW}`;
  let prevDy = 0, maxDy = 0; const anchors = [];
  for (const t of texts) {
    if (t.miss) { out.missingTexts.push(`y${t.f.y} «${t.f.tx}»`); continue; }
    const { f, d } = t, p = [];
    if (d.fam.toLowerCase() !== f.fam.toLowerCase()) p.push(`шрифт ${d.fam}→${f.fam}`);
    if (Math.abs(d.fs - f.fs) > 0.3) p.push(`кегль ${d.fs}→${f.fs}`);
    if (d.fw !== wOf(f.style)) p.push(`вес ${d.fw}→${wOf(f.style)}`);
    if (f.lh && d.lh !== 'normal' && Math.abs(d.lh - f.lh) > 0.5) p.push(`интерлиньяж ${d.lh}→${f.lh}`);
    if (f.lh && d.lh === 'normal') p.push(`интерлиньяж normal→${f.lh}`);
    if (Math.abs(d.ls - f.ls) > 0.2) p.push(`трекинг ${d.ls}→${f.ls}`);
    const fl = f.lh ? Math.max(1, Math.round(f.h / f.lh)) : null;
    const boxH = t.el.getBoundingClientRect().height;   // резерв строк в макете (фиксированная высота текста) = min-height в вёрстке, не ошибка
    if (fl && fl !== d.lines && !(!f.hug && Math.abs(boxH - f.h) <= TOL)) p.push(`строк ${d.lines}→${fl}`);
    const dy = r0(d.y - f.y), jump = dy - prevDy; prevDy = dy; maxDy = Math.max(maxDy, Math.abs(dy));
    anchors.push([f.y, dy]);
    if (Math.abs(jump) > TOL) p.push(`сдвиг по y ${jump > 0 ? '+' : ''}${jump} (накоплено ${dy})`);
    const fx = f.al === 'C' ? f.x + f.w / 2 : f.al === 'R' ? f.x + f.w : f.x, dx = f.al === 'C' ? (d.x + d.r) / 2 : f.al === 'R' ? d.r : d.x;
    const ddx = r0(dx - fx); if (Math.abs(ddx) > TOL) p.push(`x ${ddx > 0 ? '+' : ''}${ddx}`);
    if (f.hug && Math.abs((d.r - d.x) - f.w) > TOL + 1) p.push(`ширина текста ${r0(d.r - d.x)}→${f.w}`);
    if (p.length) out.texts.push(`y${f.y} «${f.tx.slice(0, 30)}» ${path(t.el)}: ${p.join(', ')}`);
  }
  out.maxDy = maxDy;
  // --- Лишнее: видимый текст на сайте, которого нет в макете (в пределах выгруженного участка кадра)
  const hit = texts.filter(t => t.d), lo = Math.min(...hit.map(t => t.d.y)) - 40, hi = Math.max(...hit.map(t => t.d.y + t.d.h)) + 40;
  const mine = new Set(hit.map(t => t.el)), extra = [];
  for (const [, els] of byText) for (const el of els) {
    if (mine.has(el) || [...mine].some(m => m.contains(el) || el.contains(m))) continue;
    const r = el.getBoundingClientRect(), y = r.top + sy; if (y < lo || y > hi || r.width < 1) continue;
    extra.push(`y${r0(y)} «${norm(el.textContent).slice(0, 30)}» ${path(el)} ${r0(r.width)}×${r0(r.height)}`);
  }
  out.extraTexts = extra.slice(0, 15);

  // --- Блоки: фон/обводка/картинка/иконка. Пара ищется с поправкой на накопленный сдвиг текстов рядом
  const dyAt = y => { let best = 0, bd = 1e9; for (const [ay, dy] of anchors) { const dd = Math.abs(ay - y); if (dd < bd) { bd = dd; best = dy; } } return best; };
  const cands = [];
  for (const el of doc.body.querySelectorAll('*')) {
    if (hidden(el) || !vis(el)) continue;
    const cs = win.getComputedStyle(el), r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue;
    const bg = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent', bimg = cs.backgroundImage !== 'none';
    const bd = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderLeftWidth) > 0 && cs.borderTopStyle !== 'none';
    const media = ['IMG', 'PICTURE', 'VIDEO', 'svg', 'SVG', 'IFRAME'].includes(el.tagName);
    if (bg || bimg || bd || media || cs.boxShadow !== 'none') cands.push({ el, x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
  }
  const iou = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), I = ix * iy; return I / (a.w * a.h + b.w * b.h - I); };
  const taken = new Set(), unmatched = [];
  const blocks = rows.filter(r => r[0] === 'B').map(r => ({ x: +r[1], y: +r[2], w: +r[3], h: +r[4], kind: r[5], name: r[6] })).sort((a, b) => a.y - b.y || b.w * b.h - a.w * a.h);
  for (const b of blocks) {
    const sh = { ...b, y: b.y + dyAt(b.y) };
    let best = null, bi = 0;
    for (const c of cands) { if (taken.has(c.el)) continue; const v = iou(sh, c); if (v > bi) { bi = v; best = c; } }
    if (!best || bi < 0.5) { if (b.w * b.h >= 2500 && b.w < FW - 2) unmatched.push(`y${b.y} ${b.kind} «${b.name}» ${b.w}×${b.h}`); continue; }
    taken.add(best.el);
    const dw = r0(best.w - b.w), dh = r0(best.h - b.h), dx = r0(best.x - b.x), p = [];
    if (Math.abs(dw) > TOL) p.push(`ширина ${r0(best.w)}→${b.w} (${dw > 0 ? '+' : ''}${dw})`);
    if (Math.abs(dh) > TOL) p.push(`высота ${r0(best.h)}→${b.h} (${dh > 0 ? '+' : ''}${dh})`);
    if (Math.abs(dx) > TOL) p.push(`x ${dx > 0 ? '+' : ''}${dx}`);
    if (p.length) out.blocks.push(`y${b.y} ${b.kind} «${b.name}» ↔ ${path(best.el)}: ${p.join(', ')}`);
  }
  out.unmatchedBlocks = unmatched.slice(0, 15);
  out.counts = { extraTexts: extra.length, texts: texts.length, textIssues: out.texts.length, missingTexts: out.missingTexts.length, blocks: blocks.length, blockIssues: out.blocks.length, unmatched: unmatched.length };
  if (!cfg.all) out.texts = out.texts.slice(0, 40);   /* __pp.all = полный список (для сохранения в файл через filePath) */
  if (!cfg.all) { out.blocks = out.blocks.slice(0, 40); out.missingTexts = out.missingTexts.slice(0, 15); }
  out.ok = !extra.length && !fonts.length && !out.counts.textIssues && !out.counts.blockIssues && !out.counts.missingTexts;
  return out;
}
