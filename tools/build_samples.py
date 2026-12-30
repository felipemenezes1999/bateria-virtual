#!/usr/bin/env python3
"""Constrói os pacotes de amostras (samples/*.js) a partir das bibliotecas originais.

Uso:  python3 tools/build_samples.py <pasta-com-os-repositorios> [kit ...]
Requer apenas ffmpeg e numpy. Veja LICENCAS.md para as fontes.

Para cada golpe gravado: soma os microfones (corrigindo polaridade), equaliza,
corta o silêncio antes do ataque, mede a energia real e grava em MP3 VBR.
As camadas de intensidade são escolhidas pela energia MEDIDA de cada golpe.
"""
import sys, os, re, glob, json, base64, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SR = 48000
SRC = sys.argv[1].rstrip('/') + '/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'samples')
RUSTY = SRC + 'karoryfer.big-rusty-drums/Samples/'
VIRT = SRC + 'virtuosity_drums/Samples/'
MULD = SRC + 'muldjordkit/samples/'
AVL = SRC + 'sampled/DRUMS/avl-drumkits-1.1/'
SWIRL = SRC + 'karoryfer.swirly-drums/Samples/'
UNR = SRC + 'karoryfer.unruly-drums/Samples/'
UZU = SRC + 'uzu-drumkit/'


def ff(args, data=None):
    r = subprocess.run(['ffmpeg', '-v', 'error', *args], input=data, capture_output=True)
    if r.returncode:
        raise RuntimeError(r.stderr.decode()[-400:])
    return r.stdout


def load(p, semis=0.0):
    """Decodifica para float estéreo 48 kHz; semis = afinação por varispeed (como tensionar a pele)."""
    af = []
    if semis:
        af = ['-af', f'aresample={SR},asetrate={int(SR * 2 ** (semis / 12))},aresample={SR}']
    x = np.frombuffer(ff(['-i', p, *af, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-']), np.float32)
    return x.reshape(-1, 2).astype(np.float64)


def kweight(n):
    """Curva aproximada K (loudness): atenua graves extremos e realça presença."""
    f = np.fft.rfftfreq(n, 1 / SR)
    hp = f ** 2 / (f ** 2 + 60.0 ** 2)
    shelf = 1 + 0.585 * (f ** 2 / (f ** 2 + 1700.0 ** 2))
    return hp * shelf


def loud(x):
    """Energia ponderada dos primeiros 250 ms, em dB."""
    n = SR // 4
    y = np.zeros((n, 2)); y[:min(n, len(x))] = x[:n]
    s = np.fft.rfft(y, axis=0) * kweight(n)[:, None]
    e = (np.abs(s) ** 2).sum() / n / n
    return 10 * np.log10(e + 1e-12)


def mix(paths, semis=0.0, swap=False):
    """paths: [(arquivo, ganho, pan)]. O 1º é a referência de polaridade."""
    parts = []
    for p, g, pan in paths:
        x = load(p, semis)
        if pan:
            x = x * np.array([min(1, 1 - pan), min(1, 1 + pan)])
        parts.append(x * g)
    n = max(map(len, parts))
    out = np.zeros((n, 2)); ref = None
    for i, x in enumerate(parts):
        if i == 0:
            ref = x[:, :].mean(1)[:SR // 5]
        else:
            m = x.mean(1)[:SR // 5]; k = min(len(m), len(ref))
            # correlação só abaixo de 250 Hz: detecta microfone com fase invertida
            R = np.fft.rfft(ref[:k]); M = np.fft.rfft(m[:k]); f = np.fft.rfftfreq(k, 1 / SR)
            c = (R * np.conj(M))[f < 250].real.sum()
            if c < 0 and (np.abs(M[f < 250]) ** 2).sum() > 1e-6:
                x = -x
        out[:len(x)] += x
    return out[:, ::-1] if swap else out


def process(job):
    x = mix(job['mics'], job.get('semis', 0), job.get('swap', False))
    if job.get('eq'):
        x = np.frombuffer(ff(['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', job['eq'],
                              '-f', 'f32le', '-'], x.astype(np.float32).tobytes()), np.float32).reshape(-1, 2).astype(np.float64)
    if job.get('sat'):                      # saturação suave do pico (como em fita/console), mantendo o nível
        pk = np.abs(x).max(); d = job['sat']; x = np.tanh(x / pk * d) / np.tanh(d) * pk
    a = np.abs(x).max(1); pk = a.max()
    on = int(np.argmax(a > pk * job.get('th', 0.04)))
    s = max(0, on - 24)                     # 0,5 ms antes do ataque
    x = x[s:].copy()
    r = min(on - s, 16)
    if r > 1: x[:r] *= np.linspace(0, 1, r)[:, None]
    n = int(job['len'] * SR)
    if len(x) > n:
        x = x[:n]
    # corta cauda abaixo de -66 dB do pico
    b = SR // 100; m = len(x) // b
    e = np.abs(x[:m * b]).reshape(m, b, 2).max((1, 2))
    k = np.where(e > pk * 10 ** (-66 / 20))[0]
    if len(k): x = x[:min(len(x), (k[-1] + 2) * b)]
    # envelope de saída suave (equal-power), proporcional ao comprimento
    t = int(len(x) * (0.45 if len(x) >= n * 0.98 else 0.15))
    x[-t:] *= np.cos(np.linspace(0, np.pi / 2, t))[:, None] ** 1.5
    job['x'] = x; job['n'] = loud(x)
    return job


def pick(jobs, targets, rr):
    """Escolhe, para cada nível-alvo (dB abaixo do golpe mais forte), os rr golpes mais próximos."""
    jobs = sorted(jobs, key=lambda j: -j['n'])
    top = np.median([j['n'] for j in jobs[:max(1, min(rr, len(jobs)))]])
    if targets is None:                     # biblioteca com uma gravação por intensidade: usa todas
        # os arquivos já vêm normalizados, então vale a ordem de intensidade do nome (…-1 a …-5)
        jobs = sorted(jobs, key=lambda j: j['mics'][0][0], reverse=True)
        return list(zip(jobs, [0, -4, -8, -13, -19]))
    used, out = set(), []
    for t in targets:
        c = sorted((j for j in jobs if id(j) not in used), key=lambda j: abs(j['n'] - top - t))[:rr]
        c = [j for j in c if abs(j['n'] - top - t) < 5]
        for j in c:
            used.add(id(j)); out.append((j, j['n'] - top))
    return out


def encode(x, q):
    pk = np.abs(x).max(); g = 10 ** (-1.5 / 20) / pk
    mp3 = ff(['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-q:a', str(q),
              '-compression_level', '0', '-f', 'mp3', '-id3v2_version', '0', '-'], (x * g).astype(np.float32).tobytes())
    return mp3, g


def G(pat): return sorted(glob.glob(pat))


def virt(folder, art, eq=None, ln=2, semis=0, w=(1, .8, .4, .3, 0)):
    """Virtuosity: w = ganhos (kickmic, snaremic, oh, mid, room). Imagem invertida p/ visão do baterista."""
    jobs = []
    for p in G(VIRT + f'oh/{folder}/oh_{art}_vl*.flac'):
        mics = []
        for m, g in zip(['kickmic', 'snaremic', 'oh', 'mid', 'room'], w):
            if g: mics.append((p.replace('/oh/', f'/{m}/').replace('/oh_', f'/{m}_'), g, 0))
        jobs.append(dict(mics=mics, eq=eq, len=ln, semis=semis, swap=True))
    return jobs


def rusty(folder, mics, eq=None, ln=2, semis=0, **k):
    first = list(mics)[0]; base = RUSTY + folder
    return [dict(mics=[(f'{base}/{m}/{os.path.basename(p)}', g, 0) for m, g in mics.items()], eq=eq, len=ln, semis=semis, **k)
            for p in G(f'{base}/{first}/*.flac')]


def simple(pat, eq=None, ln=2, semis=0, **k):
    return [dict(mics=[(p, 1, 0)], eq=eq, len=ln, semis=semis, **k) for p in G(pat)]


def unruly(art, ln, semis=0):
    return [dict(mics=[(p, .5, 0), (p.replace('/cl/', '/ohl/'), 1, -.8), (p.replace('/cl/', '/ohr/'), 1, .8)], len=ln, semis=semis)
            for p in G(UNR + f'h14/cl/rr*/hh_{art}_vl*.flac')]


def perc(folder, pat, ln, close=.7, semis=0):
    jobs = []
    for p in G(VIRT + f'perc/oh/{folder}/{pat}'):
        mics = [(p, 1, 0)]
        c = p.replace('/oh/', '/close/').replace('_Overhead', '_Close').replace('Overhead_', 'Close_')
        if close and c != p and os.path.exists(c): mics.append((c, close, 0))
        jobs.append(dict(mics=mics, len=ln, semis=semis))
    return jobs


# alvo de loudness (dB) de cada peça tocada forte, para o kit sair equilibrado
LV = dict(kick=-15, kick2=-15, snare=-14.5, sidestick=-26, rimshot=-13.5, tom1=-16, tom2=-16, tom3=-16, floor=-15.5,
          hhc=-25, hho=-21.5, hhp=-27, crash1=-18, crash2=-18, ride=-24, bell=-25, splash=-21, china=-18.5, crash3=-18)
T5 = [0, -4, -8, -13, -19]; T4 = [0, -5, -11, -18]; T3 = [0, -6, -14]; T6 = [0, -3, -6, -10, -15, -21]

EQ_KROCK = 'equalizer=f=65:t=q:w=1:g=3,equalizer=f=340:t=q:w=1:g=-5,equalizer=f=3600:t=q:w=1:g=4'
EQ_KMETAL = 'equalizer=f=62:t=q:w=1:g=2,equalizer=f=380:t=q:w=.9:g=-6,equalizer=f=4800:t=q:w=.8:g=5'
EQ_TOM = 'equalizer=f=420:t=q:w=1:g=-3,equalizer=f=4200:t=q:w=1:g=2.5'
EQ_SN = 'highpass=f=70,equalizer=f=210:t=q:w=1.2:g=1.5,equalizer=f=5200:t=q:w=.8:g=2'
HP = 'highpass=f=180'


def kits():
    avl = lambda n, **k: simple(AVL + n + '-?.wav', **k)
    K = {}
    K['classico'] = dict(
        kick=(avl('36-Pearl22Kick', ln=1.4), None, 1), snare=(avl('38-PearlSnare2', ln=1.2), None, 1),
        rimshot=(avl('40-PearlSnare2Edge', ln=1.2), None, 1), sidestick=(avl('37-Sidestick2', ln=.5), None, 1),
        tom1=(avl('45-Pearl12Tom', ln=2.1), None, 1), tom2=(avl('47-Pearl13Tom2', ln=2), None, 1),
        tom3=(avl('45-Ludwig14Tom', ln=1.4), None, 1), floor=(avl('41-Pearl16FloorTom', ln=2.2), None, 1),
        hhc=(unruly('tight_tip', .7), T5, 2), hho=(unruly('open_tip', 3.2), T4, 2), hhp=(unruly('footchik', .7), T3, 1),
        crash1=(avl('49-SabianAA16Crash', ln=3.4), None, 1), crash2=(avl('57-SabianAAX17Crash', ln=4.2), None, 1),
        crash3=(avl('60-Paiste2002-22', ln=5.5), None, 1),
        ride=(avl('51-SabianAAX20Ride', ln=3.4), None, 1), bell=(avl('53-SabianAAX20RideBell', ln=2), None, 1),
        splash=(avl('55-ZildjianA10Splash', ln=2.2), None, 1),
        china=(rusty('china_18/cn', dict(cl=1, oh=.25), HP, 3.5, 2.5), T3, 1))
    K['rock'] = dict(
        kick=(rusty('kick_24/kick', dict(kick=1, oh=.35), EQ_KROCK, 1.3, sat=1.6), T6, 2),
        snare=(rusty('snare_14/center', dict(top=1, btm=.55, oh=.6), EQ_SN, 1.3), T6, 2),
        rimshot=(rusty('snare_14/rimshot', dict(top=1, btm=.5, oh=.7), EQ_SN, 1.4), T4, 2),
        sidestick=(rusty('snare_14/sc', dict(top=1, oh=.9), 'highpass=f=150', .6), T3, 2),
        tom1=(rusty('tom_14/center', dict(cl=1, oh=.45), EQ_TOM, 1.9), T5, 2),
        tom2=(rusty('tom_15/center', dict(cl=1, oh=.45), EQ_TOM, 1.9), T5, 2),
        tom3=(rusty('tom_18/center', dict(cl=1, oh=.45), EQ_TOM, 2.1), T5, 2),
        floor=(rusty('tom_22/center', dict(cl=1, oh=.45), EQ_TOM, 2.5), T5, 2),
        hhc=(rusty('hihat_14/cl', dict(oh=1, cl=.8), HP, .8), T5, 2),
        hho=(rusty('hihat_14/open', dict(oh=1, cl=.5), HP, 3.6), T4, 2),
        hhp=(rusty('hihat_14/chik', dict(oh=1, cl=.7), HP, .6), T3, 1),
        crash1=(rusty('crash_17/cr', dict(oh=1, cl=.3), HP, 5.5), T4, 1),
        crash2=(rusty('crash_sizzle_17/cr', dict(oh=1, cl=.3), HP, 5.5), T4, 1),
        ride=(rusty('ride_22/rd', dict(oh=1, cl=.7), HP, 4.5), T5, 2), bell=(rusty('ride_22/bl', dict(oh=1, cl=.8), HP, 3.5), T3, 2),
        splash=(avl('55-ZildjianA10Splash', ln=2, semis=-2), None, 1),
        china=(rusty('china_18/cn', dict(oh=1, cl=.3), HP, 4.2), T3, 2))
    K['jazz'] = dict(
        kick=(virt('kick', 'kick_snon', None, 1.6, w=(1, 0, 1.1, .5, .35)), T5, 2),
        snare=(virt('snare', 'snare_center', 'highpass=f=80', 1.2, w=(0, 1, .7, .3, .2)), T6, 2),
        sidestick=(virt('snare', 'snare_crossstick', 'highpass=f=150', .6, w=(0, 1, .8, .3, .2)), T4, 1),
        tom1=(virt('htom', 'htom_center', None, 1.6, 2, w=(0, .5, 1, .6, .25)), T5, 1),
        tom2=(virt('htom', 'htom_offcenter', None, 1.8, -2, w=(0, .5, 1, .6, .25)), T5, 1),
        tom3=(virt('ltom', 'ltom_offcenter', None, 2, 3.5, w=(.4, 0, 1, .7, .25)), T5, 1),
        floor=(virt('ltom', 'ltom_center', None, 2.4, 0, w=(.5, 0, 1, .7, .25)), T5, 2),
        hhc=(virt('hh', 'hh_closed', HP, .75, w=(0, .5, 1, .25, .15)), T4, 2),
        hho=(virt('hh', 'hh_open', HP, 3.4, w=(0, .5, 1, .25, .15)), T4, 1),
        hhp=(virt('hh', 'hh_pedal', HP, .6, w=(0, .6, 1, .3, .2)), T3, 2),
        crash1=(virt('crash', 'crash_crash', HP, 5.5, w=(0, 0, 1, .4, .25)), T3, 2),
        crash2=(virt('crash', 'crash_sizzle', HP, 5.5, w=(0, 0, 1, .4, .25)), T3, 1),
        ride=(virt('ride', 'ride_ride', HP, 4.8, w=(0, 0, 1, .35, .2)), T4, 3),
        bell=(virt('ride', 'ride_bell', HP, 3.5, w=(0, 0, 1, .35, .2)), T3, 2),
        splash=(simple(SWIRL + 'splash/*.wav', HP, 2), T4, 1), china=(simple(SWIRL + 'china/*.wav', HP, 4), T4, 1))
    K['metal'] = dict(
        kick=(simple(MULD + 'KdrumR/*.flac', EQ_KMETAL, .9, sat=2.4), T5, 2), kick2=(simple(MULD + 'KdrumL/*.flac', EQ_KMETAL, .9, sat=2.4), T4, 2),
        snare=(simple(MULD + 'Snare1/*.flac', EQ_SN, 1.2), T6, 2),
        tom1=(simple(MULD + 'Tom1/*.flac', EQ_TOM, 2), T4, 2), tom2=(simple(MULD + 'Tom2/*.flac', EQ_TOM, 2.1), T4, 2),
        tom3=(simple(MULD + 'Tom3/*.flac', EQ_TOM, 2.2), T4, 2), floor=(simple(MULD + 'Tom4/*.flac', EQ_TOM, 2.5), T5, 2),
        sidestick=(rusty('snare_14/sc', dict(top=1, oh=.9), 'highpass=f=170', .6, 1), T3, 1),
        hhp=(rusty('hihat_14/chik', dict(oh=1, cl=.7), HP, .6, 1), T3, 1),
        hhc=(simple(MULD + 'HihatClosed/*.flac', HP, .55), T5, 3), hho=(simple(MULD + 'HihatOpen/*.flac', HP, 1.5), T5, 2),
        crash1=(simple(MULD + 'CrashL/*.flac', HP, 5), T4, 1), crash2=(simple(MULD + 'CrashR/*.flac', HP, 5), T4, 1),
        ride=(simple(MULD + 'RideR/*.flac', HP, 4.5), T4, 2), bell=(simple(MULD + 'RideRBell/*.flac', HP, 3.2), T3, 2),
        splash=(avl('55-ZildjianA10Splash', ln=1.8, semis=2), None, 1), china=(simple(MULD + 'China/*.flac', HP, 4), T4, 1))
    u = lambda p, ln=2.2, semis=0, **k: (simple(UZU + p + '.wav', None, ln, semis, **k), [0], 1)
    K['eletronico'] = dict(
        kick=u('bd/13_bd_mot4i'), kick2=u('bd/17_bd_switchangel'), snare=u('sd/10_sd_switchangel-bounce-2'), rimshot=u('sd/14_sd'),
        sidestick=u('rim/10_rim_switchangel'), tom1=u('ht/10_ht_mot4i'), tom2=u('mt/10_mt_mot4i'), tom3=u('lt/10_lt_mot4i', semis=3),
        floor=u('lt/10_lt_mot4i', semis=-2), hhc=u('hh/12_hh_switchangel'), hho=u('oh/10_oh_switchangel'), hhp=u('hh/13_hh_switchangel'),
        crash1=u('cr/11_cr_mot4i'), crash2=u('cr/11_cr_mot4i', 2.6, -3), ride=u('rd/10_rd_switchangel', 1.2), bell=u('cb/10_perc_switchangel'),
        splash=u('cr/10_cr_switchangel'), china=u('oh/11_oh_switchangel', 1.4, -4), clap=u('cp/10_cp_switchangel'))
    K['extras'] = dict(
        cowbell=(perc('cowbell', '*Normal*', .9), T3, 2), tamb=(perc('tambourine', '*', .9), [0], 3), shaker=(perc('shaker', '*', .5), [0], 3),
        claves=(perc('claves', '*', .5), T3, 1), wbhi=(perc('woodblock', '*hi*', .5), T3, 1), wblo=(perc('woodblock', '*lo*', .5), T3, 1),
        agogohi=(perc('agogo', '*High*', 1), T3, 1), agogolo=(perc('agogo', '*Low*', 1.1), T3, 1),
        bongohi=(perc('bongoh', '*', .8), T3, 1), bongolo=(perc('bongol', '*', .9), T3, 1),
        conga=(perc('conga', '*_22_HitN*', 1), T3, 1), congaslap=(perc('conga', '*_17_Hit*', .8), [0, -8], 1), tumba=(perc('tumba', '*', 1.2), T3, 1),
        timbhi=(perc('timbales', 'timb13*', 1.4), T3, 1), timblo=(perc('timbales', 'timb14*', 1.6), T3, 1),
        triangle=(perc('triangle', '*Hit_*', 3), T3, 1), trianglemute=(perc('triangle', '*HitM*', .5), [0], 2), guiro=(perc('guiro', '*Med*', .9), [0], 2),
        cabasa=(perc('cabasa', '*', .5), [0, -6], 1), vibraslap=(perc('vibraslap', '*', 2), [0], 1), sleigh=(perc('sleighbells', '*', .8), [0], 2),
        apito=(perc('whistle', '*Short*', .7), [0], 2), cuicahi=(perc('cuica', '*p7*', .9), [0], 2), cuicalo=(perc('cuica', '*p2*', .9), [0], 2),
        belltree=(perc('belltree', '*', 3.5), [0], 1), clap=(avl('39-HandClap', ln=.7), None, 1))
    return K


XLV = dict(cowbell=-21, tamb=-24, shaker=-29, claves=-23, wbhi=-23, wblo=-23, agogohi=-22, agogolo=-22, triangle=-27, trianglemute=-27, guiro=-26,
           cabasa=-28, sleigh=-26, vibraslap=-24, apito=-25, cuicahi=-23, cuicalo=-23, belltree=-26, clap=-20)
SHORT = {'kick', 'kick2', 'snare', 'rimshot', 'sidestick', 'hhc', 'hhp', 'tom1', 'tom2', 'tom3', 'floor'}


def build(name, spec):
    pack, rep = {}, []
    with ThreadPoolExecutor(os.cpu_count()) as ex:
        for piece, (jobs, targets, rr) in spec.items():
            if not jobs: raise SystemExit(f'{name}/{piece}: nenhuma amostra encontrada')
            done = list(ex.map(process, jobs)); sel = pick(done, targets, rr)
            target = (LV if name != 'extras' else XLV).get(piece, -20)
            enc = list(ex.map(lambda s: encode(s[0]['x'], 0 if piece in SHORT else 2), sel))
            out = []
            for (j, rel), (mp3, g) in zip(sel, enc):
                # k: ganho que leva a amostra normalizada ao loudness-alvo da peça (a dinâmica é aplicada no motor)
                k = 10 ** ((target - (j['n'] + 20 * np.log10(g))) / 20)
                out.append([round(float(rel), 1), round(float(k), 4), round(len(j['x']) / SR, 3), base64.b64encode(mp3).decode()])
            pack[piece] = out
            rep.append(f"  {piece:11s} {len(jobs):3d} golpes -> {len(sel):2d}  camadas {[o[0] for o in out]}  k {min(o[1] for o in out):.2f}-{max(o[1] for o in out):.2f}  {sum(len(o[3]) for o in out) // 1024} KB")
            for j in done: j.pop('x', None)
    p = os.path.join(OUT, name + '.js')
    with open(p, 'w') as f:
        f.write('/* Amostras reais - ver LICENCAS.md. Gerado por tools/build_samples.py; formato: [camada dB, ganho, duracao s, mp3 base64] */\n')
        f.write(f'BV.registerPack({json.dumps(name)},{{\n' + ',\n'.join(
            f'{json.dumps(k)}:[\n' + ',\n'.join(json.dumps(s, separators=(",", ":")) for s in v) + ']' for k, v in pack.items()) + '\n});\n')
    print(f'{name}: {os.path.getsize(p) / 1e6:.1f} MB\n' + '\n'.join(rep), flush=True)


if __name__ == '__main__':
    K = kits()
    for k in (sys.argv[2:] or K): build(k, K[k])
