/* Modo de aprendizagem: ouvir, acompanhar (com avaliação do tempo) e passo a passo. */
(function (BV) {
  'use strict';
  const WIN = { perfect: .035, good: .08, max: .135 };
  const P = BV.practice = { rhythm: BV.RHYTHMS[0], mode: 'junto', on: false, muted: new Set(), click: true, guideVol: .8, stats: null, heads: [] };
  const ALIAS = { kick2: 'kick', rimshot: 'snare', crash2: 'crash1', crash3: 'crash1' };
  let par, next, step, count, pending = [], want = null, wantStep = 0;
  const fresh = () => ({ total: 0, perfect: 0, good: 0, off: 0, miss: 0, extra: 0, dev: 0, n: 0 });

  P.parsed = () => BV.parseRhythm(P.rhythm);
  P.select = id => { P.stop(); P.rhythm = BV.RHYTHMS.find(r => r.id === id) || BV.RHYTHMS[0]; P.muted.clear(); P.stats = null; BV.set({ rhythm: P.rhythm.id, bpm: P.rhythm.bpm, meter: P.rhythm.meter, sub: 1 }); BV.emit('rhythm'); };
  /** Instância do palco que toca determinada linha. */
  P.inst = lane => { const L = BV.state.pieces, m = p => p.src.split(':')[1]; return L.find(p => p.id === lane) || L.find(p => m(p) === lane) || L.find(p => ALIAS[m(p)] === lane) || null; };

  P.start = async mode => {
    P.stop(); if (mode) P.mode = mode; BV.recorder.stopPlay(); BV.metronome.stop();
    if (BV.state.meter !== P.rhythm.meter) BV.set({ meter: P.rhythm.meter });
    par = P.parsed(); const gone = par.lanes.filter(l => !P.inst(l)); if (gone.length) BV.toast(`Fora do palco, não será cobrado: ${gone.map(l => BV.PIECES[l].label).join(', ')}.`);
    P.stats = fresh(); P.on = true; BV.emit('practice', true); await BV.engine.resume(); if (!P.on) return;
    if (P.mode === 'passo') { wantStep = -1; advance(); return; }
    count = countPulses().length; step = 0; pending = []; P.heads = []; next = BV.engine.ctx.currentTime + .12; BV.clock.add(run);
  };
  P.stop = () => {
    if (!P.on) return; P.on = false; BV.clock.remove(run); BV.engine.stop({ tag: 'guide' }); BV.engine.stop({ tag: 'click' }); BV.stage.clearCues(); pending = []; want = null; P.heads = [];
    BV.emit('practice', false);
  };
  P.toggle = () => (P.on ? P.stop() : P.start());

  function countPulses() { const n = BV.METERS[P.rhythm.meter].beats; return P.rhythm.meter === '6/8' ? [2, 0, 0, 1, 0, 0] : Array.from({ length: n }, (_, i) => (i ? 1 : 2)); }

  function run(until) {
    const E = BV.engine, now = E.ctx.currentTime;
    if (next < now - .25) next = now + .02;
    while (next < until) {
      const beat = 60 / BV.state.bpm;
      if (count > 0) {
        const c = countPulses(), i = c.length - count; E.tick(c[i], next); P.heads.push({ t: next, count: P.rhythm.meter === '6/8' ? i + 1 : i + 1, of: c.length });
        next += P.rhythm.meter === '6/8' ? beat / 3 : beat; count--; continue;
      }
      const spb = P.rhythm.spb, dur = beat / spb, perBar = BV.METERS[P.rhythm.meter].beats * spb;
      if (P.click) { if (P.rhythm.meter === '6/8') E.tick(step % perBar === 0 ? 2 : step % spb === 0 ? 1 : 0, next); else if (step % spb === 0) E.tick(step % perBar === 0 ? 2 : 1, next); }
      for (const n of par.notes) if (n.step === step) {
        const inst = P.inst(n.lane), inMs = (next - now + (E.ctx.outputLatency || 0)) * 1000;
        if (inst && !P.muted.has(n.lane)) BV.hit(inst, n.v, { origin: 'guide', when: next, piece: n.lane, gain: P.guideVol, delay: inMs });
        if (P.mode === 'junto' && inst) { pending.push({ t: next, lane: n.lane, step, done: false }); P.stats.total++; }
      }
      P.heads.push({ t: next, step, dur });
      // anéis de aproximação da nota seguinte
      const lead = Math.min(.9, Math.max(.35, beat)), k = Math.round(lead / dur), at = (step + k) % par.steps;
      if (P.mode === 'junto') for (const n of par.notes) if (n.step === at) { const inst = P.inst(n.lane); if (inst) BV.stage.cue(inst, (next + k * dur - now + (E.ctx.outputLatency || 0)) * 1000, lead * 1000); }
      next += dur; step = (step + 1) % par.steps;
    }
    sweep(E.heardTime(0));
  }
  function sweep(t) {
    let ch = false; const off = BV.state.offset / 1000;
    for (const p of pending) if (!p.done && t - off > p.t + WIN.max) { p.done = true; P.stats.miss++; ch = true; BV.emit('judge', { step: p.step, lane: p.lane, r: 'miss' }); }
    if (pending.length > 200) pending = pending.filter(p => !p.done);
    while (P.heads.length > 2 && P.heads[1].t < t) P.heads.shift();
    if (ch) BV.emit('stats');
  }
  const laneOf = piece => (par.lanes.includes(piece) ? piece : par.lanes.includes(ALIAS[piece]) ? ALIAS[piece] : null);

  /** Avalia um golpe do usuário. */
  BV.on('hit', h => {
    if (h.roll) return;                                      // crescendo é efeito livre: não entra na avaliação
    if (!P.on || h.origin !== 'user') return; let lane = laneOf(h.piece); const foot = h.piece === 'hhc' && par.lanes.includes('hhp');   // no toque e no mouse não há pedal: o chimbal fechado vale por ele
    if (P.mode === 'passo') {
      if (!want) return; if (foot && !want.has(lane) && want.has('hhp')) lane = 'hhp';
      if (lane && want.has(lane)) { want.delete(lane); P.stats.good++; BV.emit('judge', { step: wantStep, lane, r: 'perfect' }); if (!want.size) advance(); else showWant(); }
      else { P.stats.extra++; }
      BV.emit('stats'); return;
    }
    if (P.mode !== 'junto' || count > 0) return;
    const t = h.heard - BV.state.offset / 1000; let best = null;
    const near = L => { for (const p of pending) if (p.lane === L && !p.done && Math.abs(t - p.t) <= WIN.max && (!best || Math.abs(t - p.t) < Math.abs(t - best.t))) best = p; };
    if (lane) near(lane); if (foot) near('hhp'); if (best) lane = best.lane;
    if (!best) { P.stats.extra++; BV.emit('stats'); return; }
    const d = t - best.t, a = Math.abs(d), r = a <= WIN.perfect ? 'perfect' : a <= WIN.good ? 'good' : d < 0 ? 'early' : 'late';
    best.done = true; P.stats[r === 'perfect' || r === 'good' ? r : 'off']++; P.stats.dev += d; P.stats.n++;
    BV.emit('judge', { step: best.step, lane, r, ms: Math.round(d * 1000) }); BV.emit('stats');
  });
  function advance() {
    const S = [...new Set(par.notes.filter(n => P.inst(n.lane)).map(n => n.step))]; let i = S.indexOf(wantStep) + 1; if (i >= S.length) { i = 0; if (wantStep >= 0) { P.stats.loops = (P.stats.loops || 0) + 1; BV.emit('judge', { reset: true }); } }
    if (!S.length) { P.stop(); BV.toast('Nenhuma peça deste ritmo está no palco.'); return; }
    wantStep = S[i]; want = new Set(par.notes.filter(n => n.step === wantStep && P.inst(n.lane)).map(n => n.lane)); P.heads = [{ t: 0, step: wantStep, dur: 1e9 }];
    showWant();
  }
  function showWant() { BV.stage.expect([...want].map(l => P.inst(l).id)); }
  P.current = () => { const t = BV.engine.heardTime(0); let c = null; for (const h of P.heads) if (h.t <= t) c = h; return c && { ...c, frac: c.dur ? BV.clamp((t - c.t) / c.dur, 0, 1) : 0 }; };
  /** Precisão: acertos ponderados sobre notas já avaliadas. */
  P.score = () => { const s = P.stats; if (!s) return null; const n = s.perfect + s.good + s.off + s.miss; return { pct: n ? Math.round(100 * (s.perfect + s.good * .75 + s.off * .35) / n) : null, avg: s.n ? Math.round(1000 * s.dev / s.n) : null, ...s, judged: n }; };
})(window.BV);
