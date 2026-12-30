// Вставляется целиком в use_figma. Возвращает готовый CSS :root из переменных файла и список шрифтов.
//   return await exportTokens('<id фрейма для сбора шрифтов>');
async function exportTokens(frameId) {
  const hx = c => '#' + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const name = s => '--' + s.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
  const lines = [];
  for (const col of await figma.variables.getLocalVariableCollectionsAsync()) {
    const mode = col.defaultModeId; lines.push(`  /* ${col.name} */`);
    for (const id of col.variableIds) {
      const v = await figma.variables.getVariableByIdAsync(id); let val = v.valuesByMode[mode];
      if (val && val.type === 'VARIABLE_ALIAS') { const t = await figma.variables.getVariableByIdAsync(val.id); lines.push(`  ${name(v.name)}: var(${name(t.name)});`); continue; }
      if (v.resolvedType === 'COLOR') lines.push(`  ${name(v.name)}: ${hx(val)}${val.a !== undefined && val.a < 1 ? Math.round(val.a * 255).toString(16).padStart(2, '0') : ''};`);
      else if (v.resolvedType === 'FLOAT') lines.push(`  ${name(v.name)}: ${val}px;`);
    }
  }
  const fonts = {}, sizes = {};
  if (frameId) {
    const f = await figma.getNodeByIdAsync(frameId);
    for (const t of f.findAllWithCriteria({ types: ['TEXT'] })) for (const s of t.getStyledTextSegments(['fontName', 'fontSize'])) { (fonts[s.fontName.family] = fonts[s.fontName.family] || new Set()).add(s.fontName.style); sizes[s.fontSize] = (sizes[s.fontSize] || 0) + 1; }
  }
  const styles = (await figma.getLocalTextStylesAsync()).map(s => ({ name: s.name, font: s.fontName, size: s.fontSize, lh: s.lineHeight }));
  return { css: ':root {\n' + lines.join('\n') + '\n}', fonts: Object.fromEntries(Object.entries(fonts).map(([k, v]) => [k, [...v]])), fontSizes: sizes, textStyles: styles };
}
