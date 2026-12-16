/* exportar.js: bajar la pieza para Instagram. PNG por lámina (1080 reales) y video de lámina grabando un canvas. */
'use strict';
(function (C) {
  const M = C.Motor, { el, slug, pad } = C;
  const FILTROS = { bn: 'grayscale(1) contrast(1.25) brightness(1.06)', duotono: 'grayscale(1) contrast(1.12) brightness(1.04)', color: 'none' };

  const esLaminaVideo = (lam) => lam.layers.some((l) => l.tipo === 'foto' && !l.oculta && M.esVideo(l.foto));
  // el título se acorta en un corte de palabra: que el archivo no termine en "-d"
  const corto = (s) => (s.length <= 40 ? s : s.slice(0, 41).replace(/-[^-]*$/, '').slice(0, 40));
  const base = (post) => `ccg-${post.fecha}-${corto(slug(post.titulo) || 'publicacion').replace(/-$/, '')}`;
  const nombrePNG = (post, i) => `${base(post)}-${pad(i + 1)}.png`;

  const FORMATOS = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const formatoVideo = () => (window.MediaRecorder && FORMATOS.find((f) => MediaRecorder.isTypeSupported(f))) || '';
  const extVideo = () => (/mp4/.test(formatoVideo()) ? 'mp4' : 'webm');
  const nombreVideo = (post, i) => `${base(post)}-${pad(i + 1)}.${extVideo()}`;

  // dibuja el video como object-fit:cover con el foco, dentro de la caja de la capa
  function dibujarCover(g, v, l) {
    const f = l.foto, fo = f.foco || { x: 0.5, y: 0.5 }, vw = v.videoWidth, vh = v.videoHeight; if (!vw || !vh) return;
    const k = Math.max(l.w / vw, l.h / vh), dw = vw * k, dh = vh * k, dx = l.x + (l.w - dw) * fo.x, dy = l.y + (l.h - dh) * fo.y;
    g.save(); g.beginPath(); g.rect(l.x, l.y, l.w, l.h); g.clip();
    g.filter = FILTROS[f.tratamiento || 'bn'] || 'none'; g.drawImage(v, dx, dy, dw, dh); g.filter = 'none';
    if (f.tratamiento === 'duotono') { g.globalCompositeOperation = 'multiply'; g.fillStyle = M.COL.miel; g.fillRect(l.x, l.y, l.w, l.h); }
    g.restore();
  }

  // Graba la lámina de video: fondo + video + texto, a 1080 reales. Devuelve {blob, ext}. onProgreso(0..1). signal para cancelar.
  async function exportarVideo(lam, { signal, onProgreso = () => {} } = {}) {
    const tipo = formatoVideo(); if (!tipo) throw new Error('Este navegador no puede grabar video. Probá con Chrome.');
    await M.fuentes();
    const D = M.dim(lam.fmt), fotoL = lam.layers.find((l) => l.tipo === 'foto' && !l.oculta && M.esVideo(l.foto));
    if (!fotoL) throw new Error('Esta lámina no tiene un video.');
    // texto, logo y degradé a un canvas transparente (una sola vez)
    const nodo = M.renderPieza(lam, { sinVideo: true }), caja = el('div', { style: 'position:fixed;left:-20000px;top:0' }, nodo); document.body.append(caja);
    let overlay;
    try { await M.esperarImagenes(nodo); await document.fonts.ready; overlay = await htmlToImage.toCanvas(nodo, { width: M.W, height: D.h, pixelRatio: 1, cacheBust: false }); } finally { caja.remove(); }
    if (signal && signal.aborted) throw { code: 'cancelled' };
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = M.srcVideo ? M.srcVideo(fotoL.foto) : C.urlDe(M.medioDe(fotoL.foto).assetId);
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('No se pudo leer el video.')); });
    if (!isFinite(v.duration)) { v.currentTime = 1e101; await new Promise((res) => { v.ontimeupdate = () => { v.ontimeupdate = null; res(); }; setTimeout(res, 1500); }); v.currentTime = 0; await new Promise((res) => setTimeout(res, 150)); }
    const dur = Math.min(isFinite(v.duration) && v.duration > 0 ? v.duration : 8, 30);
    const cv = document.createElement('canvas'); cv.width = M.W; cv.height = D.h; const g = cv.getContext('2d');
    const pintar = () => { g.fillStyle = lam.fondo; g.fillRect(0, 0, cv.width, cv.height); dibujarCover(g, v, fotoL); g.drawImage(overlay, 0, 0); };
    pintar();
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: tipo, videoBitsPerSecond: 6e6 }), trozos = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) trozos.push(e.data); };
    const fin = new Promise((res) => { rec.onstop = res; });
    return await new Promise((resolve, reject) => {
      let corriendo = true, timer;
      const parar = (err) => {
        if (!corriendo) return; corriendo = false; clearInterval(timer); v.pause();
        const cerrar = () => { stream.getTracks().forEach((t) => t.stop()); };
        if (err) { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { /* ya parado */ } cerrar(); reject(err); return; }
        pintar(); setTimeout(() => { try { rec.stop(); } catch (e) { /* ya parado */ } fin.then(() => { cerrar(); const t = (rec.mimeType || tipo).split(';')[0]; resolve({ blob: new Blob(trozos, { type: t }), ext: /mp4/.test(t) ? 'mp4' : 'webm' }); }); }, 120);
      };
      if (signal) signal.addEventListener('abort', () => parar({ code: 'cancelled' }));
      v.onended = () => parar();
      rec.start(250);
      v.currentTime = 0;
      v.play().then(() => {
        timer = setInterval(() => { if (!corriendo) return; pintar(); onProgreso(Math.min(1, v.currentTime / dur)); if (v.currentTime >= dur - 0.02) parar(); }, 33);
      }).catch(() => parar(new Error('El navegador no dejó reproducir el video para grabarlo.')));
    });
  }

  C.Exportar = { esLaminaVideo, nombrePNG, nombreVideo, extVideo, formatoVideo, exportarVideo, base };
})(window.CCG);
