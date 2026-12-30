#!/usr/bin/env python3
"""Сводка отчёта pp_all.js: что и где не совпадает, сгруппировано по CSS-селектору и виду расхождения.

  python3 pp_summary.py spec/pp-report.json [--bp L] [--full]

Печатает по каждому кадру счётчики и группы «селектор: кегль 16→19 ×8 (y…)». Группа = одна правка CSS,
поэтому работай по группам, а не по строкам. --full — все строки кадра без группировки.
"""
import json, re, sys
from collections import defaultdict

def main():
    if len(sys.argv) < 2: print(__doc__); sys.exit(1)
    raw = open(sys.argv[1], encoding='utf-8').read()
    m = re.search(r'```json\s*(.*?)```', raw, re.S)
    data = json.loads(m.group(1) if m else raw)
    only = sys.argv[sys.argv.index('--bp') + 1] if '--bp' in sys.argv else None
    for bp, r in data.items():
        if only and bp != only: continue
        if 'error' in r: print(f'== {bp}: ОШИБКА {r["error"]}'); continue
        c = r['counts']; print(f"\n== {bp} ({r['frameW']}): текстов с расхождениями {c['textIssues']}/{c['texts']}, блоков {c['blockIssues']}/{c['blocks']}, нет в вёрстке {c['missingTexts']}, лишних {c['extraTexts']}, макс. сдвиг {r['maxDy']}" + (f"  ⚠ {r['warning']}" if r.get('warning') else ''))
        if r.get('fonts'): print('  шрифты:', r['fonts'])
        if '--full' in sys.argv:
            for k in ('texts', 'blocks', 'missingTexts', 'extraTexts', 'unmatchedBlocks'):
                for x in r.get(k, []): print(f'  [{k}] {x}')
            continue
        groups = defaultdict(list)
        for line in r['texts'] + r['blocks']:
            mm = re.match(r'y(\d+) (?:\w+ )?«(.*?)»(?: ↔)? (.*?): (.*)', line)
            if not mm: groups[('?', line)].append(''); continue
            y, tx, sel, issues = mm.groups()
            leaf = sel.split(' > ')[-1]
            for iss in issues.split(', '):
                if iss.startswith('сдвиг по y'): continue
                kind = re.sub(r'[-+]?\d+(\.\d+)?', '#', iss) if iss.startswith(('x ', 'ширина текста')) else iss
                groups[(leaf, kind)].append(y)
        for (leaf, kind), ys in sorted(groups.items(), key=lambda kv: int(kv[1][0] or 0)):
            print(f'  {leaf}: {kind} ×{len(ys)} (y{ys[0]})')
        jumps = [l for l in r['texts'] if 'сдвиг по y' in l]
        if jumps: print(f'  скачков по y: {len(jumps)} — первый: {jumps[0][:140]}')
        for k in ('missingTexts', 'extraTexts', 'unmatchedBlocks'):
            if r.get(k): print(f'  {k}: ' + '; '.join(r[k][:6]))

if __name__ == '__main__':
    main()
