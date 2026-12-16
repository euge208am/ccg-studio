/* base.js: #base (SPEC 5.6). Configuración de la marca, para Eugenia. Se guarda con el botón Guardar. */
'use strict';
(function (C) {
  const { el, aviso, abrir, confirmar, campo } = C;
  const FIGMA = '#base';
  let cont = null, borrador = null, sucio = false;

  const extraerId = (txt) => { const t = String(txt || '').trim(); if (!t) return ''; let m = /\/folders\/([\w-]{10,})/.exec(t) || /[?&]id=([\w-]{10,})/.exec(t); if (m) return m[1]; return /^[\w-]{20,}$/.test(t) ? t : ''; };
  const MSG = { needs_reauth: 'La conexión con Google Drive venció. Volvé a conectarla desde los ajustes de conectores de Claude.', server_not_connected: 'Google Drive no está conectado en tu cuenta de Claude.', not_in_manifest: 'No diste permiso para leer Google Drive desde esta herramienta.', approval_required: 'Hace falta que aceptes el permiso cuando Claude te lo pregunte. Probá de nuevo.', tool_error: 'Drive no encontró esa carpeta o no tenés acceso a ella.' };

  async function probar(id, salida) {
    if (!id) { salida.className = 'error-txt'; salida.textContent = 'Pegá primero el link de la carpeta.'; return; }
    if (!C.cap.mcp) { salida.className = 'mu'; salida.textContent = 'La conexión con Drive sólo existe cuando abrís la herramienta desde su link en Claude. En este navegador no se puede probar.'; return; }
    salida.className = 'mu'; salida.textContent = 'Probando…';
    try { const r = await C.cap.mcp.callTool('Google Drive', 'get_file_metadata', { fileId: id }); const p = r.payload || {}; salida.className = 'mu'; salida.textContent = `Conectado. Carpeta: ${p.name || p.title || 'sin nombre'}.`; }
    catch (e) { salida.className = 'error-txt'; salida.textContent = MSG[e && e.code] || 'No se pudo conectar con Drive. Probá de nuevo en un rato.'; }
  }

  function pintar() {
    if (!cont) return;
    const sc = cont.scrollTop;
    const B = borrador;
    const marcar = () => { sucio = true; estado.textContent = 'Hay cambios sin guardar.'; };
    const estado = el('span', { class: 'mu' }, sucio ? 'Hay cambios sin guardar.' : '');

    // Drive
    const link = el('input', { type: 'text', value: B.driveLink || (B.driveFolderId ? `https://drive.google.com/drive/folders/${B.driveFolderId}` : ''), placeholder: 'https://drive.google.com/drive/folders/…' });
    const idTxt = el('span', { class: 'mu' }), salida = el('span', { class: 'mu', role: 'status' });
    const actId = () => { B.driveLink = link.value; B.driveFolderId = extraerId(link.value); idTxt.textContent = link.value.trim() ? (B.driveFolderId ? `Carpeta reconocida: ${B.driveFolderId}` : 'No reconozco ese link. Copiá el link de la carpeta desde Drive.') : 'Sin carpeta cargada.'; idTxt.className = link.value.trim() && !B.driveFolderId ? 'error-txt' : 'mu'; };
    link.oninput = () => { actId(); marcar(); }; actId();
    const sDrive = el('section', {}, el('h2', {}, 'Carpeta de Drive (opcional)'), el('p', { class: 'mu' }, 'No hace falta: el material se sube desde la compu con Subir, eligiendo los archivos en Finder o en la carpeta de Drive sincronizada. Cargá un link sólo si querés traer archivos directo desde Google Drive.'), campo('Link de la carpeta', link), idTxt, el('div', { style: 'display:flex;gap:16px;align-items:center' }, el('button', { class: 'sec', type: 'button', onclick: () => probar(B.driveFolderId, salida) }, 'Probar conexión'), salida));

    const sEst = el('section', {}, el('h2', {}, 'Estrategia'), el('p', { class: 'mu' }, 'El objetivo, el ritmo semanal, los temas con su peso y lo que no hay que decir se editan en Calendario, pestaña Estrategia.'),
      el('div', {}, el('button', { class: 'u', type: 'button', onclick: () => { localStorage.setItem('ccg2-vista', 'estrategia'); C.Calendario.ver('estrategia'); } }, 'Ir a Estrategia')));

    // Voz
    const voz = el('textarea', { rows: 4 }); voz.value = B.voz; voz.oninput = () => { B.voz = voz.value; marcar(); };
    const reg = el('textarea', { rows: 3 }); reg.value = B.reglas; reg.oninput = () => { B.reglas = reg.value; marcar(); };
    const sVoz = el('section', {}, el('h2', {}, 'Voz y reglas'), campo('Voz de la marca', voz, 'Claude la lee en cada pedido.'), campo('Reglas resumidas', reg));

    // Recetas
    const sRec = el('section', {}, el('h2', {}, 'Composiciones habilitadas'), el('p', { class: 'mu' }, 'Las que el generador puede usar. Apagá las que no quieras ver en las opciones.'));
    C.Motor.RECETAS.forEach((r) => {
      const on = !B.recetasOff.includes(r.id);
      const lam = C.Motor.armar(r.id, { serif: 'una frase pensada', titular: 'Titular firme', apoyo: 'Texto de apoyo', etiqueta: 'Etiqueta', items: ['Primer ítem', 'Segundo ítem', 'Tercer ítem'], foto: null }, '4:5');
      const sw = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': `Usar ${r.nombre}`, onclick: () => {
        const ahora = sw.getAttribute('aria-checked') === 'true';
        if (ahora && B.recetasOff.length >= C.Motor.RECETAS.length - 1) { aviso('Tiene que quedar al menos una composición activa.', 'error'); return; }
        sw.setAttribute('aria-checked', ahora ? 'false' : 'true'); fila.classList.toggle('apagada', ahora); B.recetasOff = ahora ? [...B.recetasOff, r.id] : B.recetasOff.filter((x) => x !== r.id); marcar();
      } });
      const fila = el('div', { class: 'receta-fila' + (on ? '' : ' apagada') }, C.Motor.miniatura(lam, 54), el('div', { class: 'info' }, el('div', {}, r.nombre), el('div', { class: 'mu' }, r.foto ? 'Lleva foto' : 'Sólo tipografía')), sw);
      sRec.append(fila);
    });

    // Paleta
    const pal = el('div', { class: 'paleta' }); [['Tinta', '#111111'], ['Crema', '#FFF8E8'], ['Miel', '#FFD84D'], ['Carbón', '#2B2B2A'], ['Arena', '#D9D5CA'], ['Gris', '#8C8A84'], ['Coral', '#FF5B3E']].forEach(([n, h]) => pal.append(el('div', {}, el('i', { style: `background:${h}` }), el('span', {}, n), el('span', { class: 'mu' }, h + (n === 'Coral' ? ' · sólo detalle' : '')))));
    const sPal = el('section', {}, el('h2', {}, 'Paleta'), el('p', { class: 'mu' }, 'Sólo lectura. Las piezas usan únicamente estos colores. El coral nunca va de fondo.'), pal);
    const sFig = el('section', {}, el('h2', {}, 'Brand Bible'), el('p', { class: 'mu' }, 'Las reglas de diseño viven en Figma. Esta pantalla resume lo que el generador necesita.'), el('div', {}, el('a', { class: 'u', href: FIGMA, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir el Brand Bible en Figma')));

    const guardar = el('button', { class: 'primary', type: 'button', onclick: () => {
      if (link.value.trim() && !B.driveFolderId) { aviso('El link de Drive no se reconoce. Corregilo o dejalo vacío.', 'error'); return; }
      const { driveLink, ...limpio } = B; const { pilares, frasesProhibidas } = C.config(); C.guardarConfig({ ...limpio, pilares, frasesProhibidas }); sucio = false; estado.textContent = ''; aviso('Ajustes guardados.');
    } }, 'Guardar');
    const descartar = el('button', { class: 'u', type: 'button', onclick: async () => { if (sucio && !(await confirmar({ titulo: 'Descartar cambios', texto: 'Se pierden los cambios que no guardaste.', ok: 'Descartar', peligro: true }))) return; borrador = C.config(); sucio = false; pintar(); } }, 'Descartar cambios');
    cont.replaceChildren(el('div', { class: 'cab' }, el('h1', { class: 'tit-sec' }, 'Ajustes'), el('span', { class: 'mu', style: 'margin-bottom:6px' }, 'La Base de la marca, para Eugenia. Lo que cambies acá afecta a todo el equipo.')),
      el('div', { class: 'base-grid' }, sDrive, sEst, sVoz, sRec, sPal, sFig, el('div', { class: 'base-pie', style: 'display:flex;gap:24px;align-items:center;background:var(--paper);padding:18px 0 0;margin-bottom:64px;border-top:1px solid var(--rule)' }, guardar, descartar, estado)));
    cont.scrollTop = sc;
  }
  C.registrar('base', { montar(c) { cont = c; if (!borrador || !sucio) borrador = C.config(); pintar(); }, alCambiar() { if (!sucio) { borrador = C.config(); pintar(); } }, salir() { cont = null; } });
})(window.CCG);
