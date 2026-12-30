/* Gravador: registra cada golpe (instante, peça, força e qual gravação tocou), toca de volta e exporta WAV.
   O WAV é refeito com as mesmas amostras e o mesmo grafo de áudio, sem perda e sem captar o metrônomo. */
(function (BV) {
  'use strict';
  const R = BV.recorder = { state: 'idle', takes: [], cur: null, withGuide: false, pos: 0 };
  let segs = [], song = null, mstop = null;                  // trechos da música tocados durante a gravação
  let ev = [], t0 = 0, acc = 0, idx = 0, playT0 = 0, req = 0;   // req invalida uma reprodução que ainda carregava
  const now = () => BV.engine.ctx.currentTime, change = () => BV.emit('recorder');
  R.load = () => { const t = BV.store.get('takes', []); R.takes = Array.isArray(t) ? t.filter(x => x && Array.isArray(x.ev)) : []; R.cur = R.takes[0] || null; };
  const save = () => { if (!BV.store.set('takes', R.takes)) BV.toast('O navegador não guardou a gravação. Exporte o WAV antes de fechar.'); };
  R.save = save;
  R.live = () => ev;

  R.time = () => (R.state === 'rec' ? acc + now() - t0 : R.state === 'recpause' ? acc : R.state === 'play' ? BV.clamp(BV.engine.heardTime(0) - playT0, 0, R.cur.dur) : R.pos);

  /* gravar */
  R.record = async () => { req++; R.stopPlay(); if (BV.practice.on && BV.practice.mode === 'passo') BV.practice.stop(); await BV.engine.resume(); ev = []; segs = []; song = null; acc = 0; t0 = now(); R.state = 'rec'; openSeg(); change(); };
  /* a música é anotada como trechos {t, pos, speed, loop, dur}: o áudio dela não é copiado */
  function openSeg() { const m = BV.music, s = m.segment(); if (!s) return; if (song && song.id !== m.cur.id) { song = { ...song, mixed: true }; return; } song = song || { id: m.cur.id, file: m.cur.file, name: m.cur.name }; const at = Math.max(s.at, t0); segs.push({ t: acc + at - t0, pos: m.posAt(at), speed: s.speed, loop: s.loop, dur: null }); }
  function closeSeg(at) { const s = segs[segs.length - 1]; if (s && s.dur == null) { s.dur = acc + at - t0 - s.t; if (s.dur <= .02) segs.pop(); } }
  BV.on('musicseg', e => { if (R.state !== 'rec') return; if (e.type === 'stop') closeSeg(e.at); else openSeg(); });
  R.pauseRec = () => { const m = BV.music; if (R.state === 'rec') { R.held = m.playing; if (m.playing) m.pause(); acc += now() - t0; R.state = 'recpause'; } else if (R.state === 'recpause') { t0 = now(); R.state = 'rec'; if (R.held) m.play({ count: false }); } change(); };   // a música espera junto
  R.stopRec = () => {
    if (R.state !== 'rec' && R.state !== 'recpause') return; if (R.state === 'rec') { closeSeg(now()); acc += now() - t0; } R.state = 'idle'; BV.music.pause();
    ev = ev.filter(e => e.t <= acc + .2);
    if (!ev.some(e => e.piece !== 'choke')) { BV.toast('Nada foi tocado, então a gravação foi descartada.'); return change(); }
    ev.sort((a, b) => a.t - b.t); const d = new Date(), p = n => String(n).padStart(2, '0');
    const take = { id: 't' + d.getTime(), name: `Gravação ${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`, kit: BV.state.kit, bpm: BV.state.bpm, dur: Math.max(acc, ev[ev.length - 1].t + .5), ev, ...(segs.length ? { music: { id: song.id, file: song.file, name: song.name, segs: segs.map(s => ({ ...s, t: +s.t.toFixed(4), pos: +s.pos.toFixed(4), dur: +s.dur.toFixed(4) })) } } : {}) };
    if (song && song.mixed) BV.toast('Você trocou de música no meio: a gravação ficou só com a primeira.');
    R.takes.unshift(take); R.cur = take; R.pos = 0; ev = []; save(); change();
  };
  /* junto com o guia ou a música, vale o instante em que o usuário ouviu o ritmo; senão a latência de saída viraria atraso na gravação */
  function at(h) { const m = BV.music.segment(), ear = h.origin === 'user' && ((R.withGuide && BV.practice.on && BV.practice.mode !== 'passo') || (m && m.at <= h.heard)), t = acc + (ear ? h.heard - BV.state.offset / 1000 : h.played.start) - t0; return !ear && t < -.005 ? null : +Math.max(0, t).toFixed(4); }
  BV.on('choke', h => { if (R.state !== 'rec' || h.origin !== 'user') return; const t = at(h); if (t != null) ev = ev.filter(e => !(e.r && e.t > t)); if (t != null) ev.push({ t, id: 'choke', pack: BV.state.kit, piece: 'choke', v: 0 }); });
  BV.on('hit', h => {
    if (R.state !== 'rec' || h.origin === 'play' || (h.origin === 'guide' && !R.withGuide) || !h.played) return;
    const t = at(h); if (t == null) return;
    ev.push({ t, id: h.id, pack: h.pack, piece: h.piece, v: +h.v.toFixed(3), pick: h.played.pick, ...(h.played.det ? { d: h.played.det } : {}), ...(h.gain != null && h.gain !== 1 ? { g: h.gain } : {}), ...(h.roll ? { r: 1 } : {}) });
  });

  /* reproduzir */
  R.packs = take => [...new Set(take.ev.flatMap(e => (e.piece === 'clap' ? [e.pack, 'extras'] : [e.pack])))];
  R.play = async () => {
    if (!R.cur || R.state === 'rec' || R.state === 'recpause') return; const take = R.cur, my = ++req; BV.practice.stop(); BV.music.pause(); await BV.engine.resume();
    let mus = null; if (take.music && BV.state.takeMusic) try { mus = await BV.music.prepare(take.music); } catch (e) { BV.toast(e.message + ' Tocando só a bateria.'); }
    BV.engine.pinned = R.packs(take); try { for (const p of R.packs(take)) await BV.engine.load(p); } catch (e) { return BV.toast(e.message); }
    if (my !== req || R.cur !== take || R.state !== 'idle') return; if (R.pos >= take.dur - .02) R.pos = 0;
    R.state = 'play'; idx = take.ev.findIndex(e => e.t >= R.pos - .001); if (idx < 0) idx = take.ev.length; playT0 = now() + .08 - R.pos; BV.clock.add(run); if (mus) mstop = BV.music.schedule(BV.engine.ctx, BV.music.bus(), mus, playT0, R.pos); change();
  };
  function run(until) {
    const take = R.cur; for (; idx < take.ev.length && playT0 + take.ev[idx].t < until; idx++) {
      const e = take.ev[idx], when = playT0 + e.t; if (e.piece === 'choke') { BV.choke({ origin: 'play', when, delay: (when - now() + (BV.engine.ctx.outputLatency || 0)) * 1000 }); continue; }
      const inst = BV.state.pieces.find(p => p.id === e.id) || { id: e.id, src: e.pack + ':' + e.piece, x: 800, pan: 0, tune: 0 };
      BV.hit(inst, e.v, { origin: 'play', when, pack: e.pack, piece: e.piece, pick: e.pick, det: e.d || 0, gain: e.g, roll: !!e.r, delay: (when - now() + (BV.engine.ctx.outputLatency || 0)) * 1000 });
    }
    if (BV.engine.heardTime(0) - playT0 >= take.dur) { BV.clock.remove(run); R.state = 'idle'; R.pos = 0; change(); }
  }
  R.pausePlay = () => { if (R.state !== 'play') return; R.pos = R.time(); BV.clock.remove(run); BV.engine.stop({ tag: 'play' }); hush(); R.state = 'idle'; change(); };
  const hush = () => { if (mstop) mstop(); mstop = null; };
  R.stopPlay = () => { req++; const was = R.state === 'play'; if (was) { BV.clock.remove(run); BV.engine.stop({ tag: 'play' }); hush(); R.state = 'idle'; } if (was || R.pos) { R.pos = 0; change(); } };
  R.seek = s => { const p = R.state === 'play'; if (p) R.pausePlay(); R.pos = BV.clamp(s, 0, R.cur ? R.cur.dur : 0); if (p) R.play(); else change(); };
  R.pick = id => { if (R.state === 'rec' || R.state === 'recpause') return; R.stopPlay(); R.cur = R.takes.find(t => t.id === id) || null; R.pos = 0; change(); };
  R.remove = id => { if (R.cur && R.cur.id === id) { R.stopPlay(); R.cur = null; } R.takes = R.takes.filter(t => t.id !== id); R.cur = R.cur || R.takes[0] || null; R.pos = 0; save(); change(); };
  R.discard = () => { if (R.state === 'rec' || R.state === 'recpause') { ev = []; R.state = 'idle'; change(); } };

  /* WAV PCM 16 bits estéreo com dither triangular */
  R.wav = buf => {
    const n = buf.length, sr = buf.sampleRate, L = buf.getChannelData(0), Rr = buf.getChannelData(1), b = new ArrayBuffer(44 + n * 4), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true);
    const q = x => BV.clamp(Math.round(x * 32767 + (x ? Math.random() - Math.random() : 0)), -32768, 32767), o = new Int16Array(b, 44);
    for (let i = 0; i < n; i++) { o[i * 2] = q(L[i]); o[i * 2 + 1] = q(Rr[i]); }
    return new Blob([b], { type: 'audio/wav' });
  };
  R.renderTake = async (take, progress) => {
    const E = BV.engine, st = BV.state; E.pinned = R.packs(take); for (const p of R.packs(take)) await E.load(p);
    const ch = {}, solo = st.pieces.some(p => p.solo);
    for (const e of take.ev) if (e.piece !== 'choke' && !ch[e.id]) {
      const p = st.pieces.find(q => q.id === e.id), host = p && p.on ? st.pieces.find(q => q.id === p.on) || p : p;
      ch[e.id] = p ? { gain: E.gainOf(p, solo), pan: E.panOf({ ...p, x: BV.landX(host, e.pack in BV.KITS ? e.pack : st.kit) }, e.pack), tune: p.tune } : { gain: 1, pan: 0, tune: 0 };
    }
    const mus = take.music && st.takeMusic ? await BV.music.prepare(take.music) : null;   // sem acesso à música, a exportação avisa em vez de sair incompleta
    return E.render(take.ev, ch, { music: mus, dur: take.dur, master: st.master, drums: st.drumVol, room: BV.roomValue(), progress });
  };
  R.export = async (take, progress) => {
    const blob = R.wav(await R.renderTake(take, progress)), name = take.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'bateria';
    await BV.saveFile(name + '.wav', blob); return blob;
  };
})(window.BV);
