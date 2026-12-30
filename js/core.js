/* Núcleo: espaço de nomes, barramento de eventos e armazenamento local.
   Scripts clássicos (não módulos ES) para que index.html funcione também aberto direto do disco (file://). */
window.BV = window.BV || {};
(function (BV) {
  'use strict';
  const subs = {};
  BV.on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); };
  BV.emit = (ev, data) => { for (const fn of subs[ev] || []) fn(data); };

  BV.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  BV.$ = (s, r = document) => r.querySelector(s);
  BV.$$ = (s, r = document) => [...r.querySelectorAll(s)];

  /** Cria elemento. Texto sempre via textContent (nunca HTML), pois há nomes digitados pelo usuário. */
  BV.el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k.startsWith('aria-')) { if (v != null) e.setAttribute(k, String(v)); }
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    e.append(...kids.filter(k => k != null));
    return e;
  };

  BV.store = {
    get(key, def) {
      try { const v = localStorage.getItem('bv.' + key); return v == null ? def : JSON.parse(v); } catch { return def; }
    },
    /** Retorna false se o navegador recusar (modo privado, cota cheia). */
    set(key, val) {
      try { localStorage.setItem('bv.' + key, JSON.stringify(val)); return true; } catch { return false; }
    },
    del(key) { try { localStorage.removeItem('bv.' + key); } catch { /* sem armazenamento */ } }
  };
})(window.BV);
