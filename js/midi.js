/* Bateria eletrônica ou controlador MIDI (opcional): traz a força real de cada toque. */
(function (BV) {
  'use strict';
  const MAP = { 35: 'kick', 36: 'kick', 37: 'sidestick', 38: 'snare', 39: 'clap', 40: 'snare', 41: 'floor', 43: 'floor', 45: 'tom3', 47: 'tom2', 48: 'tom1', 50: 'tom1', 42: 'hhc', 22: 'hhc', 44: 'hhp', 46: 'hho', 26: 'hho',
    49: 'crash1', 55: 'splash', 57: 'crash2', 52: 'china', 51: 'ride', 59: 'ride', 53: 'bell', 54: 'tamb', 56: 'cowbell' };
  BV.midi = {
    inputs: [],
    message(e) {
      const [s, note, vel] = e.data; if ((s & 0xf0) !== 0x90 || !vel) return; const piece = MAP[note]; if (!piece) return;
      const inst = BV.state.pieces.find(p => p.id === piece) || BV.state.pieces.find(p => p.src.endsWith(':' + piece)); if (inst) BV.hit(inst, Math.max(.08, vel / 127), { stamp: e.timeStamp });
    },
    async connect() {
      if (!navigator.requestMIDIAccess) throw new Error('Este navegador não oferece Web MIDI. Use o Chrome ou o Edge.');
      const a = await navigator.requestMIDIAccess(), bind = () => { this.inputs = [...a.inputs.values()]; this.inputs.forEach(i => { i.onmidimessage = m => this.message(m); }); BV.emit('midi'); };
      a.onstatechange = bind; bind();
    }
  };
})(window.BV);
