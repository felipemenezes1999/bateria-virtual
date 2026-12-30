/* Tela "Licenças e créditos": mostra LICENCAS.md (copiado para js/licencas.js por tools/build_single.mjs). */
(function (BV) {
  'use strict';
  const { el } = BV;
  /** Negrito, links e código de uma linha de Markdown, como nós de texto. */
  const inline = s => s.split(/(\*\*.+?\*\*|\[[^\]]+\]\([^)]+\)|`[^`]+`|https?:\/\/[^\s)]+)/).filter(Boolean).map(t => {
    const l = t.match(/^\[([^\]]+)\]\((https:[^)]+)\)$/), a = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });
    return t.startsWith('**') ? el('b', { text: t.slice(2, -2) }) : l ? a(l[2], l[1]) : /^https?:/.test(t) ? a(t, t) : t[0] === '`' ? el('code', { text: t.slice(1, -1) }) : t;
  });
  const origin = s => { const m = s.match(/^(.*?)((?:github\.com|bandshed\.net)\/\S+)$/); return m ? [...m[1].split(/(bandshed\.net\/[^\s,]+)/).filter(Boolean).map(x => (x.startsWith('bandshed') ? el('a', { href: 'http://' + x, target: '_blank', rel: 'noopener', text: x }) : x)), el('a', { href: 'https://' + m[2], target: '_blank', rel: 'noopener', text: m[2] })] : [s]; };
  function render(md) {
    const out = [];
    for (const b of md.trim().split(/\n\s*\n/)) {
      let ls = b.split('\n'); const h = ls[0].match(/^(#+) (.*)/); if (h) { if (h[1] === '##') out.push(el('h3', { text: h[2] })); ls = ls.slice(1); } if (!ls.length) continue;
      if (ls[0][0] === '|') out.push(...ls.slice(2).map(r => r.split('|').slice(1, -1).map(c => c.trim())).map(([use, lib, lic, src]) => el('div', { class: 'lib' }, el('p', {}, ...inline(lib)), el('p', {}, 'Licença: ', ...inline(lic)), el('p', { class: 'note', text: 'Usada em: ' + use }), el('p', { class: 'note' }, 'Origem: ', ...origin(src)))));
      else if (ls[0].startsWith('- ')) out.push(el('ul', {}, ...ls.map(x => el('li', {}, ...inline(x.slice(2))))));
      else if (ls[0].startsWith('> ')) out.push(el('blockquote', {}, ...inline(ls.map(x => x.slice(2)).join(' '))));
      else out.push(el('p', {}, ...inline(ls.join(' '))));
    }
    return out;
  }
  let box = null;
  BV.credits = () => {
    if (!box) {
      const x = el('button', { class: 'btn on', text: 'Fechar', onclick: () => box.close() });
      box = el('dialog', { id: 'credits', 'aria-labelledby': 'crt' }, el('header', {}, el('h2', { id: 'crt', text: 'Licenças e créditos' }), x), el('div', { class: 'txt', tabindex: '0' }, ...render(BV.LICENCAS.md), el('details', {}, el('summary', { text: 'Texto completo da licença das fontes (OFL)' }), el('pre', { text: BV.LICENCAS.ofl }))));
      box.addEventListener('click', e => { if (e.target === box) box.close(); }); document.body.append(box);
    }
    if (!box.open) box.showModal(); box.lastChild.scrollTop = 0;
  };
  BV.creditsOpen = () => !!(box && box.open);
})(window.BV);
