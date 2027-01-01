/* Palco: monta as peças, trata mouse/toque com teste de forma real (elipses da perspectiva), anima golpes e permite reposicionar. */
(function (BV) {
  'use strict';
  const S = BV.stage = { port: false, scale: 1, edit: false, selected: null };
  let root, layer, back, fill, nodes = new Map(), ox = 0, oy = 0, raf = 0, cache = new Map(), roomKey = '';
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), LOGO = .417, FLOOR = { land: 790, port: 930 };

  /** Posição e tamanho efetivos: o que a pessoa ajustou ou, sem ajuste, o lugar da peça no kit e na orientação atuais. */
  S.place = (p, port = S.port, kit = BV.state.kit) => {
    const s = BV.art.sprite(p.src, kit, port), x = port ? p.px : p.x, y = port ? p.py : p.y, z = (port ? p.psize : p.size) || 1, k = z * s.base;
    return { ...p, s, k, x: x ?? s.geo.x, y: y ?? s.geo.y, moved: s.kit === 'extras' || k !== 1 || (x != null && Math.abs(x - s.geo.x) > 2) || (y != null && Math.abs(y - s.geo.y) > 2), shape: BV.art.shape(s, k) };
  };

  S.init = el => {
    root = el; fill = BV.el('div', { class: 'fill', 'aria-hidden': 'true' }); back = BV.el('img', { class: 'backdrop', alt: '', draggable: 'false' }); layer = BV.el('div', { class: 'pieces' });
    root.prepend(fill, back, layer);
    const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(S.build); }, ro = new ResizeObserver(again);
    for (const x of [root, BV.$('#top'), BV.$('#bar'), BV.$('#dock'), BV.$('#kits'), BV.$('#mini')]) ro.observe(x); addEventListener('resize', again);
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    root.addEventListener('contextmenu', e => e.preventDefault());
  };
  /** Área livre do palco, descontando os painéis de vidro que flutuam sobre a cena. */
  function safe() {
    const r = root.getBoundingClientRect(), o = { l: 0, t: 0, r: r.width, b: r.height };
    for (const [id, side] of [['#top', 't'], ['#bar', 'b'], ['#dock', 'r'], ['#knobs', 'r'], ['#mini', 'b'], ['#kits', 'l']]) {
      const n = BV.$(id), q = n.getBoundingClientRect(); if (!q.width || getComputedStyle(n).position !== 'absolute') continue;
      if (side === 't') o.t = q.bottom - r.top; else if (side === 'b') o.b = Math.min(o.b, q.top - r.top); else if (side === 'r') o.r = q.left - r.left; else o.l = q.right - r.left;
    }
    return o;
  }
  /** Do sistema do palco virtual para a janela. */
  S.toClient = (x, y) => { const r = root.getBoundingClientRect(); return [r.left + ox + x * S.scale, r.top + oy + y * S.scale]; };
  S.node = id => { const o = nodes.get(id); return o && { x: o.p.x, y: o.p.y, ...o.s }; };

  S.build = () => {
    const w = root.clientWidth, h = root.clientHeight; if (w < 40 || h < 40) return;
    S.port = innerWidth / innerHeight < (innerWidth > 980 ? 1.12 : .95);   // pela janela, não pelo palco: abrir o painel não pode trocar a disposição
    const st = BV.state, lay = S.port ? 'port' : 'land', sc0 = BV.SCENES[st.kit][lay];
    if (!BV.art.ready(st.pieces, st.kit, S.port)) { BV.art.load(st.pieces, st.kit, S.port).then(S.build, e => BV.toast(e.message)); return; }
    const v = BV.STAGE[lay], f = safe(), bx = sc0.box, sc = Math.min((f.r - f.l) / (bx[2] - bx[0]), (f.b - f.t) / (bx[3] - bx[1])), dpr = Math.min(window.devicePixelRatio || 1, 2);
    ox = (f.l + f.r) / 2 - (bx[0] + bx[2]) / 2 * sc; oy = (f.t + f.b) / 2 - (bx[1] + bx[3]) / 2 * sc; if (S.scale !== sc) cache.clear(); S.scale = sc;
    const rm = sc0.room, key = st.kit + lay, url = BV.art.url(`${st.kit}-${lay}-room.webp`); if (roomKey !== key) { roomKey = key; cache.clear(); back.src = url; fill.style.backgroundImage = `url("${url}")`; root.dataset.kit = st.kit; }
    back.style.cssText = `left:${ox + rm.x * sc}px;top:${oy + rm.y * sc}px;width:${rm.w * sc}px;height:${rm.h * sc}px`;
    const list = st.pieces.filter(p => !p.on).map(p => S.place(p)), items = [], used = new Set();
    /** Elemento com o recorte de uma parte; o canvas é reaproveitado enquanto a escala não muda. */
    const cut = (id, file, part, k) => { const q = [id, file, part.n, k].join('|'); used.add(q); if (!cache.has(q)) cache.set(q, BV.art.cut(file, part, k * sc * dpr)); return cache.get(q); };
    nodes = new Map();
    for (const p of list) {
      const { s, k, shape } = p, g = s.geo, part = s.sc.parts[s.name], z = p.moved && s.kit === 'extras' ? 470 - p.y * .2 : part.z;
      stand(p, items, cut, z, lay);
      const pw = part.w * k, ph = part.h * k, ax = (g.x - part.x) * k, ay = (g.y - part.y) * k;
      const n = BV.el('div', { class: 'piece k-' + shape.kind, 'data-id': p.id, role: 'img', 'aria-label': p.label + (p.keys.length ? ', tecla ' + p.keys.map(BV.keyName).join(' ou ') : '') });
      n.style.cssText = `left:${ox + (p.x - ax) * sc}px;top:${oy + (p.y - ay) * sc}px;width:${pw * sc}px;height:${ph * sc}px`;
      const body = BV.el('div', { class: 'body', style: `transform-origin:${ax * sc}px ${ay * sc}px` }), mk = dx => { const e = BV.el('div', { class: 'glow' }); e.style.cssText = `left:${(ax - shape.rx + dx) * sc}px;top:${(ay - shape.ry) * sc}px;width:${shape.rx * 2 * sc}px;height:${shape.ry * 2 * sc}px;rotate:${shape.tilt}rad`; return e; };
      const glows = shape.tx ? [mk(0), mk(shape.tx)] : [mk(0)]; body.append(cut(p.id, s.file, part, k), ...logo(shape, ax, ay, sc, s.kit), ...glows); n.append(body);
      const ky = ay + (shape.kind === 'kick' ? shape.ry * .74 : shape.cym ? shape.ry * 1.02 : shape.h ? shape.ry + shape.h * (shape.kind === 'tom' ? .5 : .42) : shape.ry * .6);
      const caps = [p, ...st.pieces.filter(q => q.on === p.id)].filter(q => q.keys.length);
      if (caps.length) n.append(BV.el('div', { class: 'caps', style: `left:${ax * sc}px;top:${ky * sc}px` }, ...caps.flatMap((q, i) => q.keys.slice(0, 4).map(k => BV.el('kbd', { class: i ? 'alt' : '', title: q.label, text: BV.keyName(k) })))));
      items.push({ z, n }); nodes.set(p.id, { n, body, glow: glows[0], glows, p, s: shape, z });
    }
    for (const q of [...cache.keys()]) if (!used.has(q)) cache.delete(q);
    layer.replaceChildren(...items.sort((a, b) => b.z - a.z).map(i => i.n));
    root.classList.toggle('editing', S.edit); mark(); S.expect(expected);
    BV.emit('stagebuilt');
  };
  /** Logo impresso no prato: deitado no plano da elipse, à esquerda da cúpula para as teclas não cobrirem. Os pratos de borracha do kit eletrônico ficam sem. */
  function logo(shape, ax, ay, sc, kit) {
    if (!shape.cym || kit === 'eletronico') return [];
    const china = shape.kind === 'china', w = shape.rx * (china ? .6 : .78) * sc, h = w * LOGO, n = BV.el('img', { class: 'logo', alt: '', draggable: 'false', src: BV.art.url('logo-prato.webp') });
    n.style.cssText = `left:${ax * sc - w / 2}px;top:${ay * sc - h / 2}px;width:${w}px;height:${h}px;transform:rotate(${shape.tilt || 0}rad) scaleY(${shape.ry / shape.rx}) rotate(50deg) translateY(${shape.rx * (china ? .5 : .64) * sc}px)`;
    return [n];
  }
  /** Ferragem da peça. Fora do lugar original, ela acompanha a peça e estica até o chão; tons fora do bumbo e congas ganham um tripé. */
  function stand(p, items, cut, z, lay) {
    let { s, k } = p, name = 's_' + s.name; if (s.kind === 'kick') return;
    if ((s.kind === 'tom' && p.moved) || s.kind === 'conga') { s = { ...s, file: 'extras-land.webp', sc: BV.SCENES.extras.land, geo: BV.SCENES.extras.land.pieces.block }; name = 's_block'; k = lay === 'port' ? .8 : 1; }
    const part = s.sc.parts[name]; if (!part) return;
    let x = part.x, y = part.y, w = part.w, h = part.h;
    if (p.moved) {
      const top = p.y + (part.y - s.geo.y) * k, foot = s.sc === BV.SCENES.extras.land ? FLOOR[lay] : part.y + part.h; x = p.x + (part.x - s.geo.x) * k; w *= k; y = top; h = Math.max(foot, p.y + 160 * k) - top;
    }
    const n = BV.el('div', { class: 'stand' }), sc = S.scale; n.style.cssText = `left:${ox + x * sc}px;top:${oy + y * sc}px;width:${w * sc}px;height:${h * sc}px`; n.append(cut(p.id, s.file, { ...part, n: name }, k)); items.push({ z: !p.moved ? part.z : s.sc === BV.SCENES.extras.land ? 640 : z + 1, n });   // tripés avulsos ficam atrás da bateria
  }

  /* ---------- golpe: som primeiro, imagem depois ---------- */
  function local(e) { const r = root.getBoundingClientRect(); return [(e.clientX - r.left - ox) / S.scale, (e.clientY - r.top - oy) / S.scale]; }
  /** Peça sob o ponto + distância normalizada do centro (0 centro, 1 borda). */
  S.hitTest = (x, y) => {
    const arr = [...nodes.values()].sort((a, b) => a.z - b.z);
    for (const { p, s } of arr) for (const tx of s.tx ? [0, s.tx] : [0]) {
      let dx = x - p.x - tx, dy = y - p.y; const vy = dy; if (s.tilt) { const c = Math.cos(-s.tilt), q = Math.sin(-s.tilt); [dx, dy] = [dx * c - dy * q, dx * q + dy * c]; }
      const pad = s.rx < 75 ? 1.12 : 1.03, d = Math.hypot(dx / s.rx, dy / s.ry);
      if (d <= pad) return { p, s, d: Math.min(d, 1), side: tx ? 1 : 0 };
      if (s.h && Math.abs(dx) < s.rx && vy > 0 && vy < s.h + s.ry * Math.sqrt(1 - (dx / s.rx) ** 2)) return { p, s, d: .8, shell: true };
    }
    return null;
  };
  let drag = null;
  function down(e) {
    if (e.target.closest('button,input')) return;
    const [x, y] = local(e), h = S.hitTest(x, y);
    if (S.edit) {
      S.selected = h ? h.p.id : null; mark(); BV.emit('select', S.selected);
      if (h) { drag = { id: h.p.id, dx: x - h.p.x, dy: y - h.p.y }; root.setPointerCapture(e.pointerId); }
      return e.preventDefault();
    }
    if (!h) return; e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const st = BV.state, inst = st.pieces.find(p => p.id === h.p.id), def = BV.PIECES[inst.src.split(':')[1]] || {};
    let v = e.button === 2 ? BV.INTENSITY.leve : BV.baseVelocity(), piece = null;
    if (e.pointerType === 'pen' && e.pressure > 0) v = BV.clamp(.2 + e.pressure * .9, .1, 1);
    if (st.zones && !h.shell) {                            // zonas: aro da caixa e cúpula da condução
      if (def.rim && h.d > .86) piece = def.rim; else if (def.bell && h.d < .24) piece = def.bell;
    }
    if (st.byPosition && !piece) v *= h.s.cym ? .72 + .28 * Math.min(1, h.d * 1.15) : 1 - .42 * h.d * h.d;
    BV.hit(inst, v, { stamp: e.timeStamp, piece });
  }
  function move(e) {
    if (!drag) return; const [x, y] = local(e), p = BV.state.pieces.find(q => q.id === drag.id), v = S.port ? BV.STAGE.port : BV.STAGE.land;
    const nx = Math.round(BV.clamp(x - drag.dx, 40, v.w - 40)), ny = Math.round(BV.clamp(y - drag.dy, 40, v.h - 40));
    if (S.port) { p.px = nx; p.py = ny; } else { p.x = nx; p.y = ny; }
    drag.moved = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(S.build);
  }
  function up() { if (drag && drag.moved) { S.build(); BV.emit('changed', 'pieces'); } drag = null; }
  function mark() { for (const [id, o] of nodes) o.n.classList.toggle('sel', S.edit && id === S.selected); }
  S.setEdit = on => { S.edit = on; if (!on) S.selected = null; root.classList.toggle('editing', on); mark(); BV.emit('select', S.selected); };
  S.select = id => { S.selected = id; mark(); };

  /** Anima a peça (ou aquela sobre a qual a articulação é tocada). delay em ms, para golpes agendados. */
  S.animate = (inst, v, delay = 0, guide = false) => {
    const o = nodes.get(inst.on && nodes.has(inst.on) ? inst.on : inst.id); if (!o) return;
    const { body, glows, s } = o, glow = glows[o.turn = glows.length > 1 ? 1 - (o.turn || 0) : 0], opt = { delay, easing: 'ease-out' };
    glow.classList.toggle('guide', guide);
    glow.animate([{ opacity: .25 + v * .75, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.05)' }], { ...opt, duration: 170 + v * 260 });
    if (calm.matches) return;
    if (s.cym) {
      const dir = o.p.x < BV.STAGE[S.port ? 'port' : 'land'].w / 2 ? -1 : 1, a = (s.kind[0] === 'h' ? 1.6 : s.kind === 'splash' ? 9 : 6.5) * v * dir, REST = 'rotate(0rad) scaleY(1) rotate(0rad) translateY(0px)', k = [{ transform: REST }];
      for (let i = 1; i < 9; i++) { const e = (i % 2 ? 1 : -.8) * Math.exp(-i * .42); k.push({ transform: `rotate(${s.tilt + a * e * .017}rad) scaleY(${1 + (s.kind[0] === 'h' ? .06 : .3) * v * e}) rotate(${-s.tilt}rad) translateY(${i === 1 ? 3 * v : 0}px)` }); }
      k.push({ transform: REST }); body.animate(k, { delay, duration: s.kind[0] === 'h' ? 260 : 950 + v * 500, easing: 'linear' });
    } else if (s.kind === 'kick') body.animate([{ transform: 'scale(1)' }, { transform: `scale(${1 + .018 * v})` }, { transform: `scale(${1 - .006 * v})` }, { transform: 'scale(1)' }], { ...opt, duration: 190 });
    else body.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${5 * v}px) scale(${1 - .014 * v})` }, { transform: `translateY(${-1.5 * v}px)` }, { transform: 'translateY(0)' }], { ...opt, duration: 170 });
  };
  /** Para o balanço dos pratos abafados. */
  S.still = (ids, delay = 0) => setTimeout(() => { for (const id of ids) { const p = BV.state.pieces.find(q => q.id === id), o = nodes.get(p && p.on && nodes.has(p.on) ? p.on : id); if (!o) continue; const from = getComputedStyle(o.body).transform; for (const a of o.body.getAnimations()) a.cancel(); if (!calm.matches && from !== 'none') o.body.animate([{ transform: from }, { transform: 'none' }], { duration: 90, easing: 'ease-out' }); } }, delay);
  /** Anel que se fecha sobre a peça e chega no instante da nota (modo prática). */
  S.cue = (inst, inMs, lead) => {
    const o = nodes.get(inst.on && nodes.has(inst.on) ? inst.on : inst.id); if (!o || inMs < 60) return;
    const r = BV.el('i', { class: 'cue' + (inst.on ? ' art' : '') }); r.style.cssText = o.glow.style.cssText; o.body.append(r);
    const from = 1 + .75 * Math.min(1, inMs / lead);
    r.animate([{ transform: `scale(${from})`, opacity: 0 }, { opacity: .85, offset: .35 }, { transform: 'scale(1)', opacity: 1 }], { duration: inMs, easing: 'linear' }).onfinish = () => r.remove();
  };
  /** Destaque fixo (passo a passo): ids das peças esperadas. */
  let expected = [];
  S.expect = ids => { expected = ids; for (const [id, o] of nodes) { const w = ids.filter(i => { const p = BV.state.pieces.find(q => q.id === i); return p && (p.on || p.id) === id; }); o.n.classList.toggle('wait', !!w.length); } };
  S.clearCues = () => { BV.$$('.cue', layer).forEach(x => x.remove()); S.expect([]); };
})(window.BV);
