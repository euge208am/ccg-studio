/* reels.js: #reels/<id> (SPEC 5.5). Guion, edición en línea de tiempo con preview 9:16, música, exportación real y Aprobar. */
'use strict';
(function (C) {
  const { el, icono, aviso, abrir, confirmar, copia, fmtCorta, fmtLarga, lunesDe, sumarDias, nombreEstado, nombreTipo, hoyISO } = C;
  const R = C.ReelMotor, W = R.W, H = R.H;
  const S = { cont: null, id: null, p: null, vista: 'edicion', tab: 'propiedades', sel: null, t: 0, jugando: false, px: 70, undo: [], redo: [], zonas: true, r: {}, chat: [], chatCerrado: false, pidiendo: null, proponiendo: null, ultClave: null, ultT: 0, pool: null, audio: null, semana: '', timerGuardado: 0 };
  C.RE = S;
  const vivo = () => !!S.cont && !!S.p;
  const reel = () => S.p.reel;
  const dur = () => R.duracion(reel());
  const hayClips = () => reel().clips.length > 0;
  const s1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  const s2 = (n) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  // un clip puede ser un video o una foto quieta
  const esClip = (m) => !!m && (m.tipo === 'video' || m.tipo === 'foto');
  const FOTO_MAX = 10;
  const maxClip = (c) => { const m = C.medio(c.mediaId); if (m && m.tipo === 'foto') return FOTO_MAX; return Math.max(0.5, (m && m.duracion > 0 ? m.duracion : c.fin) - c.ini); };
  const cuantos = (ms) => { const v = ms.filter((m) => m.tipo === 'video').length, f = ms.length - v; return [v ? `${v} ${v === 1 ? 'video' : 'videos'}` : '', f ? `${f} ${f === 1 ? 'foto' : 'fotos'}` : ''].filter(Boolean).join(' y '); };

  // ---------------------------------------------------------------- guardado, deshacer
  function guardar() { if (S.p) C.guardarPost(S.p); }
  function pUndo() { if (S.r.bUndo) S.r.bUndo.disabled = !S.undo.length; if (S.r.bRedo) S.r.bRedo.disabled = !S.redo.length; }
  function snapshot(label) { S.undo.push({ label, reel: copia(reel()), caption: S.p.caption || '' }); if (S.undo.length > 60) S.undo.shift(); S.redo = []; S.ultClave = null; pUndo(); }
  function mutar(fn, parts) { fn(reel()); S.p.reel = R.normalizar(reel()); guardar(); refrescar(parts); }
  function cambiar(label, fn, o = {}) {
    const ahora = Date.now(), fusion = !!o.clave && S.ultClave === o.clave && ahora - S.ultT < 1200 && S.undo.length;
    if (!fusion) snapshot(label); S.ultClave = o.clave || null; S.ultT = ahora; mutar(fn, o.parts);
  }
  function restaurar(s, rev) { S.p.reel = R.normalizar(copia(s.reel)); S.p.caption = s.caption; S.ultClave = null; S.t = lim(S.t, 0, dur()); if (S.sel && !existe(S.sel)) S.sel = null; guardar(); refrescar(); }
  function deshacer() { if (S.jugando) pausar(); const s = S.undo.pop(); if (!s) { aviso('No hay nada para deshacer.'); return; } S.redo.push({ label: s.label, reel: copia(reel()), caption: S.p.caption || '' }); restaurar(s); aviso('Deshecho: ' + s.label + '.', 'ok', 'hist'); }
  function rehacer() { if (S.jugando) pausar(); const s = S.redo.pop(); if (!s) { aviso('No hay nada para rehacer.'); return; } S.undo.push({ label: s.label, reel: copia(reel()), caption: S.p.caption || '' }); restaurar(s); aviso('Rehecho: ' + s.label + '.', 'ok', 'hist'); }
  const existe = (sel) => (sel.tipo === 'clip' ? reel().clips.some((c) => c.id === sel.id) : sel.tipo === 'texto' ? reel().textos.some((c) => c.id === sel.id) : sel.tipo === 'musica' ? !!reel().musica : true);

  // ---------------------------------------------------------------- refresco por partes
  function refrescar(parts) {
    if (!vivo()) return; const todo = !parts; const has = (x) => todo || parts.includes(x);
    S.t = lim(S.t, 0, dur());
    if (todo) { pMesa(); return; }
    if (has('barra')) pBarra();
    if (has('tl') && S.vista === 'edicion') pTL();
    if (has('prev')) frame();
    if (has('panel')) { pTabs(); pPanel(); }
    if (has('semana')) pSemana();
    if (has('guion') && S.vista === 'guion') pGuion();
    pUndo();
  }

  // ---------------------------------------------------------------- reproductor
  function ctxCanvas() { return S.r.cv ? S.r.cv.getContext('2d') : null; }
  function frame() {
    if (!vivo() || !S.r.cv) return; const g = ctxCanvas(); if (!g) return;
    if (hayClips()) { R.sincronizar(reel(), S.t, S.pool, S.jugando); R.dibujar(g, reel(), S.t, S.pool, S.jugando); } else { g.fillStyle = '#111'; g.fillRect(0, 0, W, H); }
    if (S.r.tiempo) { S.r.tiempo.firstChild.nodeValue = s2(S.t); S.r.durTxt.textContent = ' / ' + s1(dur()) + ' s'; }
    pCursor(); pHits(); if (S.audio) ajustarAudio();
  }
  function ajustarAudio() {
    const a = S.audio; if (!a || !reel().musica) return; const m = reel().musica; a.volume = lim(R.ganancia(reel(), S.t), 0, 1);
    if (!S.jugando) { if (!a.paused) a.pause(); return; }
    if (S.t > (m.dur || 1e9)) { if (!a.paused) a.pause(); } else if (a.paused && a.readyState >= 2) a.play().catch(() => {});
    else if (Math.abs(a.currentTime - S.t) > 0.4) a.currentTime = S.t;
  }
  function prepararAudio() {
    const m = reel().musica;
    if (!m) { if (S.audio) { S.audio.pause(); S.audio = null; S.audioId = null; } return; }
    if (S.audio && S.audioId === m.assetId) return;
    if (S.audio) S.audio.pause();
    S.audio = new Audio(C.urlDe(m.assetId)); S.audioId = m.assetId; S.audio.preload = 'auto';
  }
  function reproducir() {
    if (!hayClips()) { aviso('Sumá clips para poder reproducir.', 'error'); return; }
    if (S.jugando) { pausar(); return; }
    if (S.t >= dur() - 0.03) S.t = 0;
    S.jugando = true; S.t0 = S.t; S.tIni = performance.now(); prepararAudio();
    if (S.audio) { S.audio.currentTime = S.t; S.audio.volume = lim(R.ganancia(reel(), S.t), 0, 1); S.audio.play().catch(() => {}); }
    pPlay(); bucle();
  }
  function bucle() {
    if (!S.jugando || !vivo()) return;
    const t = S.t0 + (performance.now() - S.tIni) / 1000;
    if (t >= dur()) { S.t = dur(); pausar(); return; }
    S.t = t; frame(); S.raf = requestAnimationFrame(bucle);
  }
  function pausar() { S.jugando = false; cancelAnimationFrame(S.raf); if (S.pool) S.pool.pausar(); if (S.audio) S.audio.pause(); pPlay(); frame(); }
  function ir(t) { S.t = lim(t, 0, dur()); if (S.jugando) { S.t0 = S.t; S.tIni = performance.now(); if (S.audio) S.audio.currentTime = S.t; } frame(); }
  function pPlay() { const b = S.r.play; if (!b) return; b.replaceChildren(S.jugando ? el('span', { class: 'pausa' }, el('i'), el('i')) : icono('play', 18)); b.setAttribute('aria-label', S.jugando ? 'Pausar' : 'Reproducir'); }

  // ---------------------------------------------------------------- selección
  function seleccionar(sel, o = {}) {
    S.sel = sel;
    if (sel && sel.tipo === 'texto' && !o.sinTiempo) { const tx = reel().textos.find((x) => x.id === sel.id); if (tx && (S.t < tx.t0 || S.t > tx.t1)) { if (S.jugando) pausar(); S.t = lim(tx.t0 + Math.min(0.4, (tx.t1 - tx.t0) / 2), 0, dur()); } }
    if (sel && sel.tipo === 'musica') S.tab = 'mezcla'; else if (sel) S.tab = 'propiedades';
    S.r.tl && S.r.tl.querySelectorAll('.blk').forEach((b) => b.classList.toggle('sel', !!sel && b.dataset.tipo === sel.tipo && (b.dataset.id || '') === (sel.id || '')));
    pTabs(); pPanel(); frame();
  }

  // ---------------------------------------------------------------- acciones sobre el reel
  function vincular(ids) { C.vincularMaterial(S.p, ids.filter((id) => !(S.p.media || []).includes(id))); }
  function agregarClips(ids) {
    const ms = ids.map(C.medio).filter(esClip); if (!ms.length) return;
    cambiar('Agregar clips', (r) => { ms.forEach((m) => r.clips.push(R.nuevoClip(m))); }, { parts: ['tl', 'prev', 'panel', 'barra'] });
    vincular(ms.map((m) => m.id));
    if (S.p.estado === 'idea') { S.p.estado = 'diseno'; guardar(); }
    if (!S.vista || S.vista === 'edicion') pMesa(); else refrescar();
  }
  async function elegirClips() {
    const ya = reel().clips.map((c) => c.mediaId);
    const ids = await C.GEapi.elegirMaterial({ titulo: 'Elegir videos o fotos', filtro: 'todo', multiple: true, elegidos: [], ok: 'Agregar al reel' });
    if (!ids || !ids.length) return; void ya; agregarClips(ids);
  }
  async function subirVideos(files) {
    files = [...files].filter(Boolean); if (!files.length) return;
    if (!C.cap.assets) { C.avisoDialogo('No se pueden subir videos acá', 'Para subir material hace falta abrir la herramienta desde su link en Claude, con permiso de edición.'); return; }
    const filas = files.map((f) => ({ f, st: el('span', { class: 'mu' }, 'En espera') }));
    const cuerpo = el('div', { class: 'bj-lista' }, filas.map((x) => el('div', { class: 'bj-fila', style: 'grid-template-columns:minmax(0,1fr) 240px' }, el('span', { class: 'nom' }, x.f.name), x.st)));
    const dlg = abrir({ titulo: 'Subiendo videos', cuerpo: el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, cuerpo), acciones: [] });
    const ok = [];
    for (const x of filas) {
      x.st.textContent = 'Subiendo…';
      try { const m = await C.subirMaterial(x.f, { fecha: hoyISO(), subidoPor: C.usuario.nombre || '' }); if (m.tipo !== 'video') { x.st.textContent = 'No es un video'; x.st.style.color = 'var(--err)'; continue; } ok.push(m.id); x.st.textContent = 'Listo'; }
      catch (e) { x.st.textContent = (e && e.message) || 'No se pudo subir'; x.st.style.color = 'var(--err)'; }
    }
    if (!vivo()) { dlg.cerrar(); return; }
    await new Promise((res) => setTimeout(res, ok.length === filas.length ? 500 : 2500)); dlg.cerrar();
    if (ok.length) agregarClips(ok);
  }
  function pedirArchivos(accept, multiple, cb) {
    const i = el('input', { type: 'file', accept, multiple: multiple || null, style: 'position:fixed;left:-9999px' }); document.body.append(i);
    i.onchange = () => { const f = [...i.files]; i.remove(); if (f.length) cb(f); }; i.click(); setTimeout(() => { if (!i.files || !i.files.length) { /* sin elección */ } }, 0);
  }
  function dividir() {
    const r = reel(), s = R.segEn(r, S.t); if (!s || !hayClips()) return;
    const local = S.t - s.t0; if (local < 0.2 || s.dur - local < 0.2) { aviso('Poné el cursor adentro de un clip, a más de 0,2 s de los bordes.', 'error'); return; }
    const corte = s.clip.ini + local, id = C.uid();
    cambiar('Dividir clip', (rr) => { const k = rr.clips.findIndex((c) => c.id === s.clip.id); const a = rr.clips[k], b = { ...copia(a), id, ini: corte }; a.fin = corte; rr.clips.splice(k + 1, 0, b); }, { parts: ['tl', 'prev', 'panel', 'barra'] });
    seleccionar({ tipo: 'clip', id }, { sinTiempo: true });
  }
  function borrarSel() {
    const sel = S.sel; if (!sel) return;
    if (sel.tipo === 'clip') cambiar('Borrar clip', (r) => { r.clips = r.clips.filter((c) => c.id !== sel.id); }, { parts: ['tl', 'prev', 'panel', 'barra'] });
    else if (sel.tipo === 'texto') cambiar('Borrar texto', (r) => { r.textos = r.textos.filter((c) => c.id !== sel.id); }, { parts: ['tl', 'prev', 'panel', 'barra'] });
    else if (sel.tipo === 'musica') quitarMusica(); else return;
    S.sel = null; if (!hayClips()) { if (S.jugando) pausar(); pMesa(); } else { pTabs(); pPanel(); frame(); }
  }
  function agregarTexto(estilo) {
    const e = R.ESTILOS[estilo], t0 = lim(S.t, 0, Math.max(0, dur() - 0.5)), t1 = Math.min(Math.max(dur(), t0 + 2), t0 + 3);
    const tx = { id: C.uid(), estilo, texto: estilo === 'titular' ? 'Escribí el titular' : estilo === 'serif' ? 'escribí la línea' : 'Etiqueta', t0, t1: Math.max(t1, t0 + 0.5), x: R.MX, y: e.y, size: e.size, color: 'crema' };
    R.acotar(tx);
    cambiar('Agregar texto', (r) => { r.textos.push(tx); }, { parts: ['tl', 'prev', 'barra'] }); seleccionar({ tipo: 'texto', id: tx.id });
    setTimeout(() => { const t = S.r.panel && S.r.panel.querySelector('textarea[data-campo="texto"]'); if (t) { t.focus(); t.select(); } }, 30);
  }
  function alternarZoom() {
    const s = R.segEn(reel(), S.t); if (!s) return; cambiar('Zoom en el clip', (r) => { const c = r.clips.find((x) => x.id === s.clip.id); c.zoom = !c.zoom; }, { parts: ['tl', 'prev', 'panel'] });
    seleccionar({ tipo: 'clip', id: s.clip.id }, { sinTiempo: true });
  }
  function quitarMusica() { cambiar('Quitar música', (r) => { r.musica = null; }, { parts: ['tl', 'panel', 'barra'] }); prepararAudio(); }
  async function subirMusica(file) {
    if (!C.cap.assets) { C.avisoDialogo('No se puede subir música acá', 'Para subir audio hace falta abrir la herramienta desde su link en Claude, con permiso de edición.'); return; }
    if (file.size > C.LIMITE) { aviso(`Pesa ${C.fmtMB(file.size)} y el máximo es 32 MB.`, 'error'); return; }
    if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|wav|aac|ogg)$/i.test(file.name)) { aviso('Formato no admitido. Usá MP3, M4A, WAV, AAC u OGG.', 'error'); return; }
    aviso('Subiendo la música…');
    try {
      const url = URL.createObjectURL(file), a = new Audio(); a.preload = 'metadata'; a.src = url;
      const d = await new Promise((res, rej) => { a.onloadedmetadata = () => res(a.duration); a.onerror = () => rej(new Error('No se pudo leer el audio.')); });
      URL.revokeObjectURL(url);
      const up = await C.cap.assets.upload(file.type ? file : new Blob([file], { type: 'audio/mpeg' }));
      if (!vivo()) return;
      cambiar('Música', (r) => { r.musica = { assetId: up.id, nombre: file.name.replace(/\.[^.]+$/, ''), dur: isFinite(d) ? d : 0, vol: 0.7, fade: 1.5, bytes: file.size }; }, { parts: ['tl', 'panel', 'barra'] });
      prepararAudio(); aviso('Música agregada.');
    } catch (e) { aviso((e && e.message) || 'No se pudo subir la música.', 'error'); }
  }
  async function musicaEjemplo() {
    try { const b = await (await fetch('dev-media/audio/musica-ejemplo.mp3')).blob(); await subirMusica(new File([b], 'musica-ejemplo.mp3', { type: 'audio/mpeg' })); } catch (e) { aviso('No se pudo cargar la música de ejemplo.', 'error'); }
  }

  // ---------------------------------------------------------------- piezas chicas de UI
  const grupo = (titulo, abierto, ...hijos) => { const g = el('details', { class: 'grupo' }); if (abierto) g.open = true; g.append(el('summary', { class: 'lab' }, titulo), el('div', { class: 'cont' }, hijos)); return g; };
  const fila2 = (lab, c) => el('div', { class: 'fila2' }, el('span', {}, lab), c);
  const dato = (v) => el('b', {}, v);
  function rango(min, max, val, step, fmt, onIn, onFin) {
    const i = el('input', { type: 'range', min, max, step }); i.value = val; const o = el('output', {}, fmt(val));
    i.oninput = () => { o.textContent = fmt(+i.value); onIn(+i.value); }; if (onFin) i.onchange = () => onFin(+i.value);
    return el('div', { class: 'rango' }, i, o);
  }
  function interr(txt, on, fn) { const b = el('button', { class: 'sw' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': txt, onclick: () => fn(!on) }); return el('div', { class: 'interr' }, el('span', {}, txt), b); }
  const acc = (items) => el('div', { class: 'acciones' }, items.map(([t, f, dis, sub]) => el('button', { type: 'button', disabled: !!dis, onclick: f }, t, sub ? el('span', {}, sub) : null)));

  // ---------------------------------------------------------------- izquierda: la semana
  function pSemana() {
    const cab = S.r.semana; if (!cab) return; cab.replaceChildren();
    const lun = S.semana, dom = sumarDias(lun, 6), lista = C.posts().filter((p) => p.fecha >= lun && p.fecha <= dom).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.titulo.localeCompare(b.titulo));
    const ir2 = (n) => { S.semana = sumarDias(S.semana, 7 * n); pSemana(); };
    cab.append(el('div', { class: 'cab' }, el('div', {}, el('span', { class: 'lab' }, 'Semana'), el('span', {}, `${fmtCorta(lun)} al ${fmtCorta(dom)}`)), el('div', { class: 'fl' }, el('button', { type: 'button', 'aria-label': 'Semana anterior', onclick: () => ir2(-1) }, C.icG('izq')), el('button', { type: 'button', 'aria-label': 'Semana siguiente', onclick: () => ir2(1) }, C.icG('der')))));
    const L = el('div', { class: 'lista' });
    if (!lista.length) L.append(el('p', { class: 'mu', style: 'padding:16px 20px' }, 'No hay publicaciones esta semana.'));
    lista.forEach((p) => {
      const m = (p.media || []).map(C.medio).find(Boolean), lam = p.pieza && p.pieza.laminas && p.pieza.laminas[0];
      const th = el('span', { class: 'th' + (lam || m ? '' : ' vacia') });
      if (lam && lam.layers) th.append(C.Motor.miniatura({ ...lam, fmt: lam.fmt || '4:5' }, 38)); else if (m) th.style.backgroundImage = `url(${C.urlDe(m.thumbId || m.assetId)})`;
      L.append(el('button', { class: 'it' + (p.id === S.id ? ' on' : '') + (p.tipo === 'reel' ? '' : ' otra'), type: 'button', 'aria-current': p.id === S.id ? 'true' : null, onclick: () => { location.hash = `#${p.tipo === 'reel' ? 'reels' : 'generar'}/${p.id}`; } }, th,
        el('span', { class: 'tt' }, el('span', { class: 'lab' }, `${C.DIAS3[C.deISO(p.fecha).getDay()]} ${C.deISO(p.fecha).getDate()} · ${nombreTipo(p.tipo)}`), el('span', {}, p.titulo), el('span', { class: 'es' }, el('span', { class: 'tx ' + p.estado }), nombreEstado(p.estado)))));
    });
    cab.append(L);
  }

  // ---------------------------------------------------------------- barra superior
  function pBarra() {
    const b = S.r.barra; if (!b || !S.p) return; const p = S.p; b.replaceChildren();
    const tit = el('input', { type: 'text', class: 'tit-in', value: p.titulo, maxlength: 80, 'aria-label': 'Título del reel', onchange: (e) => { const v = e.target.value.trim() || 'Reel sin título'; p.titulo = v; e.target.value = v; guardar(); pSemana(); } });
    b.append(el('div', { class: 'tit' }, el('span', { class: 'lab' }, `${fmtLarga(p.fecha)} · Reel · `, el('span', { class: 'tx ' + p.estado, style: 'width:8px;height:10px;vertical-align:-1px;margin:0 4px 0 0' }), nombreEstado(p.estado)), tit), el('span', { class: 'sp' }));
    b.append(el('div', { class: 'r-dur' }, el('span', { class: 'lab' }, 'Duración'), el('b', {}, s1(dur()) + ' s')));
    const a = el('div', { class: 'acc' });
    S.r.bUndo = el('button', { class: 'ib', type: 'button', 'data-tip': 'Deshacer · ⌘Z', 'aria-label': 'Deshacer', disabled: !S.undo.length, onclick: deshacer }, C.icG('deshacer'));
    S.r.bRedo = el('button', { class: 'ib', type: 'button', 'data-tip': 'Rehacer · ⇧⌘Z', 'aria-label': 'Rehacer', disabled: !S.redo.length, onclick: rehacer }, C.icG('rehacer'));
    a.append(S.r.bUndo, S.r.bRedo, el('button', { class: 'u', type: 'button', disabled: !hayClips(), onclick: abrirExportar }, 'Exportar video'));
    if (['aprobado', 'subido'].includes(p.estado)) a.append(el('span', { class: 'mu' }, p.estado === 'subido' ? 'Subido' : 'Aprobado'), el('button', { class: 'u', type: 'button', onclick: () => { p.estado = 'diseno'; guardar(); pBarra(); pSemana(); pPanel(); aviso('Volvió a En diseño.'); } }, 'Volver a diseño'));
    else a.append(el('button', { class: 'primary', type: 'button', onclick: aprobar }, 'Aprobar'));
    b.append(a);
  }
  function pVer() {
    const V = S.r.ver; if (!V) return; V.replaceChildren();
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Vista' }, [['guion', 'Guion'], ['edicion', 'Edición']].map(([k, t]) => el('button', { type: 'button', class: k === S.vista ? 'on' : '', 'aria-pressed': k === S.vista ? 'true' : 'false', onclick: () => { if (S.jugando) pausar(); const auto = k === 'edicion' && S.vista === 'guion' && reel().guion.length && !reel().textos.length; S.vista = k; S.tab = k === 'guion' ? 'guion' : 'propiedades'; if (auto) { const tx = textosDelGuion(reel()); if (tx.length) cambiar('Textos desde el guion', (rr) => { rr.textos = tx; }, { parts: [] }); } pMesa(); } }, t)));
    V.append(el('div', { style: 'display:flex;align-items:center;gap:10px' }, el('span', {}, 'Vista'), seg));
    if (S.vista === 'edicion' && hayClips()) {
      const i = el('input', { type: 'checkbox', onchange: () => { S.zonas = i.checked; if (S.r.tel) S.r.tel.classList.toggle('seguras', S.zonas); } }); i.checked = S.zonas; V.append(el('label', {}, i, 'Zonas seguras'));
    }
    V.append(el('span', { class: 'sp' }));
    const dif = S.vista === 'edicion' ? R.difGuion(reel()) : [], mat = material();
    // un solo cartel: si falta material se ofrece cómo resolverlo; si sobra o no coincide, ajustar
    if (S.vista === 'edicion' && mat.corto) {
      const hasta = Math.floor(mat.disp * 10) / 10;
      V.append(el('span', { class: 'dif-guion', role: 'status' }, `El guion dura ${s1(mat.T)} s y el material alcanza para ${s1(hasta)} s.`,
        fotosSueltas().length ? el('button', { class: 'u', type: 'button', onclick: usarFotos }, 'Usar las fotos como clips') : el('button', { class: 'u', type: 'button', onclick: elegirClips }, 'Sumar videos o fotos'),
        el('button', { class: 'u', type: 'button', onclick: acortarGuion }, `Acortar el guion a ${s1(hasta)} s`)));
    } else if (dif.length) V.append(el('span', { class: 'dif-guion', role: 'status' }, 'No coincide con el guion. ' + dif[0], el('button', { class: 'u', type: 'button', onclick: ajustarAlGuion }, 'Ajustar al guion')));
    if (S.vista === 'edicion' && hayClips()) V.append(el('span', { class: 'mu' }, 'Espacio reproduce · S divide en el cursor · Suprimir borra'));
  }

  // ---------------------------------------------------------------- escena: preview 9:16 y controles
  function pEscena() {
    const E = S.r.escena; E.replaceChildren(); E.classList.toggle('grande', !!S.grande && hayClips()); S.r.cv = null; S.r.tel = null; S.r.hits = null; S.r.play = null;
    if (S.vista !== 'edicion') return;
    if (!hayClips()) { E.append(vistaVacia()); return; }
    const cv = el('canvas', { width: W, height: H, 'aria-label': 'Vista previa del reel' }), hits = el('div', { class: 'r-hit' });
    const zonas = el('div', { class: 'r-zonas', 'aria-hidden': 'true' }, el('div', { class: 'z', style: 'left:0;right:0;top:0;height:13.02%' }, el('span', { style: 'bottom:6px' }, 'Barra de Instagram')), el('div', { class: 'z', style: 'left:0;right:0;bottom:0;height:17.7%' }, el('span', { style: 'top:6px' }, 'Texto y botones')), el('div', { class: 'z m', style: 'left:0;top:13.02%;bottom:17.7%;width:6.48%' }), el('div', { class: 'z m', style: 'right:0;top:13.02%;bottom:17.7%;width:6.48%' }));
    const tel = el('div', { class: 'r-tel' + (S.zonas ? ' seguras' : '') }, cv, zonas, hits, el('div', { class: 'r-prog' }, el('i')));
    S.r.cv = cv; S.r.tel = tel; S.r.hits = hits;
    S.r.tiempo = el('div', { class: 'tiempo' }, document.createTextNode(s2(S.t)), (S.r.durTxt = el('small', {}, ' / ' + s1(dur()) + ' s')));
    S.r.play = el('button', { class: 'play', type: 'button', 'aria-label': 'Reproducir', onclick: reproducir }, icono('play', 18));
    const ctl = el('div', { class: 'r-ctl' }, S.r.tiempo, el('div', { class: 'fila' }, S.r.play, el('button', { class: 'u', type: 'button', onclick: () => ir(0) }, 'Inicio')), el('button', { class: 'u', type: 'button', onclick: () => agrandar(!S.grande) }, S.grande ? 'Achicar (Esc)' : 'Ver grande'), el('span', { class: 'mu' }, 'Arrastrá los textos en la vista previa para ubicarlos.'));
    E.append(tel, ctl); pPlay();
    hits.addEventListener('pointerdown', (e) => { if (e.target === hits) { seleccionar(null); } });
  }
  function agrandar(si) { S.grande = si; pEscena(); frame(); }
  function vistaVacia() {
    const guion = reel().guion.length, caja = el('div', { class: 'r-vacio' });
    caja.append(el('span', { class: 'lab' }, 'Reel sin clips'), el('h2', {}, 'Elegí los clips para armar el reel'),
      el('p', { class: 'mu' }, guion ? `Ya tenés un guion de ${guion} ${guion === 1 ? 'escena' : 'escenas'}. Elegí los videos que filmaste y quedan en la línea de tiempo en orden.` : 'Elegí videos de Material o subí los que filmaste. Después los ordenás, los recortás y les sumás texto y música.'),
      el('div', { class: 'acc' }, el('button', { class: 'primary', type: 'button', onclick: elegirClips }, 'Elegir clips de Material'), el('button', { class: 'sec', type: 'button', onclick: () => pedirArchivos('video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm', true, subirVideos) }, 'Subir videos'), !guion ? el('button', { class: 'u', type: 'button', onclick: () => { S.vista = 'guion'; S.tab = 'guion'; pMesa(); } }, 'Armar el guion primero') : null),
      el('p', { class: 'mu' }, 'También podés arrastrar los videos hasta acá. MP4, MOV o WebM de hasta 32 MB.'));
    const E = S.r.escena; E.ondragover = (e) => { e.preventDefault(); E.classList.add('sobre'); }; E.ondragleave = () => E.classList.remove('sobre');
    E.ondrop = (e) => { e.preventDefault(); E.classList.remove('sobre'); if (e.dataTransfer && e.dataTransfer.files.length) subirVideos(e.dataTransfer.files); };
    return caja;
  }
  // cajas de arrastre sobre los textos activos del preview
  function pHits() {
    const h = S.r.hits; if (!h) return; h.replaceChildren();
    reel().textos.forEach((tx) => {
      const activo = S.t >= tx.t0 && S.t <= tx.t1, esSel = S.sel && S.sel.tipo === 'texto' && S.sel.id === tx.id; if (!activo && !esSel) return;
      const m = R.medir(tx), b = el('div', { class: 'r-tx' + (esSel ? ' sel' : ''), 'data-id': tx.id, style: `left:${tx.x / W * 100}%;top:${tx.y / H * 100}%;width:${m.w / W * 100}%;height:${m.h / H * 100}%`, title: 'Arrastrá para mover' });
      b.addEventListener('pointerdown', (e) => gestoTextoPrev(e, tx.id)); h.append(b);
    });
    const pr = S.r.tel && S.r.tel.querySelector('.r-prog i'); if (pr) pr.style.width = (dur() ? S.t / dur() * 100 : 0) + '%';
  }
  function gestoTextoPrev(e, id) {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); const tx0 = reel().textos.find((x) => x.id === id); if (!tx0) return;
    if (S.jugando) pausar();
    seleccionar({ tipo: 'texto', id }, { sinTiempo: true }); snapshot('Mover texto');
    const rect = S.r.cv.getBoundingClientRect(), k = W / rect.width, x0 = e.clientX, y0 = e.clientY, ox = tx0.x, oy = tx0.y; let movio = false;
    const mv = (ev) => {
      movio = true; const tx = reel().textos.find((x) => x.id === id); if (!tx) return;
      tx.x = ox + (ev.clientX - x0) * k; tx.y = oy + (ev.clientY - y0) * k;
      const cx = W / 2, m = R.medir(tx); tx.x = Math.max(R.MX, Math.min(W - R.MX - m.w, tx.x)); if (Math.abs(tx.x + m.w / 2 - cx) < 10) tx.x = cx - m.w / 2; R.acotar(tx); frame();
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (!movio) { S.undo.pop(); pUndo(); } else { guardar(); } pPanel(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }

  // ---------------------------------------------------------------- línea de tiempo
  const LAB = 72;
  function pTL() {
    const wrap = S.r.tlwrap; if (!wrap) return;
    wrap.style.display = S.vista === 'edicion' && hayClips() ? 'flex' : 'none';
    const T = S.r.tl; T.replaceChildren(); if (!hayClips() || S.vista !== 'edicion') return;
    const r = reel(), px = S.px, total = dur(), ancho = Math.max(total + 4, 12) * px + 40, segs = R.segmentos(r);
    // carriles de texto: los que se pisan en el tiempo van en filas distintas
    const filas = []; const fila = {}; r.textos.slice().sort((a, b) => a.t0 - b.t0).forEach((tx) => { let k = filas.findIndex((fin) => fin <= tx.t0 + 0.001); if (k < 0) { k = filas.length; filas.push(0); } filas[k] = tx.t1; fila[tx.id] = k; });
    const nf = Math.max(1, filas.length), HF = 24;
    const carriles = [['Texto', 'txt', nf * HF + 4], ['Video', 'clip', 40], ['Zoom', 'zoom', 22], ['Logo', 'logo', 22], ['Música', 'mus', 38]];
    const nombres = el('div', { class: 'tl-nombres' }, el('div', { style: 'height:22px;border-bottom:1px solid var(--line)' }));
    carriles.forEach(([n, , h]) => nombres.append(el('div', { class: 'nom', style: `height:${h}px` }, n)));
    const pist = el('div', { class: 'tl-pistas', style: `width:${ancho}px` }); S.r.pist = pist;
    const regla = el('div', { class: 'regla' }); const paso = px >= 90 ? 1 : px >= 45 ? 2 : 5;
    for (let s = 0; s <= Math.ceil(ancho / px); s += paso) regla.append(el('b', { style: `left:${s * px}px` }, s + ' s'));
    pist.append(regla);
    let y = 22; const tops = {};
    carriles.forEach(([n, k, h]) => { tops[k] = y; pist.append(el('div', { class: 'carril', style: `top:${y}px;height:${h}px` })); y += h; });
    pist.style.height = y + 'px'; S.r.topVideo = tops.clip;
    const blk = (cls, k, l, w, txt, top, h, tipo, id) => { const b = el('div', { class: 'blk ' + cls + (S.sel && S.sel.tipo === tipo && (S.sel.id || '') === (id || '') ? ' sel' : ''), 'data-tipo': tipo, 'data-id': id || '', style: `left:${l * px}px;width:${Math.max(6, w * px)}px;top:${top}px;height:${h}px`, title: txt }, el('span', { class: 'bt' }, txt)); return b; };
    // texto
    r.textos.forEach((tx) => {
      const b = blk('txt', 'txt', tx.t0, tx.t1 - tx.t0, tx.texto || '(vacío)', tops.txt + 2 + fila[tx.id] * HF, HF - 4, 'texto', tx.id); b.append(el('i', { class: 'hd l' }), el('i', { class: 'hd r' }));
      b.addEventListener('pointerdown', (e) => gestoTexto(e, tx.id)); pist.append(b);
    });
    // video
    segs.forEach((s) => {
      const m = C.medio(s.clip.mediaId), b = blk('clip', 'clip', s.t0, s.dur, `${s.i + 1} · ${m ? m.nombre.replace(/\.[^.]+$/, '') : 'clip'} · ${s2(s.dur)} s`, tops.clip + 3, 34, 'clip', s.clip.id);
      b.append(el('i', { class: 'hd l' }), el('i', { class: 'hd r' })); b.addEventListener('pointerdown', (e) => gestoClip(e, s.clip.id)); pist.append(b);
      if (s.clip.zoom) { const z = blk('zoom', 'zoom', s.t0, s.dur, 'Zoom punch-in', tops.zoom + 2, 18, 'clip', s.clip.id); z.addEventListener('pointerdown', (e) => { e.preventDefault(); seleccionar({ tipo: 'clip', id: s.clip.id }); }); pist.append(z); }
    });
    // logo
    const lg = blk(r.logo ? 'logo' : 'ofe', 'logo', 0, total, r.logo ? 'Logo casita encendido' : 'Logo apagado, tocá para encenderlo', tops.logo + 2, 18, 'logo', ''); lg.addEventListener('pointerdown', (e) => { e.preventDefault(); seleccionar({ tipo: 'logo' }); }); pist.append(lg);
    // música
    if (r.musica) {
      const dm = Math.min(r.musica.dur || total, total), mb = blk('aud', 'mus', 0, dm, `${r.musica.nombre} · volumen ${Math.round((r.musica.vol == null ? 0.7 : r.musica.vol) * 100)} %`, tops.mus + 3, 32, 'musica', '');
      mb.prepend(el('div', { class: 'onda' })); if (r.musica.fade > 0) mb.append(el('i', { class: 'fade', style: `width:${Math.min(r.musica.fade, dm) * px}px` })); mb.addEventListener('pointerdown', (e) => { e.preventDefault(); seleccionar({ tipo: 'musica' }); }); pist.append(mb);
    } else { const vb = el('button', { class: 'tl-addm', type: 'button', style: `top:${tops.mus + 8}px`, onclick: () => { S.tab = 'mezcla'; pTabs(); pPanel(); } }, 'Sin música. Sumá una desde Mezcla'); pist.append(vb); }
    pist.append(el('div', { class: 'cursor', style: `left:${S.t * px}px` }, el('i')));
    S.r.cursor = pist.querySelector('.cursor');
    pist.addEventListener('pointerdown', (e) => { if (e.target.closest('.blk') || e.target.closest('.tl-addm')) return; if (S.jugando) pausar(); scrub(e); });
    T.append(nombres, pist);
  }
  function tDe(clientX) { const rect = S.r.pist.getBoundingClientRect(); return (clientX - rect.left) / S.px; }
  function scrub(e) {
    e.preventDefault(); ir(tDe(e.clientX));
    const mv = (ev) => ir(tDe(ev.clientX)), up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function pCursor() {
    const c = S.r.cursor; if (!c || !S.r.pist) return; c.style.left = S.t * S.px + 'px';
    if (S.jugando) { const sc = S.r.tlc, x = S.t * S.px + LAB; if (x > sc.scrollLeft + sc.clientWidth - 40 || x < sc.scrollLeft) sc.scrollLeft = Math.max(0, x - 120); }
  }
  // arrastre de un clip: en el medio reordena; en los bordes recorta
  function gestoClip(e, id) {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); if (S.jugando) pausar();
    const c0 = reel().clips.find((c) => c.id === id); if (!c0) return;
    const nodo = e.currentTarget, rect = nodo.getBoundingClientRect(), x0 = e.clientX, zona = e.clientX - rect.left < 9 ? 'l' : rect.right - e.clientX < 9 ? 'r' : 'm';
    const antes = S.sel; seleccionar({ tipo: 'clip', id }, { sinTiempo: true });
    const med = C.medio(c0.mediaId), mdur = med && med.tipo === 'foto' ? FOTO_MAX : (med && med.duracion) || c0.fin; const ini0 = c0.ini, fin0 = c0.fin, seg0 = R.segmentos(reel()).find((s) => s.clip.id === id);
    let movio = false, destino = seg0.i, guia = null;
    if (zona !== 'm') snapshot(zona === 'l' ? 'Recortar el inicio' : 'Recortar el final');
    const mv = (ev) => {
      const dx = ev.clientX - x0; if (Math.abs(dx) > 3) movio = true; if (!movio) return;
      if (zona === 'r') { const f = lim(fin0 + dx / S.px, ini0 + 0.3, mdur); mutar((r) => { r.clips.find((c) => c.id === id).fin = f; }, ['tl', 'prev', 'barra']); ir(S.t); }
      else if (zona === 'l') { const i2 = lim(ini0 + dx / S.px, 0, fin0 - 0.3); mutar((r) => { r.clips.find((c) => c.id === id).ini = i2; }, ['tl', 'prev', 'barra']); S.t = lim(seg0.t0, 0, dur()); frame(); }
      else {
        nodo.style.transform = `translateX(${dx}px)`; nodo.style.zIndex = 20; nodo.style.opacity = '.85';
        const centro = seg0.t0 + seg0.dur / 2 + dx / S.px, otros = R.segmentos(reel()).filter((s) => s.clip.id !== id);
        destino = otros.filter((s) => s.t0 + s.dur / 2 < centro).length;
        const ref = otros[destino - 1] ? otros[destino - 1].t1 : 0; if (!guia) { guia = el('div', { class: 'rt-guia' }); S.r.pist.append(guia); } guia.style.left = (ref - 0) * S.px + 'px';
        // la guía va entre los clips: después del anterior, o al principio
        guia.style.top = S.r.topVideo + 'px'; guia.style.height = '40px';
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (guia) guia.remove();
      if (zona === 'm') {
        if (movio && destino !== seg0.i) { cambiar('Ordenar clips', (r) => { const k = r.clips.findIndex((c) => c.id === id); const [x] = r.clips.splice(k, 1); r.clips.splice(destino, 0, x); }, { parts: ['tl', 'prev', 'panel'] }); }
        else { nodo.style.transform = ''; nodo.style.zIndex = ''; nodo.style.opacity = ''; if (!movio) ir(tDe(x0)); }
      } else if (movio) { guardar(); pPanel(); } else { S.undo.pop(); pUndo(); ir(tDe(x0)); }
      void antes;
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function gestoTexto(e, id) {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); if (S.jugando) pausar();
    const t0 = reel().textos.find((x) => x.id === id); if (!t0) return;
    const nodo = e.currentTarget, rect = nodo.getBoundingClientRect(), x0 = e.clientX, zona = e.clientX - rect.left < 8 ? 'l' : rect.right - e.clientX < 8 ? 'r' : 'm', a0 = t0.t0, b0 = t0.t1, total = Math.max(dur(), 1);
    seleccionar({ tipo: 'texto', id }); let movio = false, hecho = false;
    const mv = (ev) => {
      const dt = (ev.clientX - x0) / S.px; if (Math.abs(ev.clientX - x0) > 3) movio = true; if (!movio) return; if (!hecho) { snapshot(zona === 'm' ? 'Mover texto en el tiempo' : 'Cambiar duración del texto'); hecho = true; }
      mutar((r) => { const t = r.textos.find((x) => x.id === id); if (zona === 'l') t.t0 = lim(a0 + dt, 0, b0 - 0.3); else if (zona === 'r') t.t1 = lim(b0 + dt, a0 + 0.3, total); else { const d = b0 - a0, n = lim(a0 + dt, 0, Math.max(0, total - d)); t.t0 = n; t.t1 = n + d; } }, ['tl', 'prev']);
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (movio) { guardar(); pPanel(); } else ir(tDe(x0)); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function pBarraTL() {
    const b = S.r.tlbar; if (!b) return; b.replaceChildren();
    const btn = (t, f, tip) => el('button', { type: 'button', onclick: f, 'data-tip': tip || null }, t);
    b.append(el('button', { type: 'button', onclick: dividir }, 'Dividir ', el('span', { class: 'lab' }, 'S')), btn('Agregar texto', () => agregarTexto('titular')), btn('Agregar zoom', alternarZoom), btn('Sumar clips', elegirClips), btn('Importar audio', () => pedirArchivos('audio/*,.mp3,.m4a,.wav', false, (f) => subirMusica(f[0]))), el('span', { class: 'sp' }),
      el('label', { class: 'mu' }, 'Escala ', (() => { const i = el('input', { type: 'range', min: 30, max: 160, value: S.px, 'aria-label': 'Escala de la línea de tiempo' }); i.oninput = () => { S.px = +i.value; pTL(); }; return i; })()));
  }

  // ---------------------------------------------------------------- panel derecho
  const TABS = [['propiedades', 'Propiedades'], ['bloques', 'Bloques'], ['mezcla', 'Mezcla'], ['aprobar', 'Aprobar']];
  function pTabs() {
    const T = S.r.tabs; if (!T) return; T.replaceChildren();
    const lista = S.vista === 'guion' ? [['guion', 'Guion'], ['aprobar', 'Aprobar']] : TABS; if (!lista.some((x) => x[0] === S.tab)) S.tab = lista[0][0];
    const q = R.resumen(R.chequear(reel(), C.config().frasesProhibidas, { caption: S.p.caption || '' })), n = q.errores + q.avisos;
    lista.forEach(([k, n2]) => T.append(el('button', { type: 'button', class: k === S.tab ? 'on' : '', 'aria-pressed': k === S.tab ? 'true' : 'false', onclick: () => { S.tab = k; pTabs(); pPanel(); } }, n2, k === 'aprobar' && n ? el('span', { class: 'n' + (q.errores ? '' : ' av') }, String(n)) : null)));
  }
  function pPanel() {
    const P0 = S.r.panel; if (!P0) return; const sc = P0.scrollTop; P0.replaceChildren();
    ({ propiedades, bloques, mezcla, aprobarTab, guion: guionLado })[S.tab](P0); P0.scrollTop = sc;
  }
  const cab = (t, extra) => el('div', { class: 'cab' }, el('b', {}, t), extra || null);
  function propiedades(P0) {
    const sel = S.sel, r = reel();
    if (sel && sel.tipo === 'clip') {
      const c = r.clips.find((x) => x.id === sel.id); if (!c) { S.sel = null; return propiedades(P0); }
      const k = r.clips.indexOf(c), med = C.medio(c.mediaId), mdur = (med && med.duracion) || c.fin, seg = R.segmentos(r)[k];
      P0.append(cab(`Clip ${k + 1} de ${r.clips.length}`, el('button', { type: 'button', onclick: () => { S.sel = null; pMesaParcial(); } }, 'Listo')), el('p', { class: 'mu' }, med ? med.nombre : 'Clip sin material'));
      const dd = el('b', {}, s2(R.durClip(c)) + ' s');
      const act = () => { dd.textContent = s2(R.durClip(c)) + ' s'; };
      if (med && med.tipo === 'foto') P0.append(grupo('Tiempo', true, fila2('Dura', rango(0.5, FOTO_MAX, R.durClip(c), 0.1, (v) => s1(v) + ' s', (v) => { cambiar('Duración de la foto', (rr) => { const x = rr.clips.find((q) => q.id === c.id); x.fin = x.ini + v; }, { clave: 'fin:' + c.id, parts: ['tl', 'prev', 'barra'] }); })), el('p', { class: 'nota' }, 'Es una foto: queda quieta el tiempo que le pongas.')));
      else P0.append(grupo('Tiempo', true,
        fila2('Empieza en', rango(0, Math.max(0.4, mdur - 0.3), c.ini, 0.05, (v) => s2(v) + ' s', (v) => { cambiar('Recortar el inicio', (rr) => { const x = rr.clips.find((q) => q.id === c.id); x.ini = Math.min(v, x.fin - 0.3); }, { clave: 'ini:' + c.id, parts: ['tl', 'prev', 'barra'] }); act(); })),
        fila2('Termina en', rango(0.3, Math.max(0.4, mdur), c.fin, 0.05, (v) => s2(v) + ' s', (v) => { cambiar('Recortar el final', (rr) => { const x = rr.clips.find((q) => q.id === c.id); x.fin = Math.max(v, x.ini + 0.3); }, { clave: 'fin:' + c.id, parts: ['tl', 'prev', 'barra'] }); act(); })),
        fila2('Dura', dd), el('p', { class: 'nota' }, `El archivo original dura ${s2(mdur)} s.`)));
      P0.append(grupo('Imagen', true, fila2('Encuadre', rango(0, 1, c.fx == null ? 0.5 : c.fx, 0.01, (v) => Math.round(v * 100) + ' %', (v) => { cambiar('Encuadre del clip', (rr) => { rr.clips.find((q) => q.id === c.id).fx = v; }, { clave: 'fx:' + c.id, parts: ['prev'] }); })), el('p', { class: 'nota' }, 'Corre el recorte vertical sobre un video horizontal. 0 % es la izquierda, 100 % la derecha.'),
        interr('Zoom punch-in en este clip', c.zoom, (v) => { cambiar('Zoom en el clip', (rr) => { rr.clips.find((q) => q.id === c.id).zoom = v; }, { parts: ['tl', 'prev', 'panel'] }); })));
      const dentro = seg && S.t > seg.t0 + 0.2 && S.t < seg.t1 - 0.2;
      P0.append(acc([['Dividir en el cursor', dividir, !dentro, 'S'], ['Mover antes', () => moverClip(k, -1), k === 0], ['Mover después', () => moverClip(k, 1), k === r.clips.length - 1], ['Duplicar', () => cambiar('Duplicar clip', (rr) => { const x = rr.clips[k]; rr.clips.splice(k + 1, 0, { ...copia(x), id: C.uid() }); }, { parts: ['tl', 'prev', 'panel', 'barra'] })], ['Borrar clip', borrarSel, false, 'Suprimir']]));
    } else if (sel && sel.tipo === 'texto') {
      const tx = r.textos.find((x) => x.id === sel.id); if (!tx) { S.sel = null; return propiedades(P0); }
      const e = R.ESTILOS[tx.estilo]; P0.append(cab('Texto', el('button', { type: 'button', onclick: () => { S.sel = null; pMesaParcial(); } }, 'Listo')));
      const ta = el('textarea', { rows: 3, 'data-campo': 'texto', 'aria-label': 'Texto en pantalla', maxlength: 120 }); ta.value = tx.texto;
      const cnt = el('span', { class: 'mu cnt' }), ac = () => { cnt.textContent = `${ta.value.length} / ${e.cap}`; cnt.classList.toggle('mal', ta.value.length > e.cap); }; ac();
      ta.oninput = () => { ac(); cambiar('Texto en pantalla', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x.texto = ta.value; R.acotar(x); }, { clave: 'tx:' + tx.id, parts: ['tl', 'prev'] }); };
      P0.append(el('div', { class: 'campo' }, el('div', { class: 'contador' }, el('label', { class: 'lab' }, R.ESTILOS[tx.estilo].nombre), cnt), ta));
      const es = C.select(Object.entries(R.ESTILOS).map(([k, v]) => [k, v.nombre]), tx.estilo); es.setAttribute('aria-label', 'Estilo');
      es.onchange = () => cambiar('Estilo del texto', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x.estilo = es.value; x.size = R.ESTILOS[es.value].size; R.acotar(x); }, { parts: ['tl', 'prev', 'panel'] });
      const co = C.select(R.COLORES_TEXTO, tx.color); co.setAttribute('aria-label', 'Color'); co.onchange = () => cambiar('Color del texto', (rr) => { rr.textos.find((q) => q.id === tx.id).color = co.value; }, { parts: ['prev', 'barra'] });
      P0.append(grupo('Estilo', true, fila2('Estilo', es), fila2('Color', co), fila2('Tamaño', rango(e.min, e.max, tx.size, 2, (v) => v + ' px', (v) => cambiar('Tamaño del texto', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x.size = v; R.acotar(x); }, { clave: 'sz:' + tx.id, parts: ['prev'] })))));
      const total = Math.max(dur(), 1);
      P0.append(grupo('Tiempo', true, fila2('Empieza', rango(0, total, tx.t0, 0.1, (v) => s1(v) + ' s', (v) => cambiar('Tiempo del texto', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x.t0 = Math.min(v, x.t1 - 0.3); }, { clave: 't0:' + tx.id, parts: ['tl', 'prev'] }))), fila2('Termina', rango(0, total, tx.t1, 0.1, (v) => s1(v) + ' s', (v) => cambiar('Tiempo del texto', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x.t1 = Math.max(v, x.t0 + 0.3); }, { clave: 't1:' + tx.id, parts: ['tl', 'prev'] })))));
      const num = (k, min, max) => { const i = el('input', { type: 'number', min, max, step: 1, 'aria-label': k === 'x' ? 'Posición horizontal' : 'Posición vertical' }); i.value = Math.round(tx[k]); i.onchange = () => { cambiar('Posición del texto', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x[k] = +i.value || 0; R.acotar(x); }, { clave: 'pos:' + tx.id, parts: ['prev', 'panel'] }); }; return i; };
      P0.append(grupo('Posición', true, el('div', { class: 'fila-num', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' }, el('div', { class: 'num' }, el('span', { class: 'lab' }, 'X'), num('x', R.MX, W - R.MX)), el('div', { class: 'num' }, el('span', { class: 'lab' }, 'Y'), num('y', R.ZT, R.ZB))), el('p', { class: 'nota' }, 'Se mantiene dentro de la zona segura: 250 px arriba, 340 abajo y márgenes de 70 px. También podés arrastrarlo en la vista previa.'),
        el('button', { class: 'u', type: 'button', style: 'align-self:flex-start', onclick: () => cambiar('Centrar texto', (rr) => { const x = rr.textos.find((q) => q.id === tx.id); x.x = (W - R.medir(x).w) / 2; R.acotar(x); }, { parts: ['prev', 'panel'] }) }, 'Centrar horizontalmente')));
      P0.append(acc([['Duplicar', () => cambiar('Duplicar texto', (rr) => { const x = copia(rr.textos.find((q) => q.id === tx.id)); x.id = C.uid(); x.y = Math.min(R.ZB - 80, x.y + 60); R.acotar(x); rr.textos.push(x); }, { parts: ['tl', 'prev', 'panel', 'barra'] })], ['Borrar texto', borrarSel, false, 'Suprimir']]));
    } else if (sel && sel.tipo === 'logo') {
      P0.append(cab('Logo', el('button', { type: 'button', onclick: () => { S.sel = null; pMesaParcial(); } }, 'Listo')), interr('Logo casita encendido', r.logo, (v) => cambiar('Logo', (rr) => { rr.logo = v; }, { parts: ['tl', 'prev', 'panel', 'barra'] })), el('p', { class: 'nota' }, 'Va en crema a 130 px de ancho, arriba a la izquierda, debajo de la barra de Instagram. Se ve durante todo el reel.'));
    } else {
      const total = dur();
      P0.append(cab('Este reel'));
      P0.append(grupo('Duración', true, fila2('Total', dato(s1(total) + ' s')), fila2('Clips', dato(String(r.clips.length))), fila2('Textos', dato(String(r.textos.length))), el('p', { class: 'nota' }, 'La regla pide un reel de 15 a 30 s que se entienda sin sonido.')));
      const tr = C.select([['bn', 'Blanco y negro'], ['duotono', 'Duotono miel'], ['color', 'Color original']], r.trat); tr.setAttribute('aria-label', 'Tratamiento del video'); tr.onchange = () => cambiar('Tratamiento del video', (rr) => { rr.trat = tr.value; }, { parts: ['prev'] });
      P0.append(grupo('Imagen del video', true, fila2('Tratamiento', tr), interr('Degradé para leer mejor', r.scrim, (v) => cambiar('Degradé', (rr) => { rr.scrim = v; }, { parts: ['prev', 'panel'] })), interr('Logo casita', r.logo, (v) => cambiar('Logo', (rr) => { rr.logo = v; }, { parts: ['tl', 'prev', 'panel'] }))));
      P0.append(acc([['Dividir en el cursor', dividir, false, 'S'], ['Agregar texto', () => agregarTexto('titular')], ['Sumar clips', elegirClips]]), el('p', { class: 'nota', style: 'margin-top:12px' }, 'Tocá un bloque de la línea de tiempo para editarlo.'));
    }
  }
  function pMesaParcial() { pTabs(); pPanel(); S.r.tl && S.r.tl.querySelectorAll('.blk').forEach((b) => b.classList.remove('sel')); frame(); }
  function moverClip(k, d) { cambiar('Ordenar clips', (rr) => { const [x] = rr.clips.splice(k, 1); rr.clips.splice(k + d, 0, x); }, { parts: ['tl', 'prev', 'panel'] }); }
  function bloques(P0) {
    const r = reel(); P0.append(cab('Bloques'));
    if (!r.clips.length && !r.textos.length) { P0.append(el('p', { class: 'mu' }, 'Todavía no hay bloques. Sumá clips y después los textos.')); return; }
    const L = el('div', { class: 'lista-b' });
    R.segmentos(r).forEach((s) => { const m = C.medio(s.clip.mediaId); L.append(el('button', { type: 'button', class: 'bl' + (S.sel && S.sel.id === s.clip.id ? ' on' : ''), onclick: () => { seleccionar({ tipo: 'clip', id: s.clip.id }); ir(s.t0 + 0.01); } }, el('span', { class: 'tx diseno' }), el('span', { class: 't' }, `${s.i + 1} · ${m ? m.nombre.replace(/\.[^.]+$/, '') : 'clip'}`), el('span', { class: 'mu' }, `${s2(s.dur)} s`))); });
    r.textos.slice().sort((a, b) => a.t0 - b.t0).forEach((tx) => L.append(el('button', { type: 'button', class: 'bl' + (S.sel && S.sel.id === tx.id ? ' on' : ''), onclick: () => seleccionar({ tipo: 'texto', id: tx.id }) }, el('span', { class: 'tx revision' }), el('span', { class: 't' }, tx.texto || '(vacío)'), el('span', { class: 'mu' }, `${s1(tx.t0)} a ${s1(tx.t1)} s`))));
    P0.append(L, acc([['Agregar titular', () => agregarTexto('titular')], ['Agregar línea serif', () => agregarTexto('serif')], ['Agregar etiqueta', () => agregarTexto('etiqueta')]]));
  }
  function mezcla(P0) {
    const r = reel(), m = r.musica; P0.append(cab('Mezcla'));
    if (!m) {
      P0.append(el('p', { class: 'mu' }, 'Este reel no tiene música. Sumá un audio y se mezcla en el video al exportarlo.'), el('button', { class: 'sec', type: 'button', style: 'align-self:flex-start', onclick: () => pedirArchivos('audio/*,.mp3,.m4a,.wav', false, (f) => subirMusica(f[0])) }, 'Subir música'));
      if (window.CCG_DEV) P0.append(el('button', { class: 'u mu', type: 'button', style: 'align-self:flex-start', onclick: musicaEjemplo }, 'Usar música de ejemplo (sólo desarrollo)'));
      P0.append(el('p', { class: 'nota' }, 'MP3, M4A o WAV de hasta 32 MB. Usá música con licencia para redes.'));
      return;
    }
    P0.append(grupo('Música', true, fila2('Pista', dato(m.nombre)), fila2('Dura', dato(s1(m.dur || 0) + ' s')),
      fila2('Volumen', rango(0, 1, m.vol == null ? 0.7 : m.vol, 0.01, (v) => Math.round(v * 100) + ' %', (v) => cambiar('Volumen de la música', (rr) => { rr.musica.vol = v; }, { clave: 'vol', parts: ['tl'] }))),
      fila2('Fade final', rango(0, 5, m.fade || 0, 0.1, (v) => s1(v) + ' s', (v) => cambiar('Fade de la música', (rr) => { rr.musica.fade = v; }, { clave: 'fade', parts: ['tl'] }))),
      el('p', { class: 'nota' }, m.dur && m.dur < dur() ? `La música dura menos que el reel (${s1(m.dur)} s de ${s1(dur())} s): el resto queda en silencio.` : 'La música baja hasta cero en los últimos segundos y se corta al final del reel.')));
    P0.append(acc([['Cambiar el audio', () => pedirArchivos('audio/*,.mp3,.m4a,.wav', false, (f) => subirMusica(f[0]))], ['Quitar la música', quitarMusica]]));
  }
  function aprobarTab(P0) {
    const lista = R.chequear(reel(), C.config().frasesProhibidas, { caption: S.p.caption || '' }), q = R.resumen(lista); P0.append(cab('Aprobar'));
    P0.append(el('div', { class: 'estado' }, el('span', { class: 'tx ' + S.p.estado }), nombreEstado(S.p.estado)));
    const a = el('div', { class: 'apr' });
    lista.forEach((x) => a.append(el('div', { class: 'fila' + (x.estado === 'ok' ? '' : x.estado === 'error' ? ' no' : ' av') }, el('span', { class: 'ok' + (x.estado === 'ok' ? ' si' : '') }, x.estado === 'ok' ? '✓' : '!'), el('span', {}, el('b', { style: 'font-weight:500' }, x.regla + '. '), x.detalle))));
    P0.append(a, el('p', { class: 'nota' }, q.errores ? `Hay ${q.errores} ${q.errores === 1 ? 'error' : 'errores'}: si aprobás igual, te lo pregunto antes.` : q.avisos ? 'Sin errores. Los avisos no frenan la aprobación.' : 'Todo en orden para aprobar.'));
  }
  function guionLado(P0) {
    const p = S.p; P0.append(cab('Esta publicación'));
    P0.append(grupo('La idea', true, el('p', {}, p.titulo), p.nota ? el('p', { class: 'mu' }, p.nota) : el('p', { class: 'mu' }, 'Sin nota. Podés agregarla desde el Calendario.'), el('p', { class: 'mu' }, fmtCorta(p.fecha))));
    const ms = (p.media || []).map(C.medio).filter(esClip);
    P0.append(grupo('Material elegido', true, ms.length ? el('div', { class: 'gen-mat' }, ms.map((m) => el('span', { class: 'gm' }, el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: m.nombre, title: m.nombre })))) : el('p', { class: 'mu' }, 'Todavía no hay material. Elegilo en la pestaña Edición.')));
    const ta = el('textarea', { rows: 5, 'aria-label': 'Texto del posteo', placeholder: 'El texto que va con el reel en Instagram' }); ta.value = p.caption || ''; ta.oninput = () => { p.caption = ta.value; guardar(); };
    P0.append(grupo('Texto del posteo', true, ta, el('button', { class: 'u', type: 'button', style: 'align-self:flex-start', onclick: async () => { const ok = await C.copiarTexto(ta.value); aviso(ok ? 'Texto copiado.' : 'No pude copiar. Copialo a mano.', ok ? 'ok' : 'error'); } }, 'Copiar')));
    P0.append(grupo('Para tener en cuenta', false, el('p', { class: 'nota' }, 'De 15 a 30 s. Se entiende sin sonido. Una idea por escena. Voseo, sin exclamaciones ni emojis. Nada de precios, plazos ni nombres de clientes.')));
  }

  // ---------------------------------------------------------------- Guion
  function totalGuion() { return reel().guion.reduce((s, e) => s + (+e.dur || 0), 0); }
  function pGuion() {
    const G = S.r.guion; if (!G) return; G.replaceChildren(); const r = reel();
    G.style.display = S.vista === 'guion' ? 'flex' : 'none'; if (S.vista !== 'guion') return;
    const hay = C.IA.hay(), busy = !!S.proponiendo;
    G.append(el('div', { class: 'g-cab' }, el('div', {}, el('span', { class: 'lab' }, 'Guion'), el('h2', {}, r.guion.length ? `${r.guion.length} ${r.guion.length === 1 ? 'escena' : 'escenas'}, ${s1(totalGuion())} s` : 'Todavía no hay escenas')),
      el('div', { class: 'g-acc' }, hay ? el('button', { class: 'primary', type: 'button', disabled: busy, onclick: proponerGuion }, r.guion.length ? 'Proponer otro guion' : 'Proponer guion') : null, el('button', { class: 'sec', type: 'button', disabled: busy, onclick: () => cambiar('Agregar escena', (rr) => { rr.guion.push({ id: C.uid(), que: '', texto: '', dur: 3 }); }, { parts: ['guion', 'barra'] }) }, 'Agregar escena'))));
    if (busy) G.append(el('div', { class: 'nota-caja', role: 'status', style: 'display:flex;flex-direction:column;gap:10px;max-width:520px' }, el('span', {}, 'Claude está armando el guion con la idea y las reglas de la marca.'), el('div', { class: 'progreso' }, el('i')), el('button', { class: 'u', type: 'button', style: 'align-self:flex-start', onclick: () => S.proponiendo.abort() }, 'Cancelar')));
    if (S.errorGuion) G.append(el('div', { class: 'nota-caja error-caja', role: 'alert' }, S.errorGuion));
    if (!hay) G.append(el('p', { class: 'mu' }, C.IA.mensajeError({ code: 'no_ia' })));
    if (!r.guion.length && !busy) G.append(el('div', { class: 'r-vacio sin' }, el('p', {}, 'Un guion corto dice qué filmar, qué texto va en pantalla y cuánto dura cada escena. Armalo a mano o pedile una propuesta a Claude, y después lo editás.')));
    if (r.guion.length) {
      const L = el('div', { class: 'escenas' });
      r.guion.forEach((e, i) => {
        const que = el('textarea', { rows: 2, 'aria-label': `Escena ${i + 1}: qué filmar`, placeholder: 'Qué filmar. Ej: plano general de la obra, de lejos' }); que.value = e.que || ''; que.oninput = () => cambiar('Guion: qué filmar', (rr) => { rr.guion[i].que = que.value; }, { clave: 'gq' + i, parts: [] });
        const txt = el('input', { type: 'text', 'aria-label': `Escena ${i + 1}: texto en pantalla`, placeholder: 'Texto en pantalla', maxlength: 60 }); txt.value = e.texto || ''; txt.oninput = () => { cc.textContent = `${txt.value.length} / 40`; cc.classList.toggle('mal', txt.value.length > 40); cambiar('Guion: texto en pantalla', (rr) => { rr.guion[i].texto = txt.value; }, { clave: 'gt' + i, parts: [] }); };
        const cc = el('span', { class: 'mu cnt' }, `${(e.texto || '').length} / 40`); cc.classList.toggle('mal', (e.texto || '').length > 40);
        const du = el('input', { type: 'number', min: 1, max: 12, step: 0.5, 'aria-label': `Escena ${i + 1}: duración en segundos` }); du.value = e.dur; du.onchange = () => { const v = lim(+du.value || 3, 1, 12); du.value = v; cambiar('Guion: duración', (rr) => { rr.guion[i].dur = v; }, { parts: ['guion'] }); };
        L.append(el('div', { class: 'esc' }, el('span', { class: 'n' }, String(i + 1)), el('div', { class: 'campo' }, el('span', { class: 'lab' }, 'Qué filmar'), que), el('div', { class: 'campo' }, el('div', { class: 'contador' }, el('span', { class: 'lab' }, 'Texto en pantalla'), cc), txt), el('div', { class: 'campo' }, el('span', { class: 'lab' }, 'Segundos'), du),
          el('div', { class: 'ops' }, el('button', { type: 'button', 'aria-label': 'Subir escena', disabled: i === 0, onclick: () => cambiar('Ordenar escenas', (rr) => { const [x] = rr.guion.splice(i, 1); rr.guion.splice(i - 1, 0, x); }, { parts: ['guion'] }) }, C.icG('arriba')), el('button', { type: 'button', 'aria-label': 'Bajar escena', disabled: i === r.guion.length - 1, onclick: () => cambiar('Ordenar escenas', (rr) => { const [x] = rr.guion.splice(i, 1); rr.guion.splice(i + 1, 0, x); }, { parts: ['guion'] }) }, C.icG('abajo')), el('button', { type: 'button', 'aria-label': 'Borrar escena', onclick: () => cambiar('Borrar escena', (rr) => { rr.guion.splice(i, 1); }, { parts: ['guion', 'barra'] }) }, C.icG('basura')))));
      });
      G.append(L);
      const tot = totalGuion(); if (tot > 30) G.append(el('p', { class: 'mu', style: 'color:var(--err)' }, `El guion suma ${s1(tot)} s y la regla pide hasta 30 s. Acortá alguna escena.`));
      G.append(el('div', { class: 'g-acc', style: 'padding-bottom:20px' }, el('button', { class: 'sec', type: 'button', onclick: textosDesdeGuion }, 'Crear los textos en pantalla desde el guion'), el('button', { class: 'u', type: 'button', onclick: () => { S.vista = 'edicion'; S.tab = 'propiedades'; pMesa(); } }, 'Ir a la edición')));
    }
  }
  // textos en pantalla según las escenas; si el video es más corto que el guion, se reparten dentro del video
  function textosDelGuion(r) {
    const T = r.guion.reduce((n, e) => n + (+e.dur || 3), 0), d = R.duracion(r), k = r.clips.length && T > 0 ? Math.min(1, d / T) : 1, items = []; let t = 0;
    r.guion.forEach((e) => { const dd = +e.dur || 3; if ((e.texto || '').trim()) { const x = { id: C.uid(), estilo: 'titular', texto: e.texto.trim(), t0: t * k, t1: (t + dd) * k, x: R.MX, y: R.ESTILOS.titular.y, size: R.ESTILOS.titular.size, color: 'crema' }; R.acotar(x); items.push(x); } t += dd; });
    return items;
  }
  // cuánto video puede dar el material que ya está en la línea de tiempo, y si le alcanza al guion
  function material() { const r = reel(), disp = r.clips.reduce((n, c) => n + maxClip(c), 0), T = r.guion.reduce((n, e) => n + (+e.dur || 3), 0); return { disp, T, corto: hayClips() && r.guion.length > 0 && disp < T - 1 }; }
  const fotosSueltas = () => (S.p.media || []).map(C.medio).filter((m) => m && m.tipo === 'foto' && !reel().clips.some((c) => c.mediaId === m.id));
  // reparte la duración de las escenas entre los clips: estira o recorta sin pasarse de lo que dura cada archivo
  function ajustarClips(r) {
    const n = r.guion.length, m = r.clips.length; if (!n || !m) return;
    const d = r.guion.map((e) => +e.dur || 3), T = d.reduce((a, x) => a + x, 0), w = new Array(m).fill(0);
    if (m <= n) d.forEach((x, j) => { w[Math.floor(j * m / n)] += x; });
    else { const esc = r.clips.map((c, j) => Math.floor(j * n / m)); esc.forEach((i, j) => { w[j] = d[i] / esc.filter((q) => q === i).length; }); }
    const tope = r.clips.map(maxClip), t = w.map((x, k) => Math.min(x, tope[k])); let falta = T - t.reduce((a, x) => a + x, 0);
    t.forEach((x, k) => { const mas = Math.max(0, Math.min(falta, tope[k] - x)); t[k] += mas; falta -= mas; });
    r.clips.forEach((c, k) => { c.fin = c.ini + t[k]; });
  }
  function ajustarAlGuion() {
    const r = reel(); if (!r.guion.length || material().corto) return;
    cambiar('Edición desde el guion', (rr) => { ajustarClips(rr); rr.textos = textosDelGuion(rr); }, { parts: ['tl', 'prev', 'panel', 'barra'] });
    if (S.vista === 'edicion') { pVer(); }
    aviso('Listo: los textos y las duraciones siguen el guion.');
  }
  function usarFotos() { const ids = fotosSueltas().map((m) => m.id); if (!ids.length) return; agregarClips(ids); if (!material().corto) ajustarAlGuion(); else pMesa(); }
  function acortarGuion() {
    const { disp, T } = material(); if (!(disp > 0) || !(T > disp)) return; const k = disp / T;
    cambiar('Acortar el guion', (rr) => { rr.guion.forEach((e) => { e.dur = Math.max(0.5, Math.floor((+e.dur || 3) * k * 10) / 10); }); ajustarClips(rr); rr.textos = textosDelGuion(rr); }, { parts: ['tl', 'prev', 'panel', 'barra'] });
    pMesa(); aviso('Acorté el guion para que entre en el material.');
  }
  async function textosDesdeGuion() {
    const r = reel(), items = textosDelGuion(r);
    if (!items.length) { aviso('Ninguna escena tiene texto en pantalla.', 'error'); return; }
    if (r.textos.length) { const ok = await confirmar({ titulo: 'Crear los textos desde el guion', texto: `Se reemplazan los ${r.textos.length} textos que ya tiene el reel por ${items.length} del guion. Podés deshacerlo con ⌘Z.`, ok: 'Reemplazar' }); if (!ok) return; }
    cambiar('Textos desde el guion', (rr) => { rr.textos = items; }, { parts: ['barra', 'panel'] }); aviso(`Listo: ${items.length} ${items.length === 1 ? 'texto creado' : 'textos creados'}. Los ajustás en la pestaña Edición.`);
  }
  const PROMPT_REGLAS = ['Reel vertical 9:16 de 15 a 30 segundos. Se entiende sin sonido: cada escena lleva un texto corto en pantalla.', 'Una idea por escena. Escenas de 2 a 6 segundos. Empieza con un gancho y cierra con una sola acción (escribir por mensaje).', 'Voseo, frases cortas, sin exclamaciones, sin emojis, sin rayas largas. Nunca inventar precios, plazos, años, direcciones ni nombres de clientes u obras.'];
  async function proponerGuion() {
    if (S.proponiendo) return;
    if (reel().guion.length) { const ok = await confirmar({ titulo: 'Proponer otro guion', texto: 'El guion actual se reemplaza por la propuesta. Podés deshacerlo con ⌘Z.', ok: 'Proponer' }); if (!ok) return; }
    const ctl = new AbortController(); S.proponiendo = ctl; S.errorGuion = ''; pGuion();
    try {
      const cfg = C.config(), p = S.p, vids = (p.media || []).map(C.medio).filter(esClip);
      const prompt = ['TAREA: proponer_guion', 'Sos quien guiona los reels de Instagram de CCG Construcciones (@ccgconstruccionessas), una constructora de casas de barrio. Armá el guion de un reel para la publicación indicada.',
        'REGLAS:\n' + PROMPT_REGLAS.map((x) => '- ' + x).join('\n'), `VOZ: ${cfg.voz}`, `FRASES PROHIBIDAS: ${cfg.frasesProhibidas.join(' | ') || 'ninguna'}`, `PILAR: ${p.pilar || 'sin pilar'}`,
        `TITULO DE LA PUBLICACION: ${p.titulo}`, `IDEA: ${(p.nota || '').trim() || p.titulo}`, 'LA IDEA ES OBLIGATORIA: el guion cuenta exactamente esa idea y el título de la publicación. No escribas "CCG" en ningún texto: la marca va con el logo.',
        'CLIPS YA ELEGIDOS (nombre | duración):', vids.length ? vids.map((m) => `- ${m.nombre} | ${m.tipo === 'foto' ? 'foto quieta' : Math.round(m.duracion || 0) + ' s'}`).join('\n') : '- ninguno todavía',
        'Devolvé sólo JSON: {"escenas":[{"que":"qué filmar, una frase","texto":"texto en pantalla, hasta 40 caracteres","dur":3}],"caption":"texto del posteo de hasta 400 caracteres"}. De 4 a 7 escenas.'].join('\n');
      const r = await C.IA.pedir(prompt, { signal: ctl.signal }); const v = validarGuion(r);
      if (!vivo()) return; S.proponiendo = null;
      cambiar('Proponer guion', (rr) => { rr.guion = v.escenas; if (v.caption && !(S.p.caption || '').trim()) S.p.caption = v.caption; }, { parts: ['guion', 'barra', 'panel'] });
      if (v.avisos) aviso(v.avisos);
    } catch (e) {
      if (!vivo()) return; S.proponiendo = null;
      if (ctl.signal.aborted || (e && e.code === 'cancelled')) aviso('Se canceló el pedido.'); else { S.errorGuion = C.IA.mensajeError(e); if (!(e && e.code)) console.warn(e); }
      pGuion();
    }
  }
  function validarGuion(r) {
    const lista = r && Array.isArray(r.escenas) ? r.escenas : null; if (!lista) throw { code: 'invalid_json' };
    const prohib = (C.config().frasesProhibidas || []).map(C.norm).filter(Boolean), av = new Set();
    const out = lista.slice(0, 8).map((e) => {
      if (!e || typeof e !== 'object') return null; let texto = C.IA.recorta(C.IA.quitarCCG(e.texto), 40); if (prohib.some((f) => C.norm(texto).includes(f))) { texto = ''; av.add('Saqué una frase prohibida.'); }
      const que = C.IA.recorta(C.IA.quitarCCG(e.que), 160); if (!que && !texto) return null; const d = Number(e.dur);
      return { id: C.uid(), que, texto, dur: lim(isFinite(d) ? Math.round(d * 2) / 2 : 3, 1.5, 8) };
    }).filter(Boolean);
    if (!out.length) throw { code: 'invalid_json' };
    const tot = out.reduce((s, e) => s + e.dur, 0); if (tot > 30) av.add(`El guion suma ${s1(tot)} s y la regla pide hasta 30 s.`);
    return { escenas: out, caption: C.IA.recorta(C.IA.quitarCCG(r.caption), 600), avisos: [...av].join(' ') };
  }

  // ---------------------------------------------------------------- Pedile a Claude
  const ATAJOS = [['Más corto', 'Hacé los textos más cortos, sin perder la idea'], ['Otro título', 'Probá otro titular más directo'], ['Rehacer el guion', 'Armá un guion nuevo para este reel']];
  function pChat() {
    const c = S.r.chat; if (!c) return; c.replaceChildren(); c.classList.toggle('cerrado', S.chatCerrado);
    c.append(el('div', { class: 'cab' }, el('b', { onclick: () => { S.chatCerrado = !S.chatCerrado; pChat(); }, role: 'button', tabindex: '0' }, 'Pedile a Claude'), el('div', {}, el('button', { type: 'button', onclick: () => { S.chat = []; pChat(); } }, 'Nueva charla'), el('button', { type: 'button', onclick: () => { S.chatCerrado = !S.chatCerrado; pChat(); } }, S.chatCerrado ? 'Abrir' : 'Plegar'))));
    const msgs = el('div', { class: 'msgs', 'aria-live': 'polite' });
    if (!S.chat.length) msgs.append(el('div', { class: 'cl mu' }, C.IA.hay() ? 'Pedile un cambio al guion o a los textos del reel y lo aplico. Cada cambio se puede deshacer.' : C.IA.mensajeError({ code: 'no_ia' })));
    S.chat.forEach((m) => msgs.append(el('div', { class: m.de === 'yo' ? 'yo' : 'cl' + (m.error ? ' err' : '') }, m.texto, m.deshacer ? el('div', {}, el('button', { class: 'u mu', type: 'button', style: 'font-size:12px', onclick: () => { deshacer(); m.deshacer = false; pChat(); } }, 'Deshacer este cambio')) : null)));
    if (S.pidiendo) msgs.append(el('div', { class: 'cl mu' }, 'Claude está pensando… ', el('button', { class: 'u mu', type: 'button', style: 'font-size:12px', onclick: () => S.pidiendo.abort() }, 'Cancelar')));
    c.append(msgs);
    const off = !C.IA.hay() || !!S.pidiendo;
    const ta = el('textarea', { placeholder: 'Pedile un cambio al guion o a los textos', 'aria-label': 'Pedido a Claude', disabled: off, onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); enviar(); } } });
    const enviar = () => { const t = ta.value.trim(); if (t) pedirCambio(t); };
    c.append(el('div', { class: 'entrada' }, ta, el('div', { class: 'pie' }, el('div', { class: 'atajos' }, ATAJOS.map(([t, q]) => el('button', { type: 'button', disabled: off, onclick: () => pedirCambio(q, t) }, t))), el('button', { class: 'primary', type: 'button', disabled: off, onclick: enviar }, 'Enviar'))));
    msgs.scrollTop = msgs.scrollHeight;
  }
  async function pedirCambio(texto, corto) {
    if (S.pidiendo) return; const ctl = new AbortController(); S.pidiendo = ctl; S.chat.push({ de: 'yo', texto: corto || texto }); pChat();
    try {
      const cfg = C.config(), r = reel(), p = S.p;
      const json = { guion: r.guion.map((e, i) => ({ n: i + 1, que: e.que, texto: e.texto, dur: e.dur })), textos: r.textos.map((x, i) => ({ n: i + 1, estilo: x.estilo, texto: x.texto, t0: Math.round(x.t0 * 10) / 10, t1: Math.round(x.t1 * 10) / 10 })) };
      const prompt = ['TAREA: editar_reel', 'Sos quien edita un reel de Instagram de CCG Construcciones. Aplicá el pedido con los cambios mínimos y devolvé sólo lo que cambia.', 'REGLAS:\n' + PROMPT_REGLAS.map((x) => '- ' + x).join('\n'), `VOZ: ${cfg.voz}`, `FRASES PROHIBIDAS: ${cfg.frasesProhibidas.join(' | ') || 'ninguna'}`,
        `TITULO: ${p.titulo}`, `IDEA: ${(p.nota || '').trim() || 'sin nota'}`, `DURACION_TOTAL: ${s1(dur())} s`, 'REEL_JSON: ' + JSON.stringify(json), `INSTRUCCION: ${texto}`,
        'Devolvé sólo JSON: {"mensaje":"qué hiciste en una o dos frases","textos":[{"n":1,"texto":"","estilo":"titular|serif|etiqueta","t0":0,"t1":3}],"guion":[{"n":1,"texto":"","que":"","dur":3}],"escenas":[{"que":"","texto":"","dur":3}]}. En textos y guion incluí sólo lo que cambia. "escenas" sólo si pedís un guion nuevo completo.'].join('\n');
      const resp = await C.IA.pedir(prompt, { signal: ctl.signal }); if (!vivo()) return; S.pidiendo = null;
      const prohib = (cfg.frasesProhibidas || []).map(C.norm).filter(Boolean); const cl = (t, m) => { const x = C.IA.recorta(t, m); return prohib.some((f) => C.norm(x).includes(f)) ? '' : x; };
      const msg = { de: 'cl', texto: C.IA.recorta(resp.mensaje, 400) || 'Listo, apliqué el cambio.' }; let n = 0;
      const textos = (Array.isArray(resp.textos) ? resp.textos : []).filter((x) => x && r.textos[Math.round(x.n) - 1]), gui = (Array.isArray(resp.guion) ? resp.guion : []).filter((x) => x && r.guion[Math.round(x.n) - 1]);
      let esc = null; if (Array.isArray(resp.escenas) && resp.escenas.length) { try { esc = validarGuion({ escenas: resp.escenas }).escenas; } catch (e2) { esc = null; } }
      if (textos.length || gui.length || esc) {
        cambiar('Pedile a Claude: ' + (corto || texto).slice(0, 36), (rr) => {
          textos.forEach((x) => { const t = rr.textos[Math.round(x.n) - 1]; if (typeof x.texto === 'string') { t.texto = cl(x.texto, R.ESTILOS[t.estilo].cap) || t.texto; n++; } if (R.ESTILOS[x.estilo] && x.estilo !== t.estilo) { t.estilo = x.estilo; t.size = R.ESTILOS[x.estilo].size; } if (isFinite(+x.t0) && isFinite(+x.t1) && +x.t1 > +x.t0) { t.t0 = Math.max(0, +x.t0); t.t1 = +x.t1; } R.acotar(t); });
          gui.forEach((x) => { const e = rr.guion[Math.round(x.n) - 1]; if (typeof x.texto === 'string') e.texto = cl(x.texto, 40); if (typeof x.que === 'string') e.que = C.IA.recorta(x.que, 160) || e.que; if (isFinite(+x.dur)) e.dur = lim(+x.dur, 1.5, 8); n++; });
          if (esc) { rr.guion = esc; n++; }
        }, { parts: ['tl', 'prev', 'panel', 'barra', 'guion'] });
        msg.deshacer = true;
      }
      S.chat.push(msg);
    } catch (e) {
      if (!vivo()) return; S.pidiendo = null;
      S.chat.push({ de: 'cl', error: true, texto: ctl.signal.aborted || (e && e.code === 'cancelled') ? 'Se canceló el pedido.' : C.IA.mensajeError(e) });
    }
    pChat();
  }

  // ---------------------------------------------------------------- aprobar y exportar
  async function aprobar() {
    if (!hayClips()) { aviso('Armá el reel antes de aprobarlo.', 'error'); return; }
    const q = R.resumen(R.chequear(reel(), C.config().frasesProhibidas, { caption: S.p.caption || '' }));
    if (q.errores) {
      const ok = await confirmar({ titulo: 'Aprobar con errores', texto: `El Chequeo marca ${q.errores} ${q.errores === 1 ? 'error' : 'errores'} en este reel. ¿Lo aprobás igual?`, detalle: R.listaErrores(R.chequear(reel(), C.config().frasesProhibidas, { caption: S.p.caption || '' })), ok: 'Aprobar igual', cancelar: 'Revisar' });
      if (!ok) { S.tab = 'aprobar'; pTabs(); pPanel(); return; }
    }
    S.p.estado = 'aprobado'; guardar(); pBarra(); pSemana(); pPanel(); aviso('Aprobado. Ya figura como Aprobado en el Calendario.');
  }
  function abrirExportar() {
    if (!hayClips()) return; if (S.jugando) pausar();
    const r = copia(reel()), dl = C.cap.downloads, mime = R.mimeVideo(), ext = R.extDe(mime), nombre = `${C.Exportar.base(S.p)}.${ext}`;
    const lista = R.chequear(r, C.config().frasesProhibidas, { caption: S.p.caption || '' }), q = R.resumen(lista);
    const barra = el('div', { class: 'progreso det', style: 'visibility:hidden' }, el('i')), estado = el('p', {}, ''), nota = el('p', { class: 'mu' }), res = el('div', { class: 'ex-res' }), pie = el('div', { class: 'bj-pie' });
    const cuerpo = el('div', { style: 'display:flex;flex-direction:column;gap:14px' },
      el('div', { class: 'bj-lista' }, el('div', { class: 'bj-fila', style: 'grid-template-columns:minmax(0,1fr) 140px' }, el('span', { class: 'nom' }, nombre), el('span', { class: 'mu' }, `${ext.toUpperCase()} · 1080 × 1920`)), el('div', { class: 'bj-fila', style: 'grid-template-columns:minmax(0,1fr) 140px' }, el('span', {}, 'Duración'), el('span', { class: 'mu' }, s1(dur()) + ' s')), el('div', { class: 'bj-fila', style: 'grid-template-columns:minmax(0,1fr) 140px' }, el('span', {}, 'Audio'), el('span', { class: 'mu' }, r.musica ? 'Con música' : 'Sin música'))),
      el('p', { class: 'mu' }, 'Se graba el reel en tiempo real: tarda lo que dura el video. Dejá esta pestaña abierta y a la vista hasta que termine.'),
      q.errores ? el('p', { style: 'color:var(--err)' }, `El Chequeo marca ${q.errores} ${q.errores === 1 ? 'error' : 'errores'}. Conviene revisarlos antes de subir.`) : null, q.errores ? el('ul', { class: 'lista-errores' }, R.listaErrores(lista).map((t) => el('li', {}, t))) : null, estado, barra, nota, res, pie);
    let ctl = null, corriendo = false, listo = null;
    const dlg = abrir({ titulo: 'Exportar el reel', cuerpo, ancha: true, onCerrar: () => { if (ctl) ctl.abort(); if (listo) URL.revokeObjectURL(listo.url); } });
    const boton = (t, clase, f, dis) => el('button', { class: clase, type: 'button', disabled: !!dis, onclick: f }, t);
    function pintarPie() {
      pie.replaceChildren();
      dlg.fijo = corriendo; // mientras graba, un clic afuera no tira la exportación
      if (corriendo) { pie.append(boton('Cancelar', 'u', () => ctl.abort())); return; }
      pie.append(boton('Cerrar', 'u', () => dlg.cerrar()));
      if (q.errores) pie.append(boton('Revisar', 'sec', () => { dlg.cerrar(); S.tab = 'aprobar'; pTabs(); pPanel(); }));
      if (listo) pie.append(boton('Bajar de nuevo', 'sec', bajar, !dl));
      // el botón nace bajo el cursor (donde estaba Cancelar): sin esto queda violeta hasta mover el mouse
      const bR = boton(listo ? 'Grabar otra vez' : 'Exportar', 'primary sin-hover', correr, !mime); bR.addEventListener('mouseleave', () => bR.classList.remove('sin-hover'), { once: true }); pie.append(bR);
    }
    async function bajar() { if (!dl || !listo) return; try { await dl.save({ filename: listo.nombre, data: listo.blob }); nota.textContent = `Listo: ${listo.nombre} (${C.fmtMB(listo.blob.size)}).`; } catch (e) { nota.textContent = 'No se pudo bajar el archivo. Probá de nuevo.'; } }
    async function correr() {
      ctl = new AbortController(); corriendo = true; listo = null; res.replaceChildren(); nota.textContent = ''; barra.style.visibility = 'visible'; barra.classList.add('det'); barra.firstChild.style.width = '0%'; estado.textContent = 'Preparando…'; pintarPie();
      try {
        const out = await R.exportar(r, { signal: ctl.signal, onEstado: (t) => { estado.textContent = t + '…'; }, onProgreso: (p) => { barra.firstChild.style.width = Math.round(p * 100) + '%'; estado.textContent = `Grabando ${Math.round(p * 100)} %`; } });
        const nom = `${C.Exportar.base(S.p)}.${out.ext}`; listo = { blob: out.blob, nombre: nom, url: URL.createObjectURL(out.blob) }; window.__ultimoReel = { blob: out.blob, nombre: nom, info: out };
        estado.textContent = `Listo: ${nom}, ${C.fmtMB(out.blob.size)}, ${s1(out.duracion)} s${out.conAudio ? ', con música' : ', sin música'}.`;
        res.append(el('video', { src: listo.url, controls: true, muted: true, playsinline: true, class: 'ex-video', 'aria-label': 'Reel exportado' }));
        corriendo = false; barra.style.visibility = 'hidden'; pintarPie(); await bajar();
      } catch (e) {
        corriendo = false; barra.style.visibility = 'hidden';
        if (ctl.signal.aborted || (e && e.code === 'cancelled')) estado.textContent = 'Se canceló la exportación. No se bajó nada.'; else { estado.textContent = (e && e.message) || 'No se pudo exportar el reel. Probá de nuevo.'; estado.style.color = 'var(--err)'; console.warn(e); }
        pintarPie();
      }
    }
    if (!mime) { estado.textContent = 'Este navegador no puede grabar video. Probá con Chrome.'; estado.style.color = 'var(--err)'; }
    if (!dl) nota.textContent = 'Acá no se puede bajar archivos. Abrí la herramienta desde su link en Claude.';
    pintarPie();
  }

  // ---------------------------------------------------------------- montaje
  function pMesa() {
    if (!vivo()) return; if (S.jugando) { S.jugando = false; cancelAnimationFrame(S.raf); }
    S.t = lim(S.t, 0, dur()); if (S.sel && !existe(S.sel)) S.sel = null;
    S.r.mesaCont.classList.toggle('vacio-reel', !hayClips() && S.vista === 'edicion');
    pVer(); pBarra(); pEscena(); pBarraTL(); pTL(); pGuion(); pTabs(); pPanel(); pSemana(); pChat();
    S.r.escena.style.display = S.vista === 'edicion' ? 'flex' : 'none'; S.r.guion.style.display = S.vista === 'guion' ? 'flex' : 'none';
    S.r.tlbar.style.display = S.vista === 'edicion' && hayClips() ? 'flex' : 'none';
    if (S.vista === 'edicion' && hayClips()) { if (!S.pool) S.pool = R.crearPool(() => frame()); prepararAudio(); frame(); }
    pUndo();
  }
  function elegirPublicacion(cont) {
    const reels = C.posts().filter((x) => x.tipo === 'reel').sort((a, b) => a.fecha.localeCompare(b.fecha));
    const nuevo = () => el('button', { class: 'primary', type: 'button', onclick: async () => {
      const ids = await C.GEapi.elegirMaterial({ titulo: 'Elegir videos y fotos del reel', filtro: 'todo', multiple: true, ok: 'Seguir' });
      if (ids && ids.length) C.usarEnPublicacion(ids, { tipo: 'reel' });
    } }, 'Nuevo reel');
    cont.append(el('div', { class: 'cab' }, el('h1', { class: 'tit-sec' }, 'Reels')));
    if (!reels.length) cont.append(el('div', { class: 'vacio', style: 'padding-top:24px' }, el('h2', {}, 'Todavía no hay reels.'), el('p', {}, 'Elegí los videos o fotos y armá el primero.'), el('div', { class: 'acc' }, nuevo(), el('a', { class: 'u', href: '#calendario' }, 'Ir al Calendario'), el('a', { class: 'u', href: '#material' }, 'Ir a Material'))));
    else cont.append(el('p', { style: 'margin-bottom:12px' }, 'Elegí el reel que querés armar.'), el('div', { style: 'margin-bottom:16px' }, nuevo()), el('div', { class: 'lista-sel', style: 'max-width:640px' }, reels.map((x) => el('button', { type: 'button', onclick: () => { location.hash = `#reels/${x.id}`; } }, el('span', { class: 'mu' }, fmtCorta(x.fecha)), el('span', { class: 'ti' }, x.titulo), el('span', { class: 'mu' }, nombreEstado(x.estado))))));
  }
  function armarLayout(c) {
    const r = S.r = { semana: el('aside', { class: 'g-semana semana', 'aria-label': 'Semana' }), barra: el('div', { class: 'g-barra' }), ver: el('div', { class: 'g-ver' }), escena: el('div', { class: 'r-escena' }), guion: el('div', { class: 'r-guion' }),
      tlwrap: el('div', { class: 'r-tlwrap' }), tlbar: el('div', { class: 'tlbar' }), tlc: el('div', { class: 'tlc' }), tl: el('div', { class: 'rt' }), tabs: el('div', { class: 'g-tabs', role: 'toolbar' }), panel: el('div', { class: 'g-panel' }), chat: el('div', { class: 'g-chat' }) };
    r.tlc.append(r.tl); r.tlwrap.append(r.tlbar, r.tlc); r.mesaCont = el('section', { class: 'g-mesa' }, r.barra, r.ver, r.escena, r.guion, r.tlwrap);
    c.append(el('div', { class: 'gen-app rl-app' }, r.semana, r.mesaCont, el('aside', { class: 'g-lado' }, r.tabs, r.panel, r.chat)),
      el('div', { class: 'gen-aviso aviso-compu', role: 'note' }, el('b', {}, 'Para diseñar hace falta una pantalla más grande'), el('p', {}, 'Reels necesita más ancho. Desde acá podés subir material y mirar el Calendario.'), el('a', { class: 'u', href: '#calendario' }, 'Volver al Calendario')));
  }
  function atajos(e) {
    if (!vivo() || C.hayDialogo()) return;
    const t = e.target, escribiendo = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) && !(t.type === 'range'), cmd = e.metaKey || e.ctrlKey;
    if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) rehacer(); else deshacer(); return; }
    if (cmd && e.key.toLowerCase() === 'y') { e.preventDefault(); rehacer(); return; }
    if (escribiendo || cmd || S.vista !== 'edicion' || !hayClips()) return;
    if (e.code === 'Space') { e.preventDefault(); reproducir(); return; }
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); dividir(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (S.sel) { e.preventDefault(); borrarSel(); } return; }
    if (e.key === 'Escape' && S.grande) { agrandar(false); return; }
    if (e.key === 'Escape') { if (S.sel) { S.sel = null; pMesaParcial(); } return; }
    if (S.sel && S.sel.tipo === 'texto' && e.key.startsWith('Arrow')) {
      e.preventDefault(); const d = e.shiftKey ? 10 : 1, dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
      cambiar('Mover texto', (r) => { const x = r.textos.find((q) => q.id === S.sel.id); x.x += dx; x.y += dy; R.acotar(x); }, { clave: 'flecha', parts: ['prev', 'panel'] }); return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); ir(S.t + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1)); }
  }
  function iniciarReel(p) {
    // un reel sin datos de edición arranca con los videos que ya tenía elegidos en Material
    p.reel = R.normalizar(p.reel);
    if (!p.reel.clips.length && !p.reel.guion.length) {
      const vs = (p.media || []).map(C.medio).filter(esClip);
      if (vs.length) { vs.forEach((m) => p.reel.clips.push(R.nuevoClip(m))); S.autoClips = vs; }
    }
  }

  C.registrar('reels', {
    async montar(c, arg) {
      c.classList.add('gen'); S.cont = c;
      if (!arg) { c.classList.remove('gen'); elegirPublicacion(c); S.cont = null; return; }
      const p = C.post(arg);
      if (!p) { c.classList.remove('gen'); c.append(el('div', { class: 'vacio', style: 'padding-top:24px' }, el('h2', {}, 'No encuentro esa publicación.'), el('p', {}, 'Puede que se haya borrado. Elegí otra desde el Calendario.'), el('a', { class: 'primary', href: '#calendario' }, 'Ir al Calendario'))); S.cont = null; return; }
      if (p.tipo !== 'reel') { c.classList.remove('gen'); c.append(el('div', { class: 'vacio', style: 'padding-top:24px' }, el('h2', {}, 'Esta publicación no es un reel.'), el('p', {}, 'Las historias y los carruseles se arman en Generar.'), el('a', { class: 'primary', href: '#generar/' + p.id }, 'Abrir en Generar'))); S.cont = null; return; }
      if (S.id !== arg || !S.p) { C.cerrarDialogos(); S.id = arg; S.undo = []; S.redo = []; S.sel = null; S.t = 0; S.vista = 'edicion'; S.tab = 'propiedades'; S.chat = []; S.px = 70; S.autoClips = 0; S.errorGuion = ''; if (S.pool) { S.pool.soltar(); S.pool = null; } if (S.audio) { S.audio.pause(); S.audio = null; } }
      S.p = copia(p); iniciarReel(S.p); S.semana = lunesDe(S.p.fecha);
      if (S.autoClips) { guardar(); if (S.p.estado === 'idea') { S.p.estado = 'diseno'; guardar(); } }
      armarLayout(c); await C.Motor.fuentes(); await R.precargarLogo(); if (!vivo()) return;
      if (!S.p.reel.guion.length && !S.p.reel.clips.length) S.vista = 'edicion'; else if (!S.p.reel.clips.length) S.vista = 'guion';
      S.tab = S.vista === 'guion' ? 'guion' : S.tab; pMesa();
      if (S.autoClips) { aviso(`Armé el reel con ${cuantos(S.autoClips)} de Material.`); S.autoClips = 0; }
      S.tecla = atajos; document.addEventListener('keydown', S.tecla);
    },
    alCambiar() {
      if (!vivo()) return;
      // lo mismo que en Generar: no pisar lo que cambió en otra pestaña o por otra persona
      const s = C.post(S.id);
      if (s && s.actualizado > S.p.actualizado && !S.jugando && !S.pidiendo && !S.proponiendo && !C.hayDialogo()) { S.p = copia(s); iniciarReel(S.p); S.undo = []; S.redo = []; pMesa(); return; }
      if (S.r.semana) pSemana();
    },
    salir() {
      C.cerrarDialogos(); if (S.jugando) { S.jugando = false; cancelAnimationFrame(S.raf); }
      if (S.pool) S.pool.pausar(); if (S.audio) S.audio.pause();
      if (S.tecla) { document.removeEventListener('keydown', S.tecla); S.tecla = null; }
      if (S.proponiendo) S.proponiendo.abort(); if (S.pidiendo) S.pidiendo.abort();
      if (S.cont) { S.cont.classList.remove('gen'); }
      S.cont = null; S.pidiendo = null; S.proponiendo = null; S.r = {}; S.grande = false;
    },
  });
})(window.CCG);
