/* Crescendo no prato (swell): enquanto a tecla está segurada, duas baquetas alternam toques leves que ganham força e velocidade.
   Cada toque é um golpe comum marcado com roll: entra na gravação, na reprodução e no WAV, e não conta na prática. */
(function (BV) {
  'use strict';
  const W = BV.swell = { on: null }, now = () => BV.engine.ctx.currentTime;
  let t0 = 0, next = 0, hand = 0;
  const find = kinds => { const l = BV.state.pieces.filter(p => !p.on); for (const k of kinds) { const p = l.find(q => (BV.PIECES[q.src.split(':')[1]] || {}).kind === k); if (p) return p; } return null; };
  /** Prato de cada função; se ele foi tirado do palco, usa outro que esteja lá. */
  W.target = which => find(which === 'ride' ? ['ride', 'crash', 'china', 'splash'] : ['crash', 'china', 'ride', 'splash']);
  W.start = async which => {
    const p = W.target(which); if (!p) return BV.toast('Não há prato no palco para o crescendo.');
    W.stop(); W.on = { which, id: p.id }; const me = W.on; if (BV.engine.ctx.state !== 'running') await BV.engine.resume(); if (W.on !== me) return;
    t0 = next = now(); hand = 0; BV.clock.add(run); run();
  };
  W.stop = which => { if (!W.on || (which && W.on.which !== which)) return; W.on = null; BV.clock.remove(run); };   // o prato continua vibrando sozinho
  function run() {
    const t = now(); if (!W.on || next > t + .03) return; const inst = BV.state.pieces.find(p => p.id === W.on.id); if (!inst) return W.stop();
    const p = Math.min(1, (next - t0) / BV.state.swellSec), v = .17 + .83 * p ** 1.3, when = Math.max(t, next);   // agendado com até 30 ms de folga: o relógio do navegador só bate a cada 25 ms
    hand ^= 1; BV.hit(inst, v * (hand ? 1 : .9), { roll: true, when });   // a mão esquerda toca um pouco mais leve
    next = when + (.17 - .105 * p) * (.84 + Math.random() * .32);   // sem marcar tempo: intervalos irregulares, de ~170 a ~65 ms
  }
})(window.BV);
