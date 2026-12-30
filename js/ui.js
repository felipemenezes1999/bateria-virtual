/* Painéis de vidro sobre o palco: botões giratórios (volumes por grupo e ambiência) e a troca de lugar de abas e kits entre telas grandes e pequenas. */
(function (BV) {
  'use strict';
  const { $, el } = BV, U = BV.ui = {}, live = new Set(), wide = matchMedia('(min-width:981px) and (min-height:521px)');
  const db = v => (v < .01 ? 'mudo' : (40 * Math.log10(v)).toFixed(0).replace('-', '−').replace(/^(?=[1-9])/, '+') + ' dB');
  const DEFS = [{ id: 'drums', label: 'Bateria', max: 2, get: () => BV.state.drumVol, set: v => BV.set({ drumVol: v }), reset: () => BV.set({ drumVol: 1 }), txt: db },
    { id: 'room', label: 'Sala', max: .6, def: () => BV.KITS[BV.state.kit].room, get: () => BV.roomValue(), set: v => BV.set({ room: v }), reset: () => BV.set({ room: null }), txt: v => Math.round(v / .6 * 100) + '%' },
    ...Object.entries(BV.GROUPS).filter(([k]) => k !== 'perc').reverse().map(([k, label]) => ({ id: k, label, max: 1.4, get: () => BV.state.groups[k], set: v => BV.set({ groups: { ...BV.state.groups, [k]: v } }), reset: () => BV.set({ groups: { ...BV.state.groups, [k]: 1 } }), txt: db }))];

  /** Botão giratório: arrastar para cima/baixo, roda do mouse, setas do teclado; clique duplo volta ao padrão. */
  function knob(d) {
    const dial = el('div', { class: 'dial', role: 'slider', tabindex: '0', 'aria-label': d.id === 'room' ? 'Ambiência da sala' : d.id === 'drums' ? 'Volume geral da bateria' : 'Volume: ' + d.label, 'aria-valuemin': 0, 'aria-valuemax': 100, title: 'Arraste para cima ou para baixo. Clique duplo volta ao padrão.' }, el('i')), out = el('output', {}), n = el('div', { class: 'knob' }, dial, el('span', { text: d.label }), out);
    const put = v => d.set(BV.clamp(v, 0, d.max)); let y0, v0;
    n.sync = () => { const v = d.get(), f = v / d.max; dial.style.setProperty('--f', f); dial.setAttribute('aria-valuenow', Math.round(f * 100)); dial.setAttribute('aria-valuetext', d.txt(v)); out.textContent = d.txt(v); };
    dial.addEventListener('pointerdown', e => { y0 = e.clientY; v0 = d.get(); dial.setPointerCapture(e.pointerId); n.classList.add('drag'); e.preventDefault(); });
    dial.addEventListener('pointermove', e => { if (y0 != null) put(v0 + (y0 - e.clientY) / 150 * d.max); });
    for (const t of ['pointerup', 'pointercancel']) dial.addEventListener(t, () => { y0 = null; n.classList.remove('drag'); });
    dial.addEventListener('dblclick', () => d.reset());
    dial.addEventListener('wheel', e => { e.preventDefault(); put(d.get() - Math.sign(e.deltaY) * d.max / 28); }, { passive: false });
    dial.addEventListener('keydown', e => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.code]; if (s) { e.preventDefault(); put(d.get() + s * d.max / 28); } });
    n.sync(); live.add(n); return n;
  }
  U.knobs = () => DEFS.map(knob);
  U.sync = () => { for (const n of live) if (n.isConnected || !n.seen) { n.seen = n.isConnected; n.sync(); } else live.delete(n); };
  function arrange() { const w = wide.matches; if (w) { $('#top h1').after($('#tabs')); $('#work').prepend($('#kits')); } else { $('#dock').prepend($('#tabs')); $('#top h1').after($('#kits')); } }
  U.init = () => { $('#knobs').append(...U.knobs()); arrange(); wide.addEventListener('change', () => { arrange(); BV.stage.build(); }); };
})(window.BV);
