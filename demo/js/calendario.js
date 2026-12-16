/* calendario.js: #calendario (SPEC 5.1). Lista, Tablero, Mes y Feed con los mismos datos. */
'use strict';
(function (C) {
  const { el, aISO, deISO, hoyISO, sumarDias, lunesDe, MESES, DIAS3, fmtCorta, fmtLarga, ESTADOS, TIPOS, nombreEstado, nombreTipo, aviso, abrir, confirmar, campo, select, icono } = C;
  const Es = () => C.Estrategia;
  const H = hoyISO();
  let cont = null;
  const S = { y: +H.slice(0, 4), m: +H.slice(5, 7) - 1, vista: localStorage.getItem('ccg2-vista') || 'lista', filtro: 'todo', pasadas: false, abierto: null };
  const tx = (e) => el('span', { class: 'tx ' + e });
  const mesISO = () => `${S.y}-${C.pad(S.m + 1)}`;
  const delMes = () => C.posts().filter((p) => (p.fecha || '').startsWith(mesISO())).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.titulo.localeCompare(b.titulo));
  const FILTROS = { todo: ['Publicaciones', () => true], revision: ['Para revisar', (p) => p.estado === 'revision'], subir: ['Para subir', (p) => p.estado === 'aprobado'] };
  const pasa = (p) => FILTROS[S.filtro][1](p);
  const irEditar = (p) => { S.abierto = null; location.hash = '#' + (p.tipo === 'reel' ? 'reels' : 'generar') + '/' + p.id; };

  // ---------------------------------------------------------------- miniatura de una publicación
  function miniPost(p, ancho) {
    const lam = p.pieza && p.pieza.laminas && p.pieza.laminas[0];
    if (lam && lam.layers) return C.Motor.miniatura({ ...lam, fmt: lam.fmt || p.pieza.formato || '4:5' }, ancho);
    const m = (p.media || []).map(C.medio).find(Boolean);
    if (m) return el('div', { style: `width:${ancho}px;height:${Math.round(ancho * 1.25)}px;overflow:hidden;background:var(--fill)` }, el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: '', style: 'width:100%;height:100%;object-fit:cover;display:block' }));
    return el('div', { class: 'sin-mini', style: `width:${ancho}px;height:${Math.round(ancho * 1.25)}px` }, 'Sin pieza todavía');
  }

  // ---------------------------------------------------------------- acciones sobre una publicación
  async function eliminar(p) {
    const ok = await confirmar({ titulo: 'Eliminar publicación', texto: `Se elimina "${p.titulo}" con su pieza y comentarios. No se puede deshacer. El material queda en el banco.`, ok: 'Eliminar', peligro: true });
    if (!ok) return false;
    if (S.abierto === p.id) S.abierto = null;
    C.borrarPost(p); aviso('Publicación eliminada.'); return true;
  }
  const tacho = (p) => el('button', { class: 'ib-tacho', type: 'button', 'aria-label': 'Eliminar', title: 'Eliminar', onclick: (e) => { e.stopPropagation(); eliminar(p); } }, icono('tacho'));
  function cambiarEstado(p, estado) { p.estado = estado; if (estado === 'subido' && p.fecha > H) p.fecha = H; C.guardarPost(p); }
  function pedirCambios(p, cerrarDetalle) {
    const t = el('textarea', { placeholder: 'Qué hay que cambiar', rows: 4 });
    abrir({ titulo: 'Pedir cambios', cuerpo: [el('p', {}, `Escribí qué hay que cambiar en "${p.titulo}". La publicación vuelve a En diseño.`), campo('Comentario', t)], acciones: [
      { texto: 'Cancelar', clase: 'u' },
      { texto: 'Pedir cambios', clase: 'primary', onclick: (e, d) => {
        const txt = t.value.trim(); if (!txt) { t.focus(); aviso('Escribí el comentario antes de pedir cambios.', 'error'); return false; }
        p.comentarios = [...(p.comentarios || []), { autor: C.usuario.nombre || 'Equipo', texto: txt, fecha: hoyISO() }]; cambiarEstado(p, 'diseno'); aviso('Pedido de cambios guardado.'); if (cerrarDetalle) cerrarDetalle();
      } }] });
  }
  async function aprobar(p, cerrarDetalle) {
    const prohibidas = C.config().frasesProhibidas;
    const lams = (p.pieza && p.pieza.laminas) || [];
    let errores = 0; const listas = []; for (const [i, l] of lams.entries()) { const li = await C.Motor.chequearCompleto({ ...l, fmt: l.fmt || p.pieza.formato || '4:5' }, prohibidas, i === 0 ? { caption: p.caption || '' } : {}); listas.push(li); errores += C.Motor.resumenChequeo(li).errores; }
    if (errores) {
      const ok = await confirmar({ titulo: 'Aprobar con errores', texto: `El Chequeo marca ${errores} ${errores === 1 ? 'error' : 'errores'} en esta pieza. ¿La aprobás igual?`, detalle: C.Motor.listarErrores(listas), ok: 'Aprobar igual', cancelar: 'Revisar' });
      if (!ok) return;
    }
    cambiarEstado(p, 'aprobado'); aviso('Aprobada.'); if (cerrarDetalle) cerrarDetalle();
  }
  function marcarSubida(p, cerrarDetalle) { const antes = p.fecha; cambiarEstado(p, 'subido'); aviso(p.fecha === antes ? 'Marcada como subida.' : 'Marcada como subida. Su fecha pasó a hoy, que es cuando salió.'); if (cerrarDetalle) cerrarDetalle(); }

  function detalle(p, cerrar) {
    const txt = el('div', { class: 'txt' }, el('span', { class: 'lab' }, p.caption ? 'Texto del posteo' : 'Nota'), el('p', {}, p.caption || p.nota || 'Sin texto todavía.'));
    const lams = (p.pieza && p.pieza.laminas) || [];
    if (lams.length) txt.append(el('span', { class: 'lab' }, 'Composición'), el('p', {}, lams.map((l) => (C.Motor.receta(l.receta) || { nombre: l.receta }).nombre).filter((v, i, a) => a.indexOf(v) === i).join(' · ')));
    if ((p.comentarios || []).length) { txt.append(el('span', { class: 'lab' }, 'Comentarios')); p.comentarios.forEach((c) => txt.append(el('div', { class: 'com' }, el('b', {}, c.autor + ' '), el('span', { class: 'mu' }, fmtCorta(c.fecha)), el('div', {}, c.texto)))); }
    const acc = el('div', { class: 'acc' });
    const b = (t, f, clase = 'u') => acc.append(el('button', { class: clase, type: 'button', onclick: f }, t));
    const bEd = el('button', { class: 'u solo-compu', type: 'button', onclick: () => { if (cerrar) cerrar(); irEditar(p); } }, p.tipo === 'reel' ? 'Editar reel' : 'Editar pieza'); acc.append(bEd);
    acc.append(el('span', { class: 'mu solo-movil' }, 'Para diseñar abrilo en la compu.'));
    b('Editar datos', () => dialogoPost(p, cerrar));
    if (p.estado === 'diseno' && lams.length) b('Pasar a revisión', () => { cambiarEstado(p, 'revision'); aviso('Pasó a revisión.'); if (cerrar) cerrar(); });
    if (['revision', 'aprobado'].includes(p.estado) && lams.length) b('Pedir cambios', () => pedirCambios(p, cerrar));
    if (['diseno', 'revision'].includes(p.estado) && lams.length) b('Aprobar', () => aprobar(p, cerrar), 'primary');
    if (p.estado === 'aprobado') b('Marcar como subida', () => marcarSubida(p, cerrar), 'primary');
    if (p.estado === 'subido') b('Volver a aprobada', () => { cambiarEstado(p, 'aprobado'); if (cerrar) cerrar(); });
    return { mini: miniPost(p, 132), txt, acc };
  }

  // ---------------------------------------------------------------- diálogo de alta y edición
  function dialogoPost(p, cerrarPrevio, fechaInicial) {
    const nuevo = !p;
    const fecha = el('input', { type: 'date', value: p ? p.fecha : fechaInicial || H });
    const tipo = select(p && p.tipo === 'post' ? [...TIPOS, ['post', 'Post']] : TIPOS, p ? p.tipo : 'carrusel');
    const titulo = el('input', { type: 'text', value: p ? p.titulo : '', placeholder: 'Ej: Cómo va la losa', maxlength: 80 });
    const nota = el('textarea', { rows: 3, placeholder: 'Qué se muestra, qué se dice, qué foto' }); nota.value = p ? p.nota || '' : '';
    const error = el('div', { class: 'error-txt', role: 'alert' });
    // fotos y videos: se eligen o se suben acá mismo, para que la publicación no nazca vacía
    let ids = [...((p && p.media) || [])], subiendo = 0;
    const tira = el('div', { class: 'post-fotos' }), estadoSub = el('div', { class: 'mu', role: 'status' });
    const pintarFotos = () => {
      ids = ids.filter((id) => C.medio(id));
      tira.replaceChildren(...ids.map((id) => { const m = C.medio(id); return el('span', { class: 'pf' }, el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: m.nombre }), el('button', { type: 'button', 'aria-label': 'Quitar ' + m.nombre, onclick: () => { ids = ids.filter((x) => x !== id); pintarFotos(); } }, '×')); }));
      tira.hidden = !ids.length;
    };
    const archivo = el('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mov', style: 'display:none', onchange: async () => {
      const lista = [...archivo.files]; archivo.value = '';
      for (const f of lista) {
        subiendo++; estadoSub.textContent = `Subiendo ${f.name}…`;
        try { const m = await C.subirMaterial(f, {}); ids.push(m.id); estadoSub.textContent = ''; pintarFotos(); }
        catch (e) { estadoSub.textContent = `${f.name}: ${e.message}`; }
        finally { subiendo--; }
      }
    } });
    const fotos = el('div', { class: 'campo' }, el('span', { class: 'lab' }, 'Fotos y videos'), tira, el('div', { class: 'pf-acc' },
      C.cap.assets ? el('button', { class: 'sec', type: 'button', onclick: () => archivo.click() }, 'Subir desde la compu') : null,
      el('button', { class: 'u', type: 'button', onclick: async () => { const r = await C.GEapi.elegirMaterial({ titulo: 'Elegir de Material', multiple: true, elegidos: ids }); if (r) { ids = r; pintarFotos(); } } }, 'Elegir de Material')), estadoSub, archivo);
    pintarFotos();
    const acciones = [{ texto: 'Cancelar', clase: 'u' }];
    if (p) acciones.unshift({ texto: 'Eliminar', clase: 'u', onclick: async () => { if (!(await eliminar(p))) return false; if (cerrarPrevio) cerrarPrevio(); } });
    acciones.push({ texto: nuevo ? 'Crear publicación' : 'Guardar', clase: 'primary', onclick: () => {
      const t = titulo.value.trim(); error.textContent = '';
      if (!t) { error.textContent = 'Poné un título o una idea para la publicación.'; titulo.focus(); return false; }
      if (!fecha.value) { error.textContent = 'Elegí la fecha.'; fecha.focus(); return false; }
      if (subiendo) { error.textContent = 'Esperá a que terminen de subir los archivos.'; return false; }
      if (nuevo) { const np = C.nuevoPost({ fecha: fecha.value, tipo: tipo.value, titulo: t, nota: nota.value.trim() }); if (ids.length) C.vincularMaterial(C.post(np.id), ids); S.y = +np.fecha.slice(0, 4); S.m = +np.fecha.slice(5, 7) - 1; S.abierto = np.id; S.filtro = 'todo'; aviso('Publicación creada como idea.'); }
      else {
        // una historia es una sola pieza vertical
        if (tipo.value === 'historia' && p.pieza && p.pieza.laminas.length > 1) { error.textContent = 'Esta pieza tiene varias láminas. Para una historia creá otra publicación.'; return false; }
        if (tipo.value === 'historia' && p.pieza && p.pieza.formato !== '9:16') { p.pieza.formato = '9:16'; p.pieza.laminas.forEach((l) => { l.manual = {}; l.orden = null; delete l.layers; }); C.Pieza.reconstruir(p.pieza); }
        Object.assign(p, { fecha: fecha.value, tipo: tipo.value, titulo: t, nota: nota.value.trim() });
        (p.media || []).filter((id) => !ids.includes(id)).forEach((id) => { const m = C.medio(id); if (m) { m.usadoEn = (m.usadoEn || []).filter((x) => x !== p.id); C.Store.guardar('media', m, 0); } });
        p.media = [...ids]; C.vincularMaterial(p, ids); aviso('Cambios guardados.'); if (cerrarPrevio) cerrarPrevio(); }
    } });
    abrir({ titulo: nuevo ? 'Nueva publicación' : 'Datos de la publicación', cuerpo: [el('div', { class: 'fila' }, campo('Fecha', fecha), campo('Tipo', tipo)), campo('Título o idea', titulo), fotos, campo('Nota', nota), error], acciones });
  }

  // ---------------------------------------------------------------- Proponer ideas
  function dialogoIdeas() {
    if (!C.IA.hay() || C.IA.oculta || !Es().textoRitmo()) return;
    const lunesHoy = lunesDe(H), opciones = [0, 7, 14].map((n) => { const l = sumarDias(lunesHoy, n); return [l, `${n === 0 ? 'Esta semana' : n === 7 ? 'La semana que viene' : 'En dos semanas'} (${fmtCorta(l)} al ${fmtCorta(sumarDias(l, 6))})`]; });
    const sel = select(opciones, deISO(H).getDay() >= 4 || deISO(H).getDay() === 0 ? opciones[1][0] : opciones[0][0]);
    const cuerpo = el('div', { class: 'dlg-ideas', style: 'display:flex;flex-direction:column;gap:16px' });
    let ctl = null;
    const api = abrir({ titulo: 'Proponer ideas para la semana', cuerpo, ancho: 640, onCerrar: () => { if (ctl) ctl.abort(); } });
    const inicio = () => {
      cuerpo.replaceChildren(el('p', {}, `Claude lee tu estrategia, mira lo publicado y el material sin usar, y propone ${Es().textoRitmo()}. Vos aceptás, cambiás la fecha o descartás cada una. La primera vez te pide permiso.`), campo('Semana', sel),
        el('div', {}, el('button', { class: 'primary', type: 'button', onclick: pedir }, 'Proponer ideas')));
    };
    async function pedir() {
      ctl = new AbortController();
      cuerpo.replaceChildren(el('p', {}, 'Claude está pensando las ideas. Puede tardar unos segundos.'), el('div', { class: 'progreso', role: 'progressbar', 'aria-label': 'Esperando a Claude' }, el('i')), el('div', {}, el('button', { class: 'u', type: 'button', onclick: () => { ctl.abort(); inicio(); } }, 'Cancelar')));
      try { const r = await C.IA.proponerIdeas({ semana: sel.value, signal: ctl.signal }); ctl = null; resultado(r); }
      catch (e) {
        if (e && e.code === 'cancelled') return; ctl = null;
        if (e && e.code === 'not_granted') C.IA.oculta = true;
        cuerpo.replaceChildren(el('p', { class: 'error-txt' }, C.IA.mensajeError(e)), e && ['not_granted', 'no_ia'].includes(e.code) ? null : el('div', {}, el('button', { class: 'sec', type: 'button', onclick: e && e.code === 'rate_limited' ? inicio : pedir }, e && e.code === 'rate_limited' ? 'Volver' : 'Probar de nuevo')));
      }
    }
    function resultado({ propuestas, avisos }) {
      const pend = new Set(propuestas.map((_, i) => i));
      const caja = el('div'); const info = el('p', { class: 'mu' }, avisos || '');
      const fin = () => { if (!pend.size) { caja.replaceChildren(el('p', {}, 'Listo. Las ideas aceptadas ya están en el calendario como Idea.'), el('div', {}, el('button', { class: 'primary', type: 'button', onclick: () => api.cerrar() }, 'Cerrar'))); } };
      const filas = propuestas.map((pr, i) => {
        const fila = el('div', { class: 'idea-p' }); const fechaIn = el('input', { type: 'date', value: pr.fecha, 'aria-label': 'Nueva fecha' });
        const meta = el('p', { class: 'mu' });
        const pintarMeta = () => { meta.textContent = `${fmtLarga(pr.fecha)} · ${nombreTipo(pr.tipo)}`; };
        const tira = el('div', { class: 'post-fotos' });
        const pintarTira = () => {
          tira.replaceChildren(...pr.mediaIds.map((id) => { const m = C.medio(id); return el('span', { class: 'pf' }, el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: m.nombre }), el('button', { type: 'button', 'aria-label': 'Quitar ' + m.nombre, onclick: () => { pr.mediaIds = pr.mediaIds.filter((x) => x !== id); pintarTira(); } }, '×')); }));
          tira.hidden = !pr.mediaIds.length;
        };
        pintarTira();
        const cambiarFotos = el('button', { class: 'u', type: 'button', onclick: async () => { const r = await C.GEapi.elegirMaterial({ titulo: 'Fotos para esta idea', multiple: true, elegidos: pr.mediaIds }); if (r) { pr.mediaIds = r; pintarTira(); } } }, 'Cambiar fotos');
        pintarMeta();
        const acc = el('div', { class: 'acc' });
        const quitar = () => { pend.delete(i); fila.remove(); fin(); };
        acc.append(el('button', { class: 'primary', type: 'button', onclick: () => {
          const np = C.nuevoPost({ fecha: pr.fecha, tipo: pr.tipo, pilar: pr.pilar, titulo: pr.titulo, nota: pr.nota }); if (pr.mediaIds.length) C.vincularMaterial(np, pr.mediaIds);
          S.y = +pr.fecha.slice(0, 4); S.m = +pr.fecha.slice(5, 7) - 1; aviso('Idea aceptada.'); quitar();
        } }, 'Aceptar'),
        el('button', { class: 'u', type: 'button', onclick: (ev) => {
          if (fechaIn.parentNode) { pr.fecha = fechaIn.value || pr.fecha; pintarMeta(); fechaIn.remove(); ev.target.textContent = 'Cambiar fecha'; return; }
          acc.insertBefore(fechaIn, ev.target); ev.target.textContent = 'Listo'; fechaIn.focus();
        } }, 'Cambiar fecha'), cambiarFotos, el('button', { class: 'u', type: 'button', onclick: quitar }, 'Descartar'));
        fila.append(el('h3', {}, pr.titulo), meta, el('p', {}, pr.nota), tira, acc); return fila;
      });
      caja.append(...filas);
      cuerpo.replaceChildren(info, caja, el('div', {}, el('button', { class: 'u', type: 'button', onclick: inicio }, 'Pedir otras ideas')));
    }
    inicio();
  }

  // ---------------------------------------------------------------- piezas de la pantalla
  function cabecera() {
    const ps = delMes();
    const c = el('div', { class: 'cab' });
    if (S.vista === 'estrategia') { c.append(el('h1', { class: 'tit-sec' }, 'Estrategia')); return c; }
    c.append(el('div', { class: 'mes' }, el('h1', {}, C.may(MESES[S.m])), el('span', {}, String(S.y))));
    const mover = (n) => { const d = new Date(S.y, S.m + n, 1); S.y = d.getFullYear(); S.m = d.getMonth(); S.abierto = null; pintar(); };
    c.append(el('div', { class: 'flechas' }, el('button', { type: 'button', 'aria-label': 'Mes anterior', onclick: () => mover(-1) }, icono('izq')), el('button', { type: 'button', 'aria-label': 'Mes siguiente', onclick: () => mover(1) }, icono('der'))));
    if (!(S.y === +H.slice(0, 4) && S.m === +H.slice(5, 7) - 1)) c.append(el('button', { class: 'u mu', type: 'button', style: 'margin-bottom:6px', onclick: () => { S.y = +H.slice(0, 4); S.m = +H.slice(5, 7) - 1; pintar(); } }, 'Volver a hoy'));
    c.append(el('span', { class: 'sp' }));
    const r = el('div', { class: 'resumen' });
    Object.entries(FILTROS).forEach(([k, [n, f]]) => {
      const cant = ps.filter(f).length;
      r.append(el('button', { type: 'button', class: (S.filtro === k && k !== 'todo' ? 'on' : '') + (k === 'revision' && cant ? ' alerta' : ''), 'aria-pressed': S.filtro === k && k !== 'todo' ? 'true' : 'false', onclick: () => { S.filtro = S.filtro === k ? 'todo' : k; pintar(); } }, el('b', {}, cant), el('span', { class: 'lab' }, n)));
    });
    c.append(r); return c;
  }
  function proponer() {
    if (!C.IA.hay() || C.IA.oculta) return null;
    const ritmo = Es().textoRitmo(), f = Es().ficha();
    return el('div', { class: 'proponer-caja' }, el('button', { class: 'primary', type: 'button', disabled: !ritmo, onclick: dialogoIdeas }, 'Proponer ideas para la semana'),
      el('span', { class: 'mu' }, ritmo ? `${C.may(ritmo)}, según tu estrategia.` : 'La ficha de Estrategia no pide ninguna pieza por semana.', Es().vencida(f) ? ` La ficha es de ${Es().mesDe(f.actualizada)}.` : ''));
  }
  function barraVistas() {
    const b = el('div', { class: 'barv', role: 'tablist' });
    [['estrategia', 'Estrategia'], ['lista', 'Lista'], ['tablero', 'Tablero'], ['mes', 'Mes'], ['feed', 'Feed']].forEach(([k, t]) => b.append(el('button', { type: 'button', role: 'tab', 'aria-selected': S.vista === k ? 'true' : 'false', class: S.vista === k ? 'on' : '', onclick: () => { S.vista = k; localStorage.setItem('ccg2-vista', k); pintar(); } }, t)));
    b.append(el('span', { class: 'sp' }));
    if (S.vista === 'estrategia') return b;
    const f = el('span', { class: 'filtro' });
    if (S.filtro !== 'todo') f.append(`Mostrando: ${FILTROS[S.filtro][0].toLowerCase()}`, el('button', { type: 'button', onclick: () => { S.filtro = 'todo'; pintar(); } }, 'Quitar'));
    else {
      f.append(el('button', { class: 'proponer', type: 'button', onclick: () => dialogoPost(null, null) }, 'Nueva publicación'));
    }
    b.append(f); return b;
  }

  function lista(ps) {
    const L = el('div'); const primero = `${mesISO()}-01`, ultimo = sumarDias(aISO(new Date(S.y, S.m + 1, 1)), -1);
    const semanas = []; for (let l = lunesDe(primero); l <= ultimo; l = sumarDias(l, 7)) semanas.push({ ini: l < primero ? primero : l, fin: sumarDias(l, 6) > ultimo ? ultimo : sumarDias(l, 6), lunes: l });
    const lunesHoy = lunesDe(H), esActual = H >= primero && H <= ultimo;
    const idxActual = esActual ? semanas.findIndex((s) => s.lunes === lunesHoy) : -1;
    const n = idxActual > 0 ? ps.filter((p) => p.fecha < semanas[idxActual].ini).length : 0;
    if (n && S.filtro === 'todo') {
      L.append(el('button', { class: 'pasadas', type: 'button', 'aria-expanded': S.pasadas ? 'true' : 'false', onclick: () => { S.pasadas = !S.pasadas; pintar(); } }, el('span', {}, S.pasadas ? 'Ocultar semanas anteriores' : `Semanas anteriores · ${n} ${n === 1 ? 'publicación' : 'publicaciones'}`), el('span', {}, S.pasadas ? '−' : '+')));
    }
    semanas.forEach((s, k) => {
      if (S.filtro === 'todo' && k < idxActual && !(S.pasadas && n)) return;
      const sp = ps.filter((p) => p.fecha >= s.ini && p.fecha <= s.fin).filter(pasa);
      if (!sp.length && S.filtro !== 'todo') return;
      L.append(el('div', { class: 'sem' + (sp.length ? '' : ' libre') }, el('span', { class: 'lab' }, k === idxActual ? `Semana ${k + 1} · esta semana` : `Semana ${k + 1}`), el('span', { class: 'lab' }, `${fmtCorta(s.ini)} al ${fmtCorta(s.fin)}`),
        sp.length ? null : el('button', { class: 'u mu', type: 'button', 'aria-label': `Agregar publicación en la semana ${k + 1}`, onclick: () => dialogoPost(null, null, s.ini < H && H <= s.fin ? H : s.ini) }, 'Agregar')));
      sp.forEach((p) => {
        const abierta = S.abierto === p.id; const d = deISO(p.fecha);
        const abrirFila = () => { S.abierto = abierta ? null : p.id; pintar(); };
        const fila = el('div', { class: `fl ${p.estado}${abierta ? ' abierta' : ''}`, role: 'button', tabindex: '0', 'aria-expanded': abierta ? 'true' : 'false', onclick: abrirFila, onkeydown: (e) => { if (e.target === fila && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirFila(); } } },
          el('span', { class: 'fe' + (p.fecha === H ? ' hoy' : '') }, el('b', {}, d.getDate()), el('span', { class: 'lab' }, p.fecha === H ? 'Hoy' : DIAS3[d.getDay()])), tx(p.estado), el('span', { class: 'ti' }, p.titulo), el('span', { class: 'mu' }, nombreTipo(p.tipo)), el('span', { class: 'mu' }, nombreEstado(p.estado)),
          el('button', { class: 'ed', type: 'button', onclick: (e) => { e.stopPropagation(); irEditar(p); } }, 'Editar'), tacho(p));
        L.append(fila);
        if (abierta) { const dt = detalle(p, null); L.append(el('div', { class: 'det' }, el('div', { style: 'grid-column:3' }, dt.mini), dt.txt, dt.acc)); }
      });
    });
    return L;
  }

  function tablero(ps) {
    const T = el('div', { class: 'tab' });
    ESTADOS.forEach(([k, n]) => {
      const mios = ps.filter((p) => p.estado === k);
      const col = el('div', { class: 'col ' + k + (S.filtro !== 'todo' && !mios.some(pasa) ? ' apagado' : ''), 'data-estado': k });
      col.append(el('h3', {}, el('span', { class: 'lab' }, n), el('b', {}, mios.length)), tx(k));
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('sobre'); });
      col.addEventListener('dragleave', () => col.classList.remove('sobre'));
      col.addEventListener('drop', (e) => {
        e.preventDefault(); col.classList.remove('sobre'); const p = C.post(e.dataTransfer.getData('text/plain')); if (!p || p.estado === k) return;
        if (['revision', 'aprobado', 'subido'].includes(k) && !(p.pieza && p.pieza.laminas && p.pieza.laminas.length)) { aviso('Esa publicación todavía no tiene pieza. Armala en Generar antes de cambiarle el estado.', 'error'); return; }
        cambiarEstado(p, k); aviso(`Pasó a ${n.toLowerCase()}.`);
      });
      (k === 'subido' ? mios.slice(-3).reverse() : mios).forEach((p) => {
        const d = deISO(p.fecha);
        const abrirDetalle = () => { const dt = detalle(p, () => api.cerrar()); const api = abrir({ titulo: p.titulo, ancho: 760, cuerpo: el('div', { style: 'display:grid;grid-template-columns:132px minmax(0,1fr);gap:20px' }, dt.mini, el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, dt.txt, dt.acc)) }); };
        const c = el('div', { class: 'tj', draggable: 'true', role: 'button', tabindex: '0', onclick: abrirDetalle, onkeydown: (e) => { if (e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirDetalle(); } } },
          el('span', { class: 'lab' }, `${DIAS3[d.getDay()]} ${d.getDate()}`), el('span', { class: 'ti' }, p.titulo), el('span', { class: 'mu' }, nombreTipo(p.tipo)),
          el('button', { class: 'ed', type: 'button', onclick: (e) => { e.stopPropagation(); irEditar(p); } }, 'Editar'), tacho(p));
        c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; });
        if (S.filtro !== 'todo' && !pasa(p)) c.classList.add('apagado');
        col.append(c);
      });
      if (!mios.length) col.append(el('span', { class: 'vacia' }, 'Nada acá'));
      if (k === 'subido' && mios.length > 3) col.append(el('button', { class: 'agregar', type: 'button', onclick: () => { S.vista = 'lista'; S.pasadas = true; pintar(); } }, `Ver las ${mios.length} del mes`));
      if (k === 'idea') col.append(el('button', { class: 'agregar', type: 'button', onclick: () => dialogoPost(null, null) }, '+ Nueva idea'));
      T.append(col);
    });
    return T;
  }

  function mes(ps) {
    const M = el('div');
    const g = el('div', { class: 'grid' }); ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].forEach((d) => g.append(el('div', { class: 'dn lab' }, d)));
    const primero = `${mesISO()}-01`, ult = sumarDias(aISO(new Date(S.y, S.m + 1, 1)), -1);
    const fin = sumarDias(lunesDe(ult), 6); let i = 0;
    for (let d = lunesDe(primero); d <= fin; d = sumarDias(d, 1), i++) {
      const dd = deISO(d); const c = el('div', { class: 'dia' + (d.slice(0, 7) !== mesISO() ? ' otro' : '') + (d === H ? ' hoy' : '') + ((i % 7) >= 5 ? ' finde' : '') });
      c.append(el('span', { class: 'n' }, dd.getDate()), el('button', { class: 'mas', type: 'button', 'aria-label': `Agregar publicación el ${fmtCorta(d)}`, onclick: () => dialogoPost(null, null, d) }, icono('mas', 14)));
      C.posts().filter((p) => p.fecha === d).forEach((p) => {
        const abrirD = () => { const dt = detalle(p, () => api.cerrar()); const api = abrir({ titulo: p.titulo, ancho: 760, cuerpo: el('div', { style: 'display:grid;grid-template-columns:132px minmax(0,1fr);gap:20px' }, dt.mini, el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, dt.txt, dt.acc)) }); };
        c.append(el('button', { class: `p ${p.estado}${pasa(p) ? '' : ' apagado'}`, type: 'button', onclick: abrirD }, tx(p.estado), el('span', { class: 't' }, p.titulo), el('span', { class: 'f' }, nombreTipo(p.tipo).slice(0, 1))));
      });
      g.append(c);
    }
    M.append(g);
    const ley = el('div', { class: 'ley' }); ESTADOS.forEach(([k, n]) => ley.append(el('span', { class: 'lab' }, tx(k), n))); M.append(ley); return M;
  }

  // portada de un reel: el primer cuadro de su primer clip; si todavía no tiene clips, una portada con el título
  function portadaReel(p) {
    const ids = ((p.reel && p.reel.clips) || []).map((c) => c.mediaId).concat(p.media || []), m = ids.map(C.medio).find(Boolean);
    const w = el('div', { class: 'portada-reel' });
    if (m) w.append(el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: '', style: !p.reel || (p.reel.trat || 'bn') === 'bn' ? 'filter:grayscale(1)' : null }));
    w.append(el('span', { class: 'play', 'aria-hidden': 'true' }, icono('play', 16)), el('span', { class: 'tt' }, p.titulo));
    return w;
  }
  function feed() {
    const F = el('div', { class: 'feed' }), izq = el('div');
    izq.append(el('div', { class: 'perfil' }, el('i', {}, 'CCG'), el('div', {}, el('b', {}, 'ccgconstruccionessas'), el('div', { class: 'lab' }, 'Vista previa del perfil'))));
    const grilla = el('div', { class: 'ig' });
    const listos = C.posts().filter((p) => ['subido', 'aprobado'].includes(p.estado)).sort((a, b) => b.fecha.localeCompare(a.fecha)), todos = listos.filter((p) => p.tipo !== 'historia');
    todos.forEach((p) => {
      const lam = p.pieza && p.pieza.laminas && p.pieza.laminas[0];
      const t = el('button', { class: 'tile' + (lam ? '' : ' vacia'), type: 'button', 'aria-label': p.titulo, onclick: () => { S.abierto = p.id; S.vista = 'lista'; S.y = +p.fecha.slice(0, 4); S.m = +p.fecha.slice(5, 7) - 1; pintar(); } });
      if (p.estado !== 'subido') t.append(tx(p.estado));
      if (p.tipo !== 'post') t.append(el('span', { class: 'tipo' }, p.tipo === 'reel' ? 'Reel' : 'Carrusel'));
      if (!lam && p.tipo === 'reel') { t.classList.remove('vacia'); t.append(portadaReel(p)); }
      if (lam) { const w = el('div', { style: 'position:absolute;inset:0;overflow:hidden' }); t.append(w); requestAnimationFrame(() => { const ancho = t.clientWidth || 180; const f = lam.fmt || p.pieza.formato || '4:5'; const m = C.Motor.miniatura({ ...lam, fmt: f }, ancho); if (f === '9:16') m.style.marginTop = -((parseFloat(m.style.height) - ancho * 1.25) / 2) + 'px'; w.append(m); }); }
      else if (p.tipo !== 'reel') t.append(p.titulo);
      grilla.append(t);
    });
    if (!todos.length) grilla.append(el('div', { class: 'tile vacia', style: 'grid-column:1/-1;aspect-ratio:auto;padding:36px' }, 'Todavía no hay publicaciones aprobadas ni subidas. Cuando haya, se ven acá como en el perfil.'));
    izq.append(grilla);
    const der = el('div', { class: 'notas' });
    const cuenta = (arr) => { const o = {}; arr.forEach((x) => { o[x] = (o[x] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const recs = cuenta(todos.flatMap((p) => ((p.pieza && p.pieza.laminas) || []).slice(0, 1).map((l) => (C.Motor.receta(l.receta) || { nombre: l.receta }).nombre)));
    const s1 = el('section', {}, el('span', { class: 'lab' }, 'Composiciones usadas')); recs.forEach(([k, v]) => s1.append(el('div', { class: 'r' }, el('span', {}, k), el('span', {}, v)))); if (!recs.length) s1.append(el('p', { class: 'mu' }, 'Sin piezas todavía.'));
    const s2 = el('section', {}, el('span', { class: 'lab' }, 'Formatos')); [...TIPOS, ...(listos.some((p) => p.tipo === 'post') ? [['post', 'Post']] : [])].forEach(([k, n]) => s2.append(el('div', { class: 'r' }, el('span', {}, n), el('span', {}, listos.filter((p) => p.tipo === k).length))));
    s2.append(el('p', { class: 'mu' }, 'Las historias no aparecen en la grilla del perfil.'));
    const s3 = el('section', {}, el('span', { class: 'lab' }, 'Para mirar'));
    const orden = [...todos].reverse(), rep = orden.find((p, i) => i && p.pieza && orden[i - 1].pieza && p.pieza.laminas[0] && orden[i - 1].pieza.laminas[0] && p.pieza.laminas[0].receta === orden[i - 1].pieza.laminas[0].receta);
    const conCCG = todos.filter((p) => ((p.pieza && p.pieza.laminas) || []).some((l) => { const d = l.datos || {}; return C.Motor.ccgTipeado([d.serif, d.titular, d.apoyo, d.etiqueta, ...(d.items || [])].join(' ')); }) || C.Motor.ccgTipeado(p.caption));
    if (conCCG.length) s3.append(el('p', { style: 'color:var(--err)' }, `Dice "CCG" escrito en ${conCCG.map((p) => `"${p.titulo}"`).join(', ')}. La marca va con el logo: sacalo del texto.`));
    s3.append(el('p', {}, rep ? `Dos publicaciones seguidas usan la misma composición (${rep.titulo}). Una serie no repite la fórmula en todas las piezas.` : todos.filter((p) => p.pieza && p.pieza.laminas && p.pieza.laminas.length).length > 1 ? 'La serie alterna composiciones.' : 'Cuando haya dos piezas o más, acá se avisa si se repiten.'));
    der.append(s1, s2, s3); F.append(izq, der); return F;
  }

  function vacio(titulo) {
    const acc = el('div', { class: 'acc' }, el('button', { class: 'primary', type: 'button', onclick: () => dialogoPost(null, null) }, 'Nueva publicación'));
    if (window.CCG_DEV && C.Ejemplos) acc.append(el('button', { class: 'u mu', type: 'button', onclick: async () => { await C.Ejemplos.cargar(); } }, 'Cargar datos de ejemplo (sólo desarrollo)'));
    return el('div', { class: 'vacio' }, el('h2', {}, titulo), el('p', {}, 'Empezá con una idea y después armás la pieza en Generar.'), acc);
  }

  function pintar() {
    if (!cont) return;
    const ps = delMes(), total = C.posts().length, sc = cont.scrollTop, est = S.vista === 'estrategia';
    cont.replaceChildren(cabecera());
    if (!est) cont.append(...[proponer()].filter(Boolean));
    cont.append(barraVistas());
    if (est) cont.append(Es().vista(pintar));
    else if (!total) cont.append(vacio('Todavía no hay publicaciones.'));
    else if (!ps.length && (S.vista === 'tablero' || S.vista === 'mes')) cont.append(vacio('Todavía no hay publicaciones este mes.'));
    else cont.append(S.vista === 'lista' ? lista(ps) : S.vista === 'tablero' ? tablero(ps) : S.vista === 'mes' ? mes(ps) : feed());
    cont.scrollTop = sc;
  }
  // datos viejos: una publicación subida no puede tener fecha futura
  const arreglarFechas = () => C.posts().forEach((p) => { if (p.estado === 'subido' && p.fecha > H) { p.fecha = H; C.guardarPost(p); } });
  C.registrar('calendario', { montar(c) { cont = c; S.abierto = null; arreglarFechas(); pintar(); }, alCambiar() { if (!(S.vista === 'estrategia' && Es().editando())) pintar(); }, salir() { cont = null; S.abierto = null; } });
  C.Calendario = { dialogoPost, miniPost, ver(v) { S.vista = v; C.irA('#calendario'); } };
})(window.CCG);
