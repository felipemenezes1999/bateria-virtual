/* Painéis laterais: praticar, mixer, peças e teclas, gravador e ajustes. */
(function (BV) {
  'use strict';
  const { el, $, $$ } = BV, st = () => BV.state;
  const ICON = { play: 'M6 4l14 8-14 8z', stop: 'M6 6h12v12H6z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', rec: 'M12 5a7 7 0 100 14 7 7 0 000-14z', met: 'M9 3h6l4 18H5zm1.6 3L8.2 17h7.6l-.7-3.2-3.4 2-1-1.7 3.9-2.3L13.4 6z', full: 'M4 9V4h5v2H6v3zM15 4h5v5h-2V6h-3zM4 15h2v3h3v2H4zM18 15h2v5h-5v-2h3z', save: 'M11 3h2v9l3-3 1.4 1.4L12 16l-5.4-5.6L8 9l3 3zM4 18h16v2H4z', trash: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z', prev: 'M6 5h2v14H6zM19 5v14l-10-7z', next: 'M16 5h2v14h-2zM5 5l10 7-10 7z', x: 'M6.4 5L12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z' };
  BV.icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[n]); s.append(p); return s; };
  /** Range estilizado: --p acompanha o valor. */
  BV.range = (props, fn) => { const r = el('input', { type: 'range', ...props }), f = () => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%'); r.addEventListener('input', () => { f(); fn(+r.value); }); f(); r.sync = f; return r; };
  const btn = (text, fn, cls = '', icon) => el('button', { class: 'btn ' + cls, onclick: fn }, icon ? BV.icon(icon) : null, text);
  /** Botão que pede confirmação no próprio lugar. */
  const sureBtn = (text, ask, fn, cls = '') => { let t; const b = btn(text, () => { if (b.classList.contains('sure')) { clearTimeout(t); fn(); } else { b.classList.add('sure'); b.textContent = ask; t = setTimeout(() => { b.classList.remove('sure'); b.textContent = text; }, 3000); } }, 'danger ' + cls); return b; };

  const TABS = [['praticar', 'Praticar'], ['musicas', 'Músicas'], ['mixer', 'Mixer'], ['pecas', 'Peças e teclas'], ['gravar', 'Gravador'], ['ajustes', 'Ajustes']];
  const V = { musicas: () => BV.musicUI.view() }; let body; BV.btn = btn;
  BV.panels = {
    init() {
      body = $('#panel');
      $('#tabs').append(...TABS.map(([id, t]) => el('button', { role: 'tab', id: 'tab-' + id, 'aria-selected': 'false', 'aria-controls': 'panel', onclick: () => { const same = this.tab === id && st().dockOpen; if (same && $('#tabs').parentNode.id === 'top') return BV.set({ dockOpen: false }); this.show(id); if (!st().dockOpen) BV.set({ dockOpen: true }); }, text: t })));
      this.show(st().dockTab);
    },
    show(id) { if (!V[id]) id = 'praticar'; if (st().dockTab !== id) BV.set({ dockTab: id }); this.tab = id; this.tabs(); body.setAttribute('aria-labelledby', 'tab-' + id); this.refresh(true); if (id === 'musicas') BV.music.rescan(); },
    tabs() { $$('#tabs button').forEach(b => b.setAttribute('aria-selected', b.id === 'tab-' + this.tab && st().dockOpen)); },
    refresh(top) { const y = body.scrollTop; stopCapture(); body.replaceChildren(...V[this.tab]().filter(Boolean)); body.scrollTop = top ? 0 : y; },
    frame() { if (this.tab === 'praticar') head(); else if (this.tab === 'gravar') rollFrame(); }
  };
  const only = (tab, fn) => (...a) => { if (BV.panels.tab === tab) fn(...a); };

  /* ================= PRATICAR ================= */
  let cells = {}, heads = [], style = null;
  V.praticar = () => {
    const P = BV.practice, r = P.rhythm, par = P.parsed(); style = style || r.style; cells = {}; heads = [];
    const styles = [...new Set(BV.RHYTHMS.map(x => x.style))], perBar = par.steps / r.bars;
    const grid = el('div', { class: 'grid' });
    for (let b = 0; b < r.bars; b++) {
      const bar = el('div', { class: 'gbar', style: 'position:relative' });
      for (const lane of par.lanes) {
        const inst = P.inst(lane), row = el('div', { class: 'cells' });
        for (let i = 0; i < perBar; i++) { const step = b * perBar + i, n = par.notes.find(x => x.step === step && x.lane === lane), c = el('i', { class: i % r.spb ? '' : 'b' }); if (n) { const u = el('u', { class: n.v > .9 ? 'X' : n.v < .5 ? 'o' : '' }); c.append(u); cells[lane + step] = u; } row.append(c); }
        const nm = inst ? inst.label : BV.PIECES[lane].label;
        bar.append(el('div', { class: 'lane' + (P.muted.has(lane) ? ' mute' : ''), 'data-lane': lane }, el('button', { title: 'Silenciar/ativar no guia', 'aria-pressed': !P.muted.has(lane), onclick: () => { P.muted.has(lane) ? P.muted.delete(lane) : P.muted.add(lane); $$(`[data-lane="${lane}"]`, body).forEach(x => { x.classList.toggle('mute', P.muted.has(lane)); x.firstChild.setAttribute('aria-pressed', !P.muted.has(lane)); }); } }, el('b', { text: nm }), inst && inst.keys[0] ? el('kbd', { text: inst.keys.slice(0, 3).map(BV.keyName).join(' ') }) : null), row));
      }
      const h = el('div', { class: 'head' }); heads.push(h); bar.append(h); grid.append(bar);
    }
    const modes = [['ouvir', 'Ouvir'], ['junto', 'Acompanhar'], ['passo', 'Passo a passo']], about = { ouvir: 'O guia toca sozinho. Observe as peças e a grade.', junto: 'Toque junto: cada anel se fecha no instante da nota.', passo: 'O ritmo espera você: toque as peças acesas para avançar.' };
    return [
      el('div', { class: 'styles', role: 'radiogroup', 'aria-label': 'Estilo' }, ...styles.map(s => el('button', { class: 'chip', role: 'radio', 'aria-checked': s === style, text: s, onclick: () => { style = s; const f = BV.RHYTHMS.find(x => x.style === s); P.select(f.id); } }))),
      el('div', { class: 'list', role: 'radiogroup', 'aria-label': 'Ritmo' }, ...BV.RHYTHMS.filter(x => x.style === style).map(x => el('button', { role: 'radio', 'aria-checked': x === r, onclick: () => P.select(x.id) }, x.name, el('span', { text: `${x.meter}, ${x.bpm} BPM` })))),
      el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Modo' }, ...modes.map(([id, t]) => el('button', { role: 'radio', 'aria-checked': P.mode === id, text: t, onclick: () => { const on = P.on; P.stop(); P.mode = id; BV.panels.refresh(); if (on) P.start(); } }))),
      el('p', { class: 'note', style: 'margin-top:8px', text: about[P.mode] }), grid, el('p', { class: 'note', text: r.tip }),
      el('div', { class: 'row' }, btn(P.on ? 'Parar' : 'Iniciar', () => P.toggle(), P.on ? '' : 'on', P.on ? 'stop' : 'play'), el('span', { class: 'note', text: 'Andamento: ajuste o BPM na barra inferior.' })),
      P.mode === 'junto' ? el('div', { id: 'score' }) : null,
      el('div', { class: 'set', style: 'margin-top:12px' }, el('label', { for: 'gv', text: 'Volume do guia' }), BV.range({ id: 'gv', min: 0, max: 1, step: .05, value: P.guideVol }, v => { P.guideVol = v; })),
      el('div', { class: 'set' }, el('label', { for: 'gc', text: 'Clique junto com o ritmo' }), el('input', { type: 'checkbox', class: 'sw', id: 'gc', checked: P.click, onchange: e => { P.click = e.target.checked; } })),
      el('p', { class: 'note', style: 'margin-top:10px', text: 'Clique no nome de uma peça na grade para tirá-la do guia e tocá-la você mesmo.' })
    ];
  };
  function head() {
    const P = BV.practice, c = P.on ? P.current() : null, hud = $('#hud');
    if (c && c.count) { heads.forEach(h => { h.style.visibility = 'hidden'; }); if (hud.dataset.c !== String(c.t)) { hud.dataset.c = c.t; hud.className = ''; hud.textContent = c.count; } return; }
    if (hud.dataset.c) { delete hud.dataset.c; hud.textContent = ''; }
    const per = P.parsed().steps / P.rhythm.bars;
    heads.forEach((h, i) => { const on = c && Math.floor(c.step / per) === i; h.style.visibility = on ? 'visible' : 'hidden'; if (on) { const f = (c.step % per + c.frac * (P.mode === 'passo' ? 0 : 1) + (P.mode === 'passo' ? .5 : 0)) / per; h.style.left = `calc(98px + (100% - 98px) * ${f.toFixed(4)})`; } });
    if (c && P.mode !== 'passo' && c.step !== head.last) { if (c.step === 0) clearMarks(); head.last = c.step; }
  }
  const J = ['perfect', 'good', 'early', 'late', 'miss'], clearMarks = () => Object.values(cells).forEach(u => u.classList.remove(...J));
  let hudT;
  BV.on('judge', j => {
    if (j.reset) return clearMarks();
    const u = cells[j.lane + j.step]; if (u && BV.panels.tab === 'praticar') { u.classList.remove(...J); u.classList.add(j.r); }
    if (BV.practice.mode !== 'junto' || j.r === 'miss') return; const h = $('#hud');
    h.className = j.r; h.replaceChildren({ perfect: 'Perfeito', good: 'Bom', early: 'Adiantado', late: 'Atrasado' }[j.r], el('small', { text: (j.ms > 0 ? '+' : '') + j.ms + ' ms' })); clearTimeout(hudT); hudT = setTimeout(() => { if (!h.dataset.c) h.replaceChildren(); }, 700);
  });
  const drawScore = only('praticar', () => {
    const box = $('#score'), s = BV.practice.score(); if (!box) return; if (!s) return box.replaceChildren();
    const pc = n => `flex:${n} 0 0;`, msg = s.avg == null ? 'Toque junto para ver sua precisão.' : Math.abs(s.avg) < 12 ? `Desvio médio de ${s.avg} ms: bem no tempo.` : s.avg < 0 ? `Você está adiantando ${-s.avg} ms em média.` : `Você está atrasando ${s.avg} ms em média.`;
    box.replaceChildren(el('div', { class: 'score' }, el('strong', { text: s.pct == null ? '–' : s.pct + '%' }), el('div', {}, el('p', { style: 'color:var(--ink)', text: msg }), el('p', { text: `${s.perfect} perfeitas, ${s.good} boas, ${s.off} fora, ${s.miss} perdidas, ${s.extra} a mais` })),
      el('div', { class: 'bars' }, el('i', { style: pc(s.perfect) + 'background:var(--on)' }), el('i', { style: pc(s.good) + 'background:var(--good)' }), el('i', { style: pc(s.off) + 'background:var(--off)' }), el('i', { style: pc(s.miss) + 'background:var(--rec)' }))));
  });
  BV.on('stats', drawScore);
  BV.on('practice', () => { only('praticar', () => { BV.panels.refresh(); drawScore(); })(); const h = $('#hud'); h.replaceChildren(); h.className = ''; delete h.dataset.c; });
  BV.on('rhythm', () => { style = BV.practice.rhythm.style; only('praticar', () => BV.panels.refresh())(); });

  /* ================= MIXER ================= */
  const dbTxt = v => (v <= .001 ? '−∞' : (40 * Math.log10(v)).toFixed(0).replace('-', '−') + ' dB');
  V.mixer = () => [
    el('div', { class: 'row', style: 'margin-bottom:8px' }, el('span', { class: 'note', style: 'flex:1', text: 'Volume, panorama e afinação de cada peça.' }), btn('Zerar mixer', () => { st().pieces.forEach(p => Object.assign(p, { vol: 1, pan: 0, tune: 0, mute: false, solo: false })); BV.set({ groups: { ...BV.DEFAULTS.groups }, drumVol: 1 }); BV.changed('mix'); BV.panels.refresh(); }, 'sm')),
    el('div', { class: 'gknobs' }, ...BV.ui.knobs()),
    ...BV.sorted(st().pieces).map(p => {
      const out = el('output', { text: dbTxt(p.vol) }), tg = (k, t, l) => el('button', { class: 'ms ' + t.toLowerCase(), 'aria-pressed': !!p[k], 'aria-label': `${l} ${p.label}`, title: l, text: t, onclick: e => { p[k] = !p[k]; e.currentTarget.setAttribute('aria-pressed', p[k]); BV.changed('mix'); } });
      return el('div', { class: 'strip', 'data-id': p.id }, el('b', {}, p.label), BV.range({ id: 'v-' + p.id, 'aria-label': 'Volume ' + p.label, min: 0, max: 1.4, step: .01, value: p.vol }, v => { p.vol = v; out.textContent = dbTxt(v); BV.changed('mix'); }), out, tg('mute', 'M', 'Silenciar'), tg('solo', 'S', 'Solo'),
        el('div', { class: 'more' }, el('label', { for: 'p-' + p.id, text: 'Pan' }), BV.range({ id: 'p-' + p.id, class: 'mid', min: -1, max: 1, step: .05, value: p.pan }, v => { p.pan = Math.abs(v) < .06 ? 0 : v; BV.changed('mix'); }), el('label', { for: 't-' + p.id, text: 'Afinar' }), BV.range({ id: 't-' + p.id, class: 'mid', min: -6, max: 6, step: .5, value: p.tune }, v => { p.tune = v; BV.changed('mix'); })));
    })];
  BV.on('hit', h => { if (BV.panels.tab !== 'mixer') return; const s = $(`.strip[data-id="${CSS.escape(h.id)}"]`, body); if (s) { s.classList.add('hit'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('hit'), 110); } });

  /* ================= PEÇAS E TECLAS ================= */
  let adding = false, cap = null;
  function stopCapture() { if (cap) { cap.remove(); cap = null; BV.capture = null; } }
  // qualquer clique fora desiste da captura; o aviso só sai depois do clique, para a lista não se mover debaixo do dedo
  addEventListener('pointerdown', () => { if (!cap) return; const c = cap, rm = () => setTimeout(() => c.remove(), 60); cap = null; BV.capture = null; c.style.visibility = 'hidden'; for (const e of ['pointerup', 'pointercancel']) addEventListener(e, rm, { once: true, capture: true }); }, true);
  /** Espera uma tecla e chama fn(code). */
  function capture(holder, fn) { stopCapture(); const t = cap = el('span', { class: 'key cap', text: 'Pressione uma tecla' }); holder.append(t); BV.capture = code => { stopCapture(); if (/^(Control|Alt|Meta|OS)/.test(code)) return BV.toast('Ctrl, Alt e a tecla do sistema ficam com o navegador. Escolha outra.'); if (code && code !== 'Escape') fn(code); }; }
  const keyChip = (code, rm) => el('span', { class: 'key' }, BV.keyName(code), el('button', { 'aria-label': 'Remover tecla ' + BV.keyName(code), onclick: rm, text: '×' }));
  function bind(p, code) {
    const other = st().pieces.find(q => q !== p && q.keys.includes(code)); if (other) { other.keys = other.keys.filter(k => k !== code); BV.toast(`${BV.keyName(code)} saiu de “${other.label}” e agora toca “${p.label}”.`); }
    for (const k in BV.MODS) if (st()[k].includes(code)) { BV.set({ [k]: st()[k].filter(x => x !== code) }); BV.toast(`${BV.keyName(code)} deixou de ${BV.MODS[k]} e agora toca “${p.label}”.`); }
    if (!p.keys.includes(code)) p.keys.push(code); BV.changed('pieces'); BV.stage.build(); BV.panels.refresh();
  }
  V.pecas = () => {
    if (adding) return [el('div', { class: 'row', style: 'margin-bottom:12px' }, el('h3', { style: 'flex:1;margin:0', text: 'Adicionar peça' }), btn('Voltar', () => { adding = false; BV.panels.refresh(true); }, 'sm')), el('p', { class: 'note', text: 'Toque no nome para ouvir e no + para colocar no palco.' }),
      ...BV.CATALOG.flatMap(g => [el('h3', { text: g.name }), el('div', { class: 'cat' }, ...g.items.map(src => { const [k, id] = src.split(':'), nm = BV.PIECES[id].label + (BV.KITS[k] ? ` (${BV.KITS[k].short})` : ''); const real = k === 'kit' && (BV.engine.info(st().kit, id) || {}).from, copy = real && real !== st().kit + ':' + id ? ` (usa ${BV.PIECES[real.split(':')[1]].label})` : ''; return el('div', {}, el('button', { text: nm + copy, onclick: () => BV.preview(src) }), el('button', { 'aria-label': 'Adicionar ' + nm, text: '+', onclick: () => BV.addPiece(src, nm) })); }))])];
    const ed = BV.stage.edit;
    return [el('div', { class: 'row', style: 'margin-bottom:10px' }, btn('Adicionar peça', () => { adding = true; BV.panels.refresh(true); }, 'on'), btn(ed ? 'Concluir' : 'Mover peças', () => BV.setEdit(!ed)), sureBtn('Restaurar padrão', 'Confirmar?', () => { BV.practice.stop(); st().pieces = BV.defaultPieces(); BV.changed('pieces'); BV.stage.build(); BV.panels.refresh(true); })),
      el('p', { class: 'note', text: ed ? 'Arraste as peças no palco. Clique em uma para ajustar o tamanho.' : 'Uma peça pode ter várias teclas. Sem tecla, ela responde só ao clique.' }),
      ...BV.sorted(st().pieces).map(p => { const holder = el('div', { class: 'keys' });
        holder.append(...p.keys.map(k => keyChip(k, () => { p.keys = p.keys.filter(x => x !== k); BV.changed('pieces'); BV.stage.build(); BV.panels.refresh(); })), btn('+ tecla', () => capture(holder, c => bind(p, c)), 'sm'));
        const dk = BV.stage.port ? 'psize' : 'size';
        return el('div', { class: 'pc' + (ed && BV.stage.selected === p.id ? ' sel' : ''), 'data-id': p.id }, el('input', { type: 'text', id: 'n-' + p.id, 'aria-label': 'Nome da peça', maxlength: 24, value: p.label, onchange: e => { p.label = e.target.value.trim() || BV.PIECES[p.src.split(':')[1]].label; e.target.value = p.label; BV.changed('pieces'); BV.stage.build(); } }),
          el('div', { class: 'row', style: 'margin:0;flex-wrap:nowrap' }, el('button', { class: 'ico', 'aria-label': 'Ouvir ' + p.label, onclick: () => BV.hit(p, BV.baseVelocity()) }, BV.icon('play')), el('button', { class: 'ico', 'aria-label': 'Remover ' + p.label, onclick: e => { const b = e.currentTarget; if (b.classList.contains('sure')) return BV.removePiece(p.id); b.classList.add('sure'); BV.toast(`Clique de novo na lixeira para tirar “${p.label}” do palco.`); setTimeout(() => b.classList.remove('sure'), 3500); } }, BV.icon('trash'))), holder,
          p.on ? el('span', { class: 'note', text: 'na peça ' + ((st().pieces.find(q => q.id === p.on) || {}).label || '–') }) : el('span', {}),
          ed && !p.on && BV.stage.selected === p.id ? el('div', { class: 'size' }, el('label', { for: 'sz', text: 'Tamanho' }), BV.range({ id: 'sz', min: .5, max: 1.6, step: .02, value: p[dk] || 1 }, v => { p[dk] = v; BV.changed('pieces'); BV.stage.build(); })) : null); })];
  };
  BV.on('select', id => only('pecas', () => { BV.panels.refresh(); const c = id && $(`.pc[data-id="${CSS.escape(id)}"]`, body); if (c) c.scrollIntoView({ block: 'nearest' }); })());

  /* ================= GRAVADOR ================= */
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; BV.mmss = mmss;
  V.gravar = () => {
    const R = BV.recorder, rec = R.state === 'rec' || R.state === 'recpause', play = R.state === 'play', cur = R.cur;
    const roll = el('canvas', { id: 'roll', role: 'img', 'aria-label': 'Linha do tempo da gravação. Clique para ir a um ponto.' });
    const go = e => { if (rec || !R.cur) return; const b = roll.getBoundingClientRect(); R.seek((e.clientX - b.left) / b.width * R.cur.dur); }; roll.addEventListener('pointerdown', go);
    setTimeout(() => drawRoll(true));
    return [el('div', { class: 'big' }, el('span', { id: 'rt', text: '0:00' }), el('small', { text: rec ? (R.state === 'rec' ? '  gravando' : '  gravação pausada') : cur ? '  / ' + mmss(cur.dur) : '' })), roll,
      el('div', { class: 'row' }, ...(rec
        ? [btn(R.state === 'rec' ? 'Pausar' : 'Continuar', R.pauseRec, '', R.state === 'rec' ? 'pause' : 'rec'), btn('Concluir', R.stopRec, 'on', 'stop'), sureBtn('Descartar', 'Confirmar?', R.discard)]
        : [btn('Gravar', R.record, 'on', 'rec'), cur ? btn(play ? 'Pausar' : R.pos ? 'Continuar' : 'Reproduzir', play ? R.pausePlay : R.play, '', play ? 'pause' : 'play') : null, cur && (play || R.pos) ? btn('Parar', R.stopPlay, '', 'stop') : null])),
      el('div', { class: 'set', style: 'margin-top:12px' }, el('label', { for: 'wg', text: 'Gravar também o guia do ritmo' }), el('input', { type: 'checkbox', class: 'sw', id: 'wg', checked: R.withGuide, onchange: e => { R.withGuide = e.target.checked; } })),
      R.takes.some(t => t.music) || BV.music.cur ? el('div', { class: 'set' }, el('label', { for: 'wm', text: 'Reproduzir e exportar com a música' }), el('input', { type: 'checkbox', class: 'sw', id: 'wm', checked: st().takeMusic, onchange: e => { BV.recorder.stopPlay(); BV.set({ takeMusic: e.target.checked }); } }), el('p', { class: 'note', text: 'Desligado, sai só a sua bateria.' })) : null,
      el('h3', { text: 'Gravações' }), R.takes.length ? null : el('p', { class: 'note', text: 'Nenhuma ainda. Toque em Gravar e comece: o metrônomo não entra na gravação.' }),
      ...R.takes.map(t => el('div', { class: 'take' + (t === cur ? ' sel' : '') }, el('input', { type: 'text', id: 'k-' + t.id, 'aria-label': 'Nome da gravação', maxlength: 60, value: t.name, onchange: e => { t.name = e.target.value.trim() || t.name; e.target.value = t.name; R.save(); } }), el('span', { class: 'note', text: `${mmss(t.dur)}, ${t.ev.filter(e => e.piece !== 'choke').length} toques${t.music ? ', com ' + t.music.name : ''}` }),
        el('div', { class: 'row' }, t === cur ? null : btn('Abrir', () => R.pick(t.id), 'sm'), exportBtn(t), sureBtn('Apagar', 'Confirmar?', () => R.remove(t.id), 'sm')))),
      el('p', { class: 'note', style: 'margin-top:12px', text: 'O WAV (48 kHz, 16 bits, estéreo) é gerado com as mesmas amostras e o mixer atual, sem perda.' })];
  };
  function exportBtn(t) { const b = btn('Exportar WAV', async () => { b.disabled = true; b.lastChild.textContent = 'Gerando…'; try { await BV.recorder.export(t, f => { b.lastChild.textContent = `Gerando ${Math.round(f * 100)}%`; }); } catch (e) { BV.toast(e.message || 'Não foi possível exportar.'); } b.disabled = false; b.lastChild.textContent = 'Exportar WAV'; }, 'sm', 'save'); return b; }
  function drawRoll(force) {
    const c = $('#roll'), R = BV.recorder; if (!c) return; const rec = R.state === 'rec' || R.state === 'recpause', ev = (rec ? R.live() : R.cur ? R.cur.ev : []).filter(e => e.piece !== 'choke'), w = c.clientWidth, h = c.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * d)) { c.width = w * d; c.height = h * d; } else if (force) c.width = c.width;
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const T = R.time(), dur = rec ? Math.max(8, T * 1.05) : R.cur ? R.cur.dur : 8, ids = [...new Set(ev.map(e => e.id))].sort((a, b) => BV.LANE_ORDER.indexOf(a) - BV.LANE_ORDER.indexOf(b)), lh = Math.min(18, (h - 12) / Math.max(ids.length, 1));
    ids.forEach((id, i) => { const y = 6 + i * lh; g.fillStyle = i % 2 ? '#141216' : '#1a171c'; g.fillRect(0, y, w, lh - 1); });
    for (const e of ev) { const y = 6 + ids.indexOf(e.id) * lh; g.globalAlpha = .35 + e.v * .65; g.fillStyle = /crash|ride|splash|china|hh|bell/.test(e.piece) ? '#c9e265' : '#63d8b8'; g.fillRect(e.t / dur * w, y + 2, Math.max(2.5, 2 + e.v * 3), lh - 5); }
    g.globalAlpha = .9; g.fillStyle = '#d7d0c9'; g.font = '600 11px "Barlow Semi Condensed"'; if (lh > 9) ids.forEach((id, i) => { const p = st().pieces.find(q => q.id === id); g.fillText(p ? p.label : id, 5, 6 + i * lh + lh / 2 + 3.5); });
    g.globalAlpha = 1; g.fillStyle = rec ? '#ff4d47' : '#fff'; g.fillRect(BV.clamp(T / dur * w, 0, w - 2), 0, 2, h); const rt = $('#rt'); if (rt) rt.textContent = mmss(T);
  }
  let lastRoll = 0; function rollFrame() { const s = BV.recorder.state, t = performance.now(); if ((s === 'rec' || s === 'play') && t - lastRoll > 33) { lastRoll = t; drawRoll(); } }
  BV.on('recorder', only('gravar', () => BV.panels.refresh()));

  /* ================= AJUSTES ================= */
  const sw = (id, label, key, note) => el('div', { class: 'set' }, el('label', { for: id, text: label }), el('input', { type: 'checkbox', class: 'sw', id, checked: !!st()[key], onchange: e => BV.set({ [key]: e.target.checked }) }), note ? el('p', { class: 'note', text: note }) : null);
  V.ajustes = () => {
    const secs = v => String(v).replace('.', ',') + ' s', swo = el('output', { class: 'note', text: secs(st().swellSec) });
    const off = el('output', { class: 'note', text: st().offset + ' ms' }), mod = (key, label) => { const h = el('div', { class: 'keys' }); h.append(...st()[key].map(k => keyChip(k, () => { BV.set({ [key]: st()[key].filter(x => x !== k) }); BV.panels.refresh(); })), btn('+ tecla', () => capture(h, c => { const o = st().pieces.find(p => p.keys.includes(c)); if (o) return BV.toast(`${BV.keyName(c)} já toca “${o.label}”.`); if (Object.keys(BV.MODS).some(k => k !== key && st()[k].includes(c))) return BV.toast(`${BV.keyName(c)} já tem outra função aqui em Ajustes.`); if (!st()[key].includes(c)) BV.set({ [key]: [...st()[key], c] }); BV.panels.refresh(); }), 'sm')); return el('div', { class: 'set' }, el('span', { text: label }), h); };
    const ms = BV.engine.latency(), m = BV.midi.inputs;
    return [el('h3', { text: 'Som' }),
      el('div', { class: 'set' }, el('label', { for: 'room', text: 'Ambiência da sala' }), BV.range({ id: 'room', min: 0, max: .6, step: .01, value: BV.roomValue() }, v => BV.set({ room: v }))),
      el('div', { class: 'set' }, el('span', { text: 'Latência de saída informada' }), el('b', { text: ms ? ms + ' ms' : 'não informada' }), el('p', { class: 'note', text: ms > 60 ? 'Está alta. Fones ou caixas Bluetooth costumam ser a causa: prefira fio.' : 'Valor declarado pelo navegador, sem contar o teclado ou o mouse.' })),
      el('h3', { text: 'Metrônomo' }), el('div', { class: 'set' }, el('label', { for: 'mvol2', text: 'Volume do clique' }), BV.range({ id: 'mvol2', min: 0, max: 1, step: .01, value: st().metVol }, v => BV.set({ metVol: v }))),
      el('div', { class: 'set' }, el('label', { for: 'sub2', text: 'Subdivisão' }), el('select', { id: 'sub2', disabled: st().meter === '6/8', onchange: e => BV.set({ sub: +e.target.value }) }, ...[['1', 'Tempos'], ['2', 'Colcheias'], ['3', 'Tercinas'], ['4', 'Semicolcheias']].map(([v, t]) => el('option', { value: v, selected: +v === st().sub, text: t })))),
      el('h3', { text: 'Força do toque' }), mod('accentKeys', 'Segurar para tocar forte'), mod('ghostKeys', 'Segurar para tocar leve'),
      el('h3', { text: 'Técnica' }), mod('chokeKeys', 'Abafar os pratos'), mod('swellKeys', 'Segurar para crescendo no crash'), mod('swellRideKeys', 'Segurar para crescendo na condução'),
      el('div', { class: 'set' }, el('label', { for: 'swsec', text: 'Tempo do crescendo até o máximo' }), el('div', { class: 'row', style: 'margin:0' }, BV.range({ id: 'swsec', min: 1.5, max: 10, step: .5, value: st().swellSec }, v => { BV.set({ swellSec: v }); swo.textContent = secs(v); }), swo), el('p', { class: 'note', text: 'Segure a tecla: o rulo começa bem leve e cresce. Solte para deixar o prato soar, ou use o abafar para cortar.' })),
      sw('byp', 'Força conforme o ponto do clique', 'byPosition', 'Tambores: mais forte no centro. Pratos: mais forte na borda. O botão direito sempre toca leve.'),
      sw('zon', 'Aro da caixa e cúpula da condução', 'zones', 'Clicar na borda da caixa toca o aro; no centro da condução, a cúpula.'),
      el('h3', { text: 'Exibição' }), sw('shk', 'Mostrar teclas no palco', 'showKeys'),
      el('h3', { text: 'Prática' }), el('div', { class: 'set' }, el('label', { for: 'ofs', text: 'Compensação de atraso' }), el('div', { class: 'row', style: 'margin:0' }, BV.range({ id: 'ofs', class: 'mid', min: -150, max: 150, step: 5, value: st().offset }, v => { BV.set({ offset: v }); off.textContent = v + ' ms'; }), off), el('p', { class: 'note', text: 'Se a avaliação acusa sempre o mesmo atraso, coloque aqui esse valor.' })),
      el('h3', { text: 'Bateria eletrônica (MIDI)' }), el('p', { class: 'note', text: m.length ? 'Conectado: ' + m.map(i => i.name).join(', ') : 'Conecte uma bateria ou controlador USB para tocar com a força real de cada batida.' }), el('div', { class: 'row' }, btn(m.length ? 'Atualizar' : 'Conectar MIDI', async () => { try { await BV.midi.connect(); if (!BV.midi.inputs.length) BV.toast('Nenhum dispositivo MIDI encontrado.'); } catch (e) { BV.toast(/Web MIDI/.test(e.message) ? e.message : 'O navegador não liberou o acesso MIDI.'); } }, '', '')),
      el('h3', { text: 'Amostras' }), ...BV.KIT_IDS.map(k => el('p', { class: 'note', style: 'margin-bottom:6px' }, el('b', { style: 'color:var(--ink)', text: BV.KITS[k].name + ': ' }), BV.KITS[k].desc + '. ' + (BV.CREDITS[k] || ''))), el('p', { class: 'note', text: BV.CREDITS.extras }),
      el('p', { class: 'note', style: 'margin-top:6px' }, 'As amostras foram mixadas, equalizadas, recortadas e convertidas para MP3. Licenças: ', ...[['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'], ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'], ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/']].flatMap(([t, u], i) => [i ? ', ' : '', el('a', { href: u, target: '_blank', rel: 'noopener', text: t })]), '.'),
      el('div', { class: 'row' }, btn('Licenças e créditos', BV.credits)),
      el('div', { class: 'row', style: 'margin-top:18px' }, sureBtn('Restaurar todos os ajustes', 'Confirmar? As gravações ficam', () => { BV.store.del('state'); BV.resetting = true; location.reload(); }))];
  };
  BV.on('midi', only('ajustes', () => BV.panels.refresh()));
  BV.panels.closeAdd = () => { adding = false; };
})(window.BV);
