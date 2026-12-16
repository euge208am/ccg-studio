/* reelmotor.js: motor de reels. Modelo del reel, dibujo de cada cuadro en un canvas de 1080 x 1920,
   sincronización de los videos, audio, Chequeo y exportación real (canvas + WebAudio -> MediaRecorder). */
'use strict';
(function (C) {
  const M = C.Motor;
  const W = 1080, H = 1920, MX = 70, U = 940, ZT = 250, ZB = 1920 - 340;
  const COL = M.COL;
  const FAMILIA = { Inter: "'Inter',Helvetica,Arial,sans-serif", Newsreader: "'Newsreader',Georgia,serif" };
  const FILT = { bn: 'grayscale(1) contrast(1.25) brightness(1.06)', duotono: 'grayscale(1) contrast(1.5) brightness(1.14)', color: 'none' };

  // estilos de texto de marca
  const ESTILOS = {
    titular: { nombre: 'Titular', font: 'Inter', peso: 700, ls: -0.04, lh: 0.9, size: 120, min: 80, max: 150, mayus: true, y: 1240, cap: 36 },
    serif: { nombre: 'Línea serif', font: 'Newsreader', peso: 200, ls: -0.01, lh: 1, size: 72, min: 56, max: 100, minus: true, y: 1130, cap: 48 },
    etiqueta: { nombre: 'Etiqueta', font: 'Inter', peso: 500, ls: 0.1, lh: 1.25, size: 28, min: 22, max: 40, mayus: true, y: 1480, cap: 32 },
  };
  const COLORES_TEXTO = [['crema', 'Crema'], ['tinta', 'Tinta'], ['miel', 'Miel']];
  const uid = () => C.uid();

  // ---------------------------------------------------------------- modelo
  const vacio = () => ({ v: 1, guion: [], clips: [], textos: [], logo: true, scrim: true, trat: 'bn', musica: null });
  function normalizar(r) {
    const b = vacio(); r = { ...b, ...(r || {}) };
    r.guion = r.guion || []; r.clips = (r.clips || []).filter((c) => c && c.mediaId); r.textos = r.textos || [];
    r.clips.forEach((c) => { c.id = c.id || uid(); c.ini = +c.ini || 0; c.fin = +c.fin || c.ini + 3; if (c.fx == null) c.fx = 0.5; c.zoom = !!c.zoom; });
    r.textos.forEach((t) => { t.id = t.id || uid(); if (!ESTILOS[t.estilo]) t.estilo = 'titular'; if (!t.color) t.color = 'crema'; t.size = t.size || ESTILOS[t.estilo].size; t.t0 = +t.t0 || 0; t.t1 = +t.t1 || t.t0 + 3; if (t.x == null) t.x = MX; if (t.y == null) t.y = ESTILOS[t.estilo].y; });
    return r;
  }
  function nuevoClip(m, max = 5) { const dur = m.tipo === 'foto' ? 3 : m.duracion > 0 ? m.duracion : 5; return { id: uid(), mediaId: m.id, ini: 0, fin: Math.max(0.5, Math.min(dur, max)), fx: 0.5, zoom: false }; }
  const durClip = (c) => Math.max(0.1, c.fin - c.ini);
  function segmentos(r) { let t = 0; return r.clips.map((c, i) => { const d = durClip(c); const s = { i, clip: c, t0: t, t1: t + d, dur: d }; t += d; return s; }); }
  const duracion = (r) => r.clips.reduce((s, c) => s + durClip(c), 0);
  function segEn(r, t) { const ss = segmentos(r); if (!ss.length) return null; return ss.find((s) => t >= s.t0 && t < s.t1) || (t >= ss[ss.length - 1].t1 ? ss[ss.length - 1] : ss[0]); }
  const colorHex = (n) => COL[n] || COL.crema;
  const medioDe = (c) => C.medio(c.mediaId);

  // ---------------------------------------------------------------- texto
  let cm; const ctxMedida = () => cm || (cm = document.createElement('canvas').getContext('2d'));
  function fuente(g, e, size) { g.font = `${e.peso} ${size}px ${FAMILIA[e.font]}`; if ('letterSpacing' in g) g.letterSpacing = (e.ls * size).toFixed(2) + 'px'; g.fontKerning = 'normal'; }
  const aplicarCaja = (e, s) => (e.mayus ? String(s).toLocaleUpperCase('es') : e.minus ? String(s).toLocaleLowerCase('es') : String(s));
  // parte el texto en líneas dentro de `ancho` y devuelve la caja
  function medir(tx) {
    const e = ESTILOS[tx.estilo], g = ctxMedida(), size = tx.size || e.size; fuente(g, e, size);
    const lineas = []; const bloques = aplicarCaja(e, tx.texto || '').split('\n');
    bloques.forEach((b) => {
      let cur = '';
      b.split(/\s+/).filter(Boolean).forEach((p) => { const prueba = cur ? cur + ' ' + p : p; if (cur && g.measureText(prueba).width > U) { lineas.push(cur); cur = p; } else cur = prueba; });
      if (cur) lineas.push(cur);
    });
    if (!lineas.length) lineas.push('');
    const w = Math.min(U, Math.max(...lineas.map((l) => g.measureText(l).width)));
    const lh = size * e.lh;
    return { lineas, w, h: lineas.length * lh, lh, size, e, desborda: lineas.some((l) => g.measureText(l).width > U + 1) };
  }
  // deja el texto dentro de márgenes de 70 y de la zona segura (250 arriba, 340 abajo)
  function acotar(tx) { const m = medir(tx); tx.x = Math.round(Math.max(MX, Math.min(W - MX - m.w, tx.x))); tx.y = Math.round(Math.max(ZT, Math.min(ZB - m.h, tx.y))); return m; }
  function dibujarTexto(g, tx, t, anim = true) {
    const m = medir(tx), e = m.e, base = M.base0(e.font, m.size, e.lh);
    const f = 0.25; let a = 1; if (anim && t < tx.t0 + f) a = (t - tx.t0) / f; else if (anim && t > tx.t1 - f) a = (tx.t1 - t) / f; a = Math.max(0, Math.min(1, a));
    g.save(); g.globalAlpha = a; fuente(g, e, m.size); g.fillStyle = colorHex(tx.color); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const dy = (1 - a) * 18;
    m.lineas.forEach((l, i) => g.fillText(l, tx.x, tx.y + dy + i * m.lh + base));
    g.restore();
  }

  // ---------------------------------------------------------------- logo
  const logos = {}; let logoSrc = null;
  async function cargarLogo(color) {
    if (logos[color]) return logos[color];
    if (!logoSrc) logoSrc = await (await fetch('assets/logo-ccg.svg')).text();
    const svg = logoSrc.replace(/currentColor/g, color).replace('<svg ', '<svg width="268" height="120" ');
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('No se pudo cargar el logo.')); });
    logos[color] = img; return img;
  }
  const LOGO = { x: MX, y: 270, w: 130, h: 130 * 120 / 268 };

  // ---------------------------------------------------------------- fuentes de video
  // una foto usada como clip: se comporta como un video quieto, así el dibujo y la exportación no cambian
  function cuadroFijo(src, alCargar) {
    const img = new Image(); let t = 0;
    Object.defineProperties(img, {
      readyState: { get: () => (img.complete && img.naturalWidth ? 4 : 0) },
      videoWidth: { get: () => img.naturalWidth }, videoHeight: { get: () => img.naturalHeight },
      currentTime: { get: () => t, set: (v) => { t = v; } },
    });
    Object.assign(img, { paused: true, play: () => Promise.resolve(), pause: () => {}, load: () => {} });
    img.addEventListener('load', () => { img.dispatchEvent(new Event('loadeddata')); img.dispatchEvent(new Event('seeked')); alCargar(); });
    img.src = src; return img;
  }
  function crearPool(onFrame) {
    const mapa = new Map();
    return {
      get(clip) {
        let v = mapa.get(clip.id);
        if (!v && (medioDe(clip) || {}).tipo === 'foto') { v = cuadroFijo(C.urlDe(medioDe(clip).assetId), () => onFrame && onFrame()); mapa.set(clip.id, v); }
        if (!v) { const med = medioDe(clip); v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = med ? C.urlDe(med.assetId) : ''; ['seeked', 'loadeddata'].forEach((ev) => v.addEventListener(ev, () => onFrame && onFrame())); mapa.set(clip.id, v); }
        return v;
      },
      podar(ids) { for (const [k, v] of mapa) if (!ids.has(k)) { v.pause(); v.removeAttribute('src'); v.load(); mapa.delete(k); } },
      pausar() { mapa.forEach((v) => v.pause()); },
      soltar() { mapa.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); }); mapa.clear(); },
      listos() { return [...mapa.values()].every((v) => v.readyState >= 2); },
    };
  }
  function sincronizar(r, t, pool, jugando) {
    const ss = segmentos(r), cur = segEn(r, t); if (!cur) return;
    pool.podar(new Set(r.clips.map((c) => c.id)));
    ss.forEach((s) => {
      const v = pool.get(s.clip);
      if (s.i === cur.i) {
        const obj = s.clip.ini + Math.max(0, Math.min(t - s.t0, s.dur - 0.02));
        if (jugando) {
          if (v.paused) { if (Math.abs(v.currentTime - obj) > 0.05) v.currentTime = obj; v.play().catch(() => {}); }
          else if (Math.abs(v.currentTime - obj) > 0.4) v.currentTime = obj;
        } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - obj) > 0.02) v.currentTime = obj; }
      } else {
        if (!v.paused) v.pause();
        if (jugando && s.i === cur.i + 1 && s.t0 - t < 1.2 && Math.abs(v.currentTime - s.clip.ini) > 0.1) v.currentTime = s.clip.ini;
      }
    });
  }

  // ---------------------------------------------------------------- cuadro
  const ease = (x) => x * x * (3 - 2 * x);
  function dibujar(g, r, t, pool, anim = true) {
    g.fillStyle = COL.tinta; g.fillRect(0, 0, W, H);
    const s = segEn(r, t);
    if (s) {
      const v = pool.get(s.clip);
      if (v.readyState >= 2 && v.videoWidth) {
        const z = s.clip.zoom ? 1 + 0.18 * ease(Math.max(0, Math.min(1, (t - s.t0) / s.dur))) : 1;
        const k = Math.max(W / v.videoWidth, H / v.videoHeight) * z, dw = v.videoWidth * k, dh = v.videoHeight * k, fx = s.clip.fx == null ? 0.5 : s.clip.fx;
        g.save(); g.filter = FILT[r.trat] || 'none'; g.drawImage(v, (W - dw) * fx, (H - dh) / 2, dw, dh); g.restore();
        if (r.trat === 'duotono') { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = COL.miel; g.fillRect(0, 0, W, H); g.restore(); }
      }
    }
    if (r.scrim) {
      let gr = g.createLinearGradient(0, H - 1000, 0, H); gr.addColorStop(0, 'rgba(17,17,17,0)'); gr.addColorStop(1, 'rgba(17,17,17,0.72)'); g.fillStyle = gr; g.fillRect(0, H - 1000, W, 1000);
      gr = g.createLinearGradient(0, 0, 0, 560); gr.addColorStop(0, 'rgba(17,17,17,0.5)'); gr.addColorStop(1, 'rgba(17,17,17,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, 560);
    }
    if (r.logo && logos[COL.crema]) g.drawImage(logos[COL.crema], LOGO.x, LOGO.y, LOGO.w, LOGO.h);
    r.textos.forEach((tx) => { if (t >= tx.t0 && t <= tx.t1 && (tx.texto || '').trim()) dibujarTexto(g, tx, t, anim); });
  }
  const precargarLogo = () => cargarLogo(COL.crema).catch(() => null);

  // ---------------------------------------------------------------- música
  function ganancia(r, t) {
    const m = r.musica; if (!m) return 0; const total = duracion(r), fade = Math.min(m.fade || 0, total);
    const f = fade > 0 && t > total - fade ? Math.max(0, (total - t) / fade) : 1; return (m.vol == null ? 0.7 : m.vol) * f;
  }

  // ---------------------------------------------------------------- Chequeo del reel
  const bbox = (tx) => { const m = medir(tx); return { x: tx.x, y: tx.y, w: m.w, h: m.h, m }; };
  const cruzan = (a, b) => a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2;
  const seg1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  // Guion y edición tienen que contar lo mismo: mismos textos y misma duración. Devuelve las diferencias en palabras.
  function difGuion(r) {
    if (!r.guion || !r.guion.length) return [];
    const out = [], nm = (s) => C.norm(String(s || '').trim()), esc = r.guion.filter((e) => (e.texto || '').trim()), tx = r.textos.filter((t) => (t.texto || '').trim());
    const faltan = esc.filter((e) => !tx.some((t) => nm(t.texto) === nm(e.texto))), sobran = tx.filter((t) => !esc.some((e) => nm(e.texto) === nm(t.texto)));
    if (faltan.length) out.push(`Faltan ${faltan.length} ${faltan.length === 1 ? 'texto' : 'textos'} del guion en la edición ("${faltan[0].texto.slice(0, 24)}").`);
    if (sobran.length) out.push(`Hay ${sobran.length} ${sobran.length === 1 ? 'texto' : 'textos'} en la edición que no ${sobran.length === 1 ? 'está' : 'están'} en el guion ("${sobran[0].texto.slice(0, 24)}").`);
    if (r.clips.length) { const dg = r.guion.reduce((s, e) => s + (+e.dur || 0), 0), de = duracion(r); if (Math.abs(dg - de) > 1) out.push(`El guion dura ${String(Math.round(dg * 10) / 10).replace('.', ',')} s y la edición ${String(Math.round(de * 10) / 10).replace('.', ',')} s.`); }
    return out;
  }
  const listaErrores = (lista) => lista.filter((x) => x.estado === 'error').map((x) => `${x.regla}: ${x.detalle}`);
  function chequear(r, prohibidas = [], extra = {}) {
    const out = [], add = (regla, estado, detalle) => out.push({ regla, estado, detalle });
    const total = duracion(r), textos = r.textos.filter((x) => (x.texto || '').trim());
    if (!r.clips.length) add('Clips', 'error', 'El reel no tiene clips. Elegí videos de Material o subí los tuyos.'); else add('Clips', 'ok', `${r.clips.length} ${r.clips.length === 1 ? 'clip' : 'clips'} en la línea de tiempo.`);
    if (r.clips.length) {
      if (total < 5) add('Duración', 'aviso', `Dura ${seg1(total)} s. Un reel de menos de 5 s se pasa rápido.`);
      else if (total > 30) add('Duración', 'aviso', `Dura ${seg1(total)} s. La regla pide hasta 30 s.`);
      else add('Duración', 'ok', `${seg1(total)} s, dentro de lo pedido (hasta 30 s).`);
    }
    const fuera = textos.filter((x) => { const b = bbox(x); return b.x < MX - 0.5 || b.x + b.w > W - MX + 0.5 || b.y < ZT - 0.5 || b.y + b.h > ZB + 0.5; });
    if (fuera.length) add('Zona segura', 'error', `Hay texto fuera de la zona segura (250 px arriba, 340 abajo, márgenes de ${MX} px): "${(fuera[0].texto || '').slice(0, 24)}".`); else add('Zona segura', 'ok', textos.length ? 'Todo el texto está dentro de la zona segura.' : 'Sin texto en pantalla.');
    const tit = textos.filter((x) => x.estilo === 'titular'), largos = tit.filter((x) => bbox(x).m.lineas.length > 3 || bbox(x).m.desborda);
    if (largos.length) add('Titular', 'error', `Un titular no entra en 3 líneas o tiene una palabra que no entra: "${(largos[0].texto || '').slice(0, 24)}". Acortalo.`);
    else if (tit.some((x) => (x.size || 120) < 80)) add('Titular', 'aviso', 'Hay un titular de menos de 80 px. En el celular se lee chico.');
    else if (tit.length) add('Titular', 'ok', 'Los titulares entran en 3 líneas o menos.');
    const cols = new Set(textos.map((x) => x.color)); add('Colores de texto', cols.size > 2 ? 'error' : 'ok', cols.size > 2 ? `Hay ${cols.size} colores de texto. El máximo es 2.` : `${cols.size} ${cols.size === 1 ? 'color' : 'colores'} de texto.`);
    const choques = []; textos.forEach((a, i) => textos.slice(i + 1).forEach((b) => { if (a.t0 < b.t1 && b.t0 < a.t1 && cruzan(bbox(a), bbox(b))) choques.push([a, b]); }));
    add('Textos superpuestos', choques.length ? 'error' : 'ok', choques.length ? `Se tocan dos textos al mismo tiempo: "${(choques[0][0].texto || '').slice(0, 20)}" y "${(choques[0][1].texto || '').slice(0, 20)}".` : 'Ningún texto se toca con otro.');
    const todo = textos.map((x) => x.texto).concat(r.guion.map((s) => s.texto)).join(' ');
    const frases = prohibidas.filter((f) => f && C.norm(todo).includes(C.norm(f)));
    if (frases.length) add('Voz', 'error', `Hay una frase prohibida: "${frases[0]}".`);
    else if (M.ccgTipeado(todo) || M.ccgTipeado(extra.caption)) add('Voz', 'error', 'Está escrito "CCG" en un texto del reel o del posteo. La marca va con el logo: sacalo o usá @ccgconstruccionessas.');
    else if (/[!¡]|[—–]|\p{Extended_Pictographic}/u.test(todo)) add('Voz', 'aviso', 'Hay signos de exclamación, rayas largas o emojis. La voz de la marca no los usa.');
    else add('Voz', 'ok', 'Sin exclamaciones, rayas largas ni emojis.');
    if (r.clips.length && !textos.length) add('Sin sonido', 'aviso', 'No hay texto en pantalla. El reel tiene que entenderse sin sonido.');
    const dif = difGuion(r); if (r.guion && r.guion.length) add('Guion y edición', dif.length ? 'aviso' : 'ok', dif.length ? dif.join(' ') + ' Usá Ajustar al guion en la pestaña Edición.' : 'La edición sigue el guion: mismos textos y misma duración.');
    add('Logo', r.logo ? 'ok' : 'aviso', r.logo ? 'Logo de 130 px, debajo de la barra de Instagram (y = ' + LOGO.y + ' px).' : 'El logo está apagado.');
    if (r.musica) { add('Música', 'ok', `${r.musica.nombre}, volumen ${Math.round((r.musica.vol == null ? 0.7 : r.musica.vol) * 100)} %, baja en los últimos ${seg1(r.musica.fade || 0)} s.`); }
    else add('Música', 'aviso', 'Sin música. El video sale sin sonido; podés sumar una canción desde Instagram.');
    return out;
  }
  const resumen = (lista) => ({ errores: lista.filter((x) => x.estado === 'error').length, avisos: lista.filter((x) => x.estado === 'aviso').length });

  // ---------------------------------------------------------------- exportación real
  const MIMES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mimeVideo = () => (window.MediaRecorder && MIMES.find((m) => MediaRecorder.isTypeSupported(m))) || '';
  const extDe = (mime) => (/mp4/.test(mime || mimeVideo()) ? 'mp4' : 'webm');
  const esperarEv = (obj, ev, ms) => new Promise((res) => { let ok = false; const f = () => { if (!ok) { ok = true; obj.removeEventListener(ev, f); res(true); } }; obj.addEventListener(ev, f); setTimeout(() => { if (!ok) { ok = true; obj.removeEventListener(ev, f); res(false); } }, ms); });

  async function exportar(r, { signal, onProgreso = () => {}, onEstado = () => {} } = {}) {
    const mime = mimeVideo(); if (!mime) throw new Error('Este navegador no puede grabar video. Probá con Chrome.');
    const total = duracion(r); if (total <= 0) throw new Error('El reel no tiene clips.');
    const cancelado = () => signal && signal.aborted;
    // el contexto de audio se crea de entrada, dentro del gesto del clic
    let ac = null; if (r.musica) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    const pool = crearPool(); let timer = 0, stream = null, rec = null, src = null;
    const limpiar = () => { clearInterval(timer); pool.soltar(); if (stream) stream.getTracks().forEach((t) => t.stop()); try { if (src) src.stop(); } catch (e) { /* ya parado */ } if (ac) ac.close().catch(() => {}); };
    try {
      onEstado('Preparando fuentes y logo');
      await M.fuentes(); await cargarLogo(COL.crema);
      let buf = null;
      if (ac && r.musica) { onEstado('Leyendo la música'); const ab = await (await fetch(C.urlDe(r.musica.assetId))).arrayBuffer(); buf = await ac.decodeAudioData(ab); }
      onEstado('Cargando los clips');
      r.clips.forEach((c) => pool.get(c));
      await Promise.all(r.clips.map(async (c) => { const v = pool.get(c); if (v.readyState < 2) { const ok = await esperarEv(v, 'loadeddata', 8000); if (!ok) throw new Error('No se pudo leer uno de los clips.'); } }));
      if (cancelado()) throw { code: 'cancelled' };
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      sincronizar(r, 0, pool, false); await esperarEv(pool.get(r.clips[0]), 'seeked', 400); await new Promise((res) => setTimeout(res, 120)); dibujar(g, r, 0, pool);
      stream = cv.captureStream(30);
      let dest = null;
      if (buf) {
        dest = ac.createMediaStreamDestination(); const gain = ac.createGain(); src = ac.createBufferSource(); src.buffer = buf; src.connect(gain); gain.connect(dest);
        const vol = r.musica.vol == null ? 0.7 : r.musica.vol, fade = Math.min(r.musica.fade || 0, total), T = ac.currentTime + 0.15;
        gain.gain.setValueAtTime(vol, T); if (fade > 0) { gain.gain.setValueAtTime(vol, T + total - fade); gain.gain.linearRampToValueAtTime(0, T + total); }
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        r.__T = T;
      }
      const trozos = []; rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 128000 });
      rec.ondataavailable = (e) => { if (e.data && e.data.size) trozos.push(e.data); };
      const parado = new Promise((res) => { rec.onstop = res; });
      onEstado('Grabando');
      return await new Promise((resolve, reject) => {
        let fin = false;
        const cerrar = (err) => {
          if (fin) return; fin = true; clearInterval(timer);
          if (err) { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { /* ya parado */ } limpiar(); reject(err); return; }
          dibujar(g, r, total, pool);
          setTimeout(() => { try { rec.stop(); } catch (e) { /* ya parado */ } parado.then(() => { const tipo = (rec.mimeType || mime).split(';')[0]; limpiar(); resolve({ blob: new Blob(trozos, { type: tipo }), ext: extDe(tipo), mime: tipo, conAudio: !!buf, duracion: total }); }); }, 150);
        };
        if (signal) signal.addEventListener('abort', () => cerrar({ code: 'cancelled' }));
        rec.start(250);
        const t0 = performance.now();
        if (ac && src) { ac.resume().catch(() => {}); try { src.start(r.__T); } catch (e) { /* sin audio */ } }
        delete r.__T;
        timer = setInterval(() => {
          if (fin) return; const t = (performance.now() - t0) / 1000;
          if (t >= total) { onProgreso(1); cerrar(); return; }
          sincronizar(r, t, pool, true); dibujar(g, r, t, pool); onProgreso(t / total);
        }, 1000 / 30);
      });
    } catch (e) { limpiar(); throw e; }
  }

  C.ReelMotor = { W, H, MX, U, ZT, ZB, ESTILOS, COLORES_TEXTO, LOGO, vacio, normalizar, nuevoClip, durClip, segmentos, duracion, segEn, medir, acotar, bbox, dibujar, dibujarTexto, crearPool, sincronizar, ganancia, chequear, difGuion, listaErrores, resumen, exportar, mimeVideo, extDe, precargarLogo, colorHex, medioDe, seg1 };
})(window.CCG);
