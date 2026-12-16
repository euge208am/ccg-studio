/* paneles.js: pestañas del panel derecho de Generar: Contenido, Foto, Composición, Capas, Posteo, Chequeo. */
'use strict';
(function (C) {
  const { el, aviso, confirmar, select } = C;
  const M = C.Motor, P = C.Pieza;
  const NOM_CAMPO = { serif: 'Línea serif', titular: 'Titular', apoyo: 'Apoyo', etiqueta: 'Etiqueta' };

  async function copiarTexto(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = el('textarea', { style: 'position:fixed;left:-9999px;top:0' }); document.body.append(ta); ta.value = t; ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); return ok;
    }
  }
  C.copiarTexto = copiarTexto;
  const grupo = (titulo, ...hijos) => el('div', { class: 'grupo-p' }, el('span', { class: 'lab' }, titulo), ...hijos);

  // ---------------------------------------------------------------- Contenido
  function contenido(root, E, api) {
    const l = api.lamActual(), r = M.receta(l.receta), i = E.i, n = E.p.pieza.laminas.length;
    root.append(el('div', { class: 'cab' }, el('b', {}, n > 1 ? `Lámina ${i + 1} de ${n}` : (r || { nombre: l.receta }).nombre), el('span', { class: 'mu' }, n > 1 ? r.nombre : '')));
    if (api.esCarrusel() || n > 1) {
      const rol = select([['', 'Sin rol'], ...P.ROLES], l.rol || ''); rol.setAttribute('aria-label', 'Rol de la lámina');
      rol.onchange = () => api.cambiar('Rol de la lámina', (p) => { p.pieza.laminas[i].rol = rol.value; }, { solo: i, parts: ['tira', 'chq', 'lienzo'] });
      root.append(grupo('Rol en el carrusel', rol));
    }
    const campo = (clave, multi, rows) => {
      const usado = r.campos.includes(clave), cap = typeof r.cap[clave] === 'number' ? r.cap[clave] : 0;
      const ctl = multi ? el('textarea', { rows: rows || 2, 'data-campo': clave }) : el('input', { type: 'text', 'data-campo': clave });
      ctl.value = l.datos[clave] || ''; if (clave === 'titular' && l.receta === 'agregado-a') ctl.placeholder = 'Usá *palabra* para resaltarla en miel';
      ctl.setAttribute('aria-label', NOM_CAMPO[clave]);
      const cnt = el('span', { class: 'mu cnt' }); const act = () => { const t = ctl.value.length; cnt.textContent = cap ? `${t} / ${cap}` : String(t); cnt.classList.toggle('mal', !!cap && t > cap); };
      ctl.oninput = () => { act(); api.cambiar('Texto: ' + NOM_CAMPO[clave].toLowerCase(), (p) => { p.pieza.laminas[i].datos[clave] = ctl.value; }, { solo: i, clave: `txt:${clave}:${i}`, diferir: true }); };
      act();
      return el('div', { class: 'campo' + (usado ? '' : ' nousado') }, el('div', { class: 'contador' }, el('label', { class: 'lab' }, NOM_CAMPO[clave]), cnt), ctl, usado ? null : el('span', { class: 'mu' }, 'Esta composición no usa este campo.'));
    };
    root.append(campo('serif', false), campo('titular', true, 2), campo('apoyo', true, 3), campo('etiqueta', false));
    const usaItems = r.campos.includes('items');
    const items = el('textarea', { rows: 5, 'data-campo': 'items', placeholder: 'Un ítem por línea' }); items.value = (l.datos.items || []).join('\n'); items.setAttribute('aria-label', 'Ítems');
    const cI = el('span', { class: 'mu cnt' }); const actI = () => { const k = items.value.split('\n').map((x) => x.trim()).filter(Boolean).length; cI.textContent = `${k} ${k === 1 ? 'ítem' : 'ítems'} · de 3 a 5`; cI.classList.toggle('mal', usaItems && (k < 3 || k > 5)); }; actI();
    items.oninput = () => { actI(); api.cambiar('Texto: ítems', (p) => { p.pieza.laminas[i].datos.items = items.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8); }, { solo: i, clave: 'txt:items:' + i, diferir: true }); };
    root.append(el('div', { class: 'campo' + (usaItems ? '' : ' nousado') }, el('div', { class: 'contador' }, el('label', { class: 'lab' }, 'Ítems de la lista'), cI), items, usaItems ? el('span', { class: 'mu' }, 'Hasta 44 caracteres por ítem.') : el('span', { class: 'mu' }, 'Sólo los usa la composición con lista.')));
    if (l.receta === 'lista' || l.receta === 'agregado-b') {
      const ops = l.receta === 'lista' ? [['crema', 'Crema'], ['tinta', 'Tinta']] : [['miel', 'Miel'], ['crema', 'Crema']], act = l.datos.fondo || ops[0][0];
      root.append(grupo('Fondo', el('div', { class: 'seg' }, ops.map(([v, t]) => el('button', { type: 'button', class: v === act ? 'on' : '', 'aria-pressed': v === act ? 'true' : 'false', onclick: () => api.cambiar('Fondo ' + t.toLowerCase(), (p) => { p.pieza.laminas[i].datos.fondo = v; }, { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] }) }, t)))));
    }
    if (P.hayManual(l)) {
      const k = Object.keys(l.manual).length;
      root.append(el('div', { class: 'nota-caja', style: 'font-size:12px' }, `${k} ${k === 1 ? 'capa editada a mano' : 'capas editadas a mano'}: la composición no ${k === 1 ? 'la pisa' : 'las pisa'}.`, el('div', {}, el('button', { class: 'u', type: 'button', style: 'font-size:12px;margin-top:6px', onclick: () => restablecerLamina(E, api) }, 'Restablecer la lámina'))));
    }
  }
  async function restablecerLamina(E, api) {
    const i = E.i, l = api.lamActual(); const k = Object.keys(l.manual).length + (l.ocultas || []).length + (l.orden ? 1 : 0); if (!k) { aviso('No hay nada editado a mano en esta lámina.'); return; }
    const ok = await confirmar({ titulo: 'Restablecer la lámina', texto: 'Las capas de la composición vuelven a sus medidas y orden originales. Las capas libres que agregaste se quedan. Podés deshacerlo con ⌘Z.', ok: 'Restablecer' }); if (!ok) return;
    api.cambiar('Restablecer la lámina', (p) => P.restablecerLamina(p.pieza.laminas[i]), { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] });
  }

  // ---------------------------------------------------------------- Foto
  function foto(root, E, api) {
    const l = api.lamActual(), r = M.receta(l.receta), i = E.i, f = l.datos.foto, m = f && f.mediaId ? C.medio(f.mediaId) : null;
    root.append(el('div', { class: 'cab' }, el('b', {}, 'Foto')));
    const cambiarFoto = async () => {
      const ids = await api.elegirMaterial({ titulo: 'Cambiar la foto', filtro: api.esCarrusel() ? 'todo' : 'foto' }); if (!ids) return; const nm = C.medio(ids[0]); if (!nm) return;
      C.vincularMaterial(E.p, [nm.id]);
      api.cambiar('Cambiar foto', (p) => { p.pieza.laminas[i].datos.foto = { mediaId: nm.id, foco: { x: 0.5, y: 0.5 }, tratamiento: (f && f.tratamiento) || 'bn', ancho: nm.ancho }; }, { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] });
    };
    if (!r.foto) { root.append(el('p', { class: 'mu' }, 'Esta composición no lleva foto. Si querés una foto, elegí otra composición en la pestaña Composición.')); return; }
    if (!m) { root.append(el('p', { class: 'mu' }, 'Esta lámina no tiene foto todavía.'), el('button', { class: 'primary', type: 'button', style: 'align-self:flex-start', onclick: cambiarFoto }, 'Elegir foto')); return; }
    const capaFoto = l.layers.find((c) => c.tipo === 'foto' && c.id === 'foto') || l.layers.find((c) => c.tipo === 'foto');
    const boxAR = capaFoto ? capaFoto.w / capaFoto.h : 0.8, imgAR = m.ancho && m.alto ? m.ancho / m.alto : 1;
    const fw = imgAR > boxAR ? boxAR / imgAR : 1, fh = imgAR > boxAR ? 1 : imgAR / boxAR, fo = f.foco || { x: 0.5, y: 0.5 };
    const marco = el('div', { class: 'foco-marco' }), img = el('img', { src: C.urlDe(m.thumbId || m.assetId), alt: m.nombre, draggable: 'false' });
    const rec = el('div', { class: 'foco-rec', style: `width:${fw * 100}%;height:${fh * 100}%;left:${fo.x * (1 - fw) * 100}%;top:${fo.y * (1 - fh) * 100}%` });
    marco.append(img, rec);
    let arr = false;
    const poner = (ev) => {
      const b = marco.getBoundingClientRect(), px = (ev.clientX - b.left) / b.width, py = (ev.clientY - b.top) / b.height;
      const x = fw < 0.999 ? Math.max(0, Math.min(1, (px - fw / 2) / (1 - fw))) : 0.5, y = fh < 0.999 ? Math.max(0, Math.min(1, (py - fh / 2) / (1 - fh))) : 0.5;
      rec.style.left = x * (1 - fw) * 100 + '%'; rec.style.top = y * (1 - fh) * 100 + '%';
      api.cambiar('Mover el foco de la foto', (p) => { p.pieza.laminas[i].datos.foto.foco = { x: +x.toFixed(3), y: +y.toFixed(3) }; }, { solo: i, clave: 'foco:' + i, diferir: true, parts: ['lienzo', 'tira', 'chq'] });
    };
    marco.addEventListener('pointerdown', (ev) => { arr = true; marco.setPointerCapture(ev.pointerId); poner(ev); }); marco.addEventListener('pointermove', (ev) => { if (arr) poner(ev); }); marco.addEventListener('pointerup', () => { arr = false; });
    root.append(el('div', { class: 'grupo-p' }, el('span', { class: 'lab' }, 'Foco: arrastrá el recuadro'), marco, el('span', { class: 'mu' }, fw >= 0.999 && fh >= 0.999 ? 'La foto entra entera; el foco no cambia nada.' : 'El recuadro es lo que se ve en la pieza. También podés arrastrar la foto sobre el lienzo.')));
    root.append(el('div', { class: 'fotoactual' }, el('div', {}, el('b', { style: 'font-weight:500;word-break:break-all' }, m.nombre), el('span', { class: 'mu' }, `${m.tipo === 'video' ? 'Video de ' + C.fmtDur(m.duracion || 0) + ' · ' : ''}${m.ancho} × ${m.alto} · ${C.fmtCorta(m.fecha)}`)), el('button', { class: 'u', type: 'button', onclick: cambiarFoto }, 'Cambiar foto')));
    const tr = f.tratamiento || 'bn', ops = [['bn', 'Blanco y negro'], ['duotono', 'Duotono miel'], ['color', 'Color']];
    root.append(grupo('Tratamiento', el('div', { class: 'seg tres' }, ops.map(([v, t]) => el('button', { type: 'button', class: v === tr ? 'on' : '', 'aria-pressed': v === tr ? 'true' : 'false', onclick: () => api.cambiar('Tratamiento: ' + t.toLowerCase(), (p) => { p.pieza.laminas[i].datos.foto.tratamiento = v; }, { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] }) }, t))), el('span', { class: 'mu' }, 'Blanco y negro para edificios y fachadas. Duotono para sumar color. Color sólo si la foto es muy buena.')));
    if (m.tipo === 'video') root.append(el('p', { class: 'nota-caja', style: 'font-size:12px' }, 'Esta lámina es un video. Se baja como archivo de video con el texto encima. Sin sonido, así que el mensaje tiene que entenderse leyendo.'));
  }

  // ---------------------------------------------------------------- Composición
  function composicion(root, E, api) {
    const l = api.lamActual(), i = E.i, n = E.p.pieza.laminas.length, cfg = C.config(), fmt = api.formato();
    root.append(el('div', { class: 'cab' }, el('b', {}, 'Composición'), el('span', { class: 'mu' }, 'Con el contenido de esta lámina')));
    const g = el('div', { class: 'composiciones' });
    M.RECETAS.forEach((r) => {
      const t = P.encaja(l, r.id, fmt, cfg, i, n), actual = r.id === l.receta;
      const mini = t.lam ? M.miniatura(t.lam, 128) : el('div', { class: 'sin-mini', style: 'width:128px;height:160px' }, 'Sin foto');
      const b = el('button', { type: 'button', class: 'comp' + (actual ? ' on' : '') + (t.ok ? '' : ' no'), 'aria-pressed': actual ? 'true' : 'false', 'aria-disabled': t.ok ? null : 'true', title: t.ok ? '' : t.motivo,
        onclick: async () => {
          if (!t.ok) { aviso(t.motivo, 'error'); return; } if (actual) return;
          if (P.hayManual(l)) { const ok = await confirmar({ titulo: 'Cambiar de composición', texto: 'Las capas que editaste a mano se restablecen, porque la nueva composición las acomoda distinto. Podés deshacerlo con ⌘Z.', ok: 'Cambiar' }); if (!ok) return; }
          api.cambiar('Composición: ' + r.nombre, (p) => { const x = p.pieza.laminas[i]; x.receta = r.id; x.manual = {}; x.orden = null; x.ocultas = (x.ocultas || []).filter((id) => /^libre-/.test(id)); }, { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] });
        } }, el('span', { class: 'cm' }, mini), el('span', { class: 'nom' }, r.nombre), t.ok ? null : el('span', { class: 'mu mot' }, t.motivo));
      g.append(b);
    });
    root.append(g);
  }

  // ---------------------------------------------------------------- Capas
  const ICONO_TIPO = { texto: 'texto', foto: 'imagen', logo: 'forma', linea: 'linea', rect: 'forma', punto: 'forma', degrade: 'forma', progreso: 'linea' };
  function capas(root, E, api) {
    const l = api.lamActual(), i = E.i, G = api.icG;
    root.append(el('div', { class: 'cab' }, el('b', {}, 'Capas'), el('button', { type: 'button', onclick: () => restablecerLamina(E, api) }, 'Restablecer')));
    const L = el('div', { class: 'capas' });
    const solo = { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] };
    l.layers.slice().reverse().forEach((c) => {
      const row = el('div', { class: 'cp' + (c.id === E.sel ? ' on' : '') + (c.oculta ? ' off' : ''), role: 'button', tabindex: '0', onclick: () => { E.sel = c.id; C.Lienzo.dibujarInter(); api.pPanel(); }, onkeydown: (e) => { if (e.key === 'Enter') { E.sel = c.id; C.Lienzo.dibujarInter(); api.pPanel(); } } },
        el('span', { class: 'ic' }, G(ICONO_TIPO[c.tipo] || 'forma', 14)), el('span', { class: 'nm' }, P.nombreCapa(c), c.manual ? el('span', { class: 'tag' }, 'a mano') : null, c.libre ? el('span', { class: 'tag' }, 'libre') : null),
        el('button', { type: 'button', 'aria-label': (c.oculta ? 'Mostrar ' : 'Ocultar ') + P.nombreCapa(c), onclick: (e) => { e.stopPropagation(); api.cambiar((c.oculta ? 'Mostrar ' : 'Ocultar ') + P.nombreCapa(c), (p) => P.alternar(p.pieza.laminas[i], 'ocultas', c.id), solo); } }, G(c.oculta ? 'ojoNo' : 'ojo', 14)),
        el('button', { type: 'button', class: c.bloq ? 'bloq' : '', 'aria-label': (c.bloq ? 'Desbloquear ' : 'Bloquear ') + P.nombreCapa(c), onclick: (e) => { e.stopPropagation(); api.cambiar((c.bloq ? 'Desbloquear ' : 'Bloquear ') + P.nombreCapa(c), (p) => P.alternar(p.pieza.laminas[i], 'bloq', c.id), solo); } }, G(c.bloq ? 'candado' : 'abierto', 14)),
        el('button', { type: 'button', 'aria-label': 'Subir ' + P.nombreCapa(c), onclick: (e) => { e.stopPropagation(); api.cambiar('Subir ' + P.nombreCapa(c), (p) => { const x = p.pieza.laminas[i]; x.layers = l.layers; P.mover(x, c.id, 1); }, solo); } }, G('arriba', 14)),
        el('button', { type: 'button', 'aria-label': 'Bajar ' + P.nombreCapa(c), onclick: (e) => { e.stopPropagation(); api.cambiar('Bajar ' + P.nombreCapa(c), (p) => { const x = p.pieza.laminas[i]; x.layers = l.layers; P.mover(x, c.id, -1); }, solo); } }, G('abajo', 14)));
      L.append(row);
    });
    root.append(L);
    const c = E.sel && l.layers.find((x) => x.id === E.sel);
    if (!c) { root.append(el('p', { class: 'mu', style: 'padding-top:14px' }, 'Elegí una capa de la lista o tocala en el lienzo para cambiarle el color, el tamaño o la posición. Las herramientas de la izquierda agregan texto, imagen, línea y forma.')); return; }
    propiedades(root, E, api, l, c);
  }
  function numero(etq, valor, onc, min = -2000) { const n = el('input', { type: 'number', value: Math.round(valor), min, step: 1, 'aria-label': etq }); n.onchange = () => { if (n.value !== '') onc(Math.round(+n.value)); }; return el('label', { class: 'num' }, el('span', { class: 'lab' }, etq), n); }
  function propiedades(root, E, api, l, c) {
    const i = E.i, parts = { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] }, aj = (props, label, clave) => api.cambiar(label || 'Cambiar ' + P.nombreCapa(c), (p) => P.ajustarCapa(p.pieza.laminas[i], c.id, props), clave ? { ...parts, clave } : parts);
    const box = el('div', { class: 'props' }, el('div', { class: 'cab' }, el('b', {}, P.nombreCapa(c)), c.manual ? el('button', { type: 'button', onclick: () => api.cambiar('Restablecer ' + P.nombreCapa(c), (p) => P.restablecerCapa(p.pieza.laminas[i], c.id), parts) }, 'Restablecer capa') : null));
    if (c.tipo === 'texto') {
      if (c.libre) {
        const t = el('textarea', { rows: 3, 'data-campo': 'texto-libre', 'aria-label': 'Texto' }); t.value = M.textoDe(c).plano;
        t.oninput = () => api.cambiar('Texto libre', (p) => P.ajustarCapa(p.pieza.laminas[i], c.id, { plano: t.value || ' ' }), { ...parts, parts: ['lienzo', 'tira', 'chq'], clave: 'txt-libre:' + c.id, diferir: true });
        box.append(grupo('Texto', t));
      } else box.append(el('p', { class: 'mu' }, 'El texto se cambia en la pestaña Contenido. Acá podés moverlo, cambiarle el color o el tamaño.'), el('button', { class: 'u mu', type: 'button', style: 'font-size:12px;align-self:flex-start', onclick: () => { E.tab = 'contenido'; api.pTabs(); api.pPanel(); } }, 'Ir a Contenido'));
      box.append(el('div', { class: 'fila-num' }, numero('Tamaño', c.size, (v) => aj({ size: Math.max(12, v) }, 'Tamaño del texto', 'tam:' + c.id), 12)));
    }
    if (c.tipo !== 'progreso' && c.tipo !== 'degrade') {
      const actual = c.tipo === 'rect' ? c.fill : c.color;
      if (actual) box.append(grupo('Color (sólo la paleta de la marca)', el('div', { class: 'colores', role: 'group', 'aria-label': 'Color' }, P.PALETA.map(([k, nom]) => el('button', { type: 'button', class: M.COL[k] === actual ? 'on' : '', style: `background:${M.COL[k]}`, 'aria-label': nom, 'aria-pressed': M.COL[k] === actual ? 'true' : 'false', title: nom, onclick: () => aj({ color: M.COL[k] }, 'Color de ' + P.nombreCapa(c) + ': ' + nom.toLowerCase()) })))));
    }
    if (!(c.tipo === 'foto' && !c.libre)) {
      const b = c.tipo === 'texto' ? M.bbox(c) : c;
      box.append(el('div', { class: 'fila-num' }, numero('X', c.x, (v) => aj({ x: v }, 'Mover ' + P.nombreCapa(c), 'x:' + c.id)), numero('Y', c.y, (v) => aj({ y: v }, 'Mover ' + P.nombreCapa(c), 'y:' + c.id)), numero('Ancho', c.w, (v) => aj({ w: Math.max(6, v) }, 'Ancho de ' + P.nombreCapa(c), 'w:' + c.id), 6), c.tipo === 'texto' ? null : numero('Alto', c.h, (v) => aj({ h: Math.max(2, v) }, 'Alto de ' + P.nombreCapa(c), 'h:' + c.id), 2)));
      void b;
    }
    if (c.libre) {
      const fila = el('div', { style: 'display:flex;gap:18px' });
      fila.append(el('button', { class: 'u', type: 'button', onclick: () => { const copia = { ...JSON.parse(JSON.stringify(c)), id: 'libre-' + C.uid(), x: c.x + 24, y: c.y + 24 }; delete copia.oculta; delete copia.bloq; api.cambiar('Duplicar ' + P.nombreCapa(c), (p) => P.agregarExtra(p.pieza.laminas[i], copia), parts); setTimeout(() => { E.sel = copia.id; C.Lienzo.dibujarInter(); api.pPanel(); }, 0); } }, 'Duplicar'), el('button', { class: 'u', type: 'button', onclick: () => { E.sel = null; api.cambiar('Borrar ' + P.nombreCapa(c), (p) => P.quitarExtra(p.pieza.laminas[i], c.id), parts); } }, 'Borrar capa'));
      box.append(fila);
    }
    if (c.bloq) box.append(el('p', { class: 'mu' }, 'Está bloqueada: no se mueve desde el lienzo.'));
    root.append(box);
  }

  // ---------------------------------------------------------------- Posteo
  function posteo(root, E, api) {
    root.append(el('div', { class: 'cab' }, el('b', {}, 'Texto del posteo')));
    const ta = el('textarea', { rows: 9, placeholder: 'El texto que acompaña la publicación', 'aria-label': 'Texto del posteo', style: 'height:200px' }); ta.value = E.p.caption || '';
    const cnt = el('span', { class: 'mu cnt' }); const act = () => { cnt.textContent = `${ta.value.length} / 2200`; cnt.classList.toggle('mal', ta.value.length > 2200); }; act();
    const vacia = el('p', { class: 'nota-caja', style: 'font-size:12px;margin-top:10px' }, 'Todavía no hay texto del posteo. Escribilo acá o pedíselo a Claude abajo.'); vacia.hidden = !!ta.value.trim();
    ta.oninput = () => { act(); vacia.hidden = !!ta.value.trim(); api.cambiar('Texto del posteo', (p) => { p.caption = ta.value; }, { clave: 'caption', diferir: true, sin: true, parts: ['chq'] }); };
    root.append(ta, el('div', { class: 'contador', style: 'padding-top:8px' }, cnt, el('button', { class: 'u', type: 'button', onclick: async () => { api.flush(); const ok = await copiarTexto(ta.value); aviso(ok ? 'Texto del posteo copiado.' : 'No se pudo copiar. Seleccioná el texto y copialo a mano.', ok ? 'ok' : 'error'); } }, 'Copiar')));
    root.append(el('p', { class: 'mu', style: 'padding-top:14px' }, 'Es lo que se pega en Instagram al subir. Sin exclamaciones, sin emojis, voseo. Al bajar la pieza, este texto también se copia.'));
    root.append(vacia);
  }

  // ---------------------------------------------------------------- Chequeo
  function chequeo(root, E, api) {
    root.append(el('div', { class: 'cab' }, el('b', {}, 'Chequeo'), el('span', { class: 'mu' }, E.p.pieza.laminas.length > 1 ? `Lámina ${E.i + 1}` : '')));
    const c = E.chq.get(E.i);
    if (!c) { root.append(el('p', { class: 'mu' }, 'Revisando la pieza…'), el('div', { class: 'progreso' }, el('i'))); }
    else {
      const L = el('div', { class: 'chq' });
      c.lista.forEach((x) => L.append(el('button', { type: 'button', class: x.estado, onclick: () => { if (x.capa && E.p.pieza.laminas[E.i].layers.some((q) => q.id === x.capa)) { E.sel = x.capa; C.Lienzo.dibujarInter(); } } },
        el('span', { class: 'est' }, x.estado === 'ok' ? 'Ok' : x.estado === 'aviso' ? 'Aviso' : 'Error'), el('span', { class: 'rg' }, x.regla), el('span', { class: 'dt' }, x.detalle))));
      root.append(L);
    }
    const otras = []; E.chq.forEach((v, k) => { if (k !== E.i) { const r = M.resumenChequeo(v.lista); if (r.errores || r.avisos) otras.push([k, r]); } });
    if (otras.length) { root.append(el('span', { class: 'lab', style: 'padding-top:18px' }, 'Otras láminas')); otras.sort((a, b) => a[0] - b[0]).forEach(([k, r]) => root.append(el('button', { class: 'u', type: 'button', style: 'text-align:left;padding:4px 0', onclick: () => { E.i = k; E.sel = null; api.pMesa(); } }, `Lámina ${k + 1}: ${r.errores} ${r.errores === 1 ? 'error' : 'errores'}, ${r.avisos} ${r.avisos === 1 ? 'aviso' : 'avisos'}`))); }
  }
  C.Paneles = { contenido, foto, composicion, capas, posteo, chequeo };
})(window.CCG);
