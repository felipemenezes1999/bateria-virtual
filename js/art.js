/* Imagens do palco. Cada kit foi modelado em 3D e renderizado por tools/render; aqui só se carregam os atlas (img/<kit>-<land|port>.webp)
   e se recorta cada peça. As posições e elipses de cada pele/prato vêm de js/scenes.js, gerado junto com as imagens. */
(function (BV) {
  'use strict';
  const A = BV.art = {}, atlas = new Map(), urls = {};
  const CYM = { hatc: 1, hato: 1, crash: 1, ride: 1, splash: 1, china: 1 };
  const ALIAS = { kick2: 'kick', rimshot: 'snare', sidestick: 'snare', hhp: 'hhc', crash3: 'crash2', bell: 'ride' };
  let emb = null;

  /** Endereço da imagem: arquivo ao lado da página ou, na versão de arquivo único, o que está embutido nela. */
  A.url = f => {
    if (urls[f]) return urls[f];
    if (emb === null) { const n = document.getElementById('imgs'); emb = n ? JSON.parse(n.textContent) : {}; if (n) n.remove(); }
    if (!emb[f]) return (urls[f] = 'img/' + f);
    const s = atob(emb[f]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); delete emb[f];
    return (urls[f] = URL.createObjectURL(new Blob([b], { type: 'image/webp' })));
  };
  const get = f => {
    let a = atlas.get(f); if (a && !a.err) return a;
    const img = new Image(); a = { img, ok: false }; atlas.set(f, a); img.src = A.url(f);
    a.p = img.decode().then(() => { a.ok = true; }, () => { a.err = true; throw new Error('Não foi possível carregar as imagens do kit.'); }); return a;
  };

  /** Onde está o desenho de uma peça: kit de origem, nome no atlas e geometria natural. */
  A.sprite = (src, kit, port) => {
    const [k0, id] = src.split(':'), def = BV.PIECES[id] || {}, lay = port ? 'port' : 'land'; let k = k0 === 'kit' ? kit : k0, name = ALIAS[id] || id;
    if (k0 === 'extras') { if (def.kind === 'tom') { k = kit; name = id === 'timbhi' ? 'tom1' : 'tom2'; } else name = def.kind; }
    if (id === 'kick2' && k === 'metal') k = 'rock';        // o bumbo do metal já é duplo
    const ex = k === 'extras', sc = BV.SCENES[k][ex ? 'land' : lay];
    return { kit: k, file: `${k}-${ex ? 'land' : lay}.webp`, name, kind: def.kind, sc, geo: sc.pieces[name], base: k0 === 'extras' ? (def.d || 130) / ({ tom: 190, conga: 230 }[def.kind] || 150) * (port ? .8 : 1) : 1 };
  };
  const files = (pieces, kit, port) => [...new Set([`${kit}-${port ? 'port' : 'land'}.webp`, `${kit}-${port ? 'port' : 'land'}-room.webp`, 'extras-land.webp', ...pieces.filter(p => !p.on).map(p => A.sprite(p.src, kit, port).file)])];
  A.ready = (pieces, kit, port) => files(pieces, kit, port).every(f => { const a = atlas.get(f); return a && a.ok; });
  A.load = (pieces, kit, port) => Promise.all(files(pieces, kit, port).map(f => get(f).p));

  /** Forma na tela, para acerto do clique e brilhos: elipse da pele/prato, inclinação e altura do casco. */
  A.shape = (s, k = 1) => {
    const g = s.geo; return { kind: s.kind, cym: !!CYM[s.kind], rx: Math.hypot(...g.a) * k, ry: Math.hypot(...g.b) * k, tilt: Math.atan2(g.a[1], g.a[0]), h: s.kind === 'kick' ? 0 : g.h * k, tx: (g.tx || 0) * k };
  };
  /** Recorta uma parte do atlas em um canvas na resolução da tela. */
  A.cut = (file, part, scale) => {
    const r = part.r, w = Math.max(1, Math.ceil(part.w * scale)), h = Math.max(1, Math.ceil(part.h * scale)), cv = BV.el('canvas', { width: w, height: h }), c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high'; c.drawImage(atlas.get(file).img, r[0], r[1], r[2], r[3], 0, 0, w, h); return cv;
  };
})(window.BV);
