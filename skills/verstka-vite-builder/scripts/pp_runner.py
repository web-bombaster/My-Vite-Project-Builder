#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Делает из pp_diff.js «запускаемые» обёртки: геометрия кадра зашита внутри, настройка window.__pp не слетает.

  python3 pp_runner.py <папка для обёрток> XL L M Tablet S XS [--geom-from spec/geom --serve-dir <папка статики>] [--url-prefix /путь/]

Для verstka/vite: dev-сервер отдаёт <проект>/src/assets по /assets/..., поэтому геометрию и pp_diff.js кладут так:
  python3 pp_runner.py spec/pp-runners XL L M Tablet S XS --geom-from spec/geom --serve-dir <проект>/src/assets --url-prefix /assets/figma-to-site-geom
  (после проверки папку <проект>/src/assets/figma-to-site-geom удалить; в prod — в dist/figma-to-site-geom и удалить после)

Зачем: pp_diff.js читает window.__pp, а он сбрасывается при любой перезагрузке страницы (HMR dev-сервера
после правки CSS). Тогда скрипт молча сверяет кадр L с окном другой ширины и выдаёт сотни ложных расхождений.
Обёртка run-<кадр>.js задаёт геометрию сама: evaluate_script с sourcePath=<папка>/run-<кадр>.js.

Имена и места (чтобы по папке было видно, откуда она взялась, и чтобы она не попала в коммит):
  - папку обёрток называй figma-to-site-pp-runners (она должна быть внутри рабочей области chrome-devtools MCP,
    иначе «Access denied»); в ней создаётся .gitignore «*». После работы папку удали;
  - --geom-from <папка с geom-<кадр>.tsv> --serve-dir <папка статики сервера> копирует геометрию в
    <serve-dir>/figma-to-site-geom/ (тоже с .gitignore «*») и прописывает этот адрес в обёртки; у Next.js
    serve-dir = public. Без этих флагов адрес /spec/geom-<кадр>.tsv. Папку figma-to-site-geom удали после работы.

Когда pp_all.js не годится: проект запрещает iframe (X-Frame-Options: DENY, CSP frame-ancestors).
Окно уже 500px chrome-devtools не сужает: для XS используй emulate с viewport <ширина>x900x1.
"""
import os
import shutil
import sys

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pp_diff.js')
GEOM_DIR = 'figma-to-site-geom'


def ensure_workdir(path):
    """Создаёт рабочую папку и кладёт в неё .gitignore с «*», чтобы выгрузки не попали в коммит.
    Папка, которую скрипт создал сам или которая называется spec, считается рабочей; чужие папки не трогаем."""
    existed = os.path.isdir(path)
    os.makedirs(path, exist_ok=True)
    gi = os.path.join(path, '.gitignore')
    parent_gi = os.path.join(os.path.dirname(os.path.abspath(path)), '.gitignore')
    covered = os.path.exists(parent_gi) and open(parent_gi, encoding='utf-8').read().strip() == '*'   # родитель уже всё игнорирует
    if (not existed or False) and not os.path.exists(gi) and not covered:
        with open(gi, 'w', encoding='utf-8') as f:
            f.write('*\n')


def main():
    argv = sys.argv[1:]
    opts = {}
    for key in ('--geom-from', '--serve-dir', '--url-prefix'):
        if key in argv:
            i = argv.index(key)
            opts[key] = argv[i + 1]
            del argv[i:i + 2]
    if len(argv) < 2:
        print(__doc__)
        return 2
    out, frames = argv[0], argv[1:]
    ensure_workdir(out)
    prefix = '/spec'
    if '--geom-from' in opts or '--serve-dir' in opts:
        if '--geom-from' not in opts or '--serve-dir' not in opts:
            print('--geom-from и --serve-dir задаются вместе')
            return 2
        dst = os.path.join(opts['--serve-dir'], GEOM_DIR)
        ensure_workdir(dst)
        gi = os.path.join(dst, '.gitignore')
        if not os.path.exists(gi):
            open(gi, 'w', encoding='utf-8').write('*\n')
        for name in frames:
            shutil.copy(os.path.join(opts['--geom-from'], f'geom-{name}.tsv'), dst)
        shutil.copy(SRC, os.path.join(dst, 'pp_diff.js'))
        prefix = opts.get('--url-prefix', '/' + GEOM_DIR)
    src = open(SRC, encoding='utf-8').read().strip()
    for name in frames:
        with open(os.path.join(out, f'run-{name}.js'), 'w', encoding='utf-8') as f:
            f.write("async () => {\n  window.__pp = { geom: '%s/geom-%s.tsv' };\n  const fn = (%s);\n  return await fn();\n}\n" % (prefix, name, src))
    print(f'OK: {len(frames)} обёрток в {out}, геометрия по адресу {prefix}/geom-<кадр>.tsv')
    return 0


if __name__ == '__main__':
    sys.exit(main())
