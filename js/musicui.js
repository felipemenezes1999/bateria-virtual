/* Aba Músicas e tocador compacto sobre o palco. */
(function (BV) {
  'use strict';
  const { el, $ } = BV, M = BV.music, U = BV.musicUI = {}, st = () => BV.state; let find = '';
  const label = () => (M.playing ? 'Pausar' : 'Tocar');
  const pct = v => Math.round(v * 100) + '%';

  U.view = () => {
    const c = M.cur, p = c && M.prefs(), inp = el('input', { type: 'file', multiple: true, accept: '.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,audio/*', hidden: true, id: 'mfile', onchange: e => { M.add(e.target.files); e.target.value = ''; } });
    const addBtn = (cls = '') => BV.btn('Adicionar músicas', () => inp.click(), cls), out = [inp];
    if (c) {
      const wave = el('canvas', { id: 'wave', role: 'slider', tabindex: '0', 'aria-label': 'Posição na música', 'aria-valuemin': 0, 'aria-valuemax': Math.round(M.dur), 'aria-valuenow': Math.round(M.pos) }), sp = el('output', { text: pct(p.speed) }), jump = e => { const r = wave.getBoundingClientRect(); M.seek((e.clientX - r.left) / r.width * M.dur); };
      wave.addEventListener('pointerdown', jump); wave.addEventListener('keydown', e => { const d = { ArrowRight: 5, ArrowLeft: -5 }[e.code]; if (d) { e.preventDefault(); M.seek(M.time() + d); } });
      out.push(el('div', { class: 'now' }, el('b', { text: c.name }), el('span', { class: 'note', id: 'mtime' })), wave,
        el('div', { class: 'row' }, el('button', { class: 'ico', 'aria-label': 'Música anterior', onclick: () => M.step(-1) }, BV.icon('prev')), BV.btn(M.busy || label(), M.toggle, 'on', M.busy ? null : M.playing ? 'pause' : 'play'), el('button', { class: 'ico', 'aria-label': 'Próxima música', onclick: () => M.step(1) }, BV.icon('next')), BV.btn('Do início', () => M.seek(p.loop && p.a != null ? p.a : 0), 'sm'), ['rec', 'recpause'].includes(BV.recorder.state) ? null : BV.btn('Gravar junto', U.record, 'sm', 'rec')),
        el('div', { class: 'set' }, el('label', { for: 'mspeed', text: 'Velocidade, sem mudar o tom' }), el('div', { class: 'row', style: 'margin:0;flex-wrap:nowrap' }, (() => { const r = BV.range({ id: 'mspeed', min: .5, max: 1.2, step: .05, value: p.speed }, v => { sp.textContent = pct(v); }); r.addEventListener('change', () => { r.blur(); M.setSpeed(+r.value); }); return r; })(), sp)),
        el('div', { class: 'set' }, el('label', { for: 'mloop', text: 'Repetir trecho' }), el('input', { type: 'checkbox', class: 'sw', id: 'mloop', checked: p.loop, onchange: e => M.setLoop({ loop: e.target.checked }) }),
          el('div', { class: 'row', style: 'grid-column:1/-1;margin:0' }, BV.btn('Início aqui', () => M.setLoop({ a: +M.time().toFixed(2), loop: true }), 'sm'), BV.btn('Fim aqui', () => M.setLoop({ b: +M.time().toFixed(2), loop: true }), 'sm'), p.a != null || p.b != null ? BV.btn('Limpar', () => M.setLoop({ a: null, b: null, loop: false }), 'sm') : null, el('span', { class: 'note', text: p.a != null || p.b != null ? `${BV.mmss(p.a ?? 0)} a ${BV.mmss(p.b ?? M.dur)}` : 'Marque enquanto a música toca.' }))));
    }
    out.push(el('div', { class: 'set' }, el('label', { for: 'musvol', text: 'Volume da música' }), BV.range({ id: 'musvol', min: 0, max: 1, step: .01, value: st().musicVol }, v => { BV.set({ musicVol: v }); })),
      el('div', { class: 'set' }, el('label', { for: 'drumvol', text: 'Volume da bateria' }), BV.range({ id: 'drumvol', min: 0, max: 2, step: .02, value: st().drumVol }, v => { BV.set({ drumVol: v }); }), el('p', { class: 'note', text: 'O meio é o normal. Acima dele, a bateria fica mais alta que a música.' })),
      el('div', { class: 'set' }, el('label', { for: 'mcount', text: 'Contagem antes de começar' }), el('input', { type: 'checkbox', class: 'sw', id: 'mcount', checked: st().musicCount, onchange: e => BV.set({ musicCount: e.target.checked }) }), el('p', { class: 'note', text: 'Um compasso, no BPM da barra inferior. Use o Tap para acertar com a música.' })), el('h3', { text: 'Suas músicas' }));
    if (M.dir) out.push(el('div', { class: 'folder' }, el('b', { text: 'Pasta: ' + M.dir.name }), M.dirState === 'locked' ? BV.btn('Liberar acesso', M.unlock, 'on sm') : BV.btn('Atualizar', async () => { await M.scan(); BV.toast(M.dirState === 'ok' ? 'Lista atualizada.' : 'A pasta não foi encontrada.'); }, 'sm'), BV.btn('Trocar', M.pickFolder, 'sm'), BV.btn('Desconectar', M.forget, 'sm'),
      M.dirState === 'locked' ? el('p', { class: 'note', text: 'O navegador pede sua permissão de novo ao reabrir. Se aparecer, escolha permitir sempre.' }) : M.dirState === 'gone' ? el('p', { class: 'note', text: 'A pasta foi movida ou apagada. Escolha de novo em Trocar.' }) : null));
    out.push(el('div', { class: 'row', style: 'margin-bottom:10px' }, !M.dir && M.canFolder ? BV.btn('Conectar pasta', M.pickFolder, 'on') : null, addBtn(M.canFolder ? '' : 'on')));
    if (!M.list.length) out.push(el('p', { class: 'note', text: M.dir && M.dirState === 'ok' ? 'Nenhuma música nesta pasta ainda. Coloque os MP3 nela e volte para cá.' : M.dir ? '' : M.canFolder ? 'Conecte a pasta onde ficam seus MP3: o que você colocar nela aparece aqui. “Adicionar músicas” guarda cópias no navegador. Nada é enviado para a internet.' : 'As músicas ficam guardadas neste navegador e nada é enviado para a internet. ' + (M.framed ? 'Para conectar uma pasta inteira, abra o arquivo do simulador no computador.' : 'Conectar uma pasta inteira só funciona no Chrome ou Edge do computador.') }));
    else {
      const list = el('div', { class: 'list songs' }), fill = () => { const q = norm(find), l = M.list.filter(s => norm(s.name + ' ' + s.sub).includes(q)); list.replaceChildren(...l.slice(0, 300).map(s => el('div', { class: M.cur && M.cur.id === s.id ? 'on' : '' }, el('button', { onclick: () => M.select(s, true), title: s.name }, el('b', { text: s.name }), el('span', { text: s.src === 'db' ? 'no navegador' : s.sub })), s.src === 'db' ? el('button', { class: 'ico', 'aria-label': 'Remover ' + s.name, onclick: e => { const b = e.currentTarget; if (b.classList.contains('sure')) return M.remove(s); b.classList.add('sure'); BV.toast(`Clique de novo na lixeira para remover “${s.name}”.`); setTimeout(() => b.classList.remove('sure'), 3500); } }, BV.icon('trash')) : null)), ...(l.length ? [] : [el('p', { class: 'note', text: 'Nenhuma música com esse nome.' })]), ...(l.length > 300 ? [el('p', { class: 'note', text: `Mostrando 300 de ${l.length}. Use a busca.` })] : [])); };
      if (M.list.length > 6 || find) out.push(el('input', { type: 'text', id: 'msearch', placeholder: 'Buscar', 'aria-label': 'Buscar música', value: find, oninput: e => { find = e.target.value; fill(); } })); fill(); out.push(list);
    }
    setTimeout(() => draw(true)); return out;
  };
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  U.record = async () => { if (!M.cur || M.busy) return; M.pause(); const p = M.prefs(); M.seek(p.loop && p.a != null ? p.a : 0); await BV.recorder.record(); await M.play(); };

  let last = 0;
  function draw(force) {
    const c = $('#wave'); if (!c || !M.dur) return; const w = c.clientWidth, h = c.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (!w) return; if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    const g = c.getContext('2d'), p = M.prefs(), t = M.time(), n = Math.floor(w / 3); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const a = (p.a ?? 0) / M.dur * w, b = (p.b ?? M.dur) / M.dur * w, mark = p.a != null || p.b != null;
    if (mark) { g.fillStyle = p.loop ? '#63d8b826' : '#ffffff12'; g.fillRect(a, 0, b - a, h); }
    for (let i = 0; i < n; i++) { const v = M.peaks[Math.floor(i / n * M.peaks.length)], x = i * 3, y = Math.max(2, v * (h - 8)); g.fillStyle = x / w < t / M.dur ? '#63d8b8' : '#77717b'; g.fillRect(x, (h - y) / 2, 2, y); }
    if (mark) { g.fillStyle = '#c9e265'; g.fillRect(a, 0, 2, h); g.fillRect(b - 2, 0, 2, h); } g.fillStyle = '#fff'; g.fillRect(BV.clamp(t / M.dur * w, 0, w - 2), 0, 2, h);
    c.setAttribute('aria-valuenow', Math.round(t)); c.setAttribute('aria-valuetext', BV.mmss(t)); const o = $('#mtime'); if (o) o.textContent = `${BV.mmss(t)} / ${BV.mmss(M.dur)}`;
  }
  let shownT = '';
  U.frame = () => { if (!M.cur) return; const n = performance.now(); if (n - last < 40) return; last = n; if (M.playing && BV.panels.tab === 'musicas' && st().dockOpen) draw(); const t = M.dur ? `${BV.mmss(M.time())} / ${BV.mmss(M.dur)}` : ''; if (t !== shownT) $('#minitime').textContent = shownT = t; $('#mini').style.setProperty('--p', M.dur ? M.time() / M.dur * 100 + '%' : '0%'); };
  U.init = () => {
    const box = $('#mini'), play = el('button', { class: 'ico', id: 'miniplay', onclick: M.toggle }), name = el('button', { class: 'nm', onclick: () => { BV.panels.show('musicas'); BV.set({ dockOpen: true }); } }), time = el('output', { id: 'minitime' }); box.append(play, name, time, el('button', { class: 'ico', 'aria-label': 'Fechar música', onclick: M.unload }, BV.icon('x')));
    const sync = () => { const was = box.hidden; box.hidden = !M.cur; if (M.cur) { play.replaceChildren(BV.icon(M.playing ? 'pause' : 'play')); play.setAttribute('aria-label', label() + ' música'); play.disabled = !!M.busy; name.textContent = M.busy || M.cur.name; } if (was !== box.hidden) BV.stage.build(); };
    BV.on('music', () => { sync(); if (BV.panels.tab === 'musicas') { const a = document.activeElement, id = a && a.id, s = a && a.selectionStart; BV.panels.refresh(); if (id === 'msearch') { const n = $('#msearch'); if (n) { n.focus(); n.setSelectionRange(s, s); } } } }); BV.on('recorder', () => { if (BV.panels.tab === 'musicas') BV.panels.refresh(); });
    addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); }); addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); M.add(e.dataTransfer.files); BV.panels.show('musicas'); BV.set({ dockOpen: true }); } });
    sync(); M.init();
  };
})(window.BV);
