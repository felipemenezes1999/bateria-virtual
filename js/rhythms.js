/* Ritmos do modo de aprendizagem.
   X acento | x normal | o nota fantasma (fraca) | - pausa. spb = divisões por tempo (2 colcheias, 3 tercinas, 4 semicolcheias).
   Espaços são ignorados. Todas as linhas têm bars x tempos x spb passos (conferido por tests/unit.mjs). */
(function (BV) {
  'use strict';
  BV.RHYTHMS = [
    { id: 'rock1', style: 'Rock', name: 'Rock básico', bpm: 90, meter: '4/4', spb: 2, bars: 1, tip: 'Colcheias no chimbal, caixa nos tempos 2 e 4, bumbo no 1 e no 3.',
      lanes: { hhc: 'XxXxXxXx', snare: '--X---X-', kick: 'X---X---' } },
    { id: 'rock2', style: 'Rock', name: 'Rock com bumbo antecipado', bpm: 104, meter: '4/4', spb: 2, bars: 1, tip: 'O bumbo entra no contratempo do 2, antes do tempo 3.',
      lanes: { hhc: 'XxXxXxXx', snare: '--X---X-', kick: 'X--XX---' } },
    { id: 'rock3', style: 'Rock', name: 'Rock com virada nos tons', bpm: 96, meter: '4/4', spb: 4, bars: 2, tip: 'No segundo compasso, desça caixa, tom 1 e surdo em semicolcheias e volte com o crash.',
      lanes: { crash1: 'X--------------- ----------------', hhc: '--x-x-x-x-x-x-x- x-x-x-x---------', tom1: '---------------- ------------xx--', snare: '----X-------X--- ----X---Xxxx----', floor: '---------------- --------------XX', kick: 'X-------X-x----- X-------x---x---' } },
    { id: 'pop1', style: 'Pop', name: 'Pop dançante (bumbo em todos os tempos)', bpm: 118, meter: '4/4', spb: 2, bars: 1, tip: 'Abra o chimbal nos contratempos; ele fecha sozinho no tempo seguinte.',
      lanes: { hho: '-x-x-x-x', hhc: 'x-x-x-x-', snare: '--X---X-', kick: 'X-X-X-X-' } },
    { id: 'pop2', style: 'Pop', name: 'Pop moderno', bpm: 92, meter: '4/4', spb: 4, bars: 1, tip: 'O bumbo foge do tempo na última semicolcheia do 2 e no contratempo do 3.',
      lanes: { hhc: 'X-x-X-x-X-x-X-x-', snare: '----X-------X---', kick: 'X------x--x-----' } },
    { id: 'pop3', style: 'Pop', name: 'Balada em 6/8', bpm: 56, meter: '6/8', spb: 3, bars: 1, tip: 'Seis colcheias no chimbal; a caixa cai na quarta.',
      lanes: { hhc: 'XxxXxx', snare: '---X--', kick: 'X----x' } },
    { id: 'blues1', style: 'Blues', name: 'Shuffle', bpm: 104, meter: '4/4', spb: 3, bars: 1, tip: 'Toque a primeira e a terceira nota de cada tercina.',
      lanes: { hhc: 'X-xX-xX-xX-x', snare: '---X-----X--', kick: 'X----xX-----' } },
    { id: 'blues2', style: 'Blues', name: 'Blues lento (12/8)', bpm: 58, meter: '4/4', spb: 3, bars: 1, tip: 'Três notas por tempo no chimbal, sem pressa.',
      lanes: { hhc: 'XxxXxxXxxXxx', snare: '---X-----X--', kick: 'X-----X-x---' } },
    { id: 'blues3', style: 'Blues', name: 'Shuffle duplo do Texas', bpm: 112, meter: '4/4', spb: 3, bars: 1, tip: 'A caixa acompanha o chimbal com notas fantasmas e acentua o 2 e o 4.',
      lanes: { hhc: 'X-xX-xX-xX-x', snare: 'o-oX-oo-oX-o', kick: 'X--X--X--X--' } },
    { id: 'jazz1', style: 'Jazz', name: 'Swing na condução', bpm: 126, meter: '4/4', spb: 3, bars: 1, tip: 'O chimbal no pé marca o 2 e o 4. O bumbo quase não se ouve.',
      lanes: { ride: 'x--X-xx--X-x', hhp: '---x-----x--', kick: 'o--o--o--o--' } },
    { id: 'jazz2', style: 'Jazz', name: 'Swing com acentos da caixa', bpm: 132, meter: '4/4', spb: 3, bars: 2, tip: 'Mantenha a condução firme enquanto a caixa conversa.',
      lanes: { ride: 'x--X-xx--X-x x--X-xx--X-x', snare: '-----o------ --o-----x---', hhp: '---x-----x-- ---x-----x--', kick: 'o--o--o--o-- o--o--o--o-x' } },
    { id: 'jazz3', style: 'Jazz', name: 'Valsa jazz', bpm: 138, meter: '3/4', spb: 3, bars: 1, tip: 'Três tempos por compasso; o pé esquerdo marca o 2.',
      lanes: { ride: 'X--x-xx--', hhp: '---x-----', kick: 'x--------' } },
    { id: 'funk1', style: 'Funk', name: 'Funk com notas fantasmas', bpm: 94, meter: '4/4', spb: 4, bars: 1, tip: 'As notas fantasmas da caixa são bem fracas (segure a tecla de toque leve).',
      lanes: { hhc: 'X-x-X-x-X-x-X-x-', snare: '----X--o-o--X--o', kick: 'X-x-------x--x--' } },
    { id: 'funk2', style: 'Funk', name: 'Funk em 16 com chimbal aberto', bpm: 98, meter: '4/4', spb: 4, bars: 1, tip: 'Semicolcheias contínuas, com uma abertura antes do tempo 3.',
      lanes: { hho: '------x---------', hhc: 'XxxxXx--XxxxXxxx', snare: '----X-------X---', kick: 'X--x------xx----' } },
    { id: 'funk3', style: 'Funk', name: 'Groove linear', bpm: 88, meter: '4/4', spb: 4, bars: 1, tip: 'Nunca duas peças ao mesmo tempo: pense em uma só melodia.',
      lanes: { hhc: '--xx--x---xx--x-', snare: '-o--X--o----X--o', kick: 'X----x--Xx---x--' } },
    { id: 'metal1', style: 'Metal', name: 'Bumbo duplo contínuo', bpm: 120, meter: '4/4', spb: 4, bars: 1, tip: 'Alterne as duas teclas do bumbo (V e B por padrão).',
      lanes: { china: 'X---X---X---X---', snare: '----X-------X---', kick: 'xxxxxxxxxxxxxxxx' } },
    { id: 'metal2', style: 'Metal', name: 'Galope', bpm: 128, meter: '4/4', spb: 4, bars: 1, tip: 'Uma colcheia e duas semicolcheias no bumbo, como um cavalo correndo.',
      lanes: { hho: 'X---X---X---X---', snare: '----X-------X---', kick: 'x-xxx-xxx-xxx-xx' } },
    { id: 'metal3', style: 'Metal', name: 'Thrash', bpm: 176, meter: '4/4', spb: 2, bars: 1, tip: 'Bumbo no tempo e caixa no contratempo, sem parar.',
      lanes: { hhc: 'X-X-X-X-', snare: '-X-X-X-X', kick: 'X-X-X-X-' } },
    { id: 'metal4', style: 'Metal', name: 'Blast beat', bpm: 140, meter: '4/4', spb: 4, bars: 1, tip: 'Comece bem abaixo do andamento original e suba aos poucos.',
      lanes: { ride: 'X-x-X-x-X-x-X-x-', snare: '-x-x-x-x-x-x-x-x', kick: 'x-x-x-x-x-x-x-x-' } },
    { id: 'br1', style: 'Brasil', name: 'Samba', bpm: 88, meter: '4/4', spb: 4, bars: 1, tip: 'Dois compassos de 2/4 em sequência. A caixa faz o desenho do tamborim; o bumbo imita o surdo.',
      lanes: { hhc: 'XxxxXxxxXxxxXxxx', snare: 'x-x-Xx-x-x-X-xx-', hhp: '--x---x---x---x-', kick: 'o--xX--xo--xX--x' } },
    { id: 'br2', style: 'Brasil', name: 'Samba na condução', bpm: 100, meter: '4/4', spb: 4, bars: 1, tip: 'A condução leva o balanço e o aro desenha a síncope.',
      lanes: { ride: 'x-xxx-xxx-xxx-xx', sidestick: 'x-x-xx-x-x-x-xx-', hhp: '--x---x---x---x-', kick: 'o--xX--xo--xX--x' } },
    { id: 'br3', style: 'Brasil', name: 'Bossa nova', bpm: 128, meter: '4/4', spb: 2, bars: 2, tip: 'Toque tudo suave. A mão esquerda fica no aro da caixa.',
      lanes: { hhc: 'xxxxxxxx xxxxxxxx', sidestick: 'x--x--x- --x--x--', hhp: '--x---x- --x---x-', kick: 'x--ox--o x--ox--o' } },
    { id: 'br4', style: 'Brasil', name: 'Baião', bpm: 96, meter: '4/4', spb: 4, bars: 1, tip: 'O chimbal imita o triângulo (abre no contratempo) e o bumbo faz a zabumba.',
      lanes: { hho: '--X---X---X---X-', hhc: 'xx-xxx-xxx-xxx-x', sidestick: '------x-------x-', kick: 'X--X----X--X----' } },
    { id: 'br5', style: 'Brasil', name: 'Funk carioca', bpm: 130, meter: '4/4', spb: 4, bars: 1, tip: 'O “tchu-tcha-tcha, tchu-tchu-tcha” dividido entre bumbo e caixa.',
      lanes: { hhc: 'x-x-x-x-x-x-x-x-', snare: '---X--X-----X---', kick: 'X-------X-X-----' } }
  ];
  BV.LANE_ORDER = ['crash1', 'crash2', 'china', 'splash', 'ride', 'bell', 'hho', 'hhc', 'tom1', 'tom2', 'tom3', 'snare', 'sidestick', 'floor', 'kick', 'hhp'];
  const VEL = { X: 1, x: .68, o: .3 };
  /** Texto -> {steps, notes: [{step, lane, v}]} */
  BV.parseRhythm = r => {
    const steps = BV.METERS[r.meter].beats * r.spb * r.bars, notes = [];
    for (const lane of BV.LANE_ORDER) if (r.lanes[lane]) [...r.lanes[lane].replace(/\s/g, '')].forEach((ch, step) => { if (VEL[ch]) notes.push({ step, lane, v: VEL[ch] }); });
    return { steps, notes: notes.sort((a, b) => a.step - b.step), lanes: BV.LANE_ORDER.filter(l => r.lanes[l]) };
  };
})(window.BV);
