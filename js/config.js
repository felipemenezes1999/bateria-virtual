/* Catálogo: kits, peças, posições e teclas padrão. */
(function (BV) {
  'use strict';

  /* spread: quanto a posição no palco vira panorama (kits mono precisam mais que os gravados em estéreo).
     room: ambiência padrão. art: cores do botão de escolha do kit (as imagens vêm de tools/render). */
  BV.KITS = {
    classico: { name: 'Acústico clássico', short: 'Clássico', spread: .6, room: .22, desc: 'Pearl de 22", caixa Pearl e pratos Sabian/Zildjian',
      art: { shell: ['#5c0710', '#c3182a', '#ff8a7a'] } },
    rock: { name: 'Rock', short: 'Rock', spread: .35, room: .16, desc: 'Bumbo de 24", tons grandes e pratos escuros',
      art: { shell: ['#06103f', '#1c49b8', '#8fc0ff'] } },
    jazz: { name: 'Jazz', short: 'Jazz', spread: .15, room: .14, desc: 'Kit de clube de jazz, gravado em Boston',
      art: { shell: ['#5b2c0c', '#b86a26', '#f0b469'] } },
    eletronico: { name: 'Eletrônico', short: 'Eletrônico', spread: .5, room: .06, desc: 'Sons analógicos processados, uma gravação por peça',
      art: { shell: ['#39444a', '#b9c6cb', '#ffffff'] } },
    metal: { name: 'Metal', short: 'Metal', spread: .2, room: .1, desc: 'Dois bumbos, ataque definido e pratos longos',
      art: { shell: ['#000000', '#1d1a1c', '#ff8a2a'] } }
  };
  BV.KIT_IDS = Object.keys(BV.KITS);

  /* Se um kit não tem a peça pedida, usa a substituta. */
  BV.FALLBACK = { rimshot: 'snare', kick2: 'kick', crash3: 'crash2', clap: 'extras:clap' };

  /* kind define a forma; d: tamanho relativo da percussão; choke: grupo que esta peça silencia; group: grupo a que pertence. */
  BV.PIECES = {
    kick: { label: 'Bumbo', kind: 'kick', d: 400 },
    kick2: { label: 'Bumbo 2', kind: 'kick', d: 300 },
    snare: { label: 'Caixa', kind: 'snare', d: 270, rim: 'sidestick' },
    rimshot: { label: 'Rimshot', kind: 'snare', d: 220 },
    sidestick: { label: 'Aro', kind: 'snare', d: 200 },
    hhc: { label: 'Chimbal fechado', kind: 'hatc', d: 240, choke: 'hat' },
    hho: { label: 'Chimbal aberto', kind: 'hato', d: 240, group: 'hat' },
    hhp: { label: 'Chimbal no pé', kind: 'hatc', d: 200, choke: 'hat' },
    tom1: { label: 'Tom 1', kind: 'tom', d: 190 },
    tom2: { label: 'Tom 2', kind: 'tom', d: 205 },
    tom3: { label: 'Tom 3', kind: 'tom', d: 225 },
    floor: { label: 'Surdo', kind: 'floor', d: 290 },
    crash1: { label: 'Crash 1', kind: 'crash', d: 310 },
    crash2: { label: 'Crash 2', kind: 'crash', d: 330 },
    crash3: { label: 'Crash 3', kind: 'crash', d: 340 },
    ride: { label: 'Condução', kind: 'ride', d: 360, bell: 'bell' },
    bell: { label: 'Cúpula', kind: 'ride', d: 260 },
    splash: { label: 'Splash', kind: 'splash', d: 180 },
    china: { label: 'China', kind: 'china', d: 310 },
    clap: { label: 'Palmas', kind: 'pad', d: 130 },
    cowbell: { label: 'Cowbell', kind: 'bell', d: 130 }, agogohi: { label: 'Agogô agudo', kind: 'bell', d: 105 }, agogolo: { label: 'Agogô grave', kind: 'bell', d: 125 },
    tamb: { label: 'Meia-lua', kind: 'ring', d: 150 }, shaker: { label: 'Ganzá', kind: 'pad', d: 125 }, cabasa: { label: 'Cabaça', kind: 'pad', d: 125 },
    claves: { label: 'Claves', kind: 'block', d: 125 }, wbhi: { label: 'Bloco agudo', kind: 'block', d: 120 }, wblo: { label: 'Bloco grave', kind: 'block', d: 140 },
    bongohi: { label: 'Bongô agudo', kind: 'conga', d: 130 }, bongolo: { label: 'Bongô grave', kind: 'conga', d: 150 },
    conga: { label: 'Conga', kind: 'conga', d: 165 }, congaslap: { label: 'Conga slap', kind: 'conga', d: 165 }, tumba: { label: 'Tumbadora', kind: 'conga', d: 185 },
    timbhi: { label: 'Timbale agudo', kind: 'tom', d: 170 }, timblo: { label: 'Timbale grave', kind: 'tom', d: 185 },
    triangle: { label: 'Triângulo', kind: 'tri', d: 130 }, trianglemute: { label: 'Triângulo abafado', kind: 'tri', d: 120 },
    guiro: { label: 'Reco-reco', kind: 'block', d: 140 }, vibraslap: { label: 'Vibraslap', kind: 'pad', d: 125 }, sleigh: { label: 'Guizos', kind: 'ring', d: 135 },
    apito: { label: 'Apito', kind: 'pad', d: 110 }, cuicahi: { label: 'Cuíca aguda', kind: 'conga', d: 135 }, cuicalo: { label: 'Cuíca grave', kind: 'conga', d: 150 },
    belltree: { label: 'Árvore de sinos', kind: 'tri', d: 150 }
  };

  /* Categorias de "Adicionar peça". src "kit:x" acompanha o kit ativo; "rock:china" fica fixo naquele kit. */
  BV.CATALOG = [
    { name: 'Pratos do kit ativo', items: ['kit:hhc', 'kit:hho', 'kit:crash1', 'kit:crash2', 'kit:crash3', 'kit:ride', 'kit:bell', 'kit:splash', 'kit:china', 'kit:hhp'] },
    { name: 'Tambores do kit ativo', items: ['kit:kick', 'kit:snare', 'kit:kick2', 'kit:rimshot', 'kit:sidestick', 'kit:tom1', 'kit:tom2', 'kit:tom3', 'kit:floor'] },
    { name: 'Pratos de outros kits', items: ['classico:crash1', 'classico:crash3', 'rock:crash1', 'rock:crash2', 'rock:china', 'jazz:crash2', 'jazz:ride', 'jazz:china', 'metal:crash1', 'metal:china'] },
    { name: 'Percussão', items: ['cowbell', 'agogohi', 'agogolo', 'tamb', 'shaker', 'cabasa', 'claves', 'wbhi', 'wblo', 'bongohi', 'bongolo', 'conga', 'congaslap', 'tumba', 'timbhi', 'timblo',
      'triangle', 'trianglemute', 'guiro', 'cuicahi', 'cuicalo', 'vibraslap', 'sleigh', 'apito', 'belltree', 'clap'].map(p => 'extras:' + p) }
  ];

  /* Palco virtual: paisagem 1600x900, retrato 900x1200. x,y = centro da pele/prato. */
  BV.STAGE = { land: { w: 1600, h: 900 }, port: { w: 900, h: 1180 } };

  /* x/y (deitado), px/py (em pé), size/psize: só existem quando a pessoa move ou redimensiona; sem eles vale o lugar da peça em cada kit (js/scenes.js). */
  const P = (piece, keys, on) => ({ id: piece, src: 'kit:' + piece, label: BV.PIECES[piece].label, keys, vol: 1, pan: 0, tune: 0, mute: false, solo: false, ...(on ? { on } : {}) });
  /* Teclas por fileira: Q–P só pratos, A–L tons e surdo repetidos lado a lado (viradas), Z–M chimbal, bumbo e caixa. Ao mudar, aumente KEYS_V. */
  BV.KEYS_V = 4;
  BV.LAYOUT_V = 2;
  /* on: articulação tocada sobre outra peça (não tem desenho próprio). */
  BV.defaultPieces = () => [
    P('hho', ['KeyZ']), P('crash1', ['KeyQ', 'KeyU']), P('splash', ['KeyW', 'KeyI']), P('crash2', ['KeyE', 'KeyO']), P('china', ['KeyR', 'KeyP']), P('tom1', ['KeyA', 'KeyS']), P('tom2', ['KeyD', 'KeyF']), P('tom3', ['KeyG', 'KeyH']),
    P('ride', ['KeyT']), P('kick', ['KeyC', 'KeyN', 'KeyM']), P('hhc', ['KeyX']), P('snare', ['KeyV', 'KeyB']), P('floor', ['KeyJ', 'KeyK', 'KeyL']),
    P('sidestick', ['Period'], 'snare'), P('hhp', ['Slash'], 'hhc'), P('bell', ['KeyY'], 'ride')
  ];

  /* Volumes por grupo, dos botões giratórios sobre o palco. */
  BV.GROUPS = { bumbo: 'Bumbo', caixa: 'Caixa', chimbal: 'Chimbal', tons: 'Tons', pratos: 'Pratos', perc: 'Percussão' };
  BV.groupOf = src => { const [k, id] = src.split(':'), d = (BV.PIECES[id] || {}).kind || ''; return k === 'extras' ? 'perc' : d === 'kick' ? 'bumbo' : d === 'snare' ? 'caixa' : d[0] === 'h' ? 'chimbal' : /tom|floor/.test(d) ? 'tons' : 'pratos'; };

  BV.groupGain = src => { const g = BV.state && BV.state.groups; return g ? g[BV.groupOf(src)] ?? 1 : 1; };
  /** Lugar da peça no palco deitado: define o panorama, igual em qualquer tela. */
  BV.landX = (p, kit) => p.x ?? BV.art.sprite(p.src, kit, false).geo.x;

  /* Ordem de leitura no mixer e na lista de peças. */
  const ORDER = ['kick', 'kick2', 'snare', 'sidestick', 'rimshot', 'hhc', 'hho', 'hhp', 'tom1', 'tom2', 'tom3', 'floor', 'crash1', 'crash2', 'crash3', 'ride', 'bell', 'splash', 'china'];
  BV.sorted = list => { const k = p => { const i = ORDER.indexOf(p.src.split(':')[1]); return i < 0 ? 99 : i; }; return [...list].sort((a, b) => k(a) - k(b)); };

  /** Teclas com função própria, fora das peças. */
  BV.MODS = { accentKeys: 'controlar a força', ghostKeys: 'controlar a força', chokeKeys: 'abafar os pratos', swellKeys: 'fazer o crescendo', swellRideKeys: 'fazer o crescendo' };
  BV.INTENSITY = { leve: .36, medio: .68, forte: 1 };
  BV.DEFAULTS = { v: 1, kit: 'classico', bpm: 90, meter: '4/4', sub: 1, metVol: .6, master: .85, intensity: 'medio', byPosition: true, zones: true, showKeys: true,
    accentKeys: ['ShiftLeft', 'ShiftRight'], ghostKeys: ['Comma'], chokeKeys: ['Space'], swellKeys: ['Enter'], swellRideKeys: ['Backspace'], swellSec: 4, drumVol: 1, keysV: BV.KEYS_V, layoutV: BV.LAYOUT_V, groups: Object.fromEntries(Object.keys(BV.GROUPS).map(k => [k, 1])), musicVol: .75, musicCount: false, takeMusic: true, songs: {}, offset: 0, room: null, dockTab: 'praticar', dockOpen: false };

  /** Peça de som de uma instância para o kit ativo: "kit:snare" -> {pack:'rock', piece:'snare'} */
  BV.resolve = (src, kit) => { const [a, b] = src.split(':'); return { pack: a === 'kit' ? kit : a, piece: b }; };

  const NAMES = { Space: 'Espaço', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift esq.', ShiftRight: 'Shift dir.', ControlLeft: 'Ctrl', AltLeft: 'Alt',
    Backspace: '⌫', Tab: 'Tab', CapsLock: 'Caps', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=', Quote: "'", Backquote: '`', Backslash: '\\', IntlBackslash: '\\', IntlRo: '/', BracketLeft: '[', BracketRight: ']', Semicolon: 'Ç' };
  /** Primeira tecla livre para uma peça adicionada: as fileiras de letras já têm dono, então começa pelos números. */
  BV.freeKey = used => [...'1234567890'].map(d => 'Digit' + d).concat([...'QWERTYUIOPASDFGHJKLZXCVBNM'].map(c => 'Key' + c)).find(k => !used.has(k));
  let layout = null;
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then(m => { layout = m; BV.emit('keylayout'); }).catch(() => {});
  }
  BV.keyName = code => {
    if (!code) return '';
    const l = layout && layout.get(code);
    if (l && !NAMES[code]) return l.toUpperCase();
    if (l && code !== 'Space' && !/^(Shift|Control|Alt|Arrow)/.test(code)) return l.toUpperCase();
    return NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
  };
})(window.BV);
