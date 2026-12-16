/* generar.js: #generar/<id> (SPEC 5.3 y 5.4). Estado inicial con material e idea, tres opciones, editor con lienzo,
   tira de láminas, panel (Contenido, Foto, Composición, Capas, Posteo, Chequeo), historial, Pedile a Claude, Bajar y Aprobar. */
'use strict';
(function (C) {
  const { el, icono, aviso, abrir, confirmar, avisoDialogo, copia, fmtCorta, fmtLarga, lunesDe, sumarDias, hoyISO, nombreEstado, nombreTipo } = C;
  const M = C.Motor, P = C.Pieza;
  const E = { cont: null, id: null, p: null, i: 0, sel: null, herr: 'sel', tab: 'contenido', undo: [], redo: [], zoom: 1, vista: { zonas: false, grilla: false, perfil: false }, r: {}, gen: null, opciones: null, verOpciones: false, chq: new Map(), chqTok: 0, pend: null, timer: 0, ultClave: null, ultT: 0, semana: '', chat: [], chatCerrado: false, pidiendo: null, unidos: [] };
  C.GE = E;
  const hayPieza = () => !!(E.p && E.p.pieza && E.p.pieza.laminas && E.p.pieza.laminas.length);
  const lamActual = () => (hayPieza() ? E.p.pieza.laminas[Math.min(E.i, E.p.pieza.laminas.length - 1)] : null);
  const esHistoria = () => !!E.p && E.p.tipo === 'historia';
  const formatoBase = () => (esHistoria() ? '9:16' : '4:5');
  const formato = () => (E.p && E.p.pieza && E.p.pieza.formato) || formatoBase();
  const vivo = () => !!E.cont && !!E.p;
  const esCarrusel = () => E.p && E.p.tipo === 'carrusel';
  const guardarVista = () => {}; // las superposiciones (zonas, grilla, recorte) arrancan apagadas cada vez que se abre una pieza

  // ---------------------------------------------------------------- íconos de herramientas (trazo fino, propios)
  const IC = {
    sel: '<path d="M4 2.5l8 5.2-3.6.8 2 3.8-1.4.7-2-3.8L4 11.6z"/>',
    mano: '<path d="M5 8V4.2a1 1 0 012 0V7m0-3.6a1 1 0 012 0V7m0-2.6a1 1 0 012 0V8m0-1.8a1 1 0 012 0V10a4 4 0 01-4 4H8.5A3.5 3.5 0 015.4 12L3.6 8.8a1 1 0 011.4-1.3L5 8"/>',
    texto: '<path d="M3 3.5h10M8 3.5V13M6 13h4"/>', imagen: '<rect x="2.5" y="3" width="11" height="10"/><path d="M2.5 11l3.5-3.5 3 3 2-2 2.5 2.5"/><circle cx="10.5" cy="6" r="1"/>',
    linea: '<path d="M3 13L13 3"/>', forma: '<rect x="3" y="3" width="10" height="10"/>',
    ojo: '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>', ojoNo: '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8zM2.5 13.5l11-11"/>',
    candado: '<rect x="3.5" y="7" width="9" height="6.5"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>', abierto: '<rect x="3.5" y="7" width="9" height="6.5"/><path d="M5.5 7V5a2.5 2.5 0 014.8-1"/>',
    arriba: '<path d="M4 9.5l4-4 4 4"/>', abajo: '<path d="M4 6.5l4 4 4-4"/>', deshacer: '<path d="M5.5 3L2.5 6l3 3M2.5 6H10a3.5 3.5 0 010 7H6"/>', rehacer: '<path d="M10.5 3l3 3-3 3M13.5 6H6a3.5 3.5 0 000 7h4"/>',
    mas: '<path d="M8 3v10M3 8h10"/>', cerrar: '<path d="M4 4l8 8M12 4l-8 8"/>', dup: '<rect x="5" y="5" width="8" height="8"/><path d="M3 10.5V3h7.5"/>', basura: '<path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5"/>', izq: '<path d="M10 3L5 8l5 5"/>', der: '<path d="M6 3l5 5-5 5"/>',
  };
  const icG = (n, t = 16) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('width', t); s.setAttribute('height', t); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.25'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = IC[n]; return s; };
  C.icG = icG;

  // ---------------------------------------------------------------- guardado, deshacer, historial
  const snap = (label) => ({ label, t: Date.now(), pieza: copia(E.p.pieza || null), caption: E.p.caption || '', tipo: E.p.tipo, i: E.i });
  function guardar() { if (!E.p) return; C.guardarPost(E.p); }
  // cambiar: aplica fn a los datos persistentes de la pieza, guarda un paso de deshacer y reconstruye lo que haga falta.
  // opts: solo (índice de lámina afectada, si falta se reconstruyen todas), clave (fusiona pasos seguidos), diferir, parts
  function cambiar(label, fn, o = {}) {
    if (!vivo()) return;
    const ahora = Date.now(), fusion = !!o.clave && E.ultClave === o.clave && ahora - E.ultT < 1400 && E.undo.length;
    if (!fusion) { E.undo.push(snap(label)); if (E.undo.length > 80) E.undo.shift(); }
    E.redo = []; E.ultClave = o.clave || null; E.ultT = ahora;
    fn(E.p);
    programar({ ...o, label, nuevo: !fusion });
  }
  function programar(o = {}) {
    const pd = E.pend || (E.pend = { solo: new Set(), todo: false, parts: new Set(), label: o.label || 'Cambio', nuevo: false });
    if (o.sin) { /* sólo guarda, no recalcula láminas */ } else if (o.solo == null) pd.todo = true; else pd.solo.add(o.solo);
    (o.parts || ['lienzo', 'tira', 'chq', 'barra']).forEach((x) => pd.parts.add(x));
    if (o.label) pd.label = o.label; if (o.nuevo) pd.nuevo = true;
    clearTimeout(E.timer);
    if (o.diferir) E.timer = setTimeout(flush, 110); else flush();
  }
  function flush() {
    clearTimeout(E.timer); const pd = E.pend; if (!pd || !vivo()) { E.pend = null; return; } E.pend = null;
    if (hayPieza()) {
      const ls = E.p.pieza.laminas, n = ls.length;
      if (pd.todo) P.reconstruir(E.p.pieza); else pd.solo.forEach((k) => { if (ls[k]) ls[k] = P.resolver(ls[k], E.p.pieza.formato, k, n); });
      E.i = Math.min(E.i, n - 1);
      const l = lamActual(); if (E.sel && l && !l.layers.some((x) => x.id === E.sel)) E.sel = null;
      // historial persistido: últimas 20 versiones (sin capas, se reconstruyen al volver)
      const h = E.p.historial || (E.p.historial = []), entrada = { t: Date.now(), label: pd.label, pieza: P.sinCapas(E.p.pieza), caption: E.p.caption || '', tipo: E.p.tipo };
      if (pd.nuevo || !h.length) h.push(entrada); else h[h.length - 1] = entrada; while (h.length > 20) h.shift();
    }
    guardar(); refrescar(pd.parts);
  }
  function pUndo() { if (E.r.bUndo) E.r.bUndo.disabled = !E.undo.length; if (E.r.bRedo) E.r.bRedo.disabled = !E.redo.length; }
  function refrescar(parts) {
    if (!vivo()) return; pUndo();
    if (parts.has('modo')) { pMesa(); return; }
    if (parts.has('lienzo') && E.modo === 'editor') C.Lienzo.pintar();
    if (parts.has('tira') && E.modo === 'editor') pTira();
    if (parts.has('barra')) { pBarra(); }
    if (parts.has('panel')) pPanel(); else if (parts.has('capasSel') && E.tab === 'capas') pPanel();
    if (parts.has('chq')) programarChequeo();
    pTabs();
  }
  function restaurar(s, label) {
    E.p.pieza = s.pieza ? P.conCapas(s.pieza) : null; E.p.caption = s.caption; E.p.tipo = s.tipo || E.p.tipo; E.i = Math.min(E.i, Math.max(0, (E.p.pieza ? E.p.pieza.laminas.length : 1) - 1));
    const h = E.p.historial || (E.p.historial = []); h.push({ t: Date.now(), label, pieza: E.p.pieza ? P.sinCapas(E.p.pieza) : null, caption: E.p.caption, tipo: E.p.tipo }); while (h.length > 20) h.shift();
    E.ultClave = null; guardar(); pMesa();
  }
  function deshacer() { flush(); const s = E.undo.pop(); if (!s) { aviso('No hay nada para deshacer.'); return; } E.redo.push(snap(s.label)); restaurar(s, 'Deshacer: ' + s.label); pUndo(); aviso('Deshecho: ' + s.label + '.', 'ok', 'hist'); }
  function rehacer() { flush(); const s = E.redo.pop(); if (!s) { aviso('No hay nada para rehacer.'); return; } E.undo.push(snap(s.label)); restaurar(s, 'Rehacer: ' + s.label); pUndo(); aviso('Rehecho: ' + s.label + '.', 'ok', 'hist'); }

  // ---------------------------------------------------------------- Chequeo (con medición real del fondo), por lámina y cacheado
  const sigDe = (l, i, n) => JSON.stringify([l.receta, l.datos, l.manual, l.extras, l.ocultas, l.orden, l.fmt, i, n, l.rol, l.fondoColor, l.logoColor, l.scrimLogo, i === 0 ? (E.p && E.p.caption) || '' : '']);
  const extraDe = (i) => (i === 0 ? { caption: (E.p && E.p.caption) || '' } : {});
  // color del logo y degradé de esquina según los píxeles reales que tiene debajo (sólo si el usuario no lo fijó a mano)
  async function autoLogo(i) {
    const ls = E.p.pieza.laminas, n = ls.length, l = ls[i]; if (!l || !(l.logoAuto || !l.logoColor)) return false;
    const lc = await M.colorLogo(l); if (!lc || !vivo() || E.p.pieza.laminas[i] !== l) return false;
    const nc = lc.color === C.Motor.COL.crema ? null : lc.color, ns = !!lc.scrim; if (nc === (l.logoColor || null) && ns === !!l.scrimLogo) return false;
    l.logoColor = nc; l.scrimLogo = ns; l.logoAuto = true; ls[i] = P.resolver(l, E.p.pieza.formato || '4:5', i, n); guardar(); return true;
  }
  let tChq = 0;
  function programarChequeo() { clearTimeout(tChq); tChq = setTimeout(calcularChequeo, 350); }
  async function calcularChequeo() {
    if (!vivo() || !hayPieza()) { pTabs(); return; }
    const tok = ++E.chqTok, ls = E.p.pieza.laminas, n = ls.length, prohib = C.config().frasesProhibidas;
    for (const k of [...E.chq.keys()]) if (k >= n) E.chq.delete(k);
    for (const i of [E.i, ...ls.map((_, k) => k).filter((k) => k !== E.i)]) {
      if (tok !== E.chqTok || !vivo()) return;
      const l = ls[i], s = sigDe(l, i, n), c = E.chq.get(i);
      if (!c || c.sig !== s) {
        const cambio = await autoLogo(i); if (tok !== E.chqTok || !vivo()) return;
        if (cambio) { if (E.modo === 'editor') { C.Lienzo.pintar(); pTira(); } programarChequeo(); return; }
        const lista = await M.chequearCompleto(E.p.pieza.laminas[i], prohib, extraDe(i)); if (tok !== E.chqTok || !vivo()) return; E.chq.set(i, { sig: sigDe(E.p.pieza.laminas[i], i, n), lista }); }
      pTabs(); if (E.tab === 'chequeo') pPanel();
    }
  }
  async function chequeoTodo() {
    flush(); const ls = E.p.pieza.laminas, n = ls.length, prohib = C.config().frasesProhibidas, out = [];
    for (let i = 0; i < n; i++) { await autoLogo(i); const l = E.p.pieza.laminas[i], s = sigDe(l, i, n), c = E.chq.get(i); if (c && c.sig === s) out.push(c.lista); else { const lista = await M.chequearCompleto(l, prohib, extraDe(i)); E.chq.set(i, { sig: s, lista }); out.push(lista); } }
    return out;
  }
  const contarChq = () => { let e = 0, a = 0; E.chq.forEach((c) => { const r = M.resumenChequeo(c.lista); e += r.errores; a += r.avisos; }); return { e, a }; };

  // ---------------------------------------------------------------- selector de material (diálogo)
  function elegirMaterial({ titulo = 'Elegir material', filtro = 'todo', multiple = false, elegidos = [], ok = 'Usar' } = {}) {
    return new Promise((res) => {
      const sel = new Set(elegidos), todos = C.medios().filter((m) => filtro === 'todo' || m.tipo === filtro).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombre.localeCompare(b.nombre));
      const cuerpo = el('div', { style: 'display:flex;flex-direction:column;gap:12px' });
      const cant = el('span', { class: 'mu' });
      const act = () => { cant.textContent = multiple ? `${sel.size} ${sel.size === 1 ? 'elegido' : 'elegidos'}` : sel.size ? '1 elegido' : 'Elegí uno'; };
      if (!todos.length) cuerpo.append(el('p', {}, filtro === 'video' ? 'Todavía no hay videos en Material.' : 'Todavía no hay material.'), el('a', { class: 'u', href: '#material', onclick: () => dlg.cerrar(null) }, 'Ir a Material para subir'));
      else {
        const g = el('div', { class: 'fotos pick' });
        todos.forEach((m) => {
          const t = el('button', { class: 'mt' + (sel.has(m.id) ? ' sel' : ''), type: 'button', 'aria-pressed': sel.has(m.id) ? 'true' : 'false', 'aria-label': `${m.nombre}, ${m.tipo === 'video' ? 'video' : 'foto'}, ${fmtCorta(m.fecha)}`, onclick: () => {
            if (multiple) { if (sel.has(m.id)) sel.delete(m.id); else sel.add(m.id); } else { sel.clear(); sel.add(m.id); }
            [...g.children].forEach((c, k) => { const on = sel.has(todos[k].id); c.classList.toggle('sel', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }); act();
          } }, el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: '' }), m.tipo === 'video' ? el('span', { class: 'dur' }, icono('play', 10), C.fmtDur(m.duracion || 0)) : null, el('span', { class: 'usada' }, fmtCorta(m.fecha)));
          g.append(t);
        });
        cuerpo.append(g);
      }
      act(); cuerpo.append(cant);
      const dlg = abrir({ titulo, cuerpo, ancha: true, acciones: [{ texto: 'Cancelar', clase: 'u', valor: null }, { texto: ok, clase: 'primary', onclick: () => { if (!sel.size) { aviso('Elegí al menos uno.', 'error'); return false; } res([...sel]); } }], onCerrar: () => res(null) });
    });
  }

  // ---------------------------------------------------------------- izquierda: la semana
  function pSemana() {
    const cab = E.r.semana; if (!cab) return; cab.replaceChildren();
    const lun = E.semana, dom = sumarDias(lun, 6), lista = C.posts().filter((p) => p.fecha >= lun && p.fecha <= dom).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.titulo.localeCompare(b.titulo));
    const ir = (n) => { E.semana = sumarDias(E.semana, 7 * n); pSemana(); };
    cab.append(el('div', { class: 'cab' }, el('div', {}, el('span', { class: 'lab' }, 'Semana'), el('span', {}, `${fmtCorta(lun)} al ${fmtCorta(dom)}`)), el('div', { class: 'fl' }, el('button', { type: 'button', 'aria-label': 'Semana anterior', onclick: () => ir(-1) }, icG('izq')), el('button', { type: 'button', 'aria-label': 'Semana siguiente', onclick: () => ir(1) }, icG('der')))));
    const L = el('div', { class: 'lista' });
    if (!lista.length) L.append(el('p', { class: 'mu', style: 'padding:16px 20px' }, 'No hay publicaciones esta semana.'));
    lista.forEach((p) => {
      const lam = p.pieza && p.pieza.laminas && p.pieza.laminas[0], m = (p.media || []).map(C.medio).find(Boolean);
      const th = el('span', { class: 'th' + (lam || m ? '' : ' vacia') });
      if (lam && lam.layers) th.append(M.miniatura({ ...lam, fmt: lam.fmt || '4:5' }, 38)); else if (m) th.style.backgroundImage = `url(${C.urlDe(m.thumbId || m.assetId)})`;
      const b = el('button', { class: 'it' + (p.id === E.id ? ' on' : ''), type: 'button', 'aria-current': p.id === E.id ? 'true' : null, onclick: () => { flush(); location.hash = `#${p.tipo === 'reel' ? 'reels' : 'generar'}/${p.id}`; } }, th,
        el('span', { class: 'tt' }, el('span', { class: 'lab' }, `${C.DIAS3[C.deISO(p.fecha).getDay()]} ${C.deISO(p.fecha).getDate()} · ${nombreTipo(p.tipo)}`), el('span', {}, p.titulo), el('span', { class: 'es' }, el('span', { class: 'tx ' + p.estado }), nombreEstado(p.estado))));
      L.append(b);
    });
    cab.append(L);
  }

  // ---------------------------------------------------------------- herramientas libres
  const HERRAMIENTAS = [['sel', 'Seleccionar y mover', 'V'], ['mano', 'Mover la vista', 'H'], null, ['texto', 'Texto', 'T'], ['imagen', 'Imagen', 'I'], ['linea', 'Línea', 'L'], ['forma', 'Forma', 'R']];
  function pHerr() {
    const H = E.r.herr; if (!H) return; H.replaceChildren(); const act = E.modo === 'editor';
    H.classList.toggle('apagada', !act);
    HERRAMIENTAS.forEach((x) => {
      if (!x) { H.append(el('hr')); return; }
      const [k, nom, tecla] = x;
      H.append(el('button', { type: 'button', class: k === E.herr ? 'on' : '', 'data-tip': `${nom} · ${tecla}`, 'aria-label': `${nom} (${tecla})`, 'aria-pressed': k === E.herr ? 'true' : 'false', disabled: !act, onclick: () => ponerHerr(k) }, icG(k)));
    });
  }
  function ponerHerr(k) { E.herr = k; pHerr(); if (C.Lienzo && E.modo === 'editor') C.Lienzo.cursor(); }

  // ---------------------------------------------------------------- barra superior y barra de vista
  function pBarra() {
    const b = E.r.barra; if (!b || !E.p) return; const p = E.p;
    b.replaceChildren();
    const tit = el('input', { type: 'text', class: 'tit-in', value: p.titulo, maxlength: 80, 'aria-label': 'Título de la publicación', onchange: (e) => { const v = e.target.value.trim() || 'Publicación sin título'; p.titulo = v; e.target.value = v; guardar(); pSemana(); } });
    b.append(el('div', { class: 'tit' }, el('span', { class: 'lab' }, `${fmtLarga(p.fecha)} · ${nombreTipo(p.tipo)} · `, el('span', { class: 'tx ' + p.estado, style: 'width:8px;height:10px;vertical-align:-1px;margin:0 4px 0 0' }), nombreEstado(p.estado)), tit), el('span', { class: 'sp' }));
    const acc = el('div', { class: 'acc' });
    if (hayPieza()) {
      E.r.bUndo = el('button', { class: 'ib', type: 'button', 'data-tip': 'Deshacer · ⌘Z', 'aria-label': 'Deshacer', disabled: !E.undo.length, onclick: deshacer }, icG('deshacer')); E.r.bRedo = el('button', { class: 'ib', type: 'button', 'data-tip': 'Rehacer · ⇧⌘Z', 'aria-label': 'Rehacer', disabled: !E.redo.length, onclick: rehacer }, icG('rehacer'));
      acc.append(E.r.bUndo, E.r.bRedo);
      acc.append(el('button', { class: 'u', type: 'button', onclick: abrirHistorial }, 'Historial'));
      if (E.modo === 'editor') acc.append(el('button', { class: 'u', type: 'button', onclick: () => { E.verOpciones = true; pMesa(); } }, 'Otras opciones'));
      acc.append(el('button', { class: 'u', type: 'button', onclick: () => { flush(); C.verEnFeed(E.p); } }, esHistoria() ? 'Ver como historia' : 'Ver en el feed'));
      acc.append(el('button', { class: 'u', type: 'button', onclick: () => C.Bajar.abrir(E, api) }, 'Bajar para Instagram'));
      if (['aprobado', 'subido'].includes(p.estado)) acc.append(el('span', { class: 'mu' }, p.estado === 'subido' ? 'Subida' : 'Aprobada'), el('button', { class: 'u', type: 'button', onclick: () => { p.estado = 'diseno'; guardar(); pBarra(); pSemana(); aviso('Volvió a En diseño.'); } }, 'Volver a diseño'));
      else acc.append(el('button', { class: 'primary', type: 'button', onclick: aprobar }, 'Aprobar'));
    }
    b.append(acc);
  }
  function abrirHistorial() {
    flush(); const h = (E.p.historial || []).slice().reverse();
    const cuerpo = el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, el('div', { style: 'display:flex;gap:18px' },
      el('button', { class: 'u', type: 'button', disabled: !E.undo.length, onclick: () => { dlg.cerrar(); deshacer(); } }, 'Deshacer ⌘Z'), el('button', { class: 'u', type: 'button', disabled: !E.redo.length, onclick: () => { dlg.cerrar(); rehacer(); } }, 'Rehacer ⇧⌘Z')));
    if (!h.length) cuerpo.append(el('p', { class: 'mu' }, 'Todavía no hay versiones guardadas. Cada cambio que hagas queda acá, hasta 20.'));
    else {
      cuerpo.append(el('span', { class: 'lab' }, 'Versiones guardadas (la más nueva arriba)'));
      const L = el('div', { class: 'lista-sel' });
      h.forEach((v, k) => L.append(el('button', { type: 'button', onclick: () => { dlg.cerrar(); cambiar('Volver a una versión: ' + v.label, (p) => { p.pieza = v.pieza ? P.conCapas(v.pieza) : null; p.caption = v.caption; }, { parts: ['modo', 'chq', 'barra'] }); aviso('Volviste a esa versión. Podés deshacerlo.'); } },
        el('span', { class: 'mu' }, new Date(v.t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })), el('span', { class: 'ti' }, (k === 0 ? 'Actual: ' : '') + v.label), el('span', { class: 'mu' }, 'Restaurar'))));
      cuerpo.append(L);
    }
    const dlg = abrir({ titulo: 'Historial', cuerpo, acciones: [{ texto: 'Cerrar', clase: 'primary' }] });
  }
  function pVer() {
    const V = E.r.ver; if (!V) return; V.replaceChildren(); V.style.display = E.modo === 'editor' ? 'flex' : 'none'; if (E.modo !== 'editor') return;
    const f = formato(), seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Formato' }, ['4:5', '9:16'].map((x) => el('button', { type: 'button', class: x === f ? 'on' : '', 'aria-pressed': x === f ? 'true' : 'false', onclick: () => cambiarFormato(x) }, x)));
    V.append(el('div', { style: 'display:flex;align-items:center;gap:10px' }, el('span', {}, 'Formato'), esHistoria() ? el('span', { class: 'mu' }, 'Historia 9:16') : seg));
    [['zonas', 'Zonas seguras'], ['grilla', 'Grilla'], ['perfil', 'Recorte en el perfil']].filter(([k]) => !(k === 'perfil' && esHistoria())).forEach(([k, t]) => {
      const i = el('input', { type: 'checkbox', onchange: () => { E.vista[k] = i.checked; guardarVista(); C.Lienzo.pintar(); } }); i.checked = !!E.vista[k]; V.append(el('label', {}, i, t));
    });
    V.append(el('span', { class: 'sp' }));
    const z = (d) => { E.zoom = d === 0 ? 1 : Math.max(0.4, Math.min(3, +(E.zoom + d).toFixed(2))); C.Lienzo.pintar(); pVer(); };
    V.append(el('div', { class: 'zoom' }, el('button', { type: 'button', 'aria-label': 'Achicar', onclick: () => z(-0.2) }, '−'), el('b', {}, Math.round(E.zoom * 100) + '%'), el('button', { type: 'button', 'aria-label': 'Agrandar', onclick: () => z(0.2) }, '+'), el('button', { type: 'button', onclick: () => z(0) }, 'Ajustar')));
  }
  async function cambiarFormato(f) {
    if (f === formato()) return;
    if (E.p.pieza.laminas.some(P.hayManual)) { const ok = await confirmar({ titulo: 'Cambiar de formato', texto: 'Las capas que moviste a mano se restablecen al cambiar de formato, porque las medidas son otras. ¿Seguimos?', ok: 'Cambiar', cancelar: 'Cancelar' }); if (!ok) return; }
    cambiar('Formato ' + f, (p) => { p.pieza.formato = f; p.pieza.laminas.forEach((l) => { l.manual = {}; l.orden = null; }); }, { parts: ['lienzo', 'tira', 'chq', 'panel', 'barra'] }); pVer();
  }

  // ---------------------------------------------------------------- aprobar
  async function aprobar() {
    if (!hayPieza()) { aviso('Armá la pieza antes de aprobarla.', 'error'); return; }
    const listas = await chequeoTodo(); const errores = listas.reduce((s, l) => s + M.resumenChequeo(l).errores, 0);
    if (errores) {
      const ok = await confirmar({ titulo: 'Aprobar con errores', texto: `El Chequeo marca ${errores} ${errores === 1 ? 'error' : 'errores'} en esta pieza. ¿La aprobás igual?`, detalle: M.listarErrores(listas), ok: 'Aprobar igual', cancelar: 'Revisar' });
      if (!ok) { E.tab = 'chequeo'; pTabs(); pPanel(); return; }
    }
    E.p.estado = 'aprobado'; guardar(); pBarra(); pSemana(); aviso('Aprobada. Ya figura como Aprobado en el Calendario.');
  }

  // ---------------------------------------------------------------- estado "Generar" y opciones
  function colocarMaterial() { return (E.p.media || []).map(C.medio).filter(Boolean); }
  // Cada opción pasa el Chequeo antes de mostrarse. Si una lámina trae errores se prueba arreglarla (color del logo, otra composición);
  // si no hay arreglo, la opción no se muestra: nunca se ofrece una opción en rojo.
  async function revisarOpciones(r) {
    const prohib = C.config().frasesProhibidas, cfg = C.config(), fotosR = ['foto-degrade', 'caja-crema', 'tira-miel', 'foto-bloque'], textoR = ['cita-miel', 'agregado-a', 'agregado-b'];
    const COL = C.Motor.COL; const avisos = new Set(); const buenas = [];
    const errores = (lista) => lista.filter((x) => x.estado === 'error');
    async function probar(rec, datos, rol, i, n, cap) {
      let l = P.nuevaLamina(rec, datos, rol); const enc = P.encaja(l, rec, formatoBase(), cfg, i, n); if (!enc.ok) return null;
      let lam = P.resolver(l, formatoBase(), i, n); const lc = await M.colorLogo(lam);
      if (lc) { l.logoColor = lc.color === COL.crema ? null : lc.color; l.scrimLogo = !!lc.scrim; lam = P.resolver(l, formatoBase(), i, n); }
      const lista = await M.chequearCompleto(lam, prohib, i === 0 ? { caption: cap || '' } : {});
      return errores(lista).length ? null : { receta: rec, datos, rol, logoColor: l.logoColor || null, scrimLogo: !!l.scrimLogo };
    }
    for (const o of r.opciones) {
      const ls = (o.laminas && o.laminas.length ? o.laminas : [{ receta: o.receta, datos: o.datos, rol: 'gancho' }]).map((x) => ({ ...x })), n = ls.length; let bien = true, cambios = 0;
      for (let i = 0; i < n && bien; i++) {
        const x = ls[i], tieneFoto = !!(x.datos && x.datos.foto), grupo = M.receta(x.receta) && M.receta(x.receta).foto ? fotosR : textoR;
        const cands = [x.receta, ...grupo.filter((g) => g !== x.receta), ...(x.receta === 'lista' ? [] : ['lista'])].filter((g, k, a) => a.indexOf(g) === k && (g !== 'lista' || x.receta === 'lista'));
        let hecho = null;
        for (const c of cands) { hecho = await probar(c, x.datos, x.rol, i, n, o.caption); if (hecho) { if (c !== x.receta) cambios++; break; } }
        if (!hecho) bien = false; else ls[i] = hecho;
      }
      if (bien) { buenas.push(n > 1 || o.laminas ? { ...o, laminas: ls, receta: ls[0].receta, datos: ls[0].datos } : { ...o, receta: ls[0].receta, datos: ls[0].datos }); if (cambios) avisos.add('Cambié la composición de algunas láminas porque tenían errores en el Chequeo.'); } else avisos.add('Descarté una opción que no pasaba el Chequeo.');
    }
    if (!buenas.length) throw { code: 'sin_opciones' };
    return { ...r, opciones: buenas, avisos: [r.avisos, ...avisos].filter(Boolean).join(' ') || r.avisos };
  }
  async function generar() {
    if (E.gen) return; const ctl = new AbortController(); E.gen = { ctl, error: null }; guardar(); pMesa();
    try {
      let r = await C.IA.generarOpciones({ post: E.p, signal: ctl.signal });
      if (!vivo()) return; r = await revisarOpciones(r); if (!vivo()) return; E.opciones = r; E.verOpciones = true; E.gen = null;
    } catch (e) {
      if (!vivo()) return;
      if (ctl.signal.aborted || (e && e.code === 'cancelled')) { E.gen = null; aviso('Se canceló el pedido.'); } else { E.gen = { ctl, error: C.IA.mensajeError(e), code: e && e.code }; if (!(e && e.code)) console.warn(e); }
    }
    pMesa();
  }
  function lamDeOpcion(o, i, n) { return P.resolver(P.nuevaLamina(o.receta, o.datos, o.rol || ''), formatoBase(), i, n); }
  function usarOpcion(o) {
    const ls = (o.laminas && o.laminas.length ? o.laminas : [{ receta: o.receta, datos: o.datos, rol: 'gancho' }]).map((l) => { const x = P.nuevaLamina(l.receta, l.datos, l.rol || ''); if (l.logoColor) x.logoColor = l.logoColor; if (l.scrimLogo) x.scrimLogo = true; return x; });
    E.undo.push(snap('Antes de elegir la opción')); E.redo = [];
    E.p.pieza = { formato: formatoBase(), laminas: ls }; if (o.caption) E.p.caption = o.caption; if (ls.length > 1 && E.p.tipo === 'post') E.p.tipo = 'carrusel';
    if (['idea'].includes(E.p.estado)) E.p.estado = 'diseno';
    const ids = new Set(); ls.forEach((l) => { if (l.datos.foto && l.datos.foto.mediaId) ids.add(l.datos.foto.mediaId); });
    C.vincularMaterial(E.p, [...ids]);
    E.i = 0; E.sel = null; E.verOpciones = false; E.tab = 'contenido';
    // si venía de un error de la IA, hay que soltarlo: si no, la pantalla se queda en Generar
    if (E.gen && E.gen.ctl) E.gen.ctl.abort(); E.gen = null;
    P.reconstruir(E.p.pieza); const h = E.p.historial || (E.p.historial = []); h.push({ t: Date.now(), label: 'Opción elegida', pieza: P.sinCapas(E.p.pieza), caption: E.p.caption || '', tipo: E.p.tipo }); while (h.length > 20) h.shift();
    guardar(); pMesa(); aviso('Abrí la opción en el lienzo. Podés cambiarla cuando quieras desde Otras opciones.');
  }
  function armarAMano() {
    const tenia = hayPieza();
    const m = colocarMaterial(), f = m[0] ? { mediaId: m[0].id, foco: { x: 0.5, y: 0.5 }, tratamiento: 'bn', ancho: m[0].ancho } : null;
    let tit = (E.p.titulo || '').replace(/[¡!]/g, ''); if (tit.length > 36) tit = tit.slice(0, 37).replace(/\s+\S*$/, '').slice(0, 36);
    const base = f ? P.nuevaLamina('foto-degrade', { foto: f, titular: tit, serif: '', apoyo: '', etiqueta: '' }, 'gancho') : P.nuevaLamina('cita-miel', { serif: tit.toLowerCase(), etiqueta: '' }, 'gancho');
    const ls = [base]; if (esCarrusel()) ls.push(P.nuevaLamina('cita-miel', { serif: 'mandanos una foto de tu casa y la miramos juntos', etiqueta: '@ccgconstruccionessas' }, 'cierre'));
    usarOpcion({ receta: base.receta, datos: base.datos, laminas: ls.map((l) => ({ receta: l.receta, datos: l.datos, rol: l.rol })), caption: '' });
    // si reemplazó una pieza que ya existía, se tiene que poder deshacer
    if (!tenia) E.undo = []; pBarra();
  }
  const anchoOpciones = () => Math.min(900, Math.max(0, E.r.lienzo.clientWidth - 56));
  function vistaGenerar() {
    const L = E.r.lienzo; L.className = 'g-lienzo sin-lienzo'; const p = E.p;
    if (E.gen && !E.gen.error) {
      L.append(el('div', { class: 'gen-estado', role: 'status' }, el('h2', {}, 'Claude está armando tres opciones'), el('p', { class: 'mu' }, 'Mira el material, la idea y las reglas de la marca. Suele tardar unos segundos.'), el('div', { class: 'progreso', style: 'width:280px' }, el('i')), el('button', { class: 'u', type: 'button', onclick: () => E.gen.ctl.abort() }, 'Cancelar')));
      return;
    }
    if (E.verOpciones && E.opciones && !E.gen) {
      const wrap = el('div', { class: 'opciones' });
      wrap.append(el('div', { class: 'op-cab' }, el('h2', {}, 'Elegí una opción para seguir'), el('p', { class: 'mu' }, hayPieza() ? 'Al elegir otra, la pieza actual se reemplaza. Podés deshacerlo con ⌘Z.' : 'Podés cambiar todo después: textos, foto, composición.')));
      // la miniatura toma el ancho de su columna: con ancho fijo se pisaban en pantallas de 1280
      const disp = anchoOpciones(), cols = disp >= (esHistoria() ? 528 : 618) ? 3 : 2, anchoMini = Math.max(160, Math.min(esHistoria() ? 230 : 260, Math.floor((disp - 24 * (cols - 1)) / cols)));
      E.opAncho = disp;
      const g = el('div', { class: 'versiones', style: `grid-template-columns:repeat(${cols},${anchoMini}px)` });
      E.opciones.opciones.forEach((o, k) => {
        const ls = o.laminas && o.laminas.length ? o.laminas : [{ receta: o.receta, datos: o.datos, rol: '' }], n = ls.length;
        const lam0 = lamDeOpcion({ receta: ls[0].receta, datos: ls[0].datos, rol: ls[0].rol }, 0, n);
        const v = el('div', { class: 'v' }, el('div', { class: 'op-pieza', role: 'button', tabindex: '0', 'aria-label': `Usar la opción ${k + 1}`, onclick: () => usarOpcion(o), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); usarOpcion(o); } } }, M.miniatura(lam0, anchoMini)));
        if (n > 1) v.append(el('div', { class: 'op-tira' }, ls.slice(1).map((l, j) => el('span', { title: C.Pieza.nombreRol(l.rol) }, M.miniatura(lamDeOpcion({ receta: l.receta, datos: l.datos, rol: l.rol }, j + 1, n), 34)))));
        v.append(el('div', { class: 'op-pie' }, el('span', { class: 'lab' }, `Opción ${k + 1} · ${(M.receta(ls[0].receta) || { nombre: ls[0].receta }).nombre}${n > 1 ? ` · ${n} láminas` : ''}`), el('button', { class: 'u', type: 'button', onclick: () => usarOpcion(o) }, 'Usar esta')));
        g.append(v);
      });
      wrap.append(g);
      if (E.opciones.avisos) wrap.append(el('p', { class: 'mu' }, E.opciones.avisos));
      wrap.append(el('div', { class: 'op-acc' }, el('button', { class: 'sec', type: 'button', disabled: !C.IA.hay(), onclick: () => { E.verOpciones = false; E.opciones = null; generar(); } }, 'Pedir otras tres'), hayPieza() ? el('button', { class: 'u', type: 'button', onclick: () => { E.verOpciones = false; pMesa(); } }, 'Volver a la pieza actual') : null, el('button', { class: 'u', type: 'button', onclick: () => { E.verOpciones = false; E.opciones = null; pMesa(); } }, 'Editar la idea o el material')));
      L.append(wrap); return;
    }
    // formulario inicial
    const m = colocarMaterial(), caja = el('div', { class: 'gen-form' });
    caja.append(el('span', { class: 'lab' }, hayPieza() ? 'Otras opciones' : 'Armar la pieza'), el('h2', {}, hayPieza() ? 'Pedí otras tres opciones' : 'Todavía no tiene pieza'), el('p', { class: 'mu', style: 'max-width:46ch' }, 'Elegí el material, escribí la idea y Claude arma tres opciones en una sola respuesta. Después elegís una y la editás.'));
    const mat = el('div', { class: 'gen-mat' });
    m.forEach((x) => mat.append(el('span', { class: 'gm' }, el('img', { src: C.urlDe(x.thumbId || x.assetId), alt: x.nombre, title: x.nombre }), x.tipo === 'video' ? el('span', { class: 'dur' }, icono('play', 9)) : null, el('button', { type: 'button', 'aria-label': 'Sacar ' + x.nombre, onclick: () => { p.media = p.media.filter((q) => q !== x.id); const mm = C.medio(x.id); if (mm) { mm.usadoEn = (mm.usadoEn || []).filter((q) => q !== p.id); C.Store.guardar('media', mm, 0); } guardar(); pMesa(); } }, icG('cerrar', 12)))));
    caja.append(el('div', { class: 'campo' }, el('span', { class: 'lab' }, 'Material elegido'), m.length ? mat : el('p', { class: 'mu' }, 'Todavía no elegiste material. Sin fotos, Claude arma sólo composiciones de texto.'),
      el('button', { class: 'u', type: 'button', style: 'align-self:flex-start', onclick: async () => { const ids = await elegirMaterial({ titulo: 'Elegir material para esta publicación', multiple: true, elegidos: p.media || [] }); if (!ids) return; const nuevos = ids.filter((id) => !(p.media || []).includes(id)); p.media = (p.media || []).filter((id) => ids.includes(id)); C.vincularMaterial(p, nuevos); guardar(); pMesa(); } }, m.length ? 'Cambiar el material' : 'Elegir material')));
    const idea = el('textarea', { rows: 4, placeholder: 'Qué se muestra, qué se dice. Ej: avance de la losa, una etapa por vez', 'aria-label': 'Idea de la publicación', oninput: () => { p.nota = idea.value; guardar(); } }); idea.value = p.nota || '';
    caja.append(el('div', { class: 'campo' }, el('span', { class: 'lab' }, `Idea · ${nombreTipo(p.tipo)}`), idea));
    if (E.gen && E.gen.error) caja.append(el('div', { class: 'nota-caja error-caja', role: 'alert' }, E.gen.error, E.gen.code === 'rate_limited' || E.gen.code === 'not_granted' ? el('div', { class: 'mu', style: 'margin-top:6px' }, 'Mientras tanto podés armar la pieza a mano.') : null));
    const hay = C.IA.hay();
    caja.append(el('div', { class: 'gen-acc' }, hay ? el('button', { class: 'primary', type: 'button', onclick: () => { E.gen = null; generar(); } }, E.gen && E.gen.error ? 'Probar de nuevo' : 'Generar') : null, el('button', { class: hay ? 'u' : 'primary', type: 'button', onclick: armarAMano }, 'Armarla a mano'), hayPieza() ? el('button', { class: 'u', type: 'button', onclick: () => { E.verOpciones = false; E.gen = null; pMesa(); } }, 'Volver a la pieza actual') : null, E.opciones ? el('button', { class: 'u', type: 'button', onclick: () => { E.verOpciones = true; E.gen = null; pMesa(); } }, 'Ver las opciones anteriores') : null));
    if (!hay) caja.append(el('p', { class: 'mu' }, C.IA.mensajeError({ code: 'no_ia' })));
    L.append(caja);
  }

  // ---------------------------------------------------------------- tira de láminas (carrusel)
  function mutarLaminas(label, fn, o = {}) { cambiar(label, (p) => fn(p.pieza.laminas, p), { parts: ['lienzo', 'tira', 'chq', 'panel', 'barra'], ...o }); }
  let arrastrando = -1;
  function pTira() {
    const T = E.r.tira; T.replaceChildren(); if (!hayPieza() || E.modo !== 'editor' || (esHistoria() && E.p.pieza.laminas.length === 1)) { T.style.display = 'none'; return; }
    T.style.display = 'flex'; if (!esCarrusel() && E.p.pieza.laminas.length === 1) { T.classList.add('una'); } else T.classList.remove('una');
    const ls = E.p.pieza.laminas, n = ls.length;
    const fila = el('div', { class: 'tira-fila' });
    ls.forEach((l, i) => {
      const b = el('div', { class: 'tl' + (i === E.i ? ' on' : ''), draggable: n > 1 ? 'true' : 'false', role: 'button', tabindex: '0', 'aria-label': `Lámina ${i + 1}${l.rol ? ', ' + P.nombreRol(l.rol) : ''}`, 'aria-current': i === E.i ? 'true' : null,
        onclick: () => { E.i = i; E.sel = null; pMesa(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); E.i = i; E.sel = null; pMesa(); } },
        ondragstart: (e) => { arrastrando = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); b.classList.add('arr'); },
        ondragend: () => { arrastrando = -1; b.classList.remove('arr'); [...fila.children].forEach((c) => c.classList.remove('sobre')); },
        ondragover: (e) => { if (arrastrando >= 0) { e.preventDefault(); b.classList.add('sobre'); } }, ondragleave: () => b.classList.remove('sobre'),
        ondrop: (e) => { e.preventDefault(); const de = arrastrando; arrastrando = -1; if (de < 0 || de === i) return; moverLamina(de, i); } },
      el('span', { class: 'mini' }, M.miniatura(l, 56)), el('span', { class: 'lab' }, n > 1 ? `${i + 1}${l.rol ? ' ' + P.nombreRol(l.rol) : ''}` : 'Pieza única'));
      fila.append(b);
    });
    const mas = el('button', { class: 'mas', type: 'button', 'aria-label': 'Agregar lámina', 'data-tip': 'Agregar lámina', onclick: menuAgregar }, icG('mas'));
    fila.append(mas); T.append(fila);
    T.append(el('div', { class: 'tira-acc' },
      el('button', { class: 'u', type: 'button', disabled: E.i === 0, onclick: () => moverLamina(E.i, E.i - 1) }, 'Mover a la izquierda'), el('button', { class: 'u', type: 'button', disabled: E.i === n - 1, onclick: () => moverLamina(E.i, E.i + 1) }, 'Mover a la derecha'),
      el('button', { class: 'u', type: 'button', onclick: duplicarLamina }, 'Duplicar'), el('button', { class: 'u', type: 'button', disabled: n === 1, onclick: borrarLamina }, 'Borrar lámina')));
  }
  function moverLamina(de, a) { if (a < 0 || a >= E.p.pieza.laminas.length) return; mutarLaminas('Reordenar láminas', (ls) => { const [x] = ls.splice(de, 1); ls.splice(a, 0, x); }); E.i = a; pMesa(); }
  function duplicarLamina() { const era = E.p.tipo; mutarLaminas('Duplicar lámina', (ls, p) => { if (p.tipo === 'post') p.tipo = 'carrusel'; const c = copia(ls[E.i]); c.extras = c.extras.map((e) => ({ ...e, id: 'libre-' + C.uid() })); ls.splice(E.i + 1, 0, c); }); E.i += 1; pMesa(); aviso(era === 'post' ? 'Lámina duplicada. La publicación ahora es un carrusel.' : 'Lámina duplicada.'); }
  async function borrarLamina() {
    const n = E.p.pieza.laminas.length; if (n === 1) return;
    const ok = await confirmar({ titulo: 'Borrar lámina', texto: `Se borra la lámina ${E.i + 1} de ${n}. Podés deshacerlo con ⌘Z.`, ok: 'Borrar', peligro: true }); if (!ok) return;
    const k = E.i; mutarLaminas('Borrar lámina', (ls) => { ls.splice(k, 1); }); E.i = Math.max(0, Math.min(k, n - 2)); pMesa();
  }
  function menuAgregar() {
    const m = colocarMaterial(), fotos = m.filter((x) => x.tipo === 'foto'), hayVideo = C.medios().some((x) => x.tipo === 'video'), cur = lamActual();
    const foto = (f) => ({ mediaId: f.id, foco: { x: 0.5, y: 0.5 }, tratamiento: 'bn', ancho: f.ancho });
    const nueva = (receta, datos, rol, label) => { const k = E.i + 1; mutarLaminas(label, (ls, p) => { ls.splice(k, 0, P.nuevaLamina(receta, datos, rol, true)); if (p.tipo === 'post') p.tipo = 'carrusel'; }); E.i = k; E.tab = 'contenido'; pMesa(); dlg.cerrar(); };
    const op = (t, d, f, off) => el('button', { type: 'button', disabled: !!off, onclick: f }, el('b', {}, t), el('span', { class: 'mu' }, off || d));
    const cuerpo = el('div', { class: 'menu-add' },
      op('Lámina de foto', 'Foto arriba y bloque de texto', async () => { let f = fotos[0]; const ids = await elegirMaterial({ titulo: 'Elegir la foto', filtro: 'foto' }); if (!ids) return; f = C.medio(ids[0]); C.vincularMaterial(E.p, [f.id]); nueva('foto-bloque', { foto: foto(f) }, 'desarrollo', 'Agregar lámina de foto'); }),
      op('Lámina de texto con lista', 'Tres a cinco ítems entre líneas', () => nueva('lista', { items: [], fondo: 'crema' }, 'desarrollo', 'Agregar lámina de lista')),
      op('Lámina de video', 'Un video de Material con texto encima', async () => { const ids = await elegirMaterial({ titulo: 'Elegir el video', filtro: 'video' }); if (!ids) return; const v = C.medio(ids[0]); C.vincularMaterial(E.p, [v.id]); nueva('foto-degrade', { foto: { mediaId: v.id, foco: { x: 0.5, y: 0.5 }, tratamiento: 'bn', ancho: v.ancho }, serif: '', titular: '' }, 'prueba', 'Agregar lámina de video'); }, hayVideo ? '' : 'Subí un video en Material primero'),
      op('Lámina de cierre', 'Una sola acción y la cuenta', () => nueva('cita-miel', { serif: 'mandanos una foto de tu casa y la miramos juntos', etiqueta: '@ccgconstruccionessas' }, 'cierre', 'Agregar lámina de cierre')));
    if (cur && !esCarrusel()) cuerpo.prepend(el('p', { class: 'nota-caja' }, 'Al sumar una lámina, esta publicación pasa de post a carrusel.'));
    const dlg = abrir({ titulo: 'Agregar lámina', cuerpo, acciones: [{ texto: 'Cancelar', clase: 'u' }] });
  }

  // ---------------------------------------------------------------- panel derecho
  const TABS = [['contenido', 'Contenido'], ['foto', 'Foto'], ['composicion', 'Composición'], ['capas', 'Capas'], ['posteo', 'Posteo'], ['chequeo', 'Chequeo']];
  function pTabs() {
    const T = E.r.tabs; if (!T) return; T.replaceChildren(); T.style.display = E.modo === 'editor' ? 'flex' : 'none';
    const { e, a } = contarChq();
    TABS.forEach(([k, n]) => T.append(el('button', { type: 'button', class: k === E.tab ? 'on' : '', 'aria-pressed': k === E.tab ? 'true' : 'false', onclick: () => { E.tab = k; pTabs(); pPanel(); } }, n, k === 'chequeo' && (e + a) ? el('span', { class: 'n' + (e ? '' : ' av'), 'aria-label': `${e} errores y ${a} avisos` }, String(e + a)) : null)));
  }
  const nad = (t) => el('p', { class: 'mu' }, t);
  // panel derecho en la vista de opciones: resumen de la idea, el material y qué se puede cambiar después
  function pResumen(P0) {
    const p = E.p, m = colocarMaterial(), g = (t, ...h) => el('div', { class: 'grupo-p' }, el('span', { class: 'lab' }, t), ...h);
    P0.append(el('div', { style: 'padding:18px 20px;display:flex;flex-direction:column;gap:18px' },
      el('h3', { style: 'margin:0;font-size:15px' }, 'Qué se está armando'),
      g('Idea', el('p', { class: 'mu', style: 'margin:0;white-space:pre-wrap' }, (p.nota || '').trim() || 'Sin idea escrita. Claude usó el material y la línea de la marca.')),
      g(`Material usado · ${m.length}`, m.length ? el('div', { class: 'gen-mat' }, m.map((x) => el('span', { class: 'gm' }, el('img', { src: C.urlDe(x.thumbId || x.assetId), alt: x.nombre, title: x.nombre })))) : el('p', { class: 'mu', style: 'margin:0' }, 'Sin fotos: las composiciones son sólo de texto.')),
      g('Formato', el('p', { class: 'mu', style: 'margin:0' }, `${nombreTipo(p.tipo)} · ${formatoBase()}`)),
      g('Después se puede cambiar', el('ul', { class: 'mu', style: 'margin:0;padding-left:16px;display:flex;flex-direction:column;gap:4px' }, ['Los textos de cada lámina', 'La foto, su encuadre y su tratamiento', 'La composición de cualquier lámina', 'El epígrafe y las capas sueltas'].map((t) => el('li', {}, t)))),
      el('p', { class: 'mu', style: 'margin:0' }, 'Elegí una opción con Usar esta. Se puede volver a esta vista con Otras opciones.')));
  }
  function pPanel() {
    const P0 = E.r.panel; if (!P0) return; const sc = P0.scrollTop; P0.replaceChildren();
    const resumen = E.modo === 'generar' && E.verOpciones && E.opciones && !E.gen;
    P0.style.display = (E.modo === 'editor' || resumen) ? 'flex' : 'none';
    if (resumen) { pResumen(P0); return; }
    if (E.modo !== 'editor' || !hayPieza()) return;
    ({ contenido: C.Paneles.contenido, foto: C.Paneles.foto, composicion: C.Paneles.composicion, capas: C.Paneles.capas, posteo: C.Paneles.posteo, chequeo: C.Paneles.chequeo })[E.tab](P0, E, api);
    P0.scrollTop = sc;
  }

  // ---------------------------------------------------------------- mesa
  function pMesa() {
    if (!vivo()) return;
    E.modo = (E.verOpciones || E.gen || !hayPieza()) ? 'generar' : 'editor';
    const L = E.r.lienzo; L.replaceChildren(); L.className = 'g-lienzo'; L.onclick = null;
    E.r.tira.replaceChildren(); E.r.tira.style.display = 'none';
    if (E.modo === 'generar') vistaGenerar();
    pHerr(); pVer(); pBarra(); pTabs(); pPanel(); pSemana(); pChat();
    if (E.modo === 'editor') { pTira(); C.Lienzo.pintar(); programarChequeo(); }
  }

  // ---------------------------------------------------------------- Pedile a Claude
  const ATAJOS = [['Más corto', 'Hacé los textos más cortos, sin perder la idea'], ['Otra portada', 'Probá otra portada con otra composición'], ['Sumar lámina', 'Sumá una lámina de desarrollo antes del cierre']];
  function pChat() {
    const c = E.r.chat; if (!c) return; c.replaceChildren(); c.classList.toggle('cerrado', E.chatCerrado); c.style.display = E.modo === 'editor' ? 'flex' : 'none';
    if (E.modo !== 'editor') return;
    c.append(el('div', { class: 'cab' }, el('b', { onclick: () => { E.chatCerrado = !E.chatCerrado; pChat(); }, role: 'button', tabindex: '0' }, 'Pedile a Claude'), el('div', {}, el('button', { type: 'button', onclick: () => { E.chat = []; pChat(); } }, 'Nueva charla'), el('button', { type: 'button', onclick: () => { E.chatCerrado = !E.chatCerrado; pChat(); } }, E.chatCerrado ? 'Abrir' : 'Plegar'))));
    const msgs = el('div', { class: 'msgs', 'aria-live': 'polite' });
    if (!E.chat.length) msgs.append(el('div', { class: 'cl mu' }, C.IA.hay() ? 'Pedile un cambio a esta pieza y lo aplico. Cada cambio se puede deshacer.' : C.IA.mensajeError({ code: 'no_ia' })));
    E.chat.forEach((m) => msgs.append(el('div', { class: m.de === 'yo' ? 'yo' : 'cl' + (m.error ? ' err' : '') }, m.texto, m.deshacer ? el('div', {}, el('button', { class: 'u mu', type: 'button', style: 'font-size:12px', onclick: () => { deshacer(); m.deshacer = false; pChat(); } }, 'Deshacer este cambio')) : null)));
    if (E.pidiendo) msgs.append(el('div', { class: 'cl mu' }, 'Claude está pensando… ', el('button', { class: 'u mu', type: 'button', style: 'font-size:12px', onclick: () => E.pidiendo.abort() }, 'Cancelar')));
    c.append(msgs);
    const ta = el('textarea', { placeholder: 'Pedile un cambio a esta pieza', 'aria-label': 'Pedido a Claude', disabled: !C.IA.hay() || !!E.pidiendo, onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); enviar(); } } });
    const enviar = () => { const t = ta.value.trim(); if (t) pedirCambio(t); };
    c.append(el('div', { class: 'entrada' }, ta, el('div', { class: 'pie' }, el('div', { class: 'atajos' }, ATAJOS.filter(([t]) => !(esHistoria() && t === 'Sumar lámina')).map(([t, q]) => el('button', { type: 'button', disabled: !C.IA.hay() || !!E.pidiendo, onclick: () => pedirCambio(q, t) }, t))), el('button', { class: 'primary', type: 'button', disabled: !C.IA.hay() || !!E.pidiendo, onclick: enviar }, 'Enviar'))));
    msgs.scrollTop = msgs.scrollHeight;
  }
  async function pedirCambio(texto, corto) {
    if (E.pidiendo || !hayPieza()) return; flush();
    if (/sum[aá] una l[aá]mina/i.test(texto) && !esCarrusel()) { const ok = await confirmar({ titulo: 'Sumar una lámina', texto: 'Al sumar una lámina, esta publicación pasa de post a carrusel. ¿Seguimos?', ok: 'Seguir' }); if (!ok) return; }
    const ctl = new AbortController(); E.pidiendo = ctl; E.chat.push({ de: 'yo', texto: corto || texto }); pChat();
    try {
      const r = await C.IA.editarPieza({ post: E.p, instruccion: texto, signal: ctl.signal });
      if (!vivo()) return; E.pidiendo = null;
      const msg = { de: 'cl', texto: r.mensaje + (r.avisos ? ' ' + r.avisos : '') };
      if (r.cambios.length || r.agregar.length || r.quitar.length || r.caption != null) { const nota = aplicarCambiosIA(r); if (nota) msg.texto += ' ' + nota; msg.deshacer = true; }
      E.chat.push(msg);
    } catch (e) {
      if (!vivo()) return; E.pidiendo = null;
      E.chat.push({ de: 'cl', error: true, texto: ctl.signal.aborted || (e && e.code === 'cancelled') ? 'Se canceló el pedido.' : C.IA.mensajeError(e) });
    }
    pChat();
  }
  function aplicarCambiosIA(r) {
    const notas = [], prev = JSON.stringify(E.p.pieza.laminas.map((l) => l.receta));
    cambiar('Pedile a Claude: ' + (E.chat[E.chat.length - 1].texto || '').slice(0, 40), (p) => {
      const ls = p.pieza.laminas, med = C.IA.listaFotos(p);
      r.cambios.forEach((c) => {
        const l = ls[c.lamina - 1]; if (!l) return; const antes = l.receta;
        if (c.receta && c.receta !== l.receta) {
          const test = P.encaja({ ...l, datos: { ...l.datos, ...['serif', 'titular', 'apoyo', 'etiqueta'].reduce((o, k) => (c[k] !== undefined ? { ...o, [k]: c[k] } : o), {}), ...(c.items ? { items: c.items } : {}) } }, c.receta, p.pieza.formato, C.config(), c.lamina - 1, ls.length);
          if (test.ok) { l.receta = c.receta; if (P.hayManual(l)) l.manual = {}; } else notas.push(`No pude cambiar la composición de la lámina ${c.lamina}: ${test.motivo}`);
        }
        ['serif', 'titular', 'apoyo', 'etiqueta'].forEach((k) => { if (c[k] !== undefined) l.datos[k] = c[k]; }); if (c.items) l.datos.items = c.items;
        if (c.rol) l.rol = c.rol;
        if (c.mediaId) { const m = C.medio(c.mediaId); l.datos.foto = { foco: { x: 0.5, y: 0.5 }, tratamiento: 'bn', ...(l.datos.foto || {}), mediaId: c.mediaId, ancho: m ? m.ancho : 0 }; }
        if (c.tratamiento && l.datos.foto) l.datos.foto.tratamiento = c.tratamiento;
        if (l.receta !== antes && M.receta(l.receta).foto && !(l.datos.foto && l.datos.foto.mediaId) && med[0]) l.datos.foto = { mediaId: med[0].id, foco: { x: 0.5, y: 0.5 }, tratamiento: 'bn', ancho: med[0].ancho };
      });
      r.agregar.slice().sort((a, b) => b.despues - a.despues).forEach((a) => {
        const rec = M.receta(a.receta), d = { serif: a.serif || '', titular: a.titular || '', apoyo: a.apoyo || '', etiqueta: a.etiqueta || '', items: a.items || [] };
        const m = a.mediaId ? C.medio(a.mediaId) : med[0]; if (rec && rec.foto && m) d.foto = { mediaId: m.id, foco: { x: 0.5, y: 0.5 }, tratamiento: a.tratamiento || 'bn', ancho: m.ancho };
        ls.splice(Math.min(a.despues, ls.length), 0, P.nuevaLamina(a.receta, d, a.rol || 'desarrollo'));
      });
      r.quitar.slice().sort((a, b) => b - a).forEach((k) => { if (ls.length > 1) ls.splice(k - 1, 1); });
      if (r.caption != null && r.caption) p.caption = r.caption;
      if (ls.length > 1 && p.tipo === 'post') p.tipo = 'carrusel';
    }, { parts: ['lienzo', 'tira', 'chq', 'panel', 'barra'] });
    return notas.join(' ');
  }

  // ---------------------------------------------------------------- montaje
  function elegirPublicacion(cont) {
    const abiertas = C.posts().filter((x) => x.estado !== 'subido' && x.tipo !== 'reel').sort((a, b) => a.fecha.localeCompare(b.fecha));
    cont.append(el('div', { class: 'cab' }, el('h1', { class: 'tit-sec' }, 'Generar')));
    if (!abiertas.length) cont.append(el('div', { class: 'vacio', style: 'padding-top:24px' }, el('h2', {}, 'Todavía no hay nada para armar.'), el('p', {}, 'Creá una publicación en el Calendario o elegí material y usalo desde Material.'), el('div', { class: 'acc' }, el('a', { class: 'primary', href: '#calendario' }, 'Ir al Calendario'), el('a', { class: 'u', href: '#material' }, 'Ir a Material'))));
    else cont.append(el('p', { style: 'margin-bottom:12px' }, 'Elegí la publicación que querés armar.'), el('div', { class: 'lista-sel', style: 'max-width:640px' }, abiertas.map((x) => el('button', { type: 'button', onclick: () => { location.hash = `#generar/${x.id}`; } }, el('span', { class: 'mu' }, fmtCorta(x.fecha)), el('span', { class: 'ti' }, x.titulo), el('span', { class: 'mu' }, nombreEstado(x.estado))))));
  }
  function armarLayout(c) {
    const r = E.r = { semana: el('aside', { class: 'g-semana semana', 'aria-label': 'Semana' }), herr: el('div', { class: 'g-herr', role: 'toolbar', 'aria-label': 'Herramientas', 'aria-orientation': 'vertical' }),
      barra: el('div', { class: 'g-barra' }), ver: el('div', { class: 'g-ver' }), lienzo: el('div', { class: 'g-lienzo', id: 'lienzo' }), tira: el('div', { class: 'g-tira', id: 'tira' }),
      tabs: el('div', { class: 'g-tabs', role: 'toolbar' }), panel: el('div', { class: 'g-panel' }), chat: el('div', { class: 'g-chat' }) };
    c.append(el('div', { class: 'gen-app' }, r.semana, r.herr, el('section', { class: 'g-mesa' }, r.barra, r.ver, r.lienzo, r.tira), el('aside', { class: 'g-lado' }, r.tabs, r.panel, r.chat)),
      el('div', { class: 'gen-aviso aviso-compu', role: 'note' }, el('b', {}, 'Para diseñar hace falta una pantalla más grande'), el('p', {}, 'Generar necesita más ancho. Desde acá podés subir material y mirar el Calendario.'), el('a', { class: 'u', href: '#calendario' }, 'Volver al Calendario')));
  }
  function atajos(e) {
    if (!vivo() || C.hayDialogo()) return;
    const t = e.target, escribiendo = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    const cmd = e.metaKey || e.ctrlKey;
    if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); if (escribiendo && !E.ultClave) { /* dentro de un campo: se deshace la pieza igual */ } if (e.shiftKey) rehacer(); else deshacer(); return; }
    if (cmd && e.key.toLowerCase() === 'y') { e.preventDefault(); rehacer(); return; }
    if (escribiendo || cmd || E.modo !== 'editor') return;
    const k = e.key.toLowerCase(), mapa = { v: 'sel', h: 'mano', t: 'texto', i: 'imagen', l: 'linea', r: 'forma' };
    if (mapa[k]) { e.preventDefault(); ponerHerr(mapa[k]); return; }
    C.Lienzo.tecla(e);
  }
  const api = { cambiar, flush, programar, lamActual, formato, hayPieza, elegirMaterial, esCarrusel, deshacer, rehacer, pPanel, pTabs, pMesa, pTira, ponerHerr, guardar, icG, IC, aviso, chequeoTodo, pChat, contarChq, calcularChequeo, sigDe, vivo };
  C.GEapi = api;

  // si la publicación cambió en otra pestaña o la tocó otra persona (aprobó, pidió cambios, editó), se trae antes de seguir:
  // si no, el próximo guardado de acá pisaba todo lo de allá
  function traerCambios() {
    const s = C.post(E.id); if (!s || E.pend || E.gen || E.pidiendo || !(s.actualizado > E.p.actualizado)) return;
    const otraPieza = JSON.stringify(s.pieza || null) !== JSON.stringify(E.p.pieza || null);
    E.p = copia(s); E.p.historial = E.p.historial || [];
    if (E.p.pieza) { P.normalizar(E.p.pieza); if (hayPieza()) P.reconstruir(E.p.pieza); E.i = Math.min(E.i, Math.max(0, E.p.pieza.laminas.length - 1)); }
    if (otraPieza) { E.undo = []; E.redo = []; E.sel = null; E.chq.clear(); pMesa(); aviso('La publicación cambió en otra pestaña. Ya ves la versión nueva.'); }
    else if (E.modo === 'editor') { pBarra(); } else pMesa();
  }

  C.registrar('generar', {
    montar(c, arg) {
      c.classList.add('gen'); E.cont = c;
      if (!arg) { c.classList.remove('gen'); elegirPublicacion(c); E.cont = null; return; }
      const p = C.post(arg);
      if (!p) { c.classList.remove('gen'); c.append(el('div', { class: 'vacio', style: 'padding-top:24px' }, el('h2', {}, 'No encuentro esa publicación.'), el('p', {}, 'Puede que se haya borrado. Elegí otra desde el Calendario.'), el('a', { class: 'primary', href: '#calendario' }, 'Ir al Calendario'))); E.cont = null; return; }
      if (p.tipo === 'reel') { c.classList.remove('gen'); c.append(el('div', { class: 'vacio', style: 'padding-top:24px' }, el('h2', {}, 'Los reels se editan en su propio editor.'), el('a', { class: 'primary', href: '#reels/' + p.id }, 'Abrir en Reels'))); E.cont = null; return; }
      if (E.id !== arg && E.p) C.cerrarDialogos();
      if (E.id !== arg || !E.p) { E.id = arg; E.p = copia(p); E.i = 0; E.sel = null; E.undo = []; E.redo = []; E.opciones = null; E.verOpciones = false; E.gen = null; E.chat = []; E.chq = new Map(); E.zoom = 1; E.tab = 'contenido'; E.herr = 'sel'; E.ultClave = null; E.vista = { zonas: false, grilla: false, perfil: false }; }
      else E.p = copia(p);
      E.p.historial = E.p.historial || [];
      if (E.p.pieza) { P.normalizar(E.p.pieza); if (esHistoria()) E.p.pieza.formato = '9:16'; if (hayPieza()) P.reconstruir(E.p.pieza); }
      E.semana = lunesDe(E.p.fecha); E.modo = 'generar';
      armarLayout(c); pMesa();
      E.tecla = atajos; document.addEventListener('keydown', E.tecla);
      E.ro = new ResizeObserver(() => { if (E.modo === 'generar' && E.verOpciones && !E.gen && E.r.lienzo.clientWidth && Math.abs(anchoOpciones() - E.opAncho) > 8) { clearTimeout(E.rt); E.rt = setTimeout(() => { if (vivo()) pMesa(); }, 80); } if (E.modo === 'editor' && E.r.lienzo.clientWidth) { clearTimeout(E.rt); E.rt = setTimeout(() => { if (vivo() && E.modo === 'editor') C.Lienzo.pintar(); }, 80); } }); E.ro.observe(E.r.lienzo);
    },
    vaciar() { flush(); },
    alCambiar() { if (!vivo()) return; traerCambios(); if (E.r.semana) pSemana(); },
    salir() {
      C.cerrarDialogos();
      if (E.cont) { flush(); clearTimeout(tChq); E.cont.classList.remove('gen'); }
      if (E.tecla) { document.removeEventListener('keydown', E.tecla); E.tecla = null; } if (E.ro) { E.ro.disconnect(); E.ro = null; }
      if (E.gen && E.gen.ctl) E.gen.ctl.abort(); if (E.pidiendo) E.pidiendo.abort();
      E.cont = null; E.pidiendo = null; E.gen = null; E.r = {};
    },
  });
})(window.CCG);
