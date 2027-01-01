#!/usr/bin/env python3
"""Troca uma peça de um pacote já pronto por batidas recortadas de um único áudio, sem precisar das bibliotecas originais.

Uso:  python3 tools/patch_piece.py <kit> <peça> <audio.wav> <inicio:duracao:camada> ... [volume=dB]
inicio e duracao em segundos; camada = dB abaixo do golpe forte (0 forte, ~-6.5 médio, ~-15 leve) e define com que força a batida é usada.
volume = ajuste em dB sobre o volume padrão da peça (opcional).
Exemplo (chimbal aberto do Metal):
  python3 tools/patch_piece.py metal hho audio.wav 5.60:1.5:0 10.53:1.5:0 9.55:0.97:0 12.57:1.14:-6.5 4.39:1.2:-6.5 7.54:0.89:-15 0.51:0.64:-16 volume=2.5
"""
import sys, os, re, json, base64
import numpy as np
kit, piece, src, cuts = sys.argv[1], sys.argv[2], sys.argv[3], [a for a in sys.argv[4:] if not a.startswith('volume=')]
vol = sum(float(a[7:]) for a in sys.argv[4:] if a.startswith('volume='))
sys.argv = ['x', '.']; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_samples as B

x, out = B.load(src), []
for c in cuts:
    a, d, rel = map(float, c.split(':')); i = int(a * B.SR)
    B.mix = lambda *_, s=x[i:i + int(d * B.SR)].copy(): s
    j = B.process(dict(mics=[], len=d - .03)); mp3, g = B.encode(j['x'], 2)
    k = 10 ** ((B.LV[piece] + vol - (j['n'] + 20 * np.log10(g))) / 20)
    out.append([rel, round(float(k), 4), round(len(j['x']) / B.SR, 3), base64.b64encode(mp3).decode()])
    print(f'{a:6.2f}s  camada {rel}  energia medida {j["n"]:.1f} dB  dur {out[-1][2]}s  k {k:.2f}  {len(mp3) // 1024} KB')
p = os.path.join(B.OUT, kit + '.js'); s = open(p).read()
new, n = re.subn(rf'{json.dumps(piece)}:\[\n.*?\]\](?=,\n|\n\}}\))', lambda _: json.dumps(piece) + ':[\n' + ',\n'.join(json.dumps(v, separators=(',', ':')) for v in out) + ']', s, flags=re.S)
assert n == 1, 'peça não encontrada no pacote'
open(p, 'w').write(new)
