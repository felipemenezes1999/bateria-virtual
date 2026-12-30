/* Músicas para tocar junto. Biblioteca: pasta conectada (Chrome/Edge no computador) e/ou arquivos guardados no navegador (IndexedDB). Nada sai do aparelho.
   A música é decodificada inteira e tocada por AudioBufferSource, no mesmo relógio da bateria: assim repetição, gravação e WAV ficam alinhados.
   Velocidade sem mudar o tom: WSOLA (recorte e sobreposição guiados por semelhança), calculado uma vez em um Worker. */
(function (BV) {
  'use strict';
  const M = BV.music = { list: [], cur: null, playing: false, busy: '', pos: 0, dir: null, dirState: 'none', peaks: null, dur: 0 };
  const EXT = /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i, MAX_MIN = 20, E = BV.engine, change = () => BV.emit('music');
  const folder = [], saved = [];
  M.framed = (() => { try { return window.top !== window && !window.top.document; } catch { return true; } })();   // dentro de outra página (visualização no Claude), o navegador bloqueia a escolha de pasta
  M.canFolder = typeof window.showDirectoryPicker === 'function' && !M.framed;

  /* ---------- armazenamento ---------- */
  let dbp = null;
  const db = () => (dbp = dbp || new Promise((ok, no) => {
    const r = indexedDB.open('bateria-musicas', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); };
  }));
  const tx = async (store, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('Falha no armazenamento.')); }); };

  const title = n => n.replace(/^.*\//, '').replace(EXT, '').replace(/_/g, ' ');
  const sort = () => { const by = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }); M.list = [...folder.sort(by), ...saved.sort(by)]; if (M.cur) { const c = M.list.find(s => s.id === M.cur.id); if (c) M.cur = c; } };

  /* ---------- pasta conectada ---------- */
  M.pickFolder = async () => {
    let h; try { h = await window.showDirectoryPicker({ id: 'musicas', mode: 'read', startIn: 'music' }); } catch (e) { if (e.name !== 'AbortError') BV.toast('O navegador não deixou abrir a pasta. Use “Adicionar músicas”.'); return; }
    M.dir = h; try { await tx('kv', 'readwrite', s => s.put(h, 'dir')); } catch { BV.toast('A pasta foi aberta, mas o navegador não vai lembrar dela.'); }
    await M.scan();
  };
  /** Pede de novo o acesso a uma pasta já escolhida (exige um clique). */
  M.unlock = async () => { try { if (await M.dir.requestPermission({ mode: 'read' }) === 'granted') return M.scan(); } catch { /* recusado */ } BV.toast('Sem a permissão, a pasta continua bloqueada.'); };
  M.forget = async () => { if (M.cur && M.cur.src === 'dir') M.unload(); M.dir = null; M.dirState = 'none'; folder.length = 0; sort(); change(); try { await tx('kv', 'readwrite', s => s.delete('dir')); } catch { /* nada guardado */ } };
  let scanning = null;
  M.scan = () => (scanning = scanning || (async () => {
    const out = []; let state = 'ok';
    const walk = async (dir, path, depth) => { for await (const [n, h] of dir.entries()) { if (out.length >= 3000 || n[0] === '.') continue; if (h.kind === 'file') { if (EXT.test(n)) out.push({ id: 'dir:' + path + n, name: title(n), file: n, sub: path.replace(/\/$/, ''), src: 'dir', get: () => h.getFile() }); } else if (depth < 4) await walk(h, path + n + '/', depth + 1); } };
    try { await walk(M.dir, '', 0); } catch (e) { state = e.name === 'NotFoundError' ? 'gone' : 'locked'; }
    M.dirState = state; const key = l => l.map(s => s.id).sort().join('\n'), dif = key(folder) !== key(out); folder.splice(0, folder.length, ...out); sort(); scanning = null; if (dif || M.lastState !== state) { M.lastState = state; change(); }
  })());
  const rescan = () => { if (M.dir && M.dirState === 'ok') M.scan(); }; M.rescan = rescan;

  /* ---------- arquivos guardados no navegador ---------- */
  const keep = r => ({ id: r.id, name: title(r.name), file: r.name, sub: '', src: 'db', get: () => tx('files', 'readonly', s => s.get(r.id)).then(x => { if (!x) throw new Error('O navegador apagou esta música. Adicione de novo.'); return x.blob; }) });
  M.add = async files => {
    const ok = [...files].filter(f => EXT.test(f.name)); if (!ok.length) return BV.toast('Escolha arquivos de áudio, como MP3.'); let n = 0, fail = '';
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    for (const f of ok) {
      const id = `db:${f.name}:${f.size}`; if (saved.some(s => s.id === id)) continue;
      try { await tx('files', 'readwrite', s => s.put({ id, name: f.name, size: f.size, blob: f })); saved.push(keep({ id, name: f.name })); n++; } catch (e) { fail = e && e.name === 'QuotaExceededError' ? 'Falta espaço no navegador para guardar todas as músicas.' : 'O navegador não guardou a música. A janela pode estar em modo privado.'; break; }
    }
    sort(); change(); BV.toast(fail || (n ? (n > 1 ? n + ' músicas adicionadas.' : 'Música adicionada.') : 'Essas músicas já estavam na lista.'));
  };
  M.remove = async s => { if (M.cur && M.cur.id === s.id) M.unload(); await tx('files', 'readwrite', o => o.delete(s.id)).catch(() => {}); const i = saved.findIndex(x => x.id === s.id); if (i >= 0) saved.splice(i, 1); sort(); change(); };

  M.init = async () => {
    try {
      const recs = await tx('files', 'readonly', s => s.getAllKeys()); for (const id of recs || []) { const name = String(id).replace(/^db:/, '').replace(/:\d+$/, ''); saved.push(keep({ id, name })); }
      const h = await tx('kv', 'readonly', s => s.get('dir')); if (h && h.kind === 'directory') { M.dir = h; M.dirState = 'locked'; if (await h.queryPermission({ mode: 'read' }) === 'granted') await M.scan(); }
    } catch { /* sem IndexedDB: a lista vale só nesta sessão */ }
    sort(); change(); addEventListener('focus', rescan);
  };

  /* ---------- decodificação e velocidade ---------- */
  /** WSOLA. Roda dentro do Worker: só pode usar os próprios argumentos. */
  function stretch(ch, sr, speed) {
    const N = Math.round(sr * .05) & ~7, H = N >> 1, R = Math.round(sr * .01), len = ch[0].length, out = Math.max(1, Math.round(len / speed)), D = 8, res = ch.map(() => new Float32Array(out + N));
    const m = new Float32Array(len); for (const c of ch) for (let i = 0; i < len; i++) m[i] += c[i];
    const md = new Float32Array(Math.ceil(len / D)); for (let i = 0; i < md.length; i++) { let s = 0; for (let j = 0; j < D; j++) s += m[i * D + j] || 0; md[i] = s; }
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
    const score = (x, a, b, n, st) => { let s = 0, e = 1e-9; for (let i = 0; i < n; i += st) { const q = x[b + i] || 0; s += (x[a + i] || 0) * q; e += q * q; } return s / Math.sqrt(e); };
    let prev = 0;
    for (let k = 0; k * H < out; k++) {
      let p = Math.round((k * H + H) * speed) - H;           // alinha o centro do recorte, para as batidas não saírem adiantadas
      if (k) {                                               // procura, perto da posição ideal, o trecho que melhor continua a onda anterior
        const want = prev + H, a = Math.floor(want / D), c0 = Math.round(p / D), r = Math.ceil(R / D), n = Math.floor(H / D); let best = -1e30, bi = c0;
        for (let d = -r; d <= r; d++) { const q = c0 + d; if (q < 0) continue; const s = score(md, a, q, n, 1); if (s > best) { best = s; bi = q; } }
        best = -1e30; const mid = bi * D + want - a * D; for (let q = Math.max(0, mid - D); q <= mid + D; q++) { const s = score(m, want, q, H, 3); if (s > best) { best = s; p = q; } }
      }
      for (let c = 0; c < ch.length; c++) { const x = ch[c], y = res[c], o = k * H; for (let i = 0; i < N; i++) y[o + i] += (x[p + i] || 0) * (k === 0 && i < H ? 1 : win[i]); }
      prev = p;
    }
    return res.map(r => r.slice(0, out));
  }
  M._stretch = stretch;
  let raw = { id: null, buf: null }, slow = { key: '', buf: null }, shown = '';
  const toBuf = (ch, sr) => { const b = E.ctx.createBuffer(ch.length, ch[0].length, sr); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; };
  const runStretch = (buf, speed) => new Promise((ok, no) => {
    const ch = []; for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i).slice());
    const url = URL.createObjectURL(new Blob([`const f=${stretch};onmessage=e=>{const r=f(e.data.ch,e.data.sr,e.data.s);postMessage(r,r.map(x=>x.buffer))}`], { type: 'text/javascript' })), w = new Worker(url), end = () => { w.terminate(); URL.revokeObjectURL(url); };
    w.onmessage = e => { end(); ok(toBuf(e.data, buf.sampleRate)); }; w.onerror = () => { end(); no(new Error('Não foi possível mudar a velocidade.')); }; w.postMessage({ ch, sr: buf.sampleRate, s: speed }, ch.map(c => c.buffer));
  });
  const length = blob => new Promise(ok => { const a = new Audio(), u = URL.createObjectURL(blob), end = v => { clearTimeout(t); URL.revokeObjectURL(u); ok(v); }, t = setTimeout(() => end(0), 4000); a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(0); a.src = u; });
  async function decode(song) {
    if (raw.id === song.id) return raw.buf;
    let f; try { f = await song.get(); } catch (e) { throw new Error(song.src === 'dir' ? 'Não consegui ler o arquivo. Ele pode ter sido movido, ou a pasta precisa ser liberada de novo.' : e.message); }
    const d = await length(f); if (d > MAX_MIN * 60) throw new Error(`Esta faixa passa de ${MAX_MIN} minutos e ocuparia memória demais.`);
    let b; try { b = await E.ctx.decodeAudioData(await f.arrayBuffer()); } catch { throw new Error(`Não foi possível abrir “${song.name}”. O arquivo pode estar corrompido ou protegido.`); }
    return b;
  }
  /** Áudio pronto de uma música em uma velocidade. */
  async function buffer(song, speed) { const b = await decode(song); if (Math.abs(speed - 1) < .001) return b; const key = song.id + '|' + speed; if (slow.key === key) return slow.buf; return runStretch(b, speed); }

  /* ---------- tocador ---------- */
  let out = null, node = null, job = 0;                      // node: {src, g, at, pos, speed, loop}
  const gain = () => BV.state.musicVol ** 2 * 1.1;
  const bus = () => { if (!out) { out = E.ctx.createGain(); out.gain.value = gain(); out.connect(E.g.master); } return out; };
  M.setVol = () => { if (out) out.gain.setTargetAtTime(gain(), E.ctx.currentTime, .015); };
  M.prefs = (id = M.cur && M.cur.id) => { const p = (BV.state.songs || {})[id] || {}; return { speed: BV.clamp(+p.speed || 1, .5, 1.2), a: Number.isFinite(p.a) ? p.a : null, b: Number.isFinite(p.b) ? p.b : null, loop: !!p.loop }; };
  const setPrefs = o => { BV.set({ songs: { ...BV.state.songs, [M.cur.id]: { ...M.prefs(), ...o } } }); };
  const region = () => { const p = M.prefs(); if (!p.loop) return null; const a = p.a ?? 0, b = Math.min(p.b ?? M.dur, M.dur); return b - a >= .2 ? [a, b] : null; };
  /** Fonte tocando a partir de pos (segundos da música original). Usada ao vivo, na reprodução de gravações e no WAV. */
  M.source = (ctx, dest, buf, { pos, speed, loop }, when, dur) => {
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.connect(g).connect(dest); if (loop) { src.loop = true; src.loopStart = loop[0] / speed; src.loopEnd = loop[1] / speed; }
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + .004); src.start(when, pos / speed);
    if (dur != null) { g.gain.setValueAtTime(1, Math.max(when + .004, when + dur - .01)); g.gain.linearRampToValueAtTime(0, when + dur); src.stop(when + dur + .01); } return { src, g };
  };
  const wrap = (p, l) => (l && p >= l[1] ? l[0] + (p - l[0]) % (l[1] - l[0]) : p);
  M.posAt = (t, n = node) => (n ? wrap(n.pos + Math.max(0, t - n.at) * n.speed, n.loop) : M.pos);
  M.time = () => (node ? Math.min(M.posAt(E.heardTime(0)), M.dur) : M.pos);
  M.segment = () => node && { at: node.at, pos: node.pos, speed: node.speed, loop: node.loop };
  function halt() {
    if (!node) return; const n = node, t = E.ctx.currentTime; node = null; n.src.onended = null; E.stop({ tag: 'contagem' });
    if (n.at > t) { try { n.src.stop(); } catch { /* ok */ } } else { n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, .006); n.src.stop(t + .05); } BV.emit('musicseg', { type: 'stop', at: t });
  }
  function begin(buf, count) {
    halt(); const p = M.prefs(), loop = region(); let at = E.ctx.currentTime + .06, pos = M.pos >= M.dur - .05 ? 0 : M.pos; if (loop && (pos < loop[0] || pos >= loop[1])) pos = loop[0];
    if (count) { const st = BV.state, m = BV.METERS[st.meter], six = st.meter === '6/8', n = six ? 6 : m.beats, d = 60 / st.bpm / (six ? 3 : 1); for (let i = 0; i < n; i++) E.tick(i === 0 ? 2 : six && i % 3 ? 0 : 1, at + i * d, 'contagem'); at += n * d; }
    const s = M.source(E.ctx, bus(), buf, { pos, speed: p.speed, loop }, at); node = { ...s, at, pos, speed: p.speed, loop }; M.pos = pos; M.playing = true; const me = node;
    s.src.onended = () => { if (node !== me) return; node = null; M.playing = false; M.pos = 0; BV.emit('musicseg', { type: 'stop', at: E.ctx.currentTime }); change(); }; BV.emit('musicseg', { type: 'start' });
  }
  const guard = async (msg, fn) => { const my = ++job; M.busy = msg; change(); try { return await fn(() => my === job); } catch (e) { if (my === job) BV.toast(e.message); return false; } finally { if (my === job) { M.busy = ''; change(); } } };
  M.select = async (song, play) => {
    if (M.cur && M.cur.id === song.id && shown === song.id) { if (play) return M.play(); return; }
    halt(); M.playing = false; M.cur = song; M.pos = 0; M.dur = 0; M.peaks = null; shown = ''; raw = { id: null, buf: null }; slow = { key: '', buf: null };
    const ok = await guard('Abrindo a música…', async live => {
      const b = await decode(song); if (!live()) return false; raw = { id: song.id, buf: b }; M.dur = b.duration; M.peaks = peaks(b); shown = song.id;
      const s = M.prefs().speed; if (s !== 1) { M.busy = 'Preparando a velocidade…'; change(); const x = await buffer(song, s); if (!live()) return false; slow = { key: song.id + '|' + s, buf: x }; } return true;
    });
    if (ok && play && M.cur === song) await M.play(); else if (ok === false && shown !== song.id && M.cur === song) { M.cur = null; change(); }
  };
  M.unload = () => { job++; M.busy = ''; halt(); M.playing = false; M.cur = null; M.pos = 0; M.dur = 0; shown = ''; raw = { id: null, buf: null }; slow = { key: '', buf: null }; change(); };
  const readyBuf = () => { const s = M.prefs().speed; return s === 1 ? raw.buf : slow.key === M.cur.id + '|' + s ? slow.buf : null; };
  M.play = async ({ count = BV.state.musicCount } = {}) => {
    if (!M.cur || M.busy || M.playing) return; if (shown !== M.cur.id) return M.select(M.cur, true); const s = M.cur; await E.resume(); if (BV.recorder.state === 'play') BV.recorder.pausePlay(); const b = readyBuf(); if (!b || M.playing || M.cur !== s) return; begin(b, count); change();
  };
  M.pause = () => { if (!M.playing) return; const p = M.time(); halt(); M.pos = p; M.playing = false; change(); };
  M.toggle = () => (M.playing ? M.pause() : M.play());
  M.seek = s => { if (!M.dur) return; M.pos = BV.clamp(s, 0, Math.max(0, M.dur - .05)); if (M.playing) begin(readyBuf(), false); change(); };
  M.step = d => { const l = M.list, i = l.findIndex(s => M.cur && s.id === M.cur.id); if (l.length) M.select(l[(i + d + l.length) % l.length], M.playing); };
  const replay = () => { if (M.playing) { M.pos = M.time(); begin(readyBuf(), false); } change(); };
  M.setLoop = o => {
    const p = { ...M.prefs(), ...o }; if (p.a != null && p.b != null && p.b - p.a < .2) { if ('a' in o) p.b = null; else p.a = null; } setPrefs(p); replay();
  };
  M.setSpeed = async s => {
    if (!M.cur || shown !== M.cur.id) return; s = +s.toFixed(2); if (s === M.prefs().speed) return; const song = M.cur, was = M.playing; if (was) M.pause(); setPrefs({ speed: s }); slow = { key: '', buf: null };
    const ok = await guard('Preparando a velocidade…', async live => { if (s === 1) return true; const b = await buffer(song, s); if (!live()) return false; slow = { key: song.id + '|' + s, buf: b }; return true; }); if (ok && was && M.cur === song) M.play({ count: false }); else if (ok === false && M.cur === song && M.prefs().speed === s && slow.key === '' && s !== 1 && !M.busy) { setPrefs({ speed: 1 }); change(); }
  };
  function peaks(b) { const n = 900, o = new Float32Array(n), a = b.getChannelData(0), c = b.numberOfChannels > 1 ? b.getChannelData(1) : a, w = b.length / n; let mx = 1e-6; for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = Math.floor(i * w), e = Math.floor((i + 1) * w); j < e; j += 7) { const x = (a[j] + c[j]) / 2; s += x * x; k++; } o[i] = Math.sqrt(s / Math.max(1, k)); mx = Math.max(mx, o[i]); } return o.map(x => x / mx); }

  /* ---------- música dentro das gravações ---------- */
  /** Trechos da gravação com o áudio de cada um; lança erro se a música não estiver acessível. */
  M.prepare = async m => {
    const s = M.list.find(x => x.id === m.id) || M.list.find(x => x.file === m.file); if (!s) throw new Error(`A música “${m.name}” não está na lista. Reconecte a pasta ou adicione o arquivo.`);
    const by = {}; let b0 = null; for (const g of m.segs) if (!by[g.speed]) { if (raw.id !== s.id) { b0 = b0 || await decode(s); by[g.speed] = g.speed === 1 ? b0 : await runStretch(b0, g.speed); } else by[g.speed] = await buffer(s, g.speed); }
    return m.segs.map(g => ({ g, buf: by[g.speed] }));
  };
  /** Agenda os trechos: t0 é o instante de áudio do zero da gravação e from, o ponto de partida. Devolve a função de parada. */
  M.schedule = (ctx, dest, items, t0, from = 0) => {
    const on = []; for (const { g, buf } of items) { const cut = Math.max(0, from - g.t); if (cut >= g.dur - .02) continue; const pos = wrap(g.pos + cut * g.speed, g.loop); if (pos >= buf.duration * g.speed) continue; on.push(M.source(ctx, dest, buf, { ...g, pos }, t0 + g.t + cut, g.dur - cut)); }
    return () => { const t = ctx.currentTime; for (const { src, g } of on) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .006); try { src.stop(t + .05); } catch { /* ok */ } } };
  };
  M.bus = bus; M.gain = gain;
})(window.BV);
