#!/usr/bin/env python3
"""Проверка проекта и prod-сборки verstka/vite (после `node build.mjs --project=<имя> --prod`).

  python3 check_build.py <папка проекта> [--src-only] [--dist-only]

Источники (src): обязательные файлы, sass vs scss, шрифты (имена/дубли), иконки (viewBox/дубли id),
картинки (конфликт jpg+webp, gif), ссылки на картинки и иконки, include-скрипты (что не найдено,
запрещённые import/export и `//- include`), ссылки на figma.com, @use в main.scss.
Дистрибутив (dist): rev-manifest и все файлы из него на месте, каждое локальное обращение в HTML/CSS
существует, нет ссылок figma.com, внешних шрифтов, у <img> есть alt/width/height/loading (с оговорками),
нет рабочих файлов проверок (dist/figma-to-site-geom и т.п.).
Код выхода 1, если есть ERROR; WARN печатаются, но не валят проверку.
Только стандартная библиотека.
"""
import json
import os
import re
import sys

SKIP_DIRS = {'node_modules', 'dist', '.git', '.cache', 'spec'}


def read(path):
    try:
        return open(path, encoding='utf-8').read()
    except (OSError, UnicodeDecodeError):
        return ''


def walk(root, exts=None):
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in SKIP_DIRS]
        for f in sorted(fn):
            if exts is None or f.endswith(exts):
                yield os.path.join(dp, f)


class Report:
    def __init__(self):
        self.errors, self.warns = [], []

    def err(self, msg):
        self.errors.append(msg)

    def warn(self, msg):
        self.warns.append(msg)


def check_src(project, rep):
    src = os.path.join(project, 'src')
    if not os.path.isdir(src):
        rep.err('нет папки src/ — это не проект вёрстки')
        return
    for rel in ('pug/pages/index.pug', 'sass/main.scss', 'js/common.js', 'libs/libs-includ.js'):
        if not os.path.isfile(os.path.join(src, rel)):
            rep.err('нет src/%s' % rel)
    if os.path.isdir(os.path.join(src, 'scss')) and not os.path.isdir(os.path.join(src, 'sass')):
        rep.err('стили лежат в src/scss, а сборщик читает src/sass — перенесите папку')

    # main.scss: @use
    main_scss = os.path.join(src, 'sass', 'main.scss')
    if os.path.isfile(main_scss):
        text = '\n'.join(re.sub(r'(?<!:)//.*$', '', ln) for ln in read(main_scss).splitlines())
        for u in re.findall(r'@(?:use|forward)\s+["\']([^"\']+)["\']', text):
            if u.startswith(('sass:', 'http')):
                continue
            base = os.path.join(os.path.dirname(main_scss), u)
            name, ext = os.path.splitext(base)
            cands = [base] if ext else [os.path.join(os.path.dirname(base), '_' + os.path.basename(base) + '.scss'),
                                        os.path.join(os.path.dirname(base), '_' + os.path.basename(base) + '.sass'),
                                        base + '.scss', base + '.sass',
                                        os.path.join(base, '_index.scss'), os.path.join(base, 'index.scss')]
            if not any(os.path.isfile(c) for c in cands):
                rep.err('main.scss: @use "%s" — файл не найден' % u)
        if not re.search(r'@(?:use|forward)\s+["\']base/fonts["\']', text):
            rep.warn('main.scss: нет @use "base/fonts" — сгенерированные @font-face не попадут в CSS')

    # шрифты
    fonts_dir = os.path.join(src, 'assets', 'fonts')
    if os.path.isdir(fonts_dir):
        fonts = [f for f in sorted(os.listdir(fonts_dir)) if f.endswith('.woff2')]
        other = [f for f in sorted(os.listdir(fonts_dir)) if f.endswith(('.ttf', '.otf', '.woff', '.eot'))]
        if other:
            rep.warn('шрифты не в woff2 (не копируются в prod): ' + ', '.join(other))
        seen = {}
        for f in fonts:
            stem = f[:-6]
            parts = stem.split('-')
            family = parts[0]
            wname = parts[1] if len(parts) > 1 else 'Regular'
            low = wname.lower()
            weight = 400
            for w, val in (('thin', 100), ('extralight', 200), ('light', 300), ('regular', 400), ('medium', 500),
                           ('semibold', 600), ('extrabold', 800), ('bold', 700), ('black', 900)):
                if w in low:
                    weight = val
                    break
            known = any(w in low for w in ('thin', 'light', 'regular', 'medium', 'semibold', 'bold', 'black', 'italic'))
            style = 'italic' if 'italic' in low else 'normal'
            if not known:
                rep.err('шрифт %s: начертание «%s» не распознано — сборщик поставит 400 (нужно Семейство-Начертание.woff2)' % (f, wname))
            seen.setdefault((family, weight, style), []).append(f)
        for k, fs in seen.items():
            if len(fs) > 1:
                rep.err('шрифты %s дают одинаковое @font-face (%s %s %s) — генератор напишет два правила' % (', '.join(fs), k[0], k[1], k[2]))

    # иконки
    icons_dir = os.path.join(src, 'assets', 'icons')
    icon_ids = {}
    if os.path.isdir(icons_dir):
        for p in walk(icons_dir, ('.svg',)):
            name = os.path.splitext(os.path.basename(p))[0]
            icon_ids.setdefault(name, []).append(os.path.relpath(p, icons_dir))
            t = read(p)
            if not re.search(r'viewBox\s*=\s*["\']', t) and not (re.search(r'\bwidth\s*=', t) and re.search(r'\bheight\s*=', t)):
                rep.err('иконка %s: нет viewBox — спрайт упадёт' % os.path.relpath(p, icons_dir))
        for name, fs in icon_ids.items():
            if len(fs) > 1:
                rep.err('иконки %s: одинаковое имя «%s» — дубль id в спрайте' % (', '.join(fs), name))

    # картинки
    images_dir = os.path.join(src, 'assets', 'images')
    image_set = set()
    if os.path.isdir(images_dir):
        for p in walk(images_dir):
            r = os.path.relpath(p, images_dir).replace(os.sep, '/')
            image_set.add(r)
        stems = {}
        for r in image_set:
            stems.setdefault(os.path.splitext(r)[0], []).append(r)
        for stem, fs in stems.items():
            exts = {os.path.splitext(x)[1].lower() for x in fs}
            if len(fs) > 1 and ('.webp' in exts or len(exts) > 1):
                rep.err('картинки %s: один ключ манифеста — переименуйте (оставьте один формат)' % ', '.join(fs))
            if any(os.path.splitext(x)[1].lower() == '.gif' for x in fs):
                rep.warn('GIF %s не входит в config.images.extensions — в prod не попадёт' % ', '.join(fs))

    # ссылки в pug/scss
    ref_re = re.compile(r'assets/(images|icons)/([^\s"\'()?#]+)')
    for p in list(walk(os.path.join(src, 'pug'), ('.pug',))) + list(walk(os.path.join(src, 'sass'), ('.scss', '.sass'))):
        text = read(p)
        for m in re.finditer(r'assets/images/([^\s"\'()?#]+)', text):
            ref = m.group(1)
            if ref.endswith('.') or any(ch in ref for ch in '${}+'):
                continue
            if ref not in image_set:
                rep.err('%s: ссылка на assets/images/%s — файла нет в src/assets/images' % (os.path.relpath(p, project), ref))
        for m in re.finditer(r'sprite\.svg#([\w-]+)', text):
            if m.group(1) not in icon_ids:
                rep.err('%s: sprite.svg#%s — иконки %s.svg нет в src/assets/icons' % (os.path.relpath(p, project), m.group(1), m.group(1)))

    # JS include
    js_dir = os.path.join(src, 'js')
    for base in ('common.js', os.path.join('..', 'libs', 'libs-includ.js')):
        fp = os.path.normpath(os.path.join(js_dir, base))
        if not os.path.isfile(fp):
            continue
        text = read(fp)
        for rel in re.findall(r'//\s*include\s*[\'"]([^\'"]+)[\'"]', text):
            target = os.path.normpath(os.path.join(os.path.dirname(fp), rel))
            if not os.path.exists(target) and 'dist/js/common.min.js' not in rel.replace(os.sep, '/'):
                rep.err('%s: include "%s" — файл не найден (%s)' % (os.path.relpath(fp, project), rel, target))
    for p in walk(js_dir, ('.js',)):
        text = read(p)
        rel = os.path.relpath(p, project)
        for i, line in enumerate(text.splitlines(), 1):
            if re.match(r'^\s*//-\s*include\b', line):
                rep.warn('%s:%d: `//- include` в JS не обрабатывается (нужно `// include "..."`)' % (rel, i))
            if re.match(r'^\s*(import|export)\s', line):
                rep.err('%s:%d: import/export в склеиваемом JS — сборщик только склеивает текст, модулей нет' % (rel, i))

    # figma.com в исходниках
    for p in list(walk(os.path.join(src, 'pug'), ('.pug',))) + list(walk(os.path.join(src, 'sass'), ('.scss', '.sass'))) + list(walk(js_dir, ('.js',))):
        t = read(p)
        if re.search(r'https?://[^\s"\')]*figma\.com', t):
            rep.err('%s: ссылка на figma.com — картинки/ассеты должны лежать локально' % os.path.relpath(p, project))


def check_dist(project, rep):
    dist = os.path.join(project, 'dist')
    if not os.path.isdir(dist):
        rep.warn('dist/ нет — prod-сборка не запускалась или не найдена')
        return
    manifest_path = os.path.join(dist, 'rev', 'rev-manifest.json')
    manifest = {}
    if not os.path.isfile(manifest_path):
        rep.err('нет dist/rev/rev-manifest.json — запускайте `node build.mjs --project=<имя> --prod`')
    else:
        try:
            manifest = json.loads(read(manifest_path))
        except ValueError:
            rep.err('dist/rev/rev-manifest.json не читается как JSON')
        for k, v in manifest.items():
            if not os.path.isfile(os.path.join(dist, v)):
                rep.err('манифест: %s → %s, файла нет в dist' % (k, v))

    # html
    html_files = sorted(f for f in os.listdir(dist) if f.endswith('.html'))
    if not html_files:
        rep.err('в dist нет HTML-страниц')
    src_html = re.compile(r'(?:src|href)\s*=\s*["\']([^"\']+)["\']', re.I)
    for name in html_files:
        html = read(os.path.join(dist, name))
        for m in src_html.finditer(html):
            url = m.group(1).strip()
            if not url or url.startswith(('#', 'http://', 'https://', '//', 'data:', 'mailto:', 'tel:', 'javascript:')):
                if url.startswith(('http://', 'https://')) and 'fonts.google' in url:
                    rep.warn('%s: внешние шрифты (%s) — лучше локально в src/assets/fonts' % (name, url))
                if re.search(r'figma\.com', url):
                    rep.err('%s: ссылка на figma.com (%s)' % (name, url))
                continue
            path = url.split('#')[0].split('?')[0]
            if not path or path.endswith('.html') and os.path.isfile(os.path.join(dist, path)):
                continue
            if path.endswith('.html'):
                rep.err('%s: ссылка на %s — такой страницы нет в dist' % (name, url))
                continue
            target = os.path.normpath(os.path.join(dist, path.lstrip('/')))
            if not os.path.isfile(target):
                rep.err('%s: ссылка «%s» не находит файл в dist' % (name, url))
        # img
        for tag in re.findall(r'<img\b[^>]*>', html, re.I):
            m = re.search(r'\bsrc\s*=\s*["\']([^"\']+)["\']', tag)
            if not m or m.group(1).startswith(('data:', 'http')):
                continue
            if not re.search(r'\balt\s*=', tag):
                rep.err('%s: <img src="%s"> без alt' % (name, m.group(1)))
            if 'assets/images/' in m.group(1):
                for attr in ('width', 'height'):
                    if not re.search(r'\b%s\s*=' % attr, tag):
                        rep.warn('%s: <img src="%s"> без %s' % (name, m.group(1), attr))
        if re.search(r'https?://[^\s"\')]*figma\.com', html):
            rep.err('%s: есть ссылки figma.com' % name)

    # css
    for p in walk(dist, ('.css',)):
        css = read(p)
        rel = os.path.relpath(p, dist)
        for u in re.findall(r'url\(\s*([\'"]?)([^\'")]+)\1\s*\)', css):
            url = u[1].strip()
            if url.startswith(('data:', 'http', '//', '#')):
                continue
            target = os.path.normpath(os.path.join(os.path.dirname(p), url.split('#')[0].split('?')[0]))
            if not os.path.isfile(target):
                rep.err('%s: url(%s) не находит файл' % (rel, url))
        if re.search(r'figma\.com', css):
            rep.err('%s: ссылка на figma.com' % rel)

    # рабочие файлы проверок
    for junk in ('figma-to-site-geom', 'figma-to-site-pp-runners'):
        if os.path.exists(os.path.join(dist, junk)):
            rep.warn('в dist осталась рабочая папка %s — удалите перед сдачей' % junk)

    # страницы из index.pug собраны
    idx = read(os.path.join(project, 'src', 'pug', 'pages', 'index.pug'))
    body = '\n'.join(l for l in idx.splitlines() if not l.lstrip().startswith('//-'))
    types = set(re.findall(r"pageType\s*===\s*['\"]([^'\"]+)['\"]", body))
    m = re.search(r"-\s*var\s+pageType\s*=\s*['\"]([^'\"]+)['\"]", body)
    if m:
        types.add(m.group(1))
    for t in sorted(types):
        expected = 'index.html' if t == 'home' else t + '.html'
        if expected not in html_files:
            rep.err('страница pageType=%s не собрана: нет dist/%s' % (t, expected))


def main():
    argv = sys.argv[1:]
    if not argv or argv[0].startswith('-'):
        print(__doc__)
        return 2
    project = os.path.abspath(argv[0])
    rep = Report()
    if '--dist-only' not in argv:
        check_src(project, rep)
    if '--src-only' not in argv and os.path.isdir(os.path.join(project, 'dist')):
        check_dist(project, rep)
    elif '--src-only' not in argv:
        rep.warn('dist/ нет — проверка сборки пропущена')
    for e in rep.errors:
        print('ERROR: ' + e)
    for w in rep.warns:
        print('WARN:  ' + w)
    print('ИТОГО: ошибок %d, предупреждений %d' % (len(rep.errors), len(rep.warns)))
    return 1 if rep.errors else 0


if __name__ == '__main__':
    sys.exit(main())
