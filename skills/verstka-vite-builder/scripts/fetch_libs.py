#!/usr/bin/env python3
"""Скачивает свежие версии библиотек в <проект>/src/libs/ (их раздаёт и копирует сборщик).

  python3 fetch_libs.py <папка проекта> [--libs embla,fslightbox,inputmask] [--all] [--wire]

Библиотеки (файлы UMD/глобальные, без бандлера — как требует сборщик):
  embla            Embla Carousel (ядро)            → src/libs/embla/embla-carousel.umd.js
  embla-autoplay   Embla Autoplay (плагин)          → src/libs/embla/embla-carousel-autoplay.umd.js
  fslightbox       FsLightbox                       → src/libs/fslightbox/fslightbox.js
  inputmask        Inputmask 5                      → src/libs/inputmask/inputmask.min.js
По умолчанию (без --libs/--all): embla, fslightbox, inputmask. --all добавляет embla-autoplay.
--wire: раскомментирует/вставит теги <script src="libs/..."> в src/pug/blocks/sourse.pug.
Версии фиксируются в src/libs/LIBS.json (коммитьте файл — видно, что стоит).
Только стандартная библиотека; нужен доступ к registry.npmjs.org и cdn.jsdelivr.net.
"""
import json
import os
import re
import sys
import urllib.request

LIBS = {
    'embla': {
        'package': 'embla-carousel',
        'file': 'embla-carousel.umd.js',
        'dest': 'embla/embla-carousel.umd.js',
        'script': 'libs/embla/embla-carousel.umd.js',
    },
    'embla-autoplay': {
        'package': 'embla-carousel-autoplay',
        'file': 'embla-carousel-autoplay.umd.js',
        'dest': 'embla/embla-carousel-autoplay.umd.js',
        'script': 'libs/embla/embla-carousel-autoplay.umd.js',
    },
    'fslightbox': {
        'package': 'fslightbox',
        'file': 'index.js',
        'dest': 'fslightbox/fslightbox.js',
        'script': 'libs/fslightbox/fslightbox.js',
    },
    'inputmask': {
        'package': 'inputmask',
        'file': 'dist/inputmask.min.js',
        'dest': 'inputmask/inputmask.min.js',
        'script': 'libs/inputmask/inputmask.min.js',
    },
}
DEFAULT_LIBS = ['embla', 'fslightbox', 'inputmask']


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': 'verstka-vite-builder-skill'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def latest_version(pkg):
    data = json.loads(fetch('https://registry.npmjs.org/%s/latest' % pkg).decode('utf-8'))
    return data['version']


def wire_sourse(project, scripts):
    path = os.path.join(project, 'src', 'pug', 'blocks', 'sourse.pug')
    if not os.path.isfile(path):
        return None
    text = open(path, encoding='utf-8').read()
    lines = text.splitlines()
    for script in scripts:
        bare = re.escape(script)
        pat = re.compile(r'^(\s*)(//-\s*)?script\(src=["\']' + bare + r'["\']')
        found = False
        for i, line in enumerate(lines):
            m = pat.match(line)
            if m:
                lines[i] = m.group(1) + 'script' + line.split('script', 1)[1]
                found = True
                break
        if not found:
            tag = 'script(src="%s")' % script
            idx = next((i for i, l in enumerate(lines) if 'js/scripts.min.js' in l), len(lines))
            indent = re.match(r'^(\s*)', lines[idx]).group(1) if idx < len(lines) else ''
            lines.insert(idx, indent + tag)
    open(path, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    return path


def main():
    argv = sys.argv[1:]
    if not argv or argv[0].startswith('-'):
        print(__doc__)
        return 2
    project = os.path.abspath(argv[0])
    if not os.path.isdir(os.path.join(project, 'src')):
        print('Нет папки src в ' + project)
        return 2
    libs = list(DEFAULT_LIBS)
    if '--all' in argv:
        libs = list(LIBS.keys())
    if '--libs' in argv:
        i = argv.index('--libs')
        if i + 1 >= len(argv):
            print('--libs ждёт список через запятую')
            return 2
        libs = [x.strip() for x in argv[i + 1].split(',') if x.strip()]
    unknown = [x for x in libs if x not in LIBS]
    if unknown:
        print('Неизвестные библиотеки: %s. Доступны: %s' % (', '.join(unknown), ', '.join(LIBS)))
        return 2

    versions_path = os.path.join(project, 'src', 'libs', 'LIBS.json')
    versions = {}
    try:
        versions = json.loads(open(versions_path, encoding='utf-8').read())
    except (OSError, ValueError):
        pass

    scripts = []
    for name in libs:
        spec = LIBS[name]
        try:
            ver = latest_version(spec['package'])
            url = 'https://cdn.jsdelivr.net/npm/%s@%s/%s' % (spec['package'], ver, spec['file'])
            data = fetch(url)
        except Exception as e:
            print('ОШИБКА %s: %s' % (name, e))
            return 1
        dest = os.path.join(project, 'src', 'libs', *spec['dest'].split('/'))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, 'wb').write(data)
        versions[name] = {'package': spec['package'], 'version': ver, 'file': 'src/libs/' + spec['dest'], 'url': url, 'bytes': len(data)}
        scripts.append(spec['script'])
        print('OK: %-15s %s → src/libs/%s (%d КБ)' % (name, ver, spec['dest'], len(data) // 1024))

    os.makedirs(os.path.dirname(versions_path), exist_ok=True)
    open(versions_path, 'w', encoding='utf-8').write(json.dumps(versions, ensure_ascii=False, indent=2) + '\n')

    if '--wire' in argv:
        p = wire_sourse(project, scripts)
        if p:
            print('OK: теги script добавлены в ' + os.path.relpath(p, project))
    print('\nПодключение в src/pug/blocks/sourse.pug (перед js/scripts.min.js):')
    for s in scripts:
        print('  script(src="%s")' % s)
    if 'embla' in libs:
        print('Embla: глобальная переменная EmblaCarousel (автопрокрутка — EmblaCarouselAutoplay).')
    if 'fslightbox' in libs:
        print('FsLightbox: включается атрибутом data-fslightbox у ссылок, см. references/js_patterns.md.')
    if 'inputmask' in libs:
        print('Inputmask: глобальная переменная Inputmask, см. references/js_patterns.md.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
