// Вставляется целиком в начало кода use_figma. Компактная спецификация секции для вёрстки.
//   return await specOf('<id секции>');            // дерево + картинки + тексты
//   return await diffSpec('<id базы>', '<id той же секции на другом брейкпоинте>');  // только отличия
//   return await textsOf('<id фрейма>');           // все видимые тексты (для check_site.py --texts)
// Ключи короткие, чтобы ответ был маленьким:
//  n имя, t тип (F фрейм, I экземпляр, T текст, R прямоугольник, V вектор/иконка), id
//  w,h размеры; L 'row'|'col'|'none'; gap; p [верх,право,низ,лево]; jc/ai выравнивание; wrap
//  sw/sh: 'fill'|'hug'|'fixed'; maxW,minW,minH; abs: абсолютный (декор); r радиус; bg заливка; bd обводка; sh2 тень; op прозрачность; clip
//  текст: tx, f [семейство, начертание, кегль, интерлиньяж, трекинг], c цвет, al выравнивание, seg цветные фрагменты
//  экземпляр: comp имя компонента, props свойства; иконка: icon true (SVG брать из download_assets)

const _vn = {};
async function _varName(id) { if (!id) return null; if (!(id in _vn)) { try { const v = await figma.variables.getVariableByIdAsync(id); _vn[id] = v ? '--' + v.name.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase() : null; } catch (e) { _vn[id] = null; } } return _vn[id]; }
function _hx(c) { return '#' + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }
async function _paint(p) {
  if (!p || p.visible === false) return null;
  if (p.type === 'SOLID') { const v = p.boundVariables && p.boundVariables.color ? await _varName(p.boundVariables.color.id) : null; const o = p.opacity !== undefined && p.opacity < 1 ? '/' + Math.round(p.opacity * 100) + '%' : ''; return (v ? 'var(' + v + ')' : _hx(p.color)) + o; }
  if (p.type === 'IMAGE') return 'image:' + (p.scaleMode || 'FILL').toLowerCase();
  if (p.type.startsWith('GRADIENT')) return 'gradient(' + p.gradientStops.map(s => _hx(s.color) + ' ' + Math.round(s.position * 100) + '%').join(', ') + ')';
  return p.type.toLowerCase();
}
function _onlyVec(n) { if (['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'ELLIPSE', 'POLYGON', 'LINE'].includes(n.type)) return true; if (!('children' in n) || !n.children.length) return false; return n.children.every(c => !c.visible || _onlyVec(c)); }
const _T = { FRAME: 'F', INSTANCE: 'I', COMPONENT: 'F', TEXT: 'T', RECTANGLE: 'R', GROUP: 'G', ELLIPSE: 'V', VECTOR: 'V' };
const _SZ = { FILL: 'fill', HUG: 'hug', FIXED: 'fixed' };

async function _walk(n, d, maxD, imgs) {
  if (!n.visible) return null;
  const o = { n: n.name, t: _T[n.type] || n.type, id: n.id, w: Math.round(n.width), h: Math.round(n.height) };
  if (n.layoutPositioning === 'ABSOLUTE') o.abs = [Math.round(n.x), Math.round(n.y)];
  if (n.layoutSizingHorizontal) { o.sw = _SZ[n.layoutSizingHorizontal]; o.sh = _SZ[n.layoutSizingVertical]; }
  for (const k of ['maxWidth', 'minWidth', 'minHeight']) if (n[k]) o[{ maxWidth: 'maxW', minWidth: 'minW', minHeight: 'minH' }[k]] = Math.round(n[k]);
  if (n.opacity !== undefined && n.opacity < 1) o.op = Math.round(n.opacity * 100) / 100;
  if ('cornerRadius' in n && n.cornerRadius) o.r = n.cornerRadius === figma.mixed ? [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius] : n.cornerRadius;
  if ('fills' in n && Array.isArray(n.fills) && n.type !== 'TEXT') { const f = n.fills.filter(x => x.visible !== false); if (f.length) { o.bg = await _paint(f[f.length - 1]); if (f.some(x => x.type === 'IMAGE')) imgs.push({ id: n.id, name: n.name, w: o.w, h: o.h }); } }
  if ('strokes' in n && n.strokes.length && n.strokeWeight) { const s = n.strokes.find(x => x.visible !== false); if (s) o.bd = (typeof n.strokeWeight === 'number' ? n.strokeWeight : 1) + 'px ' + (await _paint(s)); }
  if ('effects' in n) { const e = n.effects.find(x => x.visible !== false && x.type === 'DROP_SHADOW'); if (e) o.sh2 = `${e.offset.x}px ${e.offset.y}px ${e.radius}px ${e.spread || 0}px ${_hx(e.color)}${Math.round(e.color.a * 100)}%`; }
  if ('clipsContent' in n && n.clipsContent) o.clip = true;
  if (n.type === 'TEXT') {
    o.tx = n.characters;
    const segs = n.getStyledTextSegments(['fontName', 'fontSize', 'lineHeight', 'letterSpacing', 'fills']);
    const s0 = segs[0];
    o.f = [s0.fontName.family, s0.fontName.style, s0.fontSize, s0.lineHeight.unit === 'AUTO' ? 'normal' : (s0.lineHeight.unit === 'PERCENT' ? s0.lineHeight.value / 100 : s0.lineHeight.value + 'px'), s0.letterSpacing.value ? s0.letterSpacing.value + (s0.letterSpacing.unit === 'PERCENT' ? '%' : 'px') : 0];
    o.c = s0.fills[0] ? await _paint(s0.fills[0]) : null;
    if (n.textAlignHorizontal !== 'LEFT') o.al = n.textAlignHorizontal.toLowerCase();
    const multi = segs.filter(s => JSON.stringify(s.fills) !== JSON.stringify(s0.fills) || s.fontName.style !== s0.fontName.style);
    if (multi.length) o.seg = await Promise.all(segs.map(async s => [s.characters, s.fontName.style, s.fills[0] ? await _paint(s.fills[0]) : null]));
    if (n.textAutoResize === 'NONE' || n.textTruncation === 'ENDING') o.fixedText = true;
    return o;
  }
  // целиком векторный узел (иконка, логотип, простая иллюстрация) = один SVG-ассет, внутрь не идём
  if ('children' in n && n.children.length && _onlyVec(n) && n.width <= 480 && n.height <= 480) { o.icon = true; o.t = 'V'; delete o.ch; return o; }
  if (n.type === 'INSTANCE' && /^(Logo|Icon)\//.test(n.name)) { o.icon = true; o.t = 'V'; o.comp = n.name; return o; }
  if (n.type === 'INSTANCE') { try { const m = await n.getMainComponentAsync(); o.comp = m ? (m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent.name : m.name) : null; } catch (e) {} if (n.componentProperties) { const pr = {}; for (const [k, v] of Object.entries(n.componentProperties)) pr[k.split('#')[0]] = v.value; o.props = pr; } }
  if ('layoutMode' in n) {
    o.L = n.layoutMode === 'HORIZONTAL' ? 'row' : n.layoutMode === 'VERTICAL' ? 'col' : 'none';
    if (o.L !== 'none') { o.gap = n.primaryAxisAlignItems === 'SPACE_BETWEEN' ? 0 : n.itemSpacing; o.p = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft]; o.jc = n.primaryAxisAlignItems.toLowerCase(); o.ai = n.counterAxisAlignItems.toLowerCase(); if (n.layoutWrap === 'WRAP') o.wrap = n.counterAxisSpacing || true; }
  }
  if ('children' in n && d < maxD) { const ch = []; for (const c of n.children) { const x = await _walk(c, d + 1, maxD, imgs); if (x) ch.push(x); } if (ch.length) o.ch = ch; }
  return o;
}

async function specOf(id, maxDepth = 12) {
  const n = await figma.getNodeByIdAsync(id); const imgs = [];
  const tree = await _walk(n, 0, maxDepth, imgs);
  return { spec: tree, images: imgs };
}

// Только то, что изменилось на другом брейкпоинте (узлы сопоставляются по имени и порядку).
// Новые узлы (слайдер, меню, доп. ряды) приходят сразу с компактной спецификацией (newSpec), одинаковые отличия свёрнуты (xN).
async function diffSpec(baseId, otherId) {
  const a = (await specOf(baseId)).spec, b = (await specOf(otherId)).spec, out = [];
  const keys = ['w', 'L', 'gap', 'p', 'jc', 'ai', 'wrap', 'sw', 'sh', 'maxW', 'minW', 'minH', 'abs', 'f', 'al', 'r', 'bg'];
  const slim = x => { const o = {}; for (const k of ['n', 'id', 'w', 'L', 'gap', 'p', 'jc', 'ai', 'wrap', 'sw', 'sh', 'maxW', 'clip', 'bg', 'r', 'tx', 'f', 'comp', 'icon']) if (x[k] !== undefined) o[k] = x[k]; if (x.ch) { const seen = new Map(); o.ch = []; for (const c of x.ch) { const k = c.comp || c.n; if (seen.has(k) && c.comp) { seen.get(k).x = (seen.get(k).x || 1) + 1; continue; } const s2 = slim(c); seen.set(k, s2); o.ch.push(s2); } } return o; };
  const cmp = (x, y, path) => {
    if (!y) { out.push({ path, change: 'нет на брейкпоинте' }); return; }
    if (!x) { out.push({ path, change: 'новый узел', newSpec: slim(y) }); return; }
    const d = {}; for (const k of keys) { if (k === 'w' && y.sw === 'fill') continue; if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) d[k] = y[k]; }
    if (Object.keys(d).length) out.push({ path, id: y.id, ...d });
    const xc = x.ch || [], yc = y.ch || []; const used = new Set();
    for (const c of yc) { const m = xc.find(z => z.n === c.n && !used.has(z)); if (m) used.add(m); cmp(m, c, path + '/' + c.n); }
  };
  cmp(a, b, a.n);
  const fold = new Map();
  for (const r of out) { const { path, id, ...rest } = r; const key = path.replace(/\/[^/]*$/, '/*') + JSON.stringify(rest); if (fold.has(key)) { fold.get(key).x = (fold.get(key).x || 1) + 1; } else fold.set(key, r); }
  return [...fold.values()];
}

async function textsOf(id) {
  const n = await figma.getNodeByIdAsync(id);
  const vis = x => { for (let p = x; p && p.type !== 'PAGE'; p = p.parent) if (p.visible === false) return false; return true; };
  return [...new Set(n.findAllWithCriteria({ types: ['TEXT'] }).filter(vis).map(t => t.characters.split(String.fromCharCode(160)).join(' ').split(String.fromCharCode(0x2028)).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
}
