/* Relógio de agendamento + metrônomo.
   Um Web Worker acorda a cada 25 ms (não sofre estrangulamento em segundo plano) e os módulos agendam notas no relógio de áudio. */
(function (BV) {
  'use strict';
  const AHEAD = .14, users = new Set(); let timer = null;
  BV.clock = {
    AHEAD,
    busy: () => users.size > 0,
    add(fn) { users.add(fn); if (!timer) start(); },
    remove(fn) { users.delete(fn); if (!users.size && timer) { timer.stop(); timer = null; } }
  };
  const tick = () => { for (const f of [...users]) f(BV.engine.ctx.currentTime + AHEAD); };
  function start() {
    try {
      const url = URL.createObjectURL(new Blob(['let t=setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' })), w = new Worker(url);
      w.onmessage = tick; w.onerror = () => { w.terminate(); const t = setInterval(tick, 25); timer = { stop: () => clearInterval(t) }; };
      timer = { stop: () => { w.terminate(); URL.revokeObjectURL(url); } };
    } catch { const t = setInterval(tick, 25); timer = { stop: () => clearInterval(t) }; }
  }

  /* Em 6/8 o BPM conta a semínima pontuada (2 por compasso) e o clique marca as 6 colcheias. */
  BV.METERS = { '4/4': { beats: 4, leds: 4 }, '3/4': { beats: 3, leds: 3 }, '6/8': { beats: 2, leds: 6 } };

  const M = BV.metronome = { on: false, queue: [] };
  let next = 0, i = 0, sub = 1, meter = '4/4';               // sub e meter em uso; mudanças entram no próximo tempo inteiro
  /** Pulso i do compasso -> {level 0 fraco/1 tempo/2 primeiro tempo, led, dur} */
  M.pulse = (idx, st = BV.state) => {
    const m = BV.METERS[st.meter], beat = 60 / st.bpm;
    if (st.meter === '6/8') { const k = idx % 6; return { level: k === 0 ? 2 : k === 3 ? 1 : 0, led: k, dur: beat / 3 }; }
    const k = idx % (m.beats * st.sub); return { level: k === 0 ? 2 : k % st.sub === 0 ? 1 : 0, led: k % st.sub === 0 ? k / st.sub : -1, dur: beat / st.sub };
  };
  const run = until => {
    if (next < BV.engine.ctx.currentTime - .2) next = BV.engine.ctx.currentTime + .02;   // voltou de suspensão: não dispara atrasados
    while (next < until) {
      const st = BV.state, six = meter === '6/8';
      if (i % (six ? 3 : sub) === 0) {
        if (meter !== st.meter) { meter = st.meter; sub = st.sub; i = 0; } else if (sub !== st.sub) { if (!six) i = i / sub * st.sub; sub = st.sub; }
      }
      const p = M.pulse(i, { bpm: st.bpm, meter, sub });
      BV.engine.tick(p.level, next); if (p.led >= 0) M.queue.push({ t: next, led: p.led, level: p.level }); next += p.dur; i++;
    }
  };
  M.start = async () => {
    if (M.on) return; M.on = true; BV.emit('metronome', true); await BV.engine.resume(); if (!M.on) return;
    i = 0; sub = BV.state.sub; meter = BV.state.meter; M.queue.length = 0; next = BV.engine.ctx.currentTime + .08; BV.clock.add(run);
  };
  M.stop = () => { if (!M.on) return; M.on = false; BV.clock.remove(run); BV.engine.stop({ tag: 'click' }); M.queue.length = 0; BV.emit('metronome', false); };
  M.toggle = () => (M.on ? M.stop() : M.start());

  let taps = [];
  M.tap = () => {
    const t = performance.now(); if (taps.length && t - taps[taps.length - 1] > 2200) taps = [];
    taps.push(t); if (taps.length > 6) taps.shift();
    return taps.length < 2 ? null : BV.clamp(Math.round(60000 * (taps.length - 1) / (t - taps[0])), 30, 280);
  };
})(window.BV);
