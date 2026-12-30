// Gera dist/bateria-virtual.html: tudo (código, fontes e amostras) em um só arquivo, para abrir com dois cliques.
// Uso: node tools/build_single.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'; import vm from 'node:vm';
const root = new URL('..', import.meta.url).pathname, rd = f => readFileSync(root + f, 'utf8'), b64 = f => readFileSync(root + f).toString('base64');
// LICENCAS.md e a licença das fontes viram dados da tela de créditos, em todas as versões
writeFileSync(root + 'js/licencas.js', '/* Gerado de LICENCAS.md por tools/build_single.mjs: não edite. */\nBV.LICENCAS = ' + JSON.stringify({ md: rd('LICENCAS.md'), ofl: rd('fonts/OFL-Barlow.txt') }).replace(/<\//g, '<\\/') + ';\n');
let html = rd('index.html');
const css = rd('css/style.css').replace(/url\(\.\.\/(fonts\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${b64(f)})`);
html = html.replace(/<link rel="manifest"[^>]*>\n/, '').replace(/href="icons\/icon.svg"/, `href="data:image/svg+xml;base64,${b64('icons/icon.svg')}"`).replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}</style>`);
const packs = []; const ctx = { BV: { registerPack: (id, d) => packs.push(`<script type="application/json" id="pack-${id}">${JSON.stringify(d)}</script>`) } }; vm.createContext(ctx);
for (const f of readdirSync(root + 'samples').filter(f => f.endsWith('.js'))) vm.runInContext(rd('samples/' + f), ctx);
packs.push(`<script type="application/json" id="imgs">${JSON.stringify(Object.fromEntries(readdirSync(root + 'img').filter(f => f.endsWith('.webp')).map(f => [f, b64('img/' + f)])))}</script>`);
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (_, f) => `<script>\n${rd(f)}</script>`).replace('<div id="toast"', () => packs.join('\n') + '\n<div id="toast"');
mkdirSync(root + 'dist', { recursive: true }); writeFileSync(root + 'dist/bateria-virtual.html', html); console.log('dist/bateria-virtual.html', (html.length / 1e6).toFixed(1), 'MB');
