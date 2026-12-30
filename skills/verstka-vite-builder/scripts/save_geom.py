#!/usr/bin/env python3
"""Достаёт TSV геометрии (export_geom.js) из журнала сессии Claude Code и сохраняет в файл.

  python3 save_geom.py <журнал.jsonl> <выходной.tsv> <ширина кадра> [--name <часть имени кадра>]

Зачем: ответ `use_figma` с геометрией приходит в контекст, а перепечатывать его в файл руками —
десятки тысяч токенов. Журнал сессии лежит в ~/.claude/projects/<проект>/<session>.jsonl (путь известен
из сообщений о сохранённых результатах инструментов или по `ls -t`).

Берётся последний ответ, который начинается со строки `W<TAB><ширина>`; если задан --name, имя кадра
в заголовке должно его содержать (кадры одной ширины, например «Code / L» и «Fest / L»).
Порции (`строки 1–120 из 340`) склеиваются; в заголовке остаётся одна строка W без хвоста «строки …».
Папка выходного файла (обычно spec/geom/) создаётся с .gitignore «*»: геометрия — рабочий файл, не часть проекта.
Код выхода 2: ответ не найден или порций не хватает (в сообщении будет, каких).
"""
import json
import os
import re
import sys


def ensure_workdir(path):
    """Создаёт рабочую папку и кладёт в неё .gitignore с «*», чтобы выгрузки не попали в коммит.
    Папка, которую скрипт создал сам или которая называется spec, считается рабочей; чужие папки не трогаем."""
    existed = os.path.isdir(path)
    os.makedirs(path, exist_ok=True)
    gi = os.path.join(path, '.gitignore')
    parent_gi = os.path.join(os.path.dirname(os.path.abspath(path)), '.gitignore')
    covered = os.path.exists(parent_gi) and open(parent_gi, encoding='utf-8').read().strip() == '*'   # родитель уже всё игнорирует
    if (not existed or os.path.basename(os.path.abspath(path)) == 'spec') and not os.path.exists(gi) and not covered:
        with open(gi, 'w', encoding='utf-8') as f:
            f.write('*\n')


def strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, list):
        for x in o:
            yield from strings(x)
    elif isinstance(o, dict):
        for v in o.values():
            yield from strings(v)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) < 3:
        print(__doc__)
        return 2
    log, out, width = args[0], args[1], args[2]
    name = sys.argv[sys.argv.index('--name') + 1] if '--name' in sys.argv else None
    head_re = re.compile(r'^W\t' + re.escape(width) + r'\t')
    chunks = []
    with open(log, encoding='utf-8') as f:
        for line in f:
            if 'W' not in line or 'Заявка' not in line and width not in line:
                continue   # быстрый отсев строк журнала без геометрии
            try:
                obj = json.loads(line)
            except ValueError:
                continue
            for s in strings(obj):
                # use_figma оборачивает ответ в JSON-строку или отдаёт как есть
                cands = [s]
                if not head_re.match(s):
                    try:
                        cands = list(strings(json.loads(s)))      # ответ может быть JSON-массивом строк
                    except ValueError:
                        cands = []
                for cand in cands:
                    if head_re.match(cand) and (not name or name in cand.split('\n', 1)[0]):
                        chunks.append(cand)
    if not chunks:
        print('Не найден ответ geomOf для ширины ' + width)
        return 2
    # последняя серия ответов: порции, чей заголовок указывает «строки a–b из N»
    last = chunks[-1].split('\n', 1)[0]
    frame = last.split('\t')[3]
    mine = [c for c in chunks if c.split('\n', 1)[0].split('\t')[3] == frame]
    parts = {}
    total = 0
    for c in mine:
        h, _, body = c.partition('\n')
        m = re.search(r'строки (\d+)–(\d+) из (\d+)', h)
        a, b, total = (int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else (1, 0, 0)
        parts[a] = (h, body)
    have = sum(len(p[1].split('\n')) if p[1] else 0 for p in parts.values())
    if total and have < total:
        print(f'Порций не хватает: есть {have} строк из {total}')
        return 2
    h0 = '\t'.join(parts[min(parts)][0].split('\t')[:4])
    text = h0 + '\n' + '\n'.join(parts[k][1] for k in sorted(parts) if parts[k][1]) + '\n'
    ensure_workdir(os.path.dirname(os.path.abspath(out)))
    with open(out, 'w', encoding='utf-8') as f:
        f.write(text)
    print(f'OK: {out}, строк {have}, кадр «{frame}»')
    return 0


if __name__ == '__main__':
    sys.exit(main())
