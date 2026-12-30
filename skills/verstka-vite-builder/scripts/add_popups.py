#!/usr/bin/env python3
"""Добавляет слой «попапы + формы обратной связи» в существующий проект verstka/vite.

  python3 add_popups.py <папка проекта>

Копирует недостающие файлы из assets/popups/:
  src/pug/blocks/popup-form.pug, src/pug/blocks/video-modal.pug,
  src/sass/components/_popup.scss, src/sass/components/_form.scss,
  src/js/myscripts/popups.js
и подключает их:
  - include попапов в src/pug/pages/index.pug перед blocks/sourse;
  - @use "components/popup"; @use "components/form"; в src/sass/main.scss;
  - // include './myscripts/popups.js' в src/js/common.js.
Существующие файлы не перезаписываются; правки разметки/подключений идемпотентны.
Триггеры в ваши кнопки не добавляет — печатает примеры (см. references/popups.md).
"""
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets', 'popups')

FILES = [
    ('src/pug/blocks/popup-form.pug', 'popup-form.pug'),
    ('src/pug/blocks/video-modal.pug', 'video-modal.pug'),
    ('src/sass/components/_popup.scss', '_popup.scss'),
    ('src/sass/components/_form.scss', '_form.scss'),
    ('src/js/myscripts/popups.js', 'popups.js'),
]


def read(path):
    try:
        return open(path, encoding='utf-8').read()
    except OSError:
        return None


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8').write(text)


def wire_index(project):
    path = os.path.join(project, 'src', 'pug', 'pages', 'index.pug')
    text = read(path)
    if text is None:
        return 'index.pug не найден'
    if 'blocks/popup-form' in text and 'blocks/video-modal' in text:
        return 'уже подключено'
    lines = text.splitlines()
    idx = next((i for i, l in enumerate(lines) if 'include ../blocks/sourse' in l), None)
    if idx is not None:
        indent = lines[idx][: len(lines[idx]) - len(lines[idx].lstrip())]
        add = []
        if 'blocks/popup-form' not in text:
            add.append(indent + 'include ../blocks/popup-form')
        if 'blocks/video-modal' not in text:
            add.append(indent + 'include ../blocks/video-modal')
        lines[idx:idx] = add
        write(path, '\n'.join(lines) + '\n')
        return 'добавлены include перед blocks/sourse'
    add = []
    if 'blocks/popup-form' not in text:
        add.append('include ../blocks/popup-form')
    if 'blocks/video-modal' not in text:
        add.append('include ../blocks/video-modal')
    write(path, text.rstrip('\n') + '\n\n' + '\n'.join(add) + '\n')
    return 'include добавлены в конец index.pug (blocks/sourse не найден — проверьте отступ)'


def wire_scss(project):
    path = os.path.join(project, 'src', 'sass', 'main.scss')
    text = read(path)
    if text is None:
        return 'main.scss не найден'
    add = []
    if 'components/popup' not in text:
        add.append('@use "components/popup";')
    if 'components/form' not in text:
        add.append('@use "components/form";')
    if not add:
        return 'уже подключено'
    write(path, text.rstrip('\n') + '\n\n// Попапы и формы (verstka-vite-builder)\n' + '\n'.join(add) + '\n')
    return 'добавлены @use: ' + ', '.join(add)


def wire_common(project):
    path = os.path.join(project, 'src', 'js', 'common.js')
    text = read(path)
    if text is None:
        return 'common.js не найден'
    if 'myscripts/popups.js' in text:
        return 'уже подключено'
    line = "// include './myscripts/popups.js'"
    idx = text.rfind('});')
    if idx != -1:
        before = text[:idx]
        # отступ по последней строке перед закрывающей скобкой
        last_line = before.splitlines()[-1] if before.splitlines() else ''
        indent = last_line[: len(last_line) - len(last_line.lstrip())] if last_line.strip() else ''
        if not indent:
            indent = '\t'
        new = before.rstrip('\n') + '\n' + indent + line + '\n' + text[idx:]
    else:
        new = text.rstrip('\n') + '\n' + line + '\n'
    write(path, new)
    return 'добавлен include в common.js'


def main():
    argv = sys.argv[1:]
    if not argv or argv[0].startswith('-'):
        print(__doc__)
        return 2
    project = os.path.abspath(argv[0])
    if not os.path.isdir(os.path.join(project, 'src')):
        print('Нет папки src в ' + project)
        return 2

    print('Файлы:')
    for dest, src_name in FILES:
        target = os.path.join(project, dest)
        if os.path.exists(target):
            print('  есть, не трогаю: ' + dest)
        else:
            os.makedirs(os.path.dirname(target), exist_ok=True)
            shutil.copyfile(os.path.join(ASSETS, src_name), target)
            print('  создан: ' + dest)

    print('Подключения:')
    print('  index.pug: ' + wire_index(project))
    print('  main.scss: ' + wire_scss(project))
    print('  common.js: ' + wire_common(project))

    print('''
Примеры триггеров:
  button.btn(type="button", data-popup="form", data-form-topic="Заявка из шапки", data-form-source="header", data-form-button="header-cta") Заказать звонок
  button(type="button", data-popup="video", data-video="https://www.youtube.com/embed/VIDEO_ID") Смотреть видео

Конвенции и интеграция FetchIt/FormIt — references/popups.md скилла verstka-vite-builder.
Токены --popup-* / --form-* берут значения из --color-* с нейтральными fallback — при желании переопределите их в своём партиале.''')
    return 0


if __name__ == '__main__':
    sys.exit(main())
