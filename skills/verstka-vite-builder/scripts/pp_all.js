// Pixel perfect на всех кадрах разом: evaluate_script с sourcePath на этот файл и filePath: '<проект>/spec/pp-report.json'
// (отчёт пишется в файл и не тратит контекст; разбирай его: python3 <SKILL_DIR>/scripts/pp_summary.py spec/pp-report.json).
// Страница — любая с того же сервера (запущен из папки проекта). Параметры (необязательно), отдельным evaluate_script:
//   window.__ppAll = { page: '/site/index.html', geomPrefix: '/spec', frames: [[1920, 'XL'], [1440, 'L'], [1024, 'M'], [768, 'Tablet'], [620, 'S'], [390, 'XS']] }
//   geomPrefix — по какому адресу сервер отдаёт geom-<кадр>.tsv и pp_diff.js (по умолчанию /spec; у Next.js это папка внутри public/, см. pp_runner.py).
// Ширина iframe = ширина кадра из spec/geom-<имя>.tsv; pp_diff.js берётся с сервера: один раз скопируй его в spec/ (cp <SKILL_DIR>/scripts/pp_diff.js spec/) или задай __ppAll.script.
async () => {
  const c = window.__ppAll || {};
  const page = c.page || '/site/index.html', prefix = c.geomPrefix || '/spec', script = c.script || prefix + '/pp_diff.js';
  const frames = c.frames || [[1920, 'XL'], [1440, 'L'], [1024, 'M'], [768, 'Tablet'], [620, 'S'], [390, 'XS']];
  const fn = eval((await (await fetch(script + '?' + Date.now())).text()).replace(/^\s*\/\/.*$/gm, ''));
  const out = {};
  for (const [w, g] of frames) {
    document.querySelectorAll('iframe.__pp').forEach(f => f.remove());
    const f = document.createElement('iframe'); f.className = '__pp'; f.width = w; f.height = 900; f.src = page + '?' + Date.now();
    f.style.cssText = 'position:fixed;top:0;left:0;z-index:9999;border:0';
    await new Promise(r => { f.onload = r; document.body.append(f); }); await new Promise(r => setTimeout(r, 500));
    window.__pp = { geom: prefix + '/geom-' + g + '.tsv', frame: 'iframe.__pp', all: true };
    try { out[g] = await fn(); } catch (e) { out[g] = { error: String(e) }; }
  }
  document.querySelectorAll('iframe.__pp').forEach(f => f.remove());
  return out;
}
