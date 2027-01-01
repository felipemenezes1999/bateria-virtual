/* Integração: estado, teclado, barra de controles, troca de kit e laço de tela. */
(function (BV) {
  'use strict';
  const { $, $$, el } = BV, E = BV.engine;
  BV.CREDITS = {
    classico: 'AVL-Drumkits de Glen MacArthur (CC BY-SA 3.0); chimbal e china da Karoryfer (CC0).', rock: 'Big Rusty Drums, Karoryfer (CC0); splash do AVL-Drumkits (CC BY-SA 3.0).',
    jazz: 'Virtuosity Drums (CC0); splash e china da Swirly Drums, Karoryfer (CC0).', eletronico: 'uzu-drumkit (domínio público).',
    metal: 'MuldjordKit (CC BY 4.0). Ao publicar música feita com ele, credite: “Drum samples provided by DrumGizmo.org”. Chimbal aberto: áudio fornecido pelo responsável pelo projeto. Também: aro e chimbal no pé da Karoryfer (CC0); splash do AVL-Drumkits (CC BY-SA 3.0).', extras: 'Percussão: Virtuosity Drums / VSCO 2 Pro (CC0) e palmas do AVL-Drumkits (CC BY-SA 3.0).'
  };

  /* ---------- estado ---------- */
  function restore() {
    const s = BV.store.get('state', null), base = { ...BV.DEFAULTS, pieces: BV.defaultPieces() }; if (!s || s.v !== base.v || !Array.isArray(s.pieces)) return base;
    const ok = p => p && typeof p.id === 'string' && typeof p.src === 'string' && BV.PIECES[p.src.split(':')[1]] && (BV.KITS[p.src.split(':')[0]] || /^(kit|extras):/.test(p.src)) && Array.isArray(p.keys);
    const out = { ...base, ...s, pieces: s.pieces.filter(ok).map(p => ({ vol: 1, pan: 0, tune: 0, ...p })) };
    if (s.keysV === 3) { for (const p of out.pieces) p.keys = p.keys.filter(k => k !== 'Space'); out.keysV = BV.KEYS_V; }   // só o Espaço mudou de função: as demais teclas ficam como o usuário deixou
    else if (s.keysV !== BV.KEYS_V) {                             // estado salvo com o mapa antigo: adota as teclas novas e mantém o resto (posições, mixer, peças)
      const def = new Map(BV.defaultPieces().map(p => [p.id, p.keys])), busy = new Set([...def.values()].flat()); out.accentKeys = base.accentKeys; out.ghostKeys = base.ghostKeys; for (const k of ['chokeKeys', 'swellKeys', 'swellRideKeys']) out[k] = base[k]; out.keysV = BV.KEYS_V;
      for (const p of out.pieces) p.keys = def.has(p.id) ? [...def.get(p.id)] : p.keys.filter(k => !busy.has(k) && !base.ghostKeys.includes(k));
      const used = new Set([...busy, ...out.accentKeys, ...out.ghostKeys, ...Object.keys(BV.MODS).flatMap(k => out[k]), ...out.pieces.flatMap(p => p.keys)]); for (const p of out.pieces) if (!def.has(p.id) && !p.keys.length) { const k = BV.freeKey(used); if (k) { p.keys = [k]; used.add(k); } }   // peça adicionada que perdeu a tecla ganha outra
    }
    if (s.layoutV !== BV.LAYOUT_V) {                         // palco antigo: as peças originais vão para o lugar que têm em cada kit; as adicionadas ficam onde estavam
      const own = new Set(BV.defaultPieces().map(p => p.id)); for (const p of out.pieces) { if (own.has(p.id)) for (const k of ['x', 'y', 'px', 'py']) delete p[k]; delete p.d; delete p.pd; } out.layoutV = BV.LAYOUT_V; out.dockOpen = base.dockOpen;
    }
    out.groups = { ...base.groups, ...(s.groups || {}) }; for (const k in out.groups) if (!Number.isFinite(out.groups[k])) out.groups[k] = 1;
    if (!BV.KITS[out.kit]) out.kit = base.kit; if (!BV.METERS[out.meter]) out.meter = base.meter; out.bpm = BV.clamp(+out.bpm || 100, 30, 280); if (!BV.INTENSITY[out.intensity]) out.intensity = base.intensity;
    const num = (o, ks, d) => { for (const k of ks) if (!Number.isFinite(o[k])) o[k] = d[k]; }; if (!out.songs || typeof out.songs !== 'object') out.songs = {}; for (const k in BV.MODS) if (!Array.isArray(s[k])) out[k] = base[k].filter(c => !out.pieces.some(p => p.keys.includes(c)) && !Object.keys(BV.MODS).some(m => m !== k && Array.isArray(s[m]) && s[m].includes(c)));   // função nova não toma tecla que o usuário já usa
    num(out, ['swellSec', 'drumVol', 'musicVol', 'metVol', 'master', 'offset', 'sub'], base); if (!Number.isFinite(out.room)) out.room = base.room; for (const p of out.pieces) { num(p, ['vol', 'pan', 'tune'], { vol: 1, pan: 0, tune: 0 }); for (const k of ['x', 'y', 'px', 'py', 'size', 'psize']) if (p[k] != null && !Number.isFinite(p[k])) delete p[k]; if (p.src.startsWith('extras:') || !BV.defaultPieces().some(q => q.id === p.id)) { p.x ??= 800; p.y ??= 450; p.px ??= 450; p.py ??= 600; } }
    return out;
  }
  let saveT; const persist = () => { clearTimeout(saveT); saveT = setTimeout(flush, 250); };
  const flush = () => { clearTimeout(saveT); if (!BV.resetting) BV.store.set('state', BV.state); };
  addEventListener('pagehide', flush);
  BV.set = patch => { Object.assign(BV.state, patch); apply(patch); persist(); };
  BV.changed = what => { E.syncStrips(BV.state.pieces, BV.state.kit); persist(); if (what === 'pieces') BV.emit('pieces'); };
  BV.on('changed', BV.changed);
  BV.roomValue = () => (BV.state.room == null ? BV.KITS[BV.state.kit].room : BV.state.room);
  function apply(p) {
    const s = BV.state;
    if ('master' in p) E.setMaster(s.master); if ('drumVol' in p) { E.setDrums(s.drumVol); BV.ui.sync(); } if ('metVol' in p) { E.setClick(s.metVol); const r = $('#mvol'); r.value = s.metVol; r.style.setProperty('--p', s.metVol * 100 + '%'); } if ('musicVol' in p) BV.music.setVol(); if ('room' in p || 'kit' in p) E.setRoom(BV.roomValue());
    if ('bpm' in p) { const b = $('#bpm'); if (document.activeElement !== b || !p._typing) b.value = s.bpm; delete s._typing; }
    if ('meter' in p || 'sub' in p) { $('#meter').value = s.meter; $('#sub').value = s.sub; $('#sub').disabled = s.meter === '6/8'; if ('meter' in p) leds(); }
    if ('intensity' in p) $$('#force button').forEach(b => b.setAttribute('aria-checked', b.dataset.k === s.intensity));
    if ('showKeys' in p) $('#stage').classList.toggle('nokeys', !s.showKeys);
    if ('dockOpen' in p) { $('#dock').hidden = !s.dockOpen; $('#dockbtn').setAttribute('aria-expanded', s.dockOpen); $('#dockbtn').textContent = s.dockOpen ? 'Ocultar painel' : 'Mostrar painel'; document.body.classList.toggle('docked', s.dockOpen); BV.panels.tabs(); }
    if ('groups' in p || 'room' in p || 'kit' in p) { if ('groups' in p) E.syncStrips(s.pieces, s.kit); BV.ui.sync(); }
  }

  /* ---------- toque ---------- */
  const held = new Set(), last = new Map();
  BV.baseVelocity = () => { const s = BV.state; return s.accentKeys.some(k => held.has(k)) ? BV.INTENSITY.forte : s.ghostKeys.some(k => held.has(k)) ? BV.INTENSITY.leve : BV.INTENSITY[s.intensity]; };
  /** Ponto único por onde passam todos os golpes: usuário, guia e reprodução. Som primeiro; tela e registros depois. */
  BV.hit = (inst, v, o = {}) => {
    const st = BV.state, origin = o.origin || 'user', user = origin === 'user';
    if (user) { v = BV.clamp(v * (.96 + Math.random() * .08), .05, 1); if (E.ctx.state !== 'running') E.resume(); }
    if (o.piece && user) { const a = st.pieces.find(p => p.on === inst.id && p.src.endsWith(':' + o.piece)); if (a) inst = a; }
    const res = BV.resolve(inst.src, st.kit), pack = o.pack || res.pack, piece = o.piece || res.piece;
    /* mantém entre dois toques rápidos o intervalo em que foram apertados, mesmo se a tela travar e eles chegarem juntos */
    let when = o.when; if (user && o.stamp) { const l = last.get(inst.id), gap = l ? (o.stamp - l.stamp) / 1000 : 9, now = E.ctx.currentTime; if (gap > 0 && gap < .2) when = Math.max(now, Math.min(l.at + gap, now + .012), l.at + Math.min(gap, .035)); last.set(inst.id, { stamp: o.stamp, at: Math.max(when || 0, now) }); }
    const played = E.play(piece, v, pack, E.strip(inst.id).inp, { when, pick: o.pick, det: o.det, roll: o.roll, id: inst.id, tag: origin, gain: o.gain, tune: inst.tune });
    const heard = user ? E.heardTime(o.stamp || 0) + (o.when ? Math.max(0, o.when - E.ctx.currentTime) : 0) : 0;
    BV.stage.animate(inst, o.roll ? v * .45 : v, Math.max(0, o.delay || 0), origin === 'guide');
    BV.emit('hit', { id: inst.id, piece, pack, v, origin, played, heard, gain: o.gain, roll: !!o.roll });
    return played;
  };

  /** Abafa (choke) os pratos que o usuário tocou, ou os da gravação em reprodução. */
  BV.choke = ({ origin = 'user', stamp = 0, when = 0, delay = 0 } = {}) => {
    if (!E.ctx) return; if (origin === 'user') BV.swell.stop(); const r = E.choke(origin, when); if (!r.ids.size) return; BV.stage.still(r.ids, Math.max(0, delay));
    BV.emit('choke', { origin, played: { start: r.when }, heard: origin === 'user' ? E.heardTime(stamp) : 0 });
  };

  /* ---------- teclado ---------- */
  const typing = t => t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|number)$/.test(t.type)));
  addEventListener('keydown', e => {
    if (BV.capture) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) BV.capture(e.code); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || !e.code || BV.creditsOpen()) return;
    const intro = $('#intro'); if (intro && !intro.classList.contains('bye')) { if (!$('#go').disabled && e.code !== 'Tab' && e.target.id !== 'lic') { e.preventDefault(); if (!e.repeat) $('#go').click(); } return; }
    if (typing(e.target)) { if (e.code === 'Enter' || e.code === 'Escape') e.target.blur(); return; }
    // Espaço abafa os pratos: nos interruptores, quem navega por teclado usa Enter
    if (e.code === 'Enter' && e.target.matches && e.target.matches('input.sw')) { e.preventDefault(); if (!e.repeat) e.target.click(); return; }
    held.add(e.code);
    if (e.code === 'Escape') BV.swell.stop();
    if (e.code === 'Escape') { if (BV.stage.edit) BV.setEdit(false); else { BV.practice.stop(); BV.metronome.stop(); BV.music.pause(); if (BV.recorder.state === 'play') BV.recorder.pausePlay(); E.stop({ tau: .05 }); } return; }
    if (BV.state.chokeKeys.includes(e.code)) { e.preventDefault(); if (!e.repeat) BV.choke({ stamp: e.timeStamp }); return; }
    const sw = swellOf(e.code); if (sw && !(e.code === 'Enter' && e.target.closest && e.target.closest('button,a,input,select,summary,[role=slider]'))) { e.preventDefault(); if (!e.repeat) BV.swell.start(sw); return; }   // com foco num botão, Enter continua sendo do botão
    const hits = BV.state.pieces.filter(p => p.keys.includes(e.code)); if (!hits.length) return;
    e.preventDefault(); if (e.repeat) return;
    const v = BV.baseVelocity(); for (const p of hits) BV.hit(p, v, { stamp: e.timeStamp });
  }, true);
  const swellOf = c => (BV.state.swellKeys.includes(c) ? 'crash' : BV.state.swellRideKeys.includes(c) ? 'ride' : null);
  addEventListener('keyup', e => { held.delete(e.code); if (BV.state && swellOf(e.code)) BV.swell.stop(swellOf(e.code)); if (BV.creditsOpen()) return; if (!typing(e.target) && BV.state && (BV.state.chokeKeys.includes(e.code) || BV.state.pieces.some(p => p.keys.includes(e.code)))) e.preventDefault(); }, true);
  addEventListener('blur', () => { held.clear(); BV.swell.stop(); });
  // depois de usar um controle com o mouse, devolve o foco ao palco para as teclas voltarem a tocar
  addEventListener('change', e => { if (e.target.tagName === 'SELECT') e.target.blur(); });
  addEventListener('click', e => { const b = e.target.closest('button'); if (b && e.detail > 0) b.blur(); });

  /* ---------- kits ---------- */
  let want = null;
  BV.setKit = async id => {
    if (!BV.KITS[id]) return; want = id; if (id === BV.state.kit && E.has(id)) return; const b = $(`#kits [data-k="${id}"]`); if (b) b.classList.add('busy');
    try { await Promise.all([E.load(id), ...[false, true].filter(x => x === BV.stage.port).map(x => BV.art.load(BV.state.pieces, id, x))]); } catch (e) { BV.toast(e.message); return false; } finally { if (b) b.classList.remove('busy'); }
    if (want !== id) return false;                           // o usuário já escolheu outro
    BV.set({ kit: id }); E.syncStrips(BV.state.pieces, id); kitUI(); BV.stage.build(); BV.panels.refresh(); BV.emit('kit', id); return true;
  };
  function kitUI() { $$('#kits button').forEach(b => b.setAttribute('aria-checked', b.dataset.k === BV.state.kit)); }
  const fixedPacks = () => [...new Set(BV.state.pieces.map(p => p.src.split(':')[0]).filter(k => BV.KITS[k]))];

  /* ---------- peças ---------- */
  BV.preview = async src => { const { pack, piece } = BV.resolve(src, BV.state.kit); await E.resume(); try { await E.load(pack); } catch (e) { return BV.toast(e.message); } E.play(piece, .9, pack, E.strip('preview').inp, { id: 'preview', tag: 'user' }); };
  BV.addPiece = async (src, name) => {
    const { pack } = BV.resolve(src, BV.state.kit); try { await E.load(pack); } catch (e) { return BV.toast(e.message); }
    const st = BV.state, piece = src.split(':')[1], used = new Set([...st.pieces.flatMap(p => p.keys), ...st.accentKeys, ...Object.keys(BV.MODS).flatMap(k => st[k])]), home = st.pieces.some(p => p.id === piece) ? null : BV.defaultPieces().find(q => q.src === src && q.id === piece && (!q.on || st.pieces.some(p => p.id === q.on))), key = (home ? home.keys : []).find(k => !used.has(k)) || BV.freeKey(used);
    let n = 2, id = piece; while (st.pieces.some(p => p.id === id)) id = piece + '_' + n++;
    const free = (port) => { const me = BV.stage.place({ src, x: 0, y: 0, px: 0, py: 0 }, port).shape, half = s => s.ry + s.h / 2 + 14, on = st.pieces.filter(p => !p.on).map(p => BV.stage.place(p, port)), S = port ? BV.STAGE.port : BV.STAGE.land; let best = null; for (let y = 90; y < S.h - 260; y += 40) for (let x = 90; x < S.w - 90; x += 40) { let m = 1e9; for (const p of on) m = Math.min(m, 100 * Math.hypot((p.x - x) / (p.shape.rx + me.rx), (p.y + p.shape.h / 2 - y - me.h / 2) / (half(p.shape) + half(me)))); m = Math.min(m, 115) - Math.abs(x - S.w / 2) * .004; if (!best || m > best.m) best = { x, y, m }; } return best; };
    const a = free(false), b = free(true), same = st.pieces.filter(p => p.label.startsWith(name)).length;
    if (home) st.pieces.push({ ...home, keys: home.keys.some(k => !used.has(k)) ? home.keys.filter(k => !used.has(k)) : key ? [key] : [] });   // peça original removida antes: volta ao lugar e às teclas dela
    else st.pieces.push({ id, src, label: (name + (same ? ' ' + (same + 1) : '')).slice(0, 24), x: a.x, y: a.y, px: b.x, py: b.y, keys: key ? [key] : [], vol: 1, pan: 0, tune: 0, mute: false, solo: false });
    BV.changed('pieces'); BV.stage.build(); BV.toast(`${name} no palco${key ? ', na tecla ' + BV.keyName(key) : ''}. Use “Mover peças” para reposicionar.`); return id;
  };
  BV.removePiece = id => { const st = BV.state; if (BV.practice.on) BV.practice.stop(); st.pieces = st.pieces.filter(p => p.id !== id && p.on !== id); BV.changed('pieces'); BV.stage.build(); BV.panels.refresh(); };
  BV.setEdit = on => { if (on) { BV.practice.stop(); BV.panels.closeAdd(); } BV.stage.setEdit(on); $('#editdone').hidden = !on; if (BV.panels.tab === 'pecas') BV.panels.refresh(); };

  /* ---------- avisos e arquivos ---------- */
  let toastT; BV.toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3600); };
  /* ZIP sem compressão: a visualização no Claude não aceita .wav avulso, então ele vai dentro de um .zip */
  async function zip(name, blob) {
    const d = new Uint8Array(await blob.arrayBuffer()), T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; }); let c = ~0; for (let i = 0; i < d.length; i++) c = T[(c ^ d[i]) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const nm = new TextEncoder().encode(name), h = (sig, size, extra) => { const b = new DataView(new ArrayBuffer(size)); b.setUint32(0, sig, true); extra(b); return b.buffer; }, mid = (b, o) => { b.setUint16(o, 20, true); b.setUint16(o + 8, 0x21, true); b.setUint32(o + 10, c, true); b.setUint32(o + 14, d.length, true); b.setUint32(o + 18, d.length, true); b.setUint16(o + 22, nm.length, true); };
    const loc = h(0x04034b50, 30, b => mid(b, 4)), cen = h(0x02014b50, 46, b => { b.setUint16(4, 20, true); mid(b, 6); }), end = h(0x06054b50, 22, b => { b.setUint16(8, 1, true); b.setUint16(10, 1, true); b.setUint32(12, 46 + nm.length, true); b.setUint32(16, 30 + nm.length + d.length, true); });
    return new Blob([loc, nm, d, cen, nm, end], { type: 'application/zip' });
  } BV.zip = zip;
  BV.saveFile = async (name, blob) => {
    if (window.claude && window.claude.use) {
      const dl = await window.claude.use('downloads'); if (!dl) throw new Error('Esta visualização não permite baixar arquivos. Abra a versão completa no navegador.');
      try { await dl.save({ filename: name.replace(/\.wav$/, '.zip'), data: await zip(name, blob) }); BV.toast('Salvo como .zip com o WAV dentro.'); } catch (e) { if (e && e.code === 'declined') return; throw new Error('O download não foi concluído.'); } return;
    }
    const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); BV.toast('WAV exportado: ' + name);
  };

  /* ---------- barra ---------- */
  function leds() { const m = BV.METERS[BV.state.meter]; $('#leds').replaceChildren(...Array.from({ length: m.leds }, (_, i) => el('i', { class: i === 0 ? 'a' : '' }))); }
  function wire() {
    const s = BV.state;
    $('#kits').append(...BV.KIT_IDS.map(k => el('button', { role: 'radio', 'data-k': k, 'aria-label': 'Kit ' + BV.KITS[k].name, title: BV.KITS[k].desc, onclick: () => BV.setKit(k) }, el('i', { style: `background:linear-gradient(135deg,${BV.KITS[k].art.shell[2]},${BV.KITS[k].art.shell[1]} 55%,${BV.KITS[k].art.shell[0]})` }), el('span', {}, el('b', { text: BV.KITS[k].short }), el('small', { text: BV.KITS[k].desc }))))); kitUI(); BV.ui.init();
    $('#force').append(...[['leve', 'Leve', 8], ['medio', 'Médio', 13], ['forte', 'Forte', 19]].map(([k, t, h]) => el('button', { role: 'radio', 'data-k': k, onclick: () => BV.set({ intensity: k }) }, el('u', { style: `height:${h}px` }), t)));
    const slider = (id, key) => { const r = $(id), f = () => r.style.setProperty('--p', r.value / r.max * 100 + '%'); r.value = s[key]; f(); r.addEventListener('input', () => { f(); BV.set({ [key]: +r.value }); }); }; slider('#master', 'master'); slider('#mvol', 'metVol');
    for (const b of $$('#tech [data-sw]')) { b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); BV.swell.start(b.dataset.sw); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => BV.swell.stop(b.dataset.sw)); b.addEventListener('contextmenu', e => e.preventDefault()); }
    $('#choke').addEventListener('pointerdown', e => { e.preventDefault(); BV.choke({ stamp: e.timeStamp }); }); $('#choke').addEventListener('click', e => { if (!e.detail) BV.choke(); });
    $('#mplay').append(BV.icon('met')); $('#rec').append(BV.icon('rec')); $('#full').append(BV.icon('full'));
    $('#mplay').onclick = () => { BV.practice.stop(); BV.metronome.toggle(); }; BV.on('metronome', on => { $('#mplay').setAttribute('aria-pressed', on); if (!on) $$('#leds i').forEach(i => i.classList.remove('on')); });
    const bpm = v => BV.set({ bpm: BV.clamp(Math.round(v) || BV.state.bpm, 30, 280) }), hold = (b, d) => { let t, r; const stop = () => { clearTimeout(t); clearInterval(r); }; b.addEventListener('pointerdown', () => { bpm(BV.state.bpm + d); t = setTimeout(() => { r = setInterval(() => bpm(BV.state.bpm + d), 60); }, 380); }); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop); b.addEventListener('click', e => { if (!e.detail) bpm(BV.state.bpm + d); }); };
    hold($('#bdn'), -1); hold($('#bup'), 1); $('#bpm').addEventListener('input', e => { const v = +e.target.value; if (v >= 30 && v <= 280) BV.set({ bpm: Math.round(v), _typing: 1 }); }); $('#bpm').addEventListener('change', e => { bpm(+e.target.value); e.target.value = BV.state.bpm; });
    $('#tap').addEventListener('pointerdown', () => { const v = BV.metronome.tap(); if (v) bpm(v); }); $('#tap').addEventListener('click', e => { if (!e.detail) { const v = BV.metronome.tap(); if (v) bpm(v); } });
    $('#meter').onchange = e => { BV.practice.stop(); BV.set({ meter: e.target.value }); }; $('#sub').onchange = e => BV.set({ sub: +e.target.value });
    $('#rec').onclick = () => { const R = BV.recorder; R.state === 'rec' || R.state === 'recpause' ? (R.stopRec(), BV.panels.show('gravar'), BV.set({ dockOpen: true })) : R.record(); };
    BV.on('recorder', () => { const st = BV.recorder.state, on = st === 'rec' || st === 'recpause'; $('#rec').setAttribute('aria-pressed', on); $('#rec').setAttribute('aria-label', on ? 'Concluir gravação' : 'Gravar'); });
    $('#dockbtn').onclick = () => BV.set({ dockOpen: !BV.state.dockOpen }); $('#editdone').onclick = () => BV.setEdit(false);
    $('#full').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen()).catch(() => BV.toast('Tela cheia não disponível aqui.')); }; if (!document.fullscreenEnabled) $('#full').hidden = true;
    apply({ ...s });
  }

  /* ---------- laço de tela ---------- */
  let peak = [0, 0], lastT = '';
  function frame() {
    requestAnimationFrame(frame); if (document.hidden) return;
    const lv = E.levels(), m = $$('.meter i'); lv.forEach((x, i) => { peak[i] = Math.max(x, peak[i] * .9); const db = 20 * Math.log10(peak[i] + 1e-6), w = BV.clamp(100 + db * 2, 0, 100); m[i].style.clipPath = `inset(0 ${(100 - w).toFixed(1)}% 0 0)`; });
    const M = BV.metronome; if (M.queue.length) { const t = E.heardTime(0); while (M.queue.length && M.queue[0].t <= t) { const q = M.queue.shift(); $$('#leds i').forEach((d, i) => d.classList.toggle('on', i === q.led)); } }
    const rs = BV.mmss(BV.recorder.state === 'idle' && !BV.recorder.pos ? 0 : BV.recorder.time()); if (rs !== lastT) $('#rectime').textContent = lastT = rs;
    BV.panels.frame(); BV.musicUI.frame();
  }

  /* ---------- partida ---------- */
  function enter() { const i = $('#intro'); if (i.classList.contains('bye')) return; E.resume(); i.classList.add('bye'); setTimeout(() => i.remove(), 400); }
  async function loadAll() {
    const go = $('#go'), txt = $('#ltext'), bar = $('#lbar'), kit = BV.state.kit; go.disabled = true; go.textContent = 'Começar a tocar'; go.onclick = enter; txt.textContent = `Carregando o kit ${BV.KITS[kit].name.toLowerCase()}…`;
    try {
      BV.stage.build(); const list = [kit, ...fixedPacks().filter(k => k !== kit)]; let i = 0;
      for (const k of list) { await E.load(k, p => { bar.style.width = (i + p) / list.length * 100 + '%'; }); i++; }
      await BV.art.load(BV.state.pieces, kit, BV.stage.port); BV.stage.build();
      bar.style.width = '100%'; txt.textContent = 'Clique nas peças ou use o teclado. Fileira do Q: pratos. Do A: tons e surdo. Do Z: chimbal, bumbo e caixa.'; go.disabled = false; go.focus();
      E.load('extras').catch(e => BV.toast(e.message));       // percussão e clique do metrônomo, em segundo plano
    } catch (e) { txt.textContent = e.message; go.disabled = false; go.textContent = 'Tentar de novo'; go.onclick = loadAll; }
  }
  function boot() {
    BV.state = restore(); BV.practice.rhythm = BV.RHYTHMS.find(r => r.id === BV.state.rhythm) || BV.RHYTHMS[0];
    try { E.init(); } catch (e) { $('#ltext').textContent = e.message; return; }
    BV.recorder.load(); E.syncStrips(BV.state.pieces, BV.state.kit); BV.stage.init($('#stage')); BV.panels.init(); wire(); BV.on('keylayout', () => { BV.stage.build(); BV.panels.refresh(); });
    BV.on('pieces', () => { if (BV.panels.tab === 'mixer') BV.panels.refresh(); });
    BV.musicUI.init(); requestAnimationFrame(frame); loadAll();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && E.ctx.state === 'interrupted') E.resume(); });
    if (document.fonts) document.fonts.ready.then(() => BV.stage.build());
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !(window.claude && window.claude.use) && !document.getElementById('pack-extras')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  boot();
})(window.BV);
