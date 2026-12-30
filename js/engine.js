/* Motor de áudio (Web Audio API).
   Caminho de um golpe: BufferSource -> [filtro de dinâmica] -> ganho -> canal (volume, pan) -> bateria (volume geral das peças) -> master -> soft clip -> saída.
   Não há nenhum nó com atraso no caminho direto (DynamicsCompressor, por exemplo, soma ~6 ms no Chrome e foi evitado). */
(function (BV) {
  'use strict';
  const HEADROOM = .5;
  const RAW = {};                       // pacotes base64 recebidos, até serem decodificados
  const loading = {};                   // promessas em andamento
  const bank = {};                      // pacote -> peça -> [{n, k, buf, off, dur}]
  const lru = [];
  const lastPick = {};

  BV.registerPack = (id, data) => { RAW[id] = data; };

  const E = BV.engine = { ctx: null, strips: new Map(), voices: new Set(), ready: false };

  /* ---------- grafo: usado igual ao vivo e na exportação WAV (OfflineAudioContext) ---------- */
  function softClip() {
    const n = 4097, c = new Float32Array(n), t = .72;      // linear até 0,72; depois arredonda até 1
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) * 2 - 1) * 4, a = Math.abs(x);
      c[i] = Math.sign(x) * (a < t ? a : t + (1 - t) * Math.tanh((a - t) / (1 - t)) * .985);
    }
    return c;
  }
  const CLIP = softClip();

  /* Resposta de sala curta: reflexões iniciais + cauda difusa. É só o efeito de ambiente; os instrumentos são sempre gravações. */
  function roomIR(ctx) {
    const sr = ctx.sampleRate, n = Math.floor(sr * .9), b = ctx.createBuffer(2, n, sr);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, damp = .25 + .6 * Math.min(1, t / .5);
        lp += (rnd() - lp) * (1 - damp * .8);
        d[i] = t < .008 ? 0 : lp * Math.exp(-t * 7.5) * .5;
      }
      for (const [ms, g] of [[9, .6], [13.5, .45], [19, .42], [27, .33], [36, .25]]) d[Math.floor((ms + ch * 1.7) * sr / 1000)] += g * (ch ? 1 : -1) * .5;
    }
    return b;
  }

  function buildGraph(ctx) {
    const g = { ctx, master: ctx.createGain(), drums: ctx.createGain(), clip: ctx.createWaveShaper(), room: ctx.createGain(), conv: ctx.createConvolver(), dcut: ctx.createBiquadFilter() };
    g.clip.curve = CLIP;
    const pre = ctx.createGain(); pre.gain.value = .25;     // a curva cobre ±4
    g.dcut.type = 'highpass'; g.dcut.frequency.value = 160; // graves fora da ambiência
    g.conv.buffer = roomIR(ctx);
    g.room.connect(g.dcut).connect(g.conv).connect(g.master);
    g.drums.connect(g.master); g.drums.connect(g.room);     // a música entra direto no master, sem passar por aqui
    g.master.connect(pre).connect(g.clip).connect(ctx.destination);
    return g;
  }

  function makeStrip(g) {
    const inp = g.ctx.createGain(), pan = g.ctx.createStereoPanner();
    inp.connect(pan); pan.connect(g.drums);
    return { inp, pan };
  }

  /* ---------- início ---------- */
  E.init = () => {
    if (E.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Este navegador não tem Web Audio API.');
    E.ctx = new AC({ latencyHint: 'interactive' });
    E.g = buildGraph(E.ctx);
    E.click = E.ctx.createGain(); E.click.connect(E.ctx.destination);
    E.an = [E.ctx.createAnalyser(), E.ctx.createAnalyser()];
    const sp = E.ctx.createChannelSplitter(2); E.g.clip.connect(sp);
    E.an.forEach((a, i) => { a.fftSize = 1024; sp.connect(a, i); });
  };
  E.resume = () => (E.ctx.state === 'running' ? Promise.resolve() : E.ctx.resume());
  E.setMaster = v => E.g.master.gain.setTargetAtTime(v * v * 1.25, E.ctx.currentTime, .01);
  /** Volume geral da bateria: 1 = normal, 2 = +12 dB. Não mexe na música nem no metrônomo. */
  E.setDrums = v => E.g.drums.gain.setTargetAtTime(v * v, E.ctx.currentTime, .01);
  E.setRoom = v => E.g.room.gain.setTargetAtTime(v * 1.1, E.ctx.currentTime, .02);
  E.setClick = v => E.click.gain.setTargetAtTime(v * v * 1.4, E.ctx.currentTime, .01);
  E.levels = () => E.an.map(a => {
    const d = E._m = E._m || new Float32Array(1024); a.getFloatTimeDomainData(d);
    let p = 0; for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > p) p = x; } return p;
  });
  /** Latência de saída declarada pelo navegador, em ms. */
  E.latency = () => Math.round(((E.ctx.baseLatency || 0) + (E.ctx.outputLatency || 0)) * 1000);

  /** Converte o instante de um evento de entrada no tempo de áudio que estava sendo OUVIDO naquele momento. */
  E.heardTime = stamp => {
    const c = E.ctx, now = performance.now(), age = stamp > 0 && stamp <= now + 5 && now - stamp < 500 ? (now - stamp) / 1000 : 0;
    const o = c.getOutputTimestamp && c.getOutputTimestamp();
    if (o && o.performanceTime > 0 && o.contextTime > 0) {
      const t = o.contextTime + (now - o.performanceTime) / 1000;
      if (Math.abs(t - c.currentTime) < .6) return t - age;
    }
    return c.currentTime - (c.outputLatency || c.baseLatency || 0) - age;
  };

  /* ---------- carga ---------- */
  function fetchPack(id) {
    if (RAW[id]) return Promise.resolve(RAW[id]);
    const inline = document.getElementById('pack-' + id);   // versão de arquivo único
    if (inline) return Promise.resolve(JSON.parse(inline.textContent));
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'samples/' + id + '.js';
      s.onload = () => { s.remove(); RAW[id] ? ok(RAW[id]) : no(new Error('Pacote inválido: ' + id)); };
      s.onerror = () => { s.remove(); no(new Error('Não foi possível carregar os sons (' + id + '). Verifique a pasta samples.')); };
      document.head.append(s);
    });
  }
  function bytes(b64) {
    const s = atob(b64), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a.buffer;
  }
  /* MP3 ganha alguns ms de silêncio no início (varia por navegador). Medimos o ataque real e tocamos a partir dele. */
  function findOnset(buf) {
    const ch = []; for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
    let pk = 0; const n = buf.length;
    for (const d of ch) for (let i = 0; i < n; i++) { const x = Math.abs(d[i]); if (x > pk) pk = x; }
    const th = pk * .04;
    for (let i = 0; i < n; i++) for (const d of ch) if (Math.abs(d[i]) > th) return Math.max(0, i / buf.sampleRate - .0005);
    return 0;
  }

  /* Chimbal no pé: um ruído de pedal, ~20 dB abaixo, vem até 40 ms antes do golpe. Aqui o início é medido por energia, com entrada suave. */
  function pedalOnset(buf) {
    const sr = buf.sampleRate, w = Math.round(sr * .003), ch = []; for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
    const e = []; for (let i = 0; i + w < buf.length && i < sr * .4; i += w >> 2) { let q = 0; for (const d of ch) for (let j = i; j < i + w; j++) q += d[j] * d[j]; e.push(q); }
    const mx = Math.max(...e), at = Math.max(0, Math.round(e.findIndex(x => x > mx * .1) * (w >> 2) - sr * .001)), n = Math.round(sr * .0015);
    for (const d of ch) for (let i = 0; i < n; i++) d[at + i] *= i / n;
    return at / sr;
  }

  /** Carrega e decodifica um pacote inteiro (pré-carregamento). progress(0..1). */
  E.load = (id, progress = () => {}) => {
    const i = lru.indexOf(id); if (i >= 0) lru.splice(i, 1); lru.push(id);
    if (bank[id]) { progress(1); return Promise.resolve(); }
    if (loading[id]) return loading[id];
    return loading[id] = (async () => {
      try {
        const raw = await fetchPack(id), out = {}, jobs = [];
        for (const [piece, list] of Object.entries(raw)) { out[piece] = []; list.forEach((s, j) => jobs.push([piece, j, s])); }
        let done = 0;
        const work = async () => {
          for (let q; (q = jobs.shift());) {
            const [piece, j, [n, k, , b64]] = q, buf = await E.ctx.decodeAudioData(bytes(b64)), off = piece === 'hhp' ? pedalOnset(buf) : findOnset(buf);
            out[piece][j] = { n, k, buf, off, dur: buf.duration - off, j };
            progress(++done / total);
            if (BV.clock.busy()) await new Promise(r => setTimeout(r));   // metrônomo ou ritmo tocando: devolve a vez ao relógio
          }
        };
        const total = jobs.length;
        await Promise.all(Array.from({ length: BV.clock.busy() ? 1 : 4 }, work));
        bank[id] = out; delete RAW[id];
        evict();
      } finally { delete loading[id]; }
    })();
  };
  /* Mantém poucos kits na memória (cada um ocupa dezenas de MB depois de decodificado). */
  function evict() {
    const max = (navigator.deviceMemory || 8) <= 4 ? 2 : 4, st = BV.state, keep = new Set(['extras', ...(E.pinned || []), ...(st ? [st.kit, ...st.pieces.map(p => p.src.split(':')[0])] : [])]);   // nunca descarta o que está em uso
    for (const id of [...lru]) {
      if (lru.filter(x => bank[x] && x !== 'extras').length <= max) break;
      if (!keep.has(id) && bank[id] && id !== lru[lru.length - 1]) { delete bank[id]; lru.splice(lru.indexOf(id), 1); }
    }
  }
  E.has = id => !!bank[id];
  E.lookup = (pack, piece) => {
    if (bank[pack] && bank[pack][piece]) return { list: bank[pack][piece], key: pack + ':' + piece };
    const f = BV.FALLBACK[piece]; if (!f) return null;
    const [a, b] = f.includes(':') ? f.split(':') : [pack, f];
    return bank[a] && bank[a][b] ? { list: bank[a][b], key: a + ':' + b } : null;
  };
  E.info = (pack, piece) => { const l = E.lookup(pack, piece); return l && { layers: l.list.length, from: l.key }; };

  /* ---------- dinâmica ---------- */
  const velDb = v => 32 * Math.log10(BV.clamp(v, .05, 1));           // 0,36 ≈ -14 dB; 0,68 ≈ -5 dB; 1 = 0 dB
  /** Escolhe a gravação cuja intensidade real é a mais próxima, alternando entre tomadas semelhantes. */
  function choose(l, v) {
    const want = velDb(v) * 1.25; let best = 1e9;
    for (const s of l.list) best = Math.min(best, Math.abs(s.n - want));
    const pool = l.list.filter(s => Math.abs(s.n - want) <= best + 1.6);
    let s = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && s.j === lastPick[l.key]) s = pool[(pool.indexOf(s) + 1) % pool.length];
    lastPick[l.key] = s.j; s.alone = pool.length === 1; return s;
  }

  /* ---------- canais ---------- */
  E.strip = id => { let s = E.strips.get(id); if (!s) E.strips.set(id, s = makeStrip(E.g)); return s; };
  /** Panorama efetivo: posição no palco (conforme o kit) + ajuste do usuário. */
  E.panOf = (p, kit) => {
    const kind = (BV.PIECES[p.src.split(':')[1]] || {}).kind, f = kind === 'kick' ? 0 : kind === 'snare' ? .45 : 1;
    const pack = BV.resolve(p.src, kit).pack, spread = pack === 'extras' ? .5 : (BV.KITS[pack] || {}).spread || .3;
    return BV.clamp((BV.landX(p, kit) - 800) / 800 * spread * f + (p.pan || 0), -1, 1);
  };
  E.gainOf = (p, anySolo) => (p.mute || (anySolo && !p.solo) ? 0 : p.vol * p.vol * BV.groupGain(p.src) ** 2);
  E.syncStrips = (pieces, kit) => {
    const solo = pieces.some(p => p.solo), t = E.ctx.currentTime;
    for (const p of pieces) {
      const host = p.on ? pieces.find(q => q.id === p.on) || p : p, s = E.strip(p.id);
      s.inp.gain.setTargetAtTime(E.gainOf(p, solo), t, .008);
      s.pan.pan.setTargetAtTime(E.panOf({ ...p, x: BV.landX(host, kit) }, kit), t, .008);
    }
    for (const [id, s] of E.strips) if (id !== 'preview' && !pieces.some(p => p.id === id) && ![...E.voices].some(v => v.id === id)) {   // canal ainda soando sai na próxima vez
      s.inp.disconnect(); s.pan.disconnect(); E.strips.delete(id); }
  };

  /* ---------- disparo ---------- */
  function spawn(ctx, dest, s, v, when, tune, dark) {
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = s.buf;
    if (tune) src.playbackRate.value = 2 ** (tune / 12);
    g.gain.value = s.k * 10 ** (velDb(v) / 20) * HEADROOM;
    if (dark && v < .95) {                                   // peça com uma só gravação: toque leve soa mais escuro
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .4; f.frequency.value = Math.max(dark, 900 * 2 ** (v * 4.4));
      src.connect(f).connect(g);
    } else src.connect(g);
    g.connect(dest); src.start(when, s.off);
    return { src, g, start: when, end: when + s.dur / (src.playbackRate.value || 1) };
  }
  /** Piso do filtro de toque leve, em Hz: pratos e percussão aguda perderiam quase tudo abaixo de 6 kHz. 0 = sem filtro. */
  const darkOf = (l, def) => (l.list.length > 1 ? 0 : ['kick', 'snare', 'tom'].includes(def.kind) ? 900 : 6000);
  const isCym = k => ['crash', 'ride', 'splash', 'china', 'hato'].includes(k);

  /* Toques rápidos na mesma peça: o som anterior mascararia o ataque do novo e três golpes soariam como um. O anterior cede em
     poucos ms, o novo entra 5 ms depois e com o ataque um pouco realçado. Bumbo e surdo já se destacam sozinhos. */
  E.REHIT = .2;
  function rehit(set, id, kind, v, when) {
    if (kind === 'kick' || kind === 'floor') return 0; let last = null; const old = [];
    for (const x of set) if (x.id === id && !x.roll && x.start <= when && x.end > when) { old.push(x); if (!last || x.start > last.start) last = x; }
    if (!last || when - last.start > E.REHIT || when - last.start < .012 || v < last.v * .6) return 0;   // toque leve depois de um forte: o forte continua soando
    for (const x of old) if (!x.dying) { if (isCym(kind)) { x.lvl *= .3; x.g.gain.cancelScheduledValues(when); x.g.gain.setTargetAtTime(x.lvl, when, .002); } else fade(x, when, .003); }
    return .005;
  }
  const accent = (x, at) => { const g = x.g.gain; g.setValueAtTime(x.lvl * 1.4, at); g.setTargetAtTime(x.lvl, at + .01, .012); };

  /* Toque de rulo: ombro da baqueta na borda. Entra sem ataque seco (mais suave quanto mais leve) e soma com os anteriores em vez de cortá-los. */
  const ROLL = .5, ROLL_MAX = 14;
  function shoulder(x, v, when) { const g = x.g.gain; x.roll = true; x.lvl *= ROLL; g.setValueAtTime(0, when); g.linearRampToValueAtTime(x.lvl, when + .006 + .04 * (1 - v)); }

  /** Toca uma peça. o: {when, pick (índice da gravação), vel}. det: microafinação de uma gravação feita antes. */
  E.play = (piece, v, pack, strip, o = {}) => {
    const l = E.lookup(pack, piece); if (!l) return null;
    const c = E.ctx, now = c.currentTime, when = Math.max(o.when || 0, now), s = (o.pick != null && l.list[o.pick]) || choose(l, v);
    // só uma tomada serve para esta força: varia a afinação em até 0,4% para golpes seguidos não soarem idênticos
    const det = o.det ?? (o.pick == null && s.alone && pack !== 'eletronico' ? +((Math.random() - .5) * .14).toFixed(3) : 0);
    const def = BV.PIECES[piece] || {}, id = o.id || piece, late = o.roll ? 0 : rehit(E.voices, id, def.kind, v, when), voice = spawn(c, strip, s, v, when + late, (o.tune || 0) + det, darkOf(l, def));
    voice.group = def.group; voice.cym = isCym(def.kind); voice.choke = def.choke; voice.id = id; voice.tag = o.tag; voice.v = v; voice.start = when;
    if (o.gain != null) voice.g.gain.value *= o.gain;
    voice.lvl = voice.g.gain.value; if (late) accent(voice, when + late); if (o.roll) shoulder(voice, v, when);
    if (def.choke) chokeGroup(E.voices, def.choke, when);
    if (def.group) {                                         // o guia pode já ter agendado o chimbal que vai abafar este
      let n = null; for (const x of E.voices) if (x.choke === def.group && !x.dying && x.start > when && (!n || x.start < n.start)) n = x;
      if (n) fade(voice, n.start, .018);
    }
    // golpes repetidos na mesma peça: a ressonância anterior cede, como na pele/prato real
    const same = [...E.voices].filter(x => x.id === voice.id && !x.dying && x.start <= when);
    const cym = isCym(def.kind), max = same.some(x => x.roll) ? ROLL_MAX : cym ? 4 : 2;
    if (same.length >= max) same.sort((a, b) => a.start - b.start).slice(0, same.length - max + 1).forEach(x => fade(x, when, cym ? .12 : .035));
    E.voices.add(voice); voice.src.onended = () => { E.voices.delete(voice); voice.g.disconnect(); };
    return { pick: s.j, key: l.key, start: when, layer: s.n, det };
  };
  function fade(x, when, tau) {
    x.dying = true; x.at = when; x.stop = Math.min(x.end, when + tau * 7); x.g.gain.cancelScheduledValues(when);
    x.g.gain.setTargetAtTime(0, when, tau);
    try { x.src.stop(when + tau * 7); } catch { /* já terminou */ }
  }
  function chokeGroup(set, grp, when) { for (const x of set) if (x.group === grp && (!x.dying || x.at > when) && x.start <= when) fade(x, when, .018); }
  /* Mão no prato: corta pratos e chimbal aberto que estejam soando. A sala continua com a sua cauda natural. */
  const CHOKE = .028;
  function chokeCym(set, when, tag) { const ids = new Set(); for (const x of set) if (x.cym && (tag == null || x.tag === tag) && x.start <= when && x.end > when && (!x.dying || x.at > when || x.stop > when + CHOKE * 7)) { fade(x, when, CHOKE); ids.add(x.id); } return ids; }
  /** Abafa os pratos de uma origem ('user' ou 'play'). Devolve o instante e as peças que pararam. */
  E.choke = (tag, at = 0) => { const when = Math.max(at, E.ctx.currentTime); if (tag === 'user') for (const x of E.voices) if (x.roll && x.tag === tag && x.start > when) { try { x.src.stop(); } catch { /* ok */ } }   // toque do rulo já agendado
    return { when, ids: chokeCym(E.voices, when, tag) }; };
  /** Para tudo de uma origem, por tag. */
  E.stop = ({ tag, id, tau = .03 } = {}) => {
    const t = E.ctx.currentTime;
    for (const x of E.voices) if ((tag == null || x.tag === tag) && (id == null || x.id === id)) {
      if (x.start > t) { try { x.src.stop(); } catch { /* ok */ } } else fade(x, t, tau);
    }
  };
  /** Clique do metrônomo: claves/bloco reais; enquanto a percussão não carrega, usa o aro do kit. */
  E.tick = (level, when, tag = 'click') => {
    const l = E.lookup('extras', level === 2 ? 'claves' : 'wbhi') || E.lookup(BV.state.kit, 'sidestick'); if (!l) return;
    const voice = spawn(E.ctx, E.click, l.list[0], [.45, .75, 1][level], Math.max(when, E.ctx.currentTime), level === 2 ? 2 : 0, 0);
    voice.tag = tag; voice.id = 'click'; E.voices.add(voice); voice.src.onended = () => { E.voices.delete(voice); voice.g.disconnect(); };
  };

  /* ---------- exportação: refaz a execução com o mesmo grafo, fora do tempo real ---------- */
  /** events: [{t, pack, piece, v, pick, id}] ; channels: id -> {gain, pan, tune} */
  E.render = async (events, channels, { master, drums = 1, room, rate = 48000, music = null, dur = 0, progress = () => {} }) => {
    let end = 0; const items = [];
    for (const e of events) {
      if (e.piece === 'choke') { items.push({ e }); continue; }
      const l = E.lookup(e.pack, e.piece); if (!l) continue;
      const s = l.list[e.pick] || choose(l, e.v), ch = channels[e.id] || { gain: 1, pan: 0, tune: 0 };
      items.push({ e, s, ch, l }); end = Math.max(end, e.t + Math.min(s.dur, 6));
    }
    if (!items.some(i => i.s)) throw new Error('A gravação está vazia.'); if (music) end = Math.max(end, dur);
    const ctx = new OfflineAudioContext(2, Math.ceil((end + .6) * rate), rate), g = buildGraph(ctx), strips = {}, set = new Set();
    g.master.gain.value = master * master * 1.25; g.drums.gain.value = drums * drums; g.room.gain.value = room * 1.1;
    if (music) { const m = ctx.createGain(); m.gain.value = BV.music.gain(); m.connect(g.master); BV.music.schedule(ctx, m, music, 0); }
    const add = ({ e, s, ch, l }) => {
      if (!s) return void chokeCym(set, e.t);
      const st = strips[e.id] = strips[e.id] || (() => { const x = makeStrip(g); x.inp.gain.value = ch.gain; x.pan.pan.value = ch.pan; return x; })();
      const def = BV.PIECES[e.piece] || {}, late = e.r ? 0 : rehit(set, e.id, def.kind, e.v, e.t), voice = spawn(ctx, st.inp, s, e.v, e.t + late, ch.tune + (e.d || 0), darkOf(l, def)); voice.group = def.group; voice.cym = isCym(def.kind); voice.id = e.id; if (e.g != null) voice.g.gain.value *= e.g;
      voice.v = e.v; voice.start = e.t; voice.lvl = voice.g.gain.value; if (late) accent(voice, e.t + late); if (e.r) shoulder(voice, e.v, e.t);
      if (def.choke) chokeGroup(set, def.choke, e.t);
      const cym = isCym(def.kind), same = [...set].filter(x => x.id === e.id && !x.dying && x.end > e.t), max = same.some(x => x.roll) ? ROLL_MAX : cym ? 4 : 2;
      if (same.length >= max) same.slice(0, same.length - max + 1).forEach(x => fade(x, e.t, cym ? .12 : .035));
      set.add(voice);
    };
    items.sort((a, b) => a.e.t - b.e.t); let q = 0; const fill = to => { while (q < items.length && items[q].e.t < to + .05) add(items[q++]); };
    if (!ctx.suspend) fill(1e9);                             // sem pausa na renderização (Safari/Firefox antigos): cria tudo de uma vez, mais lento
    else {                                                   // cria as vozes aos poucos e solta as que terminaram; senão o tempo cresce com o quadrado da duração
      const STEP = 2; fill(STEP);
      for (let t = STEP; t < end; t += STEP) ctx.suspend(t).then(() => {
        for (const x of set) if ((x.stop || x.end) < t - .05) { x.g.disconnect(); set.delete(x); }
        fill(t + STEP); progress(t / end); return ctx.resume();
      });
    }
    return ctx.startRendering();
  };
})(window.BV);
