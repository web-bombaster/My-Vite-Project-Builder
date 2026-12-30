// Вставляется целиком в начало кода use_figma. Геометрия кадра брейкпоинта для pp_diff.js (сверка вёрстки с макетом).
//   return await geomOf('<id фрейма брейкпоинта>');        // строки 1–120; дальше geomOf(id, 120), geomOf(id, 240)…
// Порции по 120 строк можно запрашивать параллельными вызовами. Склей в один файл, строку W оставь одну (без хвоста «строки …»).
// Ответ — текст (TSV, ~10 КБ на лендинг). Сохрани его как есть в spec/geom-<бп>.tsv (рядом с сайтом, не в папку сайта).
// Строки:
//   W <ширина> <высота> <имя кадра>
//   T <x> <y> <w> <h> <hug 0|1> <выравн. L|C|R> <семейство> <начертание> <кегль> <интерлиньяж px|auto> <трекинг px> <длина текста> <первые 40 символов>
//   B <x> <y> <w> <h> <вид: box|img|icon> <имя слоя>
// Координаты относительно кадра. Тексты и блоки внутри слайдера за краем кадра пропускаются.

async function geomOf(id, from = 0, count = 120) {
  const root = await figma.getNodeByIdAsync(id);
  const R = { x: root.absoluteTransform[0][2], y: root.absoluteTransform[1][2], width: root.width, height: root.height }, W = Math.round(R.width);
  // U+2028 даже экранированным в литерале регулярки ломает разбор кода use_figma — собираем из кодов
  const WS = new RegExp('[' + String.fromCharCode(0x2028, 0x2029, 10, 13, 9, 0xa0) + ']+', 'g'), SHY = new RegExp(String.fromCharCode(0xad), 'g');
  const norm = s => s.replace(WS, ' ').replace(SHY, '').replace(/\s+/g, ' ').trim();
  // absoluteBoundingBox у слоёв внутри экземпляров в свежем вызове бывает null (проверено: вместо 338 строк вернулось 130, пропали все тексты в экземплярах) — берём absoluteTransform
  const box = n => { const t = n.absoluteTransform; if (!t || !('width' in n)) return null; return [Math.round(t[0][2] - R.x), Math.round(t[1][2] - R.y), Math.round(n.width), Math.round(n.height)]; };
  const shown = n => { for (let p = n; p && p !== root; p = p.parent) if (p.visible === false || p.opacity === 0) return false; return true; };
  const vecOnly = n => ['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'ELLIPSE', 'POLYGON', 'LINE'].includes(n.type) || ('children' in n && n.children.length > 0 && n.children.every(c => !c.visible || vecOnly(c)));
  const paints = a => Array.isArray(a) ? a.filter(p => p.visible !== false && (p.opacity === undefined || p.opacity > 0.02)) : [];
  const out = [['W', W, Math.round(R.height), root.name].join('\t')];
  const icons = new Set();
  // findAll в свежем вызове иногда не заходит внутрь экземпляров (вернулось 131 строка из 338) — обходим children вручную
  const nodes = []; const walk = n => { if (n.visible === false || n.opacity === 0) return; nodes.push(n); if ('children' in n) for (const c of n.children) walk(c); };
  for (const c of root.children) walk(c);
  for (const n of nodes) {
    const b = box(n); if (!b || b[2] < 1 || b[3] < 1) continue;
    if (b[0] + b[2] > W + 2 || b[0] < -2) continue;                 // за краем кадра (слайдер)
    let inIcon = false; for (let p = n.parent; p && p !== root; p = p.parent) if (icons.has(p.id)) { inIcon = true; break; }
    if (inIcon) continue;
    if (n.type === 'TEXT') {
      const s = n.getStyledTextSegments(['fontName', 'fontSize', 'lineHeight', 'letterSpacing'])[0];
      const lh = s.lineHeight.unit === 'PIXELS' ? +s.lineHeight.value.toFixed(1) : s.lineHeight.unit === 'PERCENT' ? +(s.lineHeight.value * s.fontSize / 100).toFixed(1) : 'auto';
      const ls = s.letterSpacing.unit === 'PIXELS' ? +s.letterSpacing.value.toFixed(2) : +(s.letterSpacing.value * s.fontSize / 100).toFixed(2);
      const tx = norm(n.characters); if (!tx) continue;
      const al = { LEFT: 'L', CENTER: 'C', RIGHT: 'R', JUSTIFIED: 'L' }[n.textAlignHorizontal] || 'L';
      out.push(['T', ...b, n.textAutoResize === 'WIDTH_AND_HEIGHT' ? 1 : 0, al, s.fontName.family, s.fontName.style, s.fontSize, lh, ls, tx.length, tx.slice(0, 40)].join('\t'));
      continue;
    }
    if (n === root) continue;
    if (b[2] <= 240 && b[3] <= 240 && vecOnly(n))   /* иконка или логотип целиком, без россыпи векторов */ { icons.add(n.id); out.push(['B', ...b, 'icon', n.name].join('\t')); continue; }
    if (!['FRAME', 'INSTANCE', 'COMPONENT', 'RECTANGLE'].includes(n.type) || b[2] < 16 || b[3] < 16) continue;
    const f = paints(n.fills), st = paints(n.strokes);
    const img = f.some(p => p.type === 'IMAGE');
    if (!img && !f.length && !st.length) continue;                    // невидимая обёртка: в вёрстке ей может не быть пары
    out.push(['B', ...b, img ? 'img' : 'box', n.name].join('\t'));
  }
  // Длинный ответ use_figma теряет строки без ошибки (проверено: из 338 дошло 131). Отдаём порцией и пишем в заголовке общее число.
  return [out[0] + `\tстроки ${from + 1}–${Math.min(from + count, out.length - 1)} из ${out.length - 1}`, ...out.slice(1).slice(from, from + count)].join('\n');
}
