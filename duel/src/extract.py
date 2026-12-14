#!/usr/bin/env python3
"""Découpe duel/3d/index.html en fichiers source (usage unique, gardé pour mémoire)."""
import re, pathlib
src = pathlib.Path(__file__).parent
s = (src.parent / '3d/index.html').read_text(encoding='utf-8')
blocks = list(re.finditer(r'<(script|style)[^>]*>(.*?)</\1>', s, re.S))
names = ['style.css', 'ai-worker.js', 'ai-loader.js', 'game.js', 'gestures.js']
assert len(blocks) == len(names), len(blocks)
out, last = [], 0
for m, name in zip(blocks, names):
    (src / name).write_text(m.group(2), encoding='utf-8')
    out += [s[last:m.start(2)], '{{%s}}' % name]
    last = m.end(2)
out.append(s[last:])
(src / 'template.html').write_text(''.join(out), encoding='utf-8')
