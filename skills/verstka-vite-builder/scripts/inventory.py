#!/usr/bin/env python3
"""Инвентаризация проекта под сборщик verstka/vite (Pug + Sass) перед вёрсткой.

  python3 inventory.py <папка проекта> [--out spec/inventory.json] [--builder <папка сборщика>]
  python3 inventory.py <папка проекта> --set-builder <папка сборщика>

«Папка проекта» — та, где лежит src/ (рядом с папкой сборщика `vite`, либо в --root).

Отдаёт JSON:
  builder   {found, path, root, rootMatches, installed, nodeOk, version}: нашли ли сборщик
            (build.mjs + lib/config.mjs), совпадает ли его корень проектов с папкой проекта
  mode      project | empty — есть ли в проекте уже написанные блоки/компоненты
  src       {pug, sass, sassMatchesBuilder}: sass или scss (сборщик читает только src/sass)
  pageTypes ветки `if pageType === '…'` и значение по умолчанию из pages/index.pug
  pages     [{type, fileName}] какие HTML соберутся
  pug       [{path, layer, mixins, includes, classes}] слои blocks / components / mixins / data / pages
  sass      [{path, layer, mixins, uses}], cssVars (из _vars), sassVars, importStyle (use|import|none)
  naming    bem | plain | none
  js        {commonExists, libsIncludExists, commonIncludes, libsIncludes, modules}
  assets    {fonts, fontIssues, icons, iconIssues, images, imageIssues}
  profile   краткое описание структуры проекта (по нему подражать)
Только стандартная библиотека. Ничего не меняет, кроме --out (spec/ с .gitignore «*») и --set-builder.
"""
import json
import os
import re
import sys

CFG = '.verstka-vite-builder.json'
SKIP = {'node_modules', 'dist', '.git', '.cache', 'spec'}


def read(path):
    try:
        return open(path, encoding='utf-8').read()
    except (OSError, UnicodeDecodeError):
        return ''


def ensure_workdir(path):
    existed = os.path.isdir(path)
    os.makedirs(path, exist_ok=True)
    gi = os.path.join(path, '.gitignore')
    parent_gi = os.path.join(os.path.dirname(os.path.abspath(path)), '.gitignore')
    covered = os.path.exists(parent_gi) and read(parent_gi).strip() == '*'
    if (not existed or os.path.basename(os.path.abspath(path)) == 'spec') and not os.path.exists(gi) and not covered:
        with open(gi, 'w', encoding='utf-8') as f:
            f.write('*\n')


def walk(root, exts):
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in SKIP]
        for f in sorted(fn):
            if f.endswith(exts):
                yield os.path.join(dp, f)


def rel(path, base):
    return os.path.relpath(path, base).replace(os.sep, '/')


def layer_of(path, base):
    r = os.path.relpath(path, base).split(os.sep)
    return r[0] if len(r) > 1 else 'root'


def scan_pug(pug_dir):
    files = []
    for p in walk(pug_dir, ('.pug',)):
        text = read(p)
        lines = [ln for ln in text.splitlines() if not ln.lstrip().startswith('//-')]
        body = '\n'.join(lines)
        classes = set(re.findall(r'(?<![\w$])\.([a-zA-Z_][\w-]*)', body))
        classes |= {c for m in re.findall(r'class\s*=\s*["\']([^"\']+)["\']', body) for c in m.split()}
        files.append({
            'path': rel(p, os.path.dirname(pug_dir)),
            'layer': layer_of(p, pug_dir),
            'mixins': sorted(set(re.findall(r'^\s*mixin\s+([\w-]+)', body, re.M))),
            'includes': sorted(set(re.findall(r'^\s*include\s+(\S+)', body, re.M)))[:30],
            'classes': sorted(classes)[:50],
        })
    return files


def page_info(pug_dir):
    text = read(os.path.join(pug_dir, 'pages', 'index.pug'))
    lines = [ln for ln in text.splitlines() if not ln.lstrip().startswith('//-')]
    body = '\n'.join(lines)
    types = set(re.findall(r"pageType\s*===\s*['\"]([^'\"]+)['\"]", body))
    m = re.search(r"-\s*var\s+pageType\s*=\s*['\"]([^'\"]+)['\"]", body)
    if m:
        types.add(m.group(1))
    pages = [{'type': t, 'fileName': 'index.html' if t == 'home' else t + '.html'} for t in sorted(types)]
    if not pages and text:
        pages = [{'type': None, 'fileName': 'index.html'}]
    return sorted(types), pages


def scan_sass(sass_dir):
    files, css_vars, sass_vars, styles = [], [], [], set()
    for p in walk(sass_dir, ('.scss', '.sass')):
        text = read(p)
        name = os.path.basename(p)
        if re.match(r'_?vars', name):
            css_vars += re.findall(r'(--[\w-]+)\s*:', text)
            sass_vars += re.findall(r'^\s*(\$[\w-]+)\s*:', text, re.M)
        if re.search(r'^\s*@use\b', text, re.M):
            styles.add('use')
        if re.search(r'^\s*@import\b', text, re.M):
            styles.add('import')
        files.append({
            'path': rel(p, os.path.dirname(sass_dir)),
            'layer': layer_of(p, sass_dir),
            'mixins': sorted(set(re.findall(r'@mixin\s+([\w-]+)', text))),
            'uses': sorted(set(re.findall(r"@(?:use|import|forward)\s+['\"]([^'\"]+)['\"]", text)))[:30],
        })
    style = ('use' if styles == {'use'} else 'import' if styles == {'import'}
             else 'mixed' if styles else 'none')
    return files, sorted(set(css_vars)), sorted(set(sass_vars)), style


def naming_of(pug_files):
    classes = {c for f in pug_files for c in f['classes']}
    if not classes:
        return 'none'
    bem = sum(1 for c in classes if '__' in c or re.search(r'--', c))
    return 'bem' if bem / len(classes) >= 0.2 else 'plain'


def scan_js(project):
    js_dir = os.path.join(project, 'src', 'js')
    common = read(os.path.join(js_dir, 'common.js'))
    libs = read(os.path.join(project, 'src', 'libs', 'libs-includ.js'))
    inc = lambda t: sorted(set(re.findall(r"//\s*include\s*['\"]([^'\"]+)['\"]", t)))
    modules = sorted(rel(p, project) for p in walk(js_dir, ('.js',)) if os.path.basename(p) != 'common.js') if os.path.isdir(js_dir) else []
    libs_dir = os.path.join(project, 'src', 'libs')
    lib_files = sorted(rel(p, libs_dir) for p in walk(libs_dir, ('.js', '.css')) if os.path.basename(p) != 'libs-includ.js') if os.path.isdir(libs_dir) else []
    return {
        'commonExists': os.path.isfile(os.path.join(js_dir, 'common.js')),
        'libsIncludExists': os.path.isfile(os.path.join(project, 'src', 'libs', 'libs-includ.js')),
        'commonIncludes': inc(common),
        'libsIncludes': inc(libs),
        'modules': modules[:80],
        'libFiles': lib_files[:120],
    }


WEIGHT_WORDS = ('thin', 'extralight', 'light', 'regular', 'medium', 'semibold',
                'bold', 'extrabold', 'black', 'italic')


def parse_font(file_name):
    stem = file_name[:-6] if file_name.endswith('.woff2') else os.path.splitext(file_name)[0]
    parts = stem.split('-')
    family = parts[0]
    weight_name = parts[1] if len(parts) > 1 else 'Regular'
    low = weight_name.lower()
    known = any(w in low for w in WEIGHT_WORDS)
    weight = 400
    for w, val in (('thin', 100), ('extralight', 200), ('light', 300), ('regular', 400),
                   ('medium', 500), ('semibold', 600), ('extrabold', 800), ('bold', 700),
                   ('black', 900)):
        if w in low:
            weight = val
            break
    return {'file': file_name, 'family': family, 'weightName': weight_name,
            'weight': weight, 'style': 'italic' if 'italic' in low else 'normal',
            'knownWeight': known}


def scan_assets(project):
    assets = os.path.join(project, 'src', 'assets')
    fonts_dir = os.path.join(assets, 'fonts')
    fonts = sorted(f for f in os.listdir(fonts_dir) if f.endswith('.woff2')) if os.path.isdir(fonts_dir) else []
    parsed = [parse_font(f) for f in fonts]
    font_issues = []
    seen = {}
    for f in parsed:
        if not f['knownWeight']:
            font_issues.append(f"{f['file']}: начертание «{f['weightName']}» не распознано — сборщик поставит 400; имя файла = Семейство-Начертание.woff2")
        k = (f['family'], f['weight'], f['style'])
        seen.setdefault(k, []).append(f['file'])
    for k, fs in seen.items():
        if len(fs) > 1:
            font_issues.append(f"дубли {k[0]} {k[1]} {k[2]}: {', '.join(fs)} — генератор @font-face выдаст два одинаковых правила")
    icons_dir = os.path.join(assets, 'icons')
    icons, icon_issues, ids = [], [], {}
    if os.path.isdir(icons_dir):
        for p in walk(icons_dir, ('.svg',)):
            name = os.path.splitext(os.path.basename(p))[0]
            icons.append(rel(p, icons_dir))
            ids.setdefault(name, []).append(rel(p, icons_dir))
            text = read(p)
            if not re.search(r'viewBox\s*=\s*["\']', text) and not (re.search(r'\bwidth\s*=', text) and re.search(r'\bheight\s*=', text)):
                icon_issues.append(f'{rel(p, icons_dir)}: нет viewBox (или width/height) — спрайт упадёт')
    for name, fs in ids.items():
        if len(fs) > 1:
            icon_issues.append(f'дубль id иконки «{name}»: {", ".join(fs)} — спрайт упадёт')
    images_dir = os.path.join(assets, 'images')
    images, image_issues, stems = [], [], {}
    if os.path.isdir(images_dir):
        for p in walk(images_dir, ('.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif')):
            r = rel(p, images_dir)
            images.append(r)
            stems.setdefault(os.path.splitext(r)[0], []).append(r)
    for stem, fs in stems.items():
        if len(fs) > 1:
            image_issues.append(f'конфликт имён (один ключ манифеста): {", ".join(fs)}')
    for img in images:
        stem, ext = os.path.splitext(img)
        if ext.lower() == '.webp' and ext.lower() in ('.webp',):
            # webp рядом с jpg/png — ловушка; отдельный webp без исходников допустим
            others = [e for e in stems.get(stem, []) if e.lower() != img.lower()]
            if others:
                image_issues.append(f'{img} и {", ".join(others)}: один ключ манифеста — сборка упадёт/перезапишет')
        if ext.lower() == '.gif':
            image_issues.append(f'{img}: GIF не входит в config.images.extensions — в prod не скопируется')
    return {
        'fonts': parsed, 'fontIssues': font_issues,
        'icons': icons, 'iconIssues': icon_issues,
        'images': images, 'imageIssues': image_issues,
    }


def find_builder(project, hint, saved):
    project = os.path.abspath(project)
    parent = os.path.dirname(project)
    cands = [hint, saved, parent, os.path.dirname(parent)]
    if os.path.isdir(parent):
        try:
            cands += [os.path.join(parent, d) for d in sorted(os.listdir(parent))]
        except OSError:
            pass
    seen = set()
    for c in cands:
        if not c:
            continue
        c = os.path.abspath(os.path.expanduser(c))
        if c in seen:
            continue
        seen.add(c)
        build = os.path.join(c, 'build.mjs')
        lib = os.path.join(c, 'lib', 'config.mjs')
        if os.path.isfile(build) and os.path.isfile(lib):
            pkg = {}
            try:
                pkg = json.loads(read(os.path.join(c, 'package.json')) or '{}')
            except ValueError:
                pass
            # WORKSPACE_ROOT = родитель папки сборщика
            root = os.path.dirname(c)
            uses_root_arg = False
            # если сборщик лежит глубже (например, .../tools/vite), корень берём по build.mjs/lib/config.mjs
            cfg_text = read(lib)
            m = re.search(r"WORKSPACE_ROOT\s*=\s*path\.resolve\(\s*BUILDER_ROOT\s*,\s*['\"]\.\.['\"]\s*\)", cfg_text)
            matches = os.path.normpath(os.path.join(root, os.path.basename(project))) == os.path.normpath(project)
            node_major = None
            try:
                import subprocess
                node_major = int(subprocess.run(['node', '-v'], capture_output=True, text=True, timeout=5).stdout.strip().lstrip('v').split('.')[0])
            except Exception:
                pass
            return {
                'found': True, 'path': c, 'root': root if m else None, 'rootMatches': matches if m else None,
                'installed': os.path.isdir(os.path.join(c, 'node_modules')),
                'nodeOk': (node_major >= 22) if node_major else None,
                'version': pkg.get('version'), 'name': pkg.get('name'),
                'configSrc': read(os.path.join(lib)).count("src/pug/pages/index.pug") > 0,
            }
    return {'found': False}


def scan(project):
    src = os.path.join(project, 'src')
    pug_dir = os.path.join(src, 'pug')
    sass_dir = next((os.path.join(src, d) for d in ('sass', 'scss') if os.path.isdir(os.path.join(src, d))), '')
    pug = scan_pug(pug_dir) if os.path.isdir(pug_dir) else []
    sass, css_vars, sass_vars, style = scan_sass(sass_dir) if sass_dir else ([], [], [], 'none')
    types, pages = page_info(pug_dir) if os.path.isdir(pug_dir) else ([], [])
    data = {
        'src': {
            'pug': rel(pug_dir, project) if os.path.isdir(pug_dir) else None,
            'sass': rel(sass_dir, project) if sass_dir else None,
            'sassMatchesBuilder': os.path.basename(sass_dir) == 'sass' if sass_dir else None,
        },
        'pageTypes': types, 'pages': pages,
        'pug': pug, 'sass': sass, 'cssVars': css_vars, 'sassVars': sass_vars, 'importStyle': style,
        'naming': naming_of(pug),
        'js': scan_js(project),
        'assets': scan_assets(project),
    }
    return data


def profile_of(data):
    return {
        'pugLayers': sorted({f['layer'] for f in data['pug']}),
        'sassLayers': sorted({f['layer'] for f in data['sass']}),
        'sassDir': data['src']['sass'],
        'naming': data['naming'], 'importStyle': data['importStyle'],
        'cssVars': data['cssVars'][:40], 'sassVars': data['sassVars'][:20],
        'componentsAsMixins': any(f['mixins'] for f in data['pug'] if f['layer'] == 'components'),
        'sassMixins': sorted({m for f in data['sass'] for m in f['mixins']})[:30],
        'dataFiles': [f['path'] for f in data['pug'] if f['layer'] == 'data'][:10],
        'jsModules': data['js']['modules'][:10],
        'examples': {
            'pugBlocks': [f['path'] for f in data['pug'] if f['layer'] == 'blocks'][:6],
            'pugComponents': [f['path'] for f in data['pug'] if f['layer'] == 'components'][:6],
            'sassBlocks': [f['path'] for f in data['sass'] if f['layer'] == 'blocks'][:6],
        },
    }


def load_cfg(project):
    try:
        return json.loads(read(os.path.join(project, CFG)) or '{}')
    except ValueError:
        return {}


def save_cfg(project, cfg):
    with open(os.path.join(project, CFG), 'w', encoding='utf-8') as f:
        f.write(json.dumps(cfg, ensure_ascii=False, indent=2) + '\n')


def arg(name):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv and sys.argv.index(name) + 1 < len(sys.argv) else None


def main():
    if len(sys.argv) < 2 or sys.argv[1].startswith('-'):
        print(__doc__)
        return 2
    project = os.path.abspath(sys.argv[1])
    cfg = load_cfg(project)

    if arg('--set-builder'):
        cfg['builder'] = os.path.abspath(os.path.expanduser(arg('--set-builder')))
        save_cfg(project, cfg)
        print('OK: путь к сборщику сохранён в ' + os.path.join(project, CFG))
        return 0

    data = scan(project)
    has_content = any(
        f['layer'] in ('blocks', 'components') and os.path.basename(f['path']).rsplit('.', 1)[0] not in ('head', 'sourse', 'header', 'footer')
        for f in data['pug']
    )
    mode = 'project' if has_content else 'empty'
    result = {
        'project': project, 'mode': mode,
        'builder': find_builder(project, arg('--builder'), cfg.get('builder')),
        'profile': profile_of(data) if mode == 'project' else None,
        **data,
    }
    text = json.dumps(result, ensure_ascii=False, indent=1)
    out = arg('--out')
    if out:
        ensure_workdir(os.path.dirname(os.path.abspath(out)))
        open(out, 'w', encoding='utf-8').write(text)
        b = result['builder']
        print(f"OK: режим {mode}, pug {len(data['pug'])}, sass {len(data['sass'])}, страниц {len(data['pages'])}, "
              f"билдер {'найден ' + b['path'] if b['found'] else 'НЕ НАЙДЕН'} → {out}")
    else:
        print(text)
    return 0


if __name__ == '__main__':
    sys.exit(main())
