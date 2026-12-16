/* material.js: #material (SPEC 5.2). Banco de fotos y videos por fecha. La IA no ordena ni clasifica: Cande mira y elige. */
'use strict';
(function (C) {
  const { el, hoyISO, aISO, fmtLarga, fmtCorta, fmtMB, fmtDur, aviso, abrir, confirmar, campo, select, icono, TIPOS } = C;
  let cont = null;
  const S = { fecha: '', tipo: 'todo', sinUsar: false, sel: new Set(), subidas: [] };
  const url = (m) => C.urlDe(m.assetId), thumb = (m) => C.urlDe(m.thumbId || m.assetId);

  const visibles = () => C.medios().filter((m) => (!S.fecha || m.fecha === S.fecha) && (S.tipo === 'todo' || (S.tipo === 'foto' ? m.tipo === 'foto' : m.tipo === 'video')) && (!S.sinUsar || !(m.usadoEn || []).length))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombre.localeCompare(b.nombre));

  // ---------------------------------------------------------------- subir
  // la fecha sale del nombre de la carpeta (AAAA-MM-DD) si viene de una carpeta; si no, de la fecha del archivo
  const ES_MEDIA = /\.(jpe?g|png|webp|mp4|mov|webm)$/i;
  function fechaDeRuta(ruta) { const m = /(20\d\d)-(\d\d)-(\d\d)/.exec(ruta || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; }
  function subir(archivos) {
    const todos = [...archivos].map((x) => (x.file ? x : { file: x, ruta: x.webkitRelativePath || '' })).filter((x) => !/^\./.test(x.file.name)); // .DS_Store y otros ocultos no cuentan
    const lista = todos.filter((x) => ES_MEDIA.test(x.file.name)), afuera = todos.length - lista.length;
    const heic = todos.some((x) => /\.hei[cf]$/i.test(x.file.name));
    // lo que no se puede subir se avisa: si no, parece que subió todo
    if (afuera) aviso(`${afuera === 1 ? 'Quedó 1 archivo afuera' : `Quedaron ${afuera} archivos afuera`}. ${heic ? 'Las fotos HEIC del iPhone hay que pasarlas a JPG antes de subirlas.' : 'Sólo se suben fotos JPG, PNG o WebP y videos MP4, MOV o WebM.'}`, 'error');
    if (!lista.length) { if (!afuera) aviso('No encontré fotos ni videos para subir.', 'error'); return; }
    lista.forEach(async ({ file, ruta }) => {
      const fila = { id: C.uid(), nombre: file.name, pct: 0, estado: 'Subiendo', error: false };
      S.subidas.push(fila); pintarSubidas();
      const fecha = fechaDeRuta(ruta) || undefined;
      try { await C.subirMaterial(file, { fecha, onPaso: (p) => { fila.pct = p; pintarSubidas(); } }); fila.pct = 1; fila.estado = 'Listo'; setTimeout(() => { S.subidas = S.subidas.filter((x) => x !== fila); pintarSubidas(); }, 2500); }
      catch (e) { fila.error = true; fila.estado = e.message; }
      pintarSubidas();
    });
  }
  let zonaSub = null;
  function pintarSubidas() {
    if (!zonaSub) return;
    // con una carpeta grande, una fila por archivo tapaba toda la pantalla: se muestran los errores, unas pocas y la cuenta
    const errores = S.subidas.filter((f) => f.error), otras = S.subidas.filter((f) => !f.error), ver = otras.length > 6 ? otras.filter((f) => f.estado !== 'Listo').slice(0, 4) : otras;
    const resto = otras.length - ver.length;
    zonaSub.replaceChildren(...errores.concat(ver).map((f) => el('div', { class: 'sub-fila' + (f.error ? ' err' : '') }, el('span', { class: 'n' }, f.nombre),
      f.error ? el('span', { class: 'mu' }, 'No se subió') : el('div', { class: 'progreso', role: 'progressbar', 'aria-valuenow': Math.round(f.pct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Subiendo ' + f.nombre }, el('i', { style: `left:0;width:${f.pct * 100}%;animation:none;background:var(--ink)` })),
      f.error ? el('button', { class: 'u', type: 'button', onclick: () => { S.subidas = S.subidas.filter((x) => x !== f); pintarSubidas(); } }, 'Cerrar') : el('span', { class: 'mu' }, f.estado),
      f.error ? el('span', { class: 'est' }, f.estado) : null)));
    if (resto) zonaSub.append(el('p', { class: 'mu', role: 'status' }, `${otras.filter((f) => f.estado === 'Listo').length} de ${otras.length} archivos subidos.`));
  }

  // ---------------------------------------------------------------- usar en una publicación
  function usarEnPublicacion(ids, op = {}) {
    if (!ids.length) return;
    let elegido = '', modo = 'nueva';
    const hoy = hoyISO();
    const titulo = el('input', { type: 'text', placeholder: 'Ej: Cómo va la losa', maxlength: 80 }), fecha = el('input', { type: 'date', value: hoy }), tipo = select(TIPOS, op.tipo || (ids.length > 1 ? 'carrusel' : (C.medio(ids[0]) || {}).tipo === 'video' ? 'reel' : 'historia'));
    const nueva = el('div', { style: 'display:flex;flex-direction:column;gap:12px' }, campo('Título o idea', titulo), el('div', { class: 'fila' }, campo('Fecha', fecha), campo('Tipo', tipo)));
    const posts = C.posts().filter((p) => p.estado !== 'subido' && (!op.tipo || p.tipo === op.tipo)).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const lista = el('div', { class: 'lista-sel', role: 'listbox', 'aria-label': 'Publicaciones existentes' });
    posts.forEach((p) => lista.append(el('button', { type: 'button', role: 'option', onclick: (ev) => { elegido = p.id; modo = 'existente'; [...lista.children].forEach((b) => b.classList.toggle('on', b === ev.currentTarget)); alternar(); } }, el('span', { class: 'mu' }, fmtCorta(p.fecha)), el('span', { class: 'ti' }, p.titulo), el('span', { class: 'mu' }, C.nombreEstado(p.estado)))));
    const bNueva = el('button', { type: 'button', class: 'u', onclick: () => { modo = 'nueva'; elegido = ''; [...lista.children].forEach((b) => b.classList.remove('on')); alternar(); } }, 'Crear una publicación nueva');
    const alternar = () => { nueva.style.display = modo === 'nueva' ? 'flex' : 'none'; bNueva.style.display = modo === 'nueva' ? 'none' : 'inline-block'; };
    alternar();
    const error = el('div', { class: 'error-txt', role: 'alert' });
    abrir({ titulo: `Usar ${ids.length} ${ids.length === 1 ? 'elemento' : 'elementos'} en una publicación`, ancho: 560,
      cuerpo: [nueva, bNueva, posts.length ? el('div', {}, el('span', { class: 'lab' }, 'O sumalos a una que ya existe'), lista) : el('p', { class: 'mu' }, 'Todavía no hay otras publicaciones.'), error],
      acciones: [{ texto: 'Cancelar', clase: 'u' }, { texto: 'Abrir en Generar', clase: 'primary', onclick: () => {
        let p;
        if (modo === 'existente') p = C.post(elegido);
        else { if (!titulo.value.trim()) { error.textContent = 'Poné un título o una idea.'; titulo.focus(); return false; } p = C.nuevoPost({ fecha: fecha.value || hoy, tipo: tipo.value, titulo: titulo.value.trim() }); }
        if (!p) { error.textContent = 'Elegí una publicación.'; return false; }
        C.vincularMaterial(p, ids); S.sel.clear(); location.hash = '#' + (p.tipo === 'reel' ? 'reels' : 'generar') + '/' + p.id;
      } }] });
    // el botón dice adónde te lleva según el tipo elegido
    const rotulo = () => { const b = document.querySelector('.dlg-fondo:last-of-type .dlg-pie .primary') || [...document.querySelectorAll('.dlg-pie .primary')].pop(); if (b) b.textContent = 'Abrir en ' + ((modo === 'existente' ? (C.post(elegido) || {}).tipo : tipo.value) === 'reel' ? 'Reels' : 'Generar'); };
    tipo.addEventListener('change', rotulo); lista.addEventListener('click', rotulo); bNueva.addEventListener('click', rotulo); rotulo();
  }

  // ---------------------------------------------------------------- vista grande
  function vistaGrande(inicial) {
    const lista = visibles(); let i = Math.max(0, lista.findIndex((m) => m.id === inicial));
    const cuerpo = el('div', { class: 'grande' });
    const api = abrir({ titulo: 'Material', cuerpo, ancha: true, ancho: 920, onCerrar: () => document.removeEventListener('keydown', teclas) });
    function teclas(e) { if (e.target.matches && e.target.matches('input,select,textarea')) return; if (e.key === 'ArrowLeft') ir(-1); if (e.key === 'ArrowRight') ir(1); }
    document.addEventListener('keydown', teclas);
    function ir(n) { i = (i + n + lista.length) % lista.length; pintarG(); }
    function pintarG() {
      const m = lista[i]; if (!m) { api.cerrar(); return; }
      const vis = el('div', { class: 'vis' }, m.tipo === 'video' ? el('video', { src: url(m), controls: true, playsinline: true, preload: 'metadata' }) : el('img', { src: url(m), alt: m.nombre }));
      if (lista.length > 1) vis.append(el('button', { class: 'nav i', type: 'button', 'aria-label': 'Anterior', onclick: () => ir(-1) }, icono('izq', 22)), el('button', { class: 'nav d', type: 'button', 'aria-label': 'Siguiente', onclick: () => ir(1) }, icono('der', 22)));
      const fecha = el('input', { type: 'date', value: m.fecha, 'aria-label': 'Fecha del archivo' });
      fecha.addEventListener('change', () => { if (fecha.value) { const x = C.medio(m.id); x.fecha = fecha.value; C.Store.guardar('media', x, 0); aviso('Fecha guardada.'); } });
      const usos = (m.usadoEn || []).map((id) => C.post(id)).filter(Boolean);
      const info = el('div', { class: 'info' }, el('b', {}, m.nombre), el('span', { class: 'mu' }, `${m.tipo === 'video' ? 'Video' : 'Foto'} · ${m.ancho}×${m.alto}${m.duracion ? ' · ' + fmtDur(m.duracion) : ''}${m.bytes ? ' · ' + fmtMB(m.bytes) : ''}`), campo('Fecha en que se sacó', fecha),
        el('div', {}, el('span', { class: 'lab' }, 'Usada en'), usos.length ? usos.map((p) => el('div', {}, `${fmtCorta(p.fecha)} · ${p.titulo}`)) : el('div', { class: 'mu' }, 'Todavía no se usó')),
        m.subidoPor ? el('span', { class: 'mu' }, 'Subida por ' + m.subidoPor) : null,
        el('div', { style: 'display:flex;flex-direction:column;gap:12px;margin-top:auto' },
          el('button', { class: 'primary', type: 'button', autofocus: true, onclick: () => { api.cerrar(); usarEnPublicacion([m.id]); } }, 'Usar en una publicación'), // con el foco en la fecha, las flechas la cambiaban en vez de pasar de foto
          el('button', { class: 'u', type: 'button', onclick: async () => {
            const ok = await confirmar({ titulo: 'Quitar del banco', texto: `Se quita "${m.nombre}" del banco y de las publicaciones que lo usan. El archivo se borra y no se puede recuperar.`, ok: 'Quitar', peligro: true });
            if (!ok) return; await C.borrarMaterial(m); S.sel.delete(m.id); aviso('Material quitado.'); lista.splice(i, 1); if (!lista.length) api.cerrar(); else { i = Math.min(i, lista.length - 1); pintarG(); }
          } }, 'Quitar del banco')));
      cuerpo.replaceChildren(vis, info);
    }
    pintarG();
  }

  // ---------------------------------------------------------------- Traer de Drive
  const FECHA_CARPETA = (n) => { let m = /(\d{4})-(\d{2})-(\d{2})/.exec(n); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = /(\d{1,2})[-./](\d{1,2})[-./](\d{4})/.exec(n); return m ? `${m[3]}-${C.pad(+m[2])}-${C.pad(+m[1])}` : ''; };
  const MSG_MCP = {
    needs_reauth: 'La conexión con Google Drive venció. Volvé a conectarla en los ajustes de conectores de Claude y probá de nuevo.',
    server_not_connected: 'Google Drive no está conectado en tu cuenta de Claude. Conectalo desde los ajustes de conectores.',
    not_in_manifest: 'No diste permiso para leer Google Drive desde esta herramienta.',
    approval_required: 'Hace falta que aceptes el permiso cuando Claude te lo pregunte. Probá de nuevo y aceptalo.',
    blocked_by_policy: 'Google Drive no está disponible para esta herramienta.',
    response_too_large: 'El archivo es demasiado grande para traerlo desde Drive. Subilo desde la compu.',
    selection_required: 'Tenés más de un Google Drive conectado. Elegí uno en los ajustes de conectores.',
  };
  const msgMcp = (e) => MSG_MCP[e && e.code] || 'No se pudo leer Google Drive. Probá de nuevo en un rato.';
  const lista_de = (payload) => (Array.isArray(payload) ? payload : payload && (payload.files || payload.results || payload.items)) || [];
  async function drive(tool, input) { const r = await C.cap.mcp.callTool('Google Drive', tool, input); return r.payload !== undefined ? r.payload : r; }

  function traerDeDrive() {
    const cfg = C.config(), cuerpo = el('div', { style: 'display:flex;flex-direction:column;gap:14px' });
    const api = abrir({ titulo: 'Traer de Drive', cuerpo, ancho: 600 });
    const aBase = () => { api.cerrar(); location.hash = '#base'; };
    if (!C.cap.mcp) { cuerpo.append(el('p', {}, 'Traer de Drive necesita la conexión con Google Drive de tu cuenta de Claude. Funciona cuando abrís la herramienta desde su link en Claude; en este navegador no está disponible.'), el('p', { class: 'mu' }, 'Mientras tanto podés subir los archivos desde tu compu o tu celular con el botón Subir.'), el('div', {}, el('button', { class: 'primary', type: 'button', onclick: () => api.cerrar() }, 'Entendido'))); return; }
    if (!cfg.driveFolderId) { cuerpo.append(el('p', {}, 'Todavía no está cargada la carpeta de Drive. Pegá el link de la carpeta en Ajustes y volvé.'), el('div', {}, el('button', { class: 'primary', type: 'button', onclick: aBase }, 'Ir a Base'))); return; }
    let carpeta = { id: cfg.driveFolderId, nombre: 'Carpeta principal' }; const elegidos = new Map();
    async function cargar(c) {
      carpeta = c; elegidos.clear();
      cuerpo.replaceChildren(el('p', { class: 'mu' }, `Leyendo ${c.nombre}…`), el('div', { class: 'progreso' }, el('i')));
      try {
        const items = lista_de(await drive('search_files', { query: `'${c.id}' in parents and trashed = false`, pageSize: 100 }));
        const carpetas = items.filter((x) => x.mimeType === 'application/vnd.google-apps.folder'), archivos = items.filter((x) => /^(image|video)\//.test(x.mimeType || ''));
        const cab = el('div', { style: 'display:flex;gap:12px;align-items:baseline' }, el('b', {}, c.nombre));
        if (c.id !== cfg.driveFolderId) cab.append(el('button', { class: 'u mu', type: 'button', onclick: () => cargar({ id: cfg.driveFolderId, nombre: 'Carpeta principal' }) }, 'Volver'));
        const caja = el('div', { class: 'drive-lista' });
        carpetas.sort((a, b) => b.name.localeCompare(a.name)).forEach((f) => caja.append(el('button', { class: 'u', type: 'button', style: 'display:block;padding:8px 2px;width:100%;text-decoration:none', onclick: () => cargar({ id: f.id, nombre: f.name }) }, `${FECHA_CARPETA(f.name) ? fmtLarga(FECHA_CARPETA(f.name)) : f.name}  ›`)));
        archivos.forEach((f) => { const cb = el('input', { type: 'checkbox', onchange: () => { if (cb.checked) elegidos.set(f.id, f); else elegidos.delete(f.id); bt.disabled = !elegidos.size; bt.textContent = `Traer ${elegidos.size || ''} ${elegidos.size === 1 ? 'archivo' : 'archivos'}`.replace('  ', ' '); } }); caja.append(el('label', {}, cb, el('span', {}, f.name))); });
        if (!carpetas.length && !archivos.length) caja.append(el('p', { class: 'mu', style: 'padding:14px 2px' }, 'No hay fotos, videos ni subcarpetas acá.'));
        const bt = el('button', { class: 'primary', type: 'button', disabled: true, onclick: traer }, 'Traer archivos');
        cuerpo.replaceChildren(cab, caja, el('div', {}, bt));
      } catch (e) { cuerpo.replaceChildren(el('p', { class: 'error-txt' }, msgMcp(e)), el('div', {}, el('button', { class: 'sec', type: 'button', onclick: () => cargar(carpeta) }, 'Probar de nuevo'))); }
    }
    async function traer() {
      const fechaC = FECHA_CARPETA(carpeta.nombre); const lote = [...elegidos.values()]; api.cerrar();
      for (const f of lote) {
        const fila = { id: C.uid(), nombre: f.name, pct: 0.1, estado: 'Descargando de Drive', error: false }; S.subidas.push(fila); pintarSubidas();
        try {
          const r = await drive('download_file_content', { fileId: f.id }); const b64 = typeof r === 'string' ? r : r && (r.content || r.data || r.base64);
          if (!b64) throw new Error('Drive no devolvió el archivo.');
          const bin = Uint8Array.from(atob(String(b64).replace(/^data:[^,]*,/, '')), (c) => c.charCodeAt(0));
          const file = new File([bin], f.name, { type: f.mimeType || '', lastModified: f.createdTime ? Date.parse(f.createdTime) : Date.now() });
          fila.pct = 0.3; pintarSubidas();
          await C.subirMaterial(file, { fecha: fechaC || (f.createdTime ? f.createdTime.slice(0, 10) : undefined), onPaso: (p) => { fila.pct = 0.3 + p * 0.7; pintarSubidas(); } });
          fila.pct = 1; fila.estado = 'Listo'; setTimeout(() => { S.subidas = S.subidas.filter((x) => x !== fila); pintarSubidas(); }, 2500);
        } catch (e) { fila.error = true; fila.estado = e && e.code ? msgMcp(e) : e.message; }
        pintarSubidas();
      }
    }
    cargar(carpeta);
  }

  // ---------------------------------------------------------------- pantalla
  function cabecera(todos) {
    const c = el('div', { class: 'mat-cab' }, el('h1', { class: 'tit-sec' }, 'Material'), el('span', { class: 'mu', style: 'margin-bottom:6px' }, `${todos.length} ${todos.length === 1 ? 'elemento' : 'elementos'}`), el('span', { class: 'sp' }));
    const input = el('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mov', style: 'display:none', onchange: () => { subir(input.files); input.value = ''; } });
    const puede = !!C.cap.assets;
    c.append(input);
    // Drive es opcional: el botón aparece sólo si en Ajustes hay una carpeta cargada
    if (C.config().driveFolderId) c.append(el('button', { class: 'u', type: 'button', onclick: traerDeDrive }, 'Traer de Drive'));
    return [c, input];
  }
  function zonaDeSubida(input) {
    const puede = !!C.cap.assets;
    const inputCarpeta = el('input', { type: 'file', multiple: true, webkitdirectory: '', style: 'display:none', onchange: () => { subir(inputCarpeta.files); inputCarpeta.value = ''; } });
    const z = el('div', { class: 'zona-subida' }, icono('subir', 22), el('div', {}, el('div', {}, puede ? 'Arrastrá fotos, videos o carpetas acá. Si la carpeta se llama con la fecha (2026-12-16), cada archivo queda con esa fecha.' : 'Para subir material hace falta abrir la herramienta desde su link en Claude con permiso de edición.'), el('div', { class: 'mu' }, 'Fotos JPG, PNG o WebP. Videos MP4, MOV o WebM de hasta 32 MB cada uno.')), el('span', { class: 'sp' }), puede ? el('button', { class: 'sec', type: 'button', onclick: () => input.click() }, 'Elegir archivos') : null, puede ? el('button', { class: 'sec', type: 'button', onclick: () => inputCarpeta.click() }, 'Elegir carpeta') : null);
    if (puede) {
      z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('sobre'); }); z.addEventListener('dragleave', () => z.classList.remove('sobre'));
      z.addEventListener('drop', async (e) => {
        e.preventDefault(); z.classList.remove('sobre');
        const entradas = [...(e.dataTransfer.items || [])].map((it) => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
        if (!entradas.some((x) => x.isDirectory)) { if (e.dataTransfer.files.length) subir(e.dataTransfer.files); return; }
        const juntos = [];
        const leer = (ent) => new Promise((ok) => {
          if (ent.isFile) { ent.file((f) => { juntos.push({ file: f, ruta: ent.fullPath }); ok(); }, () => ok()); return; }
          const r = ent.createReader(); const todos = [];
          const tanda = () => r.readEntries(async (xs) => { if (!xs.length) { for (const x of todos) await leer(x); ok(); } else { todos.push(...xs); tanda(); } }, () => ok());
          tanda();
        });
        for (const ent of entradas) await leer(ent);
        subir(juntos);
      });
    }
    z.append(inputCarpeta); return z;
  }
  function barraFiltros(todos) {
    const fechas = [...new Set(todos.map((m) => m.fecha))].sort().reverse();
    const sf = select([['', 'Todas las fechas'], ...fechas.map((f) => [f, fmtLarga(f)])], S.fecha); sf.setAttribute('aria-label', 'Filtrar por fecha'); sf.onchange = () => { S.fecha = sf.value; pintar(); };
    const b = el('div', { class: 'mat-barra' }, el('span', { class: 'lab' }, 'Fecha'), sf, el('span', { class: 'grupo' }, [['todo', 'Todo'], ['foto', 'Fotos'], ['video', 'Videos']].map(([k, t]) => el('button', { class: 'f' + (S.tipo === k ? ' on' : ''), type: 'button', 'aria-pressed': S.tipo === k ? 'true' : 'false', onclick: () => { S.tipo = k; pintar(); } }, t))),
      el('button', { class: 'f' + (S.sinUsar ? ' on' : ''), type: 'button', 'aria-pressed': S.sinUsar ? 'true' : 'false', style: 'font-size:14px;color:' + (S.sinUsar ? 'var(--ink)' : 'var(--mute)'), onclick: () => { S.sinUsar = !S.sinUsar; pintar(); } }, 'Sin usar'));
    return b;
  }
  function grilla(vis) {
    const G = el('div'); const porFecha = new Map(); vis.forEach((m) => { if (!porFecha.has(m.fecha)) porFecha.set(m.fecha, []); porFecha.get(m.fecha).push(m); });
    porFecha.forEach((ms, f) => {
      const todosSel = ms.every((m) => S.sel.has(m.id));
      G.append(el('div', { class: 'gr-fecha' }, el('h2', {}, fmtLarga(f)), el('div', { style: 'display:flex;gap:16px;align-items:baseline' }, el('span', { class: 'mu' }, `${ms.length} ${ms.length === 1 ? 'elemento' : 'elementos'}`), el('button', { class: 'u mu', type: 'button', onclick: () => { ms.forEach((m) => (todosSel ? S.sel.delete(m.id) : S.sel.add(m.id))); pintar(); } }, todosSel ? 'Quitar selección del día' : 'Elegir el día'))));
      const fo = el('div', { class: 'fotos' });
      ms.forEach((m) => {
        const sel = S.sel.has(m.id);
        const t = el('div', { class: 'mt' + (sel ? ' sel' : ''), role: 'button', tabindex: '0', 'aria-label': `${m.nombre}, ${m.tipo === 'video' ? 'video' : 'foto'}. Abrir vista grande`, onclick: () => vistaGrande(m.id), onkeydown: (e) => { if (e.target === t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); vistaGrande(m.id); } } },
          el('img', { src: thumb(m), alt: '', loading: 'lazy' }),
          el('button', { class: 'chk', type: 'button', 'aria-label': (sel ? 'Quitar de la selección: ' : 'Elegir: ') + m.nombre, 'aria-pressed': sel ? 'true' : 'false', onclick: (e) => { e.stopPropagation(); if (sel) S.sel.delete(m.id); else S.sel.add(m.id); pintar(); } }, sel ? icono('check', 14) : null));
        if (m.tipo === 'video') t.append(el('span', { class: 'dur' }, icono('play', 10), fmtDur(m.duracion || 0)));
        if ((m.usadoEn || []).length) t.append(el('span', { class: 'usada' }, 'Usada'));
        fo.append(t);
      });
      G.append(fo);
    });
    return G;
  }
  const EJEMPLOS = ['2026-10-08_demolicion-cocina-01', '2026-10-29_mamposteria-columna-muro-01', '2026-10-29_mamposteria-esquina-ladrillo-hueco-01', '2026-10-29_mamposteria-mezcla-mortero-01', '2026-11-19_losa-armado-ladrillos-01', '2026-11-19_losa-hormigonado-01', '2026-12-03_cocina-mesada-granito-01', '2026-12-15_casa-terminada-ladrillo-visto-01'];
  async function fotosDePrueba(boton) {
    boton.disabled = true; let n = 0, fallos = 0;
    for (const nombre of EJEMPLOS) {
      boton.textContent = `Cargando ${++n} de ${EJEMPLOS.length}…`;
      try {
        const r = await fetch(`ejemplos/${nombre}.jpg`); if (!r.ok) throw new Error('no está');
        const [fecha, base] = nombre.split('_');
        await C.subirMaterial(new File([await r.blob()], `ejemplo-${base}.jpg`, { type: 'image/jpeg' }), { fecha });
      } catch (e) { fallos++; console.warn('foto de ejemplo', nombre, e); }
    }
    if (fallos) aviso(fallos === EJEMPLOS.length ? 'No se pudieron cargar las fotos de ejemplo. Revisá que tengas permiso para subir.' : `${fallos} fotos de ejemplo no se cargaron.`, 'error');
    pintar();
  }
  function vacio(hayFiltro) {
    const acc = el('div', { class: 'acc' });
    if (hayFiltro) acc.append(el('button', { class: 'primary', type: 'button', onclick: () => { S.fecha = ''; S.tipo = 'todo'; S.sinUsar = false; pintar(); } }, 'Quitar los filtros'));
    else if (C.cap.assets) acc.append(el('button', { class: 'primary', type: 'button', onclick: (e) => fotosDePrueba(e.currentTarget) }, 'Probar con fotos de ejemplo'), el('span', { class: 'mu' }, 'Son fotos de banco, no de obras de CCG. Después las podés borrar.'));
    if (!hayFiltro && window.CCG_DEV && C.Ejemplos) acc.append(el('button', { class: 'u mu', type: 'button', onclick: () => C.Ejemplos.cargarMaterial() }, 'Cargar material de ejemplo (sólo desarrollo)'));
    return el('div', { class: 'vacio', style: 'padding-top:48px' }, el('h2', {}, hayFiltro ? 'No hay material con esos filtros.' : 'Todavía no hay material.'), el('p', {}, hayFiltro ? 'Probá con otra fecha o quitá los filtros.' : 'Subí las fotos y videos de la obra desde tu compu o celular. Después los elegís para armar cada publicación.'), acc);
  }
  function pintar() {
    if (!cont) return;
    const todos = C.medios(), sc = cont.scrollTop; S.sel = new Set([...S.sel].filter((id) => C.medio(id)));
    const [cab, input] = cabecera(todos); zonaSub = el('div', { class: 'subidas', 'aria-live': 'polite' });
    cont.replaceChildren(cab, zonaDeSubida(input), zonaSub);
    pintarSubidas();
    if (!todos.length) cont.append(vacio(false));
    else {
      cont.append(barraFiltros(todos));
      // el lugar de la barra siempre está reservado: al elegir, la grilla no se corre
      const slot = el('div', { class: 'sel-slot' }); cont.append(slot);
      if (S.sel.size) slot.append(el('div', { class: 'sel-barra' }, el('b', {}, `${S.sel.size} ${S.sel.size === 1 ? 'elegido' : 'elegidos'}`), el('span', { class: 'sp' }), el('button', { class: 'u', type: 'button', onclick: () => { S.sel.clear(); pintar(); } }, 'Limpiar selección'), el('button', { class: 'primary', type: 'button', onclick: () => usarEnPublicacion([...S.sel]) }, 'Usar en una publicación')));
      const vis = visibles(); cont.append(vis.length ? grilla(vis) : vacio(true));
    }
    cont.scrollTop = sc;
  }
  let rehaciendo = false;
  async function arreglarPosters() { if (rehaciendo) return; rehaciendo = true; for (const m of C.medios()) { if (m.tipo === 'video' && m.posterV !== 2) await C.regenerarPoster(m); } rehaciendo = false; }
  C.usarEnPublicacion = usarEnPublicacion;
  C.registrar('material', { montar(c) { cont = c; pintar(); arreglarPosters(); }, alCambiar() { pintar(); }, salir() { cont = null; zonaSub = null; } });
})(window.CCG);
