// Confere os dados dos ritmos e do catálogo sem navegador: node tests/unit.mjs
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const root = new URL('..', import.meta.url).pathname, ctx = { navigator: {}, console, innerWidth: 1400, innerHeight: 900 }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['core', 'config', 'rhythms', 'metronome']) { if (f === 'rhythms') ctx.BV.METERS = { '4/4': { beats: 4 }, '3/4': { beats: 3 }, '6/8': { beats: 2 } }; vm.runInContext(readFileSync(root + `js/${f}.js`, 'utf8'), ctx); }
const BV = ctx.BV; let n = 0;
for (const r of BV.RHYTHMS) { const want = BV.METERS[r.meter].beats * r.spb * r.bars; for (const [lane, s] of Object.entries(r.lanes)) { const c = s.replace(/\s/g, ''); assert.equal(c.length, want, `${r.id}/${lane}: ${c.length} passos, esperado ${want}`); assert.match(c, /^[Xxo-]+$/); assert.ok(BV.PIECES[lane], lane); assert.ok(BV.LANE_ORDER.includes(lane), lane); n++; }
  const p = BV.parseRhythm(r), at = (l, s) => p.notes.some(x => x.lane === l && x.step === s); for (let s = 0; s < want; s++) { assert.ok(!(at('hhc', s) && at('hho', s)), `${r.id}: chimbal aberto e fechado juntos no passo ${s}`);
    const hands = p.notes.filter(x => x.step === s && !['kick', 'hhp'].includes(x.lane)).length; assert.ok(hands <= 2, `${r.id}: ${hands} mãos no passo ${s}`); } }
const styles = new Set(BV.RHYTHMS.map(r => r.style)); for (const s of ['Rock', 'Pop', 'Blues', 'Jazz', 'Funk', 'Metal', 'Brasil']) assert.ok(styles.has(s), s);
const packs = {}; ctx.BV.registerPack = (k, d) => { packs[k] = d; }; for (const k of [...BV.KIT_IDS, 'extras']) vm.runInContext(readFileSync(root + `samples/${k}.js`, 'utf8'), ctx);
for (const k of BV.KIT_IDS) for (const p of ['kick', 'snare', 'sidestick', 'hhc', 'hho', 'hhp', 'tom1', 'tom2', 'tom3', 'floor', 'crash1', 'crash2', 'ride', 'bell', 'splash', 'china']) assert.ok(packs[k][p]?.length, `${k} sem ${p}`);
for (const g of BV.CATALOG) for (const s of g.items) { const [k, p] = s.split(':'); assert.ok(BV.PIECES[p], s); for (const q of k === 'kit' ? BV.KIT_IDS : [k]) { const f = BV.FALLBACK[p]; assert.ok(packs[q][p] || (f && (packs[q][f] || packs[f.split(':')[0]]?.[f.split(':')[1]])), `${q} sem ${p}`); } }
const seen = new Map(); for (const k of BV.KIT_IDS) for (const [p, l] of Object.entries(packs[k])) for (const s of l) { const h = s[3].slice(200, 1200); if (seen.has(h)) assert.fail(`amostra repetida: ${k}/${p} e ${seen.get(h)}`); seen.set(h, `${k}/${p}`); }
const keys = BV.defaultPieces().flatMap(p => p.keys); assert.equal(new Set(keys).size, keys.length);
// cada kit tem cena, imagens e geometria de todas as peças desenhadas, nas duas orientações
vm.runInContext(readFileSync(root + 'js/scenes.js', 'utf8'), ctx); const img = [];
for (const k of BV.KIT_IDS) for (const o of ['land', 'port']) { const s = BV.SCENES[k][o]; img.push(`${k}-${o}.webp`, `${k}-${o}-room.webp`); assert.ok(s.room && s.box, `${k} ${o}`); for (const p of BV.defaultPieces().filter(p => !p.on)) { assert.ok(s.pieces[p.id] && s.parts[p.id], `${k} ${o} sem ${p.id}`); if (p.id !== 'kick') assert.ok(s.parts['s_' + p.id], `${k} ${o} sem ferragem de ${p.id}`); } }
img.push('extras-land.webp'); for (const k of ['pad', 'bell', 'ring', 'block', 'conga', 'tri']) assert.ok(BV.SCENES.extras.land.pieces[k] && BV.SCENES.extras.land.parts[k], 'extras sem ' + k);
const emb = JSON.parse(readFileSync(root + 'dist/bateria-virtual.html', 'utf8').match(/id="imgs">([^<]+)</)[1]); for (const f of img) assert.ok(readFileSync(root + 'img/' + f).toString('base64') === emb[f], 'dist com imagem antiga ou ausente: ' + f);
// o arquivo único precisa conter o código atual
const dist = readFileSync(root + 'dist/bateria-virtual.html', 'utf8'); for (const f of readFileSync(root + 'index.html', 'utf8').match(/js\/\w+\.js/g)) assert.ok(dist.includes(readFileSync(root + f, 'utf8')), `dist desatualizado (${f}): rode node tools/build_single.mjs`);
vm.runInContext(readFileSync(root + 'js/licencas.js', 'utf8'), ctx); assert.equal(ctx.BV.LICENCAS.md, readFileSync(root + 'LICENCAS.md', 'utf8'), 'licencas.js desatualizado'); assert.ok(dist.includes('DrumGizmo.org')); assert.ok(!/(?:src|href)="(?!data:|#)[^"]+"/.test(dist.replace(/<script[\s\S]*?<\/script>/g, '')), 'dist com referência externa');
console.log(`ok: ${BV.RHYTHMS.length} ritmos, ${n} linhas, ${seen.size} amostras únicas em ${BV.KIT_IDS.length} kits`);
