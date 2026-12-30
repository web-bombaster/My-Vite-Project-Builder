#!/usr/bin/env python3
"""Создаёт новый проект под сборщик verstka/vite по стандарту шаблона
web-bombaster/simple-template-for-html-layout-on-gulp-and-pug, доработанному под сборщик и эталон ivolga.

  python3 scaffold.py <папка проекта> [--libs embla,fslightbox,inputmask | --no-libs] [--no-popups]

Папка проекта должна лежать рядом с папкой сборщика `vite` (или внутри --root сборщика):
корень сборщика — родитель папки vite. Существующие файлы не перезаписываются.
По умолчанию:
  - создаёт слой «попапы + формы обратной связи» из assets/popups/
    (blocks/popup-form.pug, blocks/video-modal.pug, components/_popup.scss, components/_form.scss,
    js/myscripts/popups.js) и подключает его; отключается флагом --no-popups;
  - скачивает свежие библиотеки (fetch_libs.py --wire): embla, fslightbox, inputmask;
    --no-libs пропускает скачивание (тогда script-теги останутся закомментированными).
Отличия от gulp-шаблона: mobile-first база, слои data/ и mixins/, убраны устаревшие
_font-face.sass и _mixins/_mixins.scss (ломался @use vars), пути libs — src/libs (как в сборщике).
"""
import os
import subprocess
import sys

T = '\t'

INDEX_TEMPLATE = """- var pageType = 'home'

doctype html
html(lang="ru-RU")
\t//- Для страницы укажите её тип в ветке if pageType === '...' — сборщик соберёт отдельный HTML
\tinclude ../blocks/head
\tbody#top
\t\tinclude ../blocks/header

\t\t//- home — главная страница
\t\tif pageType === 'home'
\t\t\tmain
\t\t\t\t//- секции главной: include ../blocks/hero

\t\t//- Новая страница: добавьте ветку и (при желании) имя файла в vite/lib/config.mjs
\t\t//- if pageType === 'about'
\t\t//- \tmain
\t\t//- \t\tinclude ../blocks/about

\t\tinclude ../blocks/footer
{popups}\t\tinclude ../blocks/sourse
"""

POPUPS_PUG = "\t\tinclude ../blocks/popup-form\n\t\tinclude ../blocks/video-modal\n"

HEADER_TEMPLATE = """header.header
\t.container.header__inner
\t\ta.header__logo(href="index.html") Логотип
\t\tnav.header__nav(aria-label="Основная навигация")
\t\t\ta.header__link(href="index.html") Главная
{cta}"""

HEADER_CTA = "\t\tbutton.btn.header__cta(type=\"button\", data-popup=\"form\", data-form-topic=\"Заявка из шапки\", data-form-source=\"header\", data-form-button=\"header-cta\") Заказать звонок\n"

COMMON_TEMPLATE = """document.addEventListener("DOMContentLoaded", function () {
\t// Модули из src/js/myscripts подключаются директивой include (синтаксис — references/js_patterns.md)
{modules}});
"""

COMMON_MODULES = "\t// include './myscripts/popups.js'\n"

MAIN_SCSS_TEMPLATE = """// Базовые стили
@use "base/normalize";
@use "base/fonts";
@use "base/vars";
@use "base/mixins";
@use "base/main";

// Блоки
@use "blocks/header";
@use "blocks/footer";

// Компоненты
@use "components/button";
{components}"""

POPUPS_SCSS = '@use "components/popup";\n@use "components/form";\n'

POPUPS_ASSETS = {
    'src/pug/blocks/popup-form.pug': 'popup-form.pug',
    'src/pug/blocks/video-modal.pug': 'video-modal.pug',
    'src/sass/components/_popup.scss': '_popup.scss',
    'src/sass/components/_form.scss': '_form.scss',
    'src/js/myscripts/popups.js': 'popups.js',
}

FILES = {
    '.gitignore': ".DS_Store\n.vscode\n*.log\n",
    'src/pug/pages/index.pug': INDEX_TEMPLATE,
    'src/pug/blocks/head.pug': """-
\tconst titles = {
\t\thome: 'Главная'
\t\t//- price: 'Прайс'
\t}
head
\tmeta(charset="UTF-8")
\tmeta(name="viewport", content="width=device-width, initial-scale=1.0")
\ttitle= titles[pageType] || 'Главная'
\tlink(href="css/main.min.css", rel="stylesheet")
""",
    'src/pug/blocks/header.pug': None,
    'src/pug/blocks/footer.pug': """footer.footer
\t.container.footer__inner
\t\tp.footer__copy © 2026 Все права защищены.
""",
    'src/pug/blocks/sourse.pug': """//- Сторонние библиотеки: свежие версии качает fetch_libs.py (см. references/builder_rules.md)
//- script(src="libs/embla/embla-carousel.umd.js")
//- script(src="libs/fslightbox/fslightbox.js")
//- script(src="libs/inputmask/inputmask.min.js")
script(src="js/scripts.min.js")
""",
    'src/pug/components/button.pug': """mixin button(text, href = '#', variant = '')
\t- const cls = 'btn' + (variant ? ' btn--' + variant : '')
\ta(class=cls, href=href)&attributes(attributes)= text
""",
    'src/pug/components/.gitkeep': '',
    'src/pug/data/.gitkeep': '',
    'src/pug/mixins/.gitkeep': '',
    'src/js/common.js': None,
    'src/js/myscripts/.gitkeep': '',
    'src/libs/libs-includ.js': """// include './../../dist/js/common.min.js'
// Библиотеки, которые нужно склеить в scripts.min.js, подключайте директивой include из src/libs/...
// (пример синтаксиса — references/builder_rules.md; путь считается от этого файла)
// Обычные библиотеки (Embla, FsLightbox, Inputmask) подключаются тегами script в blocks/sourse.pug.
""",
    'src/assets/fonts/.gitkeep': '',
    'src/assets/icons/.gitkeep': '',
    'src/assets/images/.gitkeep': '',
    'src/sass/main.scss': None,
    'src/sass/base/_fonts.scss': "// Генерируется сборщиком из src/assets/fonts/*.woff2 — руками не править\n",
    'src/sass/base/_normalize.scss': """// Сброс стилей браузера. Правила с селекторами атрибутов/псевдоклассов оборачивай в :where()
// (нулевая специфичность), чтобы не перебивать классы блоков.
*,
*::before,
*::after {
\tbox-sizing: border-box;
}

:where(html) {
\t-webkit-text-size-adjust: 100%;
}

:where(body, h1, h2, h3, h4, h5, h6, p, figure, blockquote, dl, dd) {
\tmargin: 0;
}

:where(ul, ol) {
\tmargin: 0;
\tpadding: 0;
\tlist-style: none;
}

:where(button, input, select, textarea) {
\tfont: inherit;
\tcolor: inherit;
}

:where(button) {
\tpadding: 0;
\tborder: 0;
\tbackground: none;
\tcursor: pointer;
}

:where(a) {
\tcolor: inherit;
\ttext-decoration: none;
}

:where(img, video) {
\tdisplay: block;
\tmax-width: 100%;
\theight: auto;
}

:where(svg) {
\tdisplay: block;
\tmax-width: 100%;
}

:where(table) {
\tborder-collapse: collapse;
\tborder-spacing: 0;
}

[hidden] {
\tdisplay: none !important;
}
""",
    'src/sass/base/_vars.scss': """// Токены макета (export_tokens.js): недостающие добавляйте сюда в том же формате
:root {
\t// Цвета
\t--color-text: #1a1a1a;
\t--color-bg: #ffffff;
\t--color-accent: #f7941d;
\t--color-gray: #666666;
\t--color-light-gray: #f7f7f7;
\t--color-divider: #e6e6e6;
\t--color-error: #d64545;
\t// Шрифт
\t--font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
\t// Сетка
\t--container: 1312px;
\t--gutter: clamp(16px, 4vw, 30px);
\t// Радиусы
\t--radius: 16px;
\t--radius-sm: 8px;
}

// Брейкпоинты пишем явными значениями прямо в медиазапросах: @media (min-width: 992px) { … }
// Стандарт макета (mobile-first: база XS + min-width): 620px, 768px, 992px, 1200px, 1600px
""",
    'src/sass/base/_mixins.scss': """// Миксины без брейкпоинтов: разрешения пишем явно в @media
@mixin hover {
\t@media (hover: hover) {
\t\t&:hover {
\t\t\t@content;
\t\t}
\t}
}

@mixin focus-ring($color: var(--color-accent)) {
\t&:focus-visible {
\t\toutline: 2px solid $color;
\t\toutline-offset: 2px;
\t}
}
""",
    'src/sass/base/_main.scss': """html {
\tbox-sizing: border-box;
\ttext-rendering: auto;
}

*,
*::before,
*::after {
\tbox-sizing: inherit;
}

body {
\tdisplay: flex;
\tflex-direction: column;
\tmargin: 0;
\tmin-height: 100vh;
\tcolor: var(--color-text);
\tfont-weight: 400;
\tfont-size: 16px;
\tline-height: 1.5;
\tfont-family: var(--font-family);
\toverflow-wrap: break-word;
\tbackground-color: var(--color-bg);
\toverflow-x: hidden;
}

main {
\tflex: 1 0 auto;
}

.container {
\twidth: 100%;
\tmax-width: calc(var(--container) + var(--gutter) * 2);
\tmargin-inline: auto;
\tpadding-inline: var(--gutter);
}

.visually-hidden {
\tposition: absolute;
\tclip-path: inset(100%);
\tmargin: -1px;
\tborder: 0;
\tpadding: 0;
\twidth: 1px;
\theight: 1px;
\twhite-space: nowrap;
\tclip: rect(0 0 0 0);
\toverflow: hidden;
}

.no-scroll,
body.is-locked {
\toverflow: hidden;
}

.h1 {
\tmargin: 0;
\tcolor: var(--color-text);
\tfont-weight: 600;
\tfont-size: clamp(26px, 2vw + 16px, 40px);
\tline-height: 1.2;
\ttext-wrap: balance;
}

.h2 {
\tmargin: 0;
\tcolor: var(--color-text);
\tfont-weight: 600;
\tfont-size: clamp(24px, 1.5vw + 16px, 36px);
\tline-height: 1.15;
\ttext-wrap: balance;
}

.h3 {
\tmargin: 0;
\tcolor: var(--color-text);
\tfont-weight: 600;
\tfont-size: clamp(20px, 1vw + 14px, 26px);
\tline-height: 1.25;
\ttext-wrap: balance;
}

h1,
h2,
h3 {
\ttext-wrap: balance;
}

.sections-column {
\tdisplay: flex;
\tflex-direction: column;
\tgap: clamp(40px, 6vw, 120px);
\tpadding-block: clamp(40px, 6vw, 120px);
}
""",
    'src/sass/blocks/_header.scss': """.header {
\tpadding-block: 16px;
}

.header__inner {
\tdisplay: flex;
\talign-items: center;
\tjustify-content: space-between;
\tgap: 16px;
}

.header__logo {
\tfont-weight: 700;
}

.header__nav {
\tdisplay: none;
\tgap: 24px;

\t@media (min-width: 992px) {
\t\tdisplay: flex;
\t}
}
""",
    'src/sass/blocks/_footer.scss': """.footer {
\tpadding-block: 32px;
\tborder-top: 1px solid var(--color-divider);
}
""",
    'src/sass/components/_button.scss': """@use '../base/mixins' as *;

.btn {
\tdisplay: inline-flex;
\talign-items: center;
\tjustify-content: center;
\tgap: 8px;
\tpadding: 12px 24px;
\tborder: 1px solid transparent;
\tborder-radius: 8px;
\tcolor: #fff;
\tbackground-color: var(--color-accent);
\tfont-weight: 600;
\tline-height: 1.2;
\ttext-align: center;
\ttransition: background-color 0.2s, color 0.2s, border-color 0.2s;

\t@include hover {
\t\tfilter: brightness(0.95);
\t}

\t@include focus-ring;
}

.btn--ghost {
\tcolor: var(--color-accent);
\tbackground-color: transparent;
\tborder-color: currentColor;
}
""",
}

def write(path, text):
    if os.path.exists(path):
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)
    return True


def main():
    argv = sys.argv[1:]
    if not argv or argv[0].startswith('-'):
        print(__doc__)
        return 2
    project = os.path.abspath(argv[0])
    libs = 'embla,fslightbox,inputmask'
    if '--no-libs' in argv:
        libs = None
    if '--libs' in argv:
        libs = argv[argv.index('--libs') + 1]
    with_popups = '--no-popups' not in argv

    files = dict(FILES)
    files['src/pug/pages/index.pug'] = INDEX_TEMPLATE.replace('{popups}', POPUPS_PUG if with_popups else '')
    files['src/pug/blocks/header.pug'] = HEADER_TEMPLATE.replace('{cta}', HEADER_CTA if with_popups else '')
    files['src/js/common.js'] = COMMON_TEMPLATE.replace('{modules}', COMMON_MODULES if with_popups else '')
    files['src/sass/main.scss'] = MAIN_SCSS_TEMPLATE.replace('{components}', POPUPS_SCSS if with_popups else '')
    if with_popups:
        assets_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'popups')
        for dest, src_name in POPUPS_ASSETS.items():
            files[dest] = open(os.path.join(assets_dir, src_name), encoding='utf-8').read()

    created = []
    for rel, text in files.items():
        if write(os.path.join(project, rel), text):
            created.append(rel)
    print('OK: создано %d файлов в %s' % (len(created), project))
    for r in created:
        print('  ' + r)
    if libs:
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fetch_libs.py')
        rc = subprocess.call([sys.executable, script, project, '--libs', libs, '--wire'])
        if rc != 0:
            print('Библиотеки не скачались (нет сети?) — запустите позже: fetch_libs.py <проект> --wire')
    return 0


if __name__ == '__main__':
    sys.exit(main())
