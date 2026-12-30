# Junta as saídas do renderizador: revela (tone mapping), grava WebP e monta prévia. Uso: python3 pack.py <pasta> <kit> <land|port> [--preview arquivo] | [--atlas pasta_img]   e, por fim: python3 pack.py --scenes <pasta> <js/scenes.js>
import sys, json, numpy as np
from PIL import Image
if sys.argv[1] == '--scenes':                                   # junta as geometrias de todos os atlas em um script só
    import glob, os
    out = {}
    for f in sorted(glob.glob(sys.argv[2] + '/*.scene.json')): k, l = os.path.basename(f).split('.')[0].split('-'); out.setdefault(k, {})[l] = json.load(open(f))
    open(sys.argv[3], 'w').write('/* Gerado por tools/render/pack.py: geometria das peças e recortes dos atlas em img/. Não editar à mão. */\nwindow.BV.SCENES = ' + json.dumps(out, separators=(',', ':')) + ';\n'); sys.exit()
d, kit, lay = sys.argv[1:4]
EXPO = {'metal': 1.05}; ROOM = {'classico': .62}
def tone(c):
    c = np.maximum(c, 0) * EXPO.get(kit, 1.0)
    return np.clip((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0, 1) ** (1 / 2.2)
j = json.load(open(f'{d}/{kit}_{lay}.json'))
def flames(w, h, x, y, s):                                      # chamas do kit de metal: ruído turbulento esticado, somado à luz do cenário
    rng = np.random.default_rng(7)
    def noise(u, v):
        g = noise.g; i, k = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - k; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); n = len(g)
        q = lambda m, o: g[(k + o) % n, (i + m) % n]
        return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b
    noise.g = rng.random((256, 256))
    fb = lambda u, v, o=5: sum(noise(u * 2 ** i + 17 * i, v * 2 ** i + 31 * i) * .5 ** (i + 1) for i in range(o))
    X, Y = np.meshgrid(x + np.arange(w) / s, y + np.arange(h) / s); base = 560 if lay == 'land' else 800; H = 430 if lay == 'land' else 620
    t = (base - Y) / H; c = np.abs(X - j['w'] / 2) / (j['w'] / 2); hh = .42 + .5 * np.clip(c, 0, 1.3) ** 1.6
    ux = X / 95 + (fb(X / 120, Y / 150 + 9) - .5) * 4.2; n = fb(ux, Y / 260 + (fb(X / 60 + 40, Y / 90) - .5) * 1.8, 6)
    f = np.clip((n - .30 - np.clip(t / hh, 0, 3) * .42) * 4.2, 0, 1) * np.clip((base + 26 - Y) / 60, 0, 1)
    f = f * (.55 + .9 * np.abs(np.sin((fb(ux * 1.6 + 5, Y / 190) * 9)))); return np.stack([f ** 1.1 * 1.9, f ** 2.3 * .85, f ** 5 * .28], 2)
def load(p):
    im = np.fromfile(f"{d}/{kit}_{lay}_{p['n']}.f32", np.float32).reshape(p['h'], p['w'], 4)
    a = im[..., 3:4]
    if p['n'] == 'room':                                    # cenário: vinheta e leve queda de saturação, para a bateria se destacar
        X = (p['x'] + (np.arange(p['w']) + .5) / p['s'] - j['w'] / 2) / (j['w'] * .62); Y = (p['y'] + (np.arange(p['h']) + .5) / p['s'] - j['h'] * .62) / (j['h'] * .72)
        v = 1 / (1 + 1.15 * (X[None] ** 2 + Y[:, None] ** 2) ** 1.25); g = im[..., :3].mean(2, keepdims=True); im = np.concatenate([(im[..., :3] * .82 + g * .18) * v[..., None] * ROOM.get(kit, .8), a], 2)
        if kit == 'metal': im[..., :3] += flames(p['w'], p['h'], p['x'], p['y'], p['s'])
    c = tone(im[..., :3] / np.maximum(a, 1e-4))
    return Image.fromarray((np.concatenate([c, a], 2) * 255 + .5).astype(np.uint8), 'RGBA')
if __name__ == '__main__' and '--preview' in sys.argv:
    s = 1.0; W, H = int(j['w'] * s), int(j['h'] * s); cv = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    for p in sorted(j['parts'], key=lambda p: -p['z'] if p['n'] != 'room' else -1e9):
        try: im = load(p)
        except FileNotFoundError: continue
        k = s / p['s']; im = im.resize((max(1, round(p['w'] * k)), max(1, round(p['h'] * k))), Image.LANCZOS)
        t = Image.new('RGBA', (W, H)); t.paste(im, (round(p['x'] * s), round(p['y'] * s))); cv = Image.alpha_composite(cv, t)
    cv.convert('RGB').save(sys.argv[sys.argv.index('--preview') + 1], quality=92)

if __name__ == '__main__' and '--atlas' in sys.argv:
    out = sys.argv[sys.argv.index('--atlas') + 1]; ims = [(p, load(p)) for p in j['parts'] if p['n'] != 'room']; room = next((p for p in j['parts'] if p['n'] == 'room'), None)
    ims.sort(key=lambda t: -t[1].height); W = max(1400, max(i.width for _, i in ims) + 6); x = y = 3; row = 0; pos = {}
    for p, im in ims:                                           # prateleiras, da parte mais alta para a mais baixa
        if x + im.width + 3 > W: x = 3; y += row + 4; row = 0
        pos[p['n']] = (x, y); x += im.width + 4; row = max(row, im.height)
    at = Image.new('RGBA', (W, y + row + 3))
    for p, im in ims: at.paste(im, pos[p['n']])
    at.save(f'{out}/{kit}-{lay}.webp', quality=86, alpha_quality=92, method=6)
    parts = {p['n']: {'x': p['x'], 'y': p['y'], 'w': round(p['w'] / p['s'], 2), 'h': round(p['h'] / p['s'], 2), 'z': p['z'], 'r': [*pos[p['n']], p['w'], p['h']]} for p, _ in ims}; sc = {'pieces': j['pieces'], 'parts': parts}
    if room:
        load(room).convert('RGB').save(f'{out}/{kit}-{lay}-room.webp', quality=80, method=6); sc['room'] = {'x': room['x'], 'y': room['y'], 'w': round(room['w'] / room['s'], 2), 'h': round(room['h'] / room['s'], 2)}
    b = [f(v) for f, v in ((min, [q['x'] for q in parts.values()]), (min, [q['y'] for q in parts.values()]), (max, [q['x'] + q['w'] for q in parts.values()]), (max, [q['y'] + q['h'] for q in parts.values()]))]
    sc['box'] = [round(b[0] - 12), round(b[1] - 12), round(b[2] + 12), round(b[3] + 10)]; json.dump(sc, open(f'{d}/{kit}-{lay}.scene.json', 'w')); print(kit, lay, at.size, sc['box'])
