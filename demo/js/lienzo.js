/* lienzo.js: el lienzo del editor. La pieza se dibuja a 1080 reales y se escala con transform; encima va una capa de
   interacción (selección, mover, redimensionar con manijas, snap a márgenes y centro, herramientas libres). */
'use strict';
(function (C) {
  const { el } = C;
  const M = C.Motor, P = C.Pieza;
  const W = M.W, MG = M.M;
  let S = null; // {lam, D, k, esc, inter, pz, sel}
  const E = () => C.GE, api = () => C.GEapi;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const redondo = (v) => Math.round(v);
  const capaSel = () => (S && E().sel ? S.lam.layers.find((l) => l.id === E().sel) : null);

  // caja de selección en coordenadas de la lámina
  function caja(l) {
    if (l.tipo === 'texto') { const b = M.bbox(l); return { x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 }; }
    if (l.tipo === 'progreso') return { x: l.x, y: l.y - 8, w: l.w, h: 19 };
    return { x: l.x, y: l.y, w: Math.max(l.w, 14), h: Math.max(l.h, 14) };
  }
  const colorSobre = (lam) => { const h = (lam.fondo || '#111111').replace('#', ''); const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); const lum = (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255; return lum > 0.6 && !lam.layers.some((l) => l.tipo === 'foto') ? M.COL.tinta : M.COL.crema; };
  const esFotoReceta = (l) => l.tipo === 'foto' && !l.libre;
  const manijasDe = (l) => {
    if (l.bloq) return [];
    if (esFotoReceta(l) || l.tipo === 'degrade' || l.tipo === 'progreso') return [];
    if (l.tipo === 'texto') return l.rot ? [] : ['w', 'e'];
    if (l.tipo === 'logo') return ['nw', 'ne', 'se', 'sw'];
    if (l.tipo === 'linea') return l.w >= l.h ? ['w', 'e'] : ['n', 's'];
    return ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  };

  // ---------------------------------------------------------------- dibujo
  function pintar() {
    const e = E(), ap = api(), L = e.r && e.r.lienzo; if (!L) return;
    const lam = ap.lamActual(); if (!lam) return;
    const sc = [L.scrollLeft, L.scrollTop];
    L.replaceChildren(); L.className = 'g-lienzo editor'; L.classList.toggle('mano', e.herr === 'mano');
    const D = M.dim(lam.fmt), aw = Math.max(200, L.clientWidth - 56), ah = Math.max(200, L.clientHeight - 56);
    const k = Math.max(0.12, Math.min(aw / W, ah / D.h)) * e.zoom;
    const marco = el('div', { class: 'marco', style: `width:${Math.round(W * k)}px;height:${Math.round(D.h * k)}px` });
    const esc = el('div', { class: 'escala', style: `width:${W}px;height:${D.h}px;transform:scale(${k})` });
    const pz = M.renderPieza(lam, { video: true }); esc.append(pz);
    const inter = el('div', { class: 'inter', style: `--k:${k}` }); esc.append(inter);
    marco.append(esc); L.append(marco); L.scrollLeft = sc[0]; L.scrollTop = sc[1];
    e.k = k; S = { lam, D, k, esc, inter, pz, marco };
    inter.addEventListener('pointerdown', abajo); inter.addEventListener('dblclick', doble);
    L.onpointerdown = (ev) => { if (e.herr === 'mano' && ev.target === L) panear(ev); };
    dibujarInter(); cursor();
  }
  function cursor() { if (!S) return; const h = E().herr; S.inter.style.cursor = h === 'mano' ? 'grab' : h === 'sel' ? 'default' : 'crosshair'; if (E().r.lienzo) E().r.lienzo.classList.toggle('mano', h === 'mano'); }
  function guias(inter) {
    const e = E(), v = e.vista, { D, lam } = S, g = el('div', { class: 'guia' });
    if (v.zonas) {
      if (D.story) g.append(el('div', { class: 'zona', style: `top:0;height:${D.zt}px` }, el('span', { style: 'left:12px;bottom:10px' }, 'Historias: barra superior')), el('div', { class: 'zona', style: `bottom:0;height:${D.h - D.zb}px` }, el('span', { style: 'left:12px;top:10px' }, 'Reels e historias: texto y botones')));
      g.append(el('div', { class: 'margen', style: `inset:${MG}px` }));
    }
    if (v.grilla) {
      const cols = el('div', { class: 'cols', style: `left:${MG}px;right:${MG}px` }); for (let i = 0; i < 6; i++) cols.append(el('i')); g.append(cols, el('div', { class: 'ejeV' }), el('div', { class: 'ejeH' }));
    }
    if (v.perfil) {
      if (D.story) { const f = (D.h - 1440) / 2; g.append(el('div', { class: 'corte-h', style: `top:0;height:${f}px` }, el('span', {}, 'Recorte en el perfil')), el('div', { class: 'corte-h', style: `bottom:0;height:${f}px` })); }
      else { const f = (W - D.h * 0.75) / 2; g.append(el('div', { class: 'corte', style: `left:0;width:${f}px` }), el('div', { class: 'corte', style: `right:0;width:${f}px` }, el('span', { style: 'right:10px;top:10px;white-space:nowrap' }, 'Recorte en el perfil'))); }
    }
    inter.append(g);
  }
  function dibujarInter() {
    const e = E(), { lam, inter } = S; inter.replaceChildren(); guias(inter);
    const herr = e.herr === 'sel';
    lam.layers.forEach((l) => {
      if (l.oculta || l.bloq || ['degrade', 'scrim'].includes(l.tipo)) return;
      const c = caja(l);
      inter.append(el('div', { class: 'hit' + (l.id === e.sel ? ' sel' : ''), 'data-hit': l.id, style: `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;${herr ? '' : 'pointer-events:none'}`, title: P.nombreCapa(l) }));
    });
    const l = capaSel(); if (!l || l.oculta) return;
    const c = caja(l), sc = el('div', { class: 'selcaja' + (l.bloq ? ' bloq' : ''), style: `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px` });
    manijasDe(l).forEach((h) => sc.append(el('i', { class: 'mg ' + h, 'data-h': h })));
    if (l.manual) sc.append(el('span', { class: 'etq' }, 'editado a mano')); else if (l.bloq) sc.append(el('span', { class: 'etq' }, 'bloqueada'));
    inter.append(sc); S.selcaja = sc;
  }
  const pto = (ev) => { const r = S.esc.getBoundingClientRect(); return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * S.D.h / r.height }; };

  // ---------------------------------------------------------------- interacción
  function seleccionar(id) { const e = E(); if (e.sel === id) return; e.sel = id; dibujarInter(); const ap = api(); if (e.tab === 'capas') ap.pPanel(); }
  function abajo(ev) {
    if (ev.button !== 0) return; const e = E(), ap = api(), t = ev.target, pt = pto(ev);
    if (e.herr === 'mano') { panear(ev); return; }
    if (['texto', 'linea', 'forma'].includes(e.herr)) { crear(ev, pt); return; }
    if (e.herr === 'imagen') { crearImagen(pt); return; }
    if (t.dataset.h) { empezarResize(ev, t.dataset.h); return; }
    const id = t.dataset.hit;
    if (!id) { seleccionar(null); return; }
    seleccionar(id); const l = capaSel(); if (!l || l.bloq) return;
    if (esFotoReceta(l)) empezarFoco(ev, l); else empezarMover(ev, l);
  }
  function panear(ev) {
    const L = E().r.lienzo, x0 = ev.clientX, y0 = ev.clientY, sl = L.scrollLeft, st = L.scrollTop; ev.preventDefault(); L.classList.add('panning');
    const mv = (m) => { L.scrollLeft = sl - (m.clientX - x0); L.scrollTop = st - (m.clientY - y0); }, up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); L.classList.remove('panning'); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  const nodoDe = (id) => S.pz.querySelector(`[data-capa="${CSS.escape(id)}"]`);
  function limpiarSnap() { S.inter.querySelectorAll('.snap').forEach((n) => n.remove()); }
  function dibujarSnap(vx, vy) { limpiarSnap(); vx.forEach((x) => S.inter.append(el('div', { class: 'snap v', style: `left:${x}px` }))); vy.forEach((y) => S.inter.append(el('div', { class: 'snap h', style: `top:${y}px` }))); }
  function snap(b, dx, dy, libre) {
    if (libre) return { dx, dy, vx: [], vy: [] };
    const th = 8 / S.k, xs = [MG, W - MG, W / 2], ys = [MG, S.D.h - MG, S.D.h / 2]; if (S.D.story) ys.push(S.D.zt, S.D.zb);
    const mejor = (bordes, objetivos) => { let m = null; bordes.forEach((b0) => objetivos.forEach((t) => { const d = t - b0; if (Math.abs(d) < th && (m === null || Math.abs(d) < Math.abs(m.d))) m = { d, t }; })); return m; };
    const mx = mejor([b.x + dx, b.x + dx + b.w / 2, b.x + dx + b.w], xs), my = mejor([b.y + dy, b.y + dy + b.h / 2, b.y + dy + b.h], ys);
    return { dx: mx ? dx + mx.d : dx, dy: my ? dy + my.d : dy, vx: mx ? [mx.t] : [], vy: my ? [my.t] : [] };
  }
  function empezarMover(ev, l) {
    const e = E(), ap = api(), p0 = pto(ev), b = caja(l), nodo = nodoDe(l.id); let movio = false, rd = { dx: 0, dy: 0 };
    S.inter.setPointerCapture(ev.pointerId);
    const mv = (m) => {
      const p = pto(m); let dx = p.x - p0.x, dy = p.y - p0.y; if (Math.abs(dx) + Math.abs(dy) < 3 / S.k && !movio) return; movio = true;
      if (m.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const s = snap(b, dx, dy, m.altKey); rd = { dx: redondo(s.dx), dy: redondo(s.dy) };
      if (nodo) nodo.style.translate = `${rd.dx}px ${rd.dy}px`; if (S.selcaja) S.selcaja.style.translate = `${rd.dx}px ${rd.dy}px`; dibujarSnap(s.vx, s.vy);
    };
    const up = () => { S.inter.removeEventListener('pointermove', mv); S.inter.removeEventListener('pointerup', up); S.inter.removeEventListener('pointercancel', up); limpiarSnap(); if (movio && (rd.dx || rd.dy)) confirmar(l.id, { x: redondo(l.x + rd.dx), y: redondo(l.y + rd.dy) }, 'Mover ' + P.nombreCapa(l)); };
    S.inter.addEventListener('pointermove', mv); S.inter.addEventListener('pointerup', up); S.inter.addEventListener('pointercancel', up);
  }
  // arrastrar la foto de la receta mueve el foco (qué parte se ve)
  function empezarFoco(ev, l) {
    const f = l.foto, m = M.medioDe(f); if (!m || !m.ancho) return; const p0 = pto(ev), fo0 = { ...(f.foco || { x: 0.5, y: 0.5 }) };
    const k = Math.max(l.w / m.ancho, l.h / m.alto), sw = m.ancho * k - l.w, sh = m.alto * k - l.h; let fo = { ...fo0 }, movio = false;
    const nodo = nodoDe(l.id), img = nodo && nodo.querySelector('img,video'); S.inter.setPointerCapture(ev.pointerId);
    const mv = (q) => { const p = pto(q), dx = p.x - p0.x, dy = p.y - p0.y; if (Math.abs(dx) + Math.abs(dy) < 3 / S.k && !movio) return; movio = true; fo = { x: sw > 1 ? clamp(fo0.x - dx / sw, 0, 1) : fo0.x, y: sh > 1 ? clamp(fo0.y - dy / sh, 0, 1) : fo0.y }; if (img) img.style.objectPosition = `${(fo.x * 100).toFixed(1)}% ${(fo.y * 100).toFixed(1)}%`; };
    const up = () => { S.inter.removeEventListener('pointermove', mv); S.inter.removeEventListener('pointerup', up); S.inter.removeEventListener('pointercancel', up); if (movio) { const i = E().i; ap2().cambiar('Mover el foco de la foto', (pp) => { pp.pieza.laminas[i].datos.foto.foco = { x: +fo.x.toFixed(3), y: +fo.y.toFixed(3) }; }, { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] }); } };
    S.inter.addEventListener('pointermove', mv); S.inter.addEventListener('pointerup', up); S.inter.addEventListener('pointercancel', up);
  }
  const ap2 = () => api();
  function confirmar(id, props, label, clave) {
    const i = E().i; api().cambiar(label, (p) => P.ajustarCapa(p.pieza.laminas[i], id, props), { solo: i, clave, parts: ['lienzo', 'tira', 'chq', 'panel'] });
  }
  function empezarResize(ev, h) {
    const e = E(), l = capaSel(); if (!l) return; const i = e.i; S.inter.setPointerCapture(ev.pointerId);
    const o = { x: l.x, y: l.y, w: l.w, h: l.h }, esT = l.tipo === 'texto', aspecto = l.tipo === 'logo' ? 120 / 268 : 0; let props = null, ult = 0;
    const mv = (m) => {
      const p = pto(m); let { x, y, w, h: hh } = o;
      if (esT) { if (h === 'e') w = Math.max(80, redondo(p.x - o.x)); if (h === 'w') { const dr = o.x + o.w; x = clamp(redondo(p.x), 0, dr - 80); w = dr - x; } props = { x, w }; }
      else {
        const dr = o.x + o.w, db = o.y + o.h;
        if (h.includes('e')) w = Math.max(6, redondo(p.x - o.x)); if (h.includes('w')) { x = Math.min(redondo(p.x), dr - 6); w = dr - x; }
        if (h.includes('s')) hh = Math.max(6, redondo(p.y - o.y)); if (h.includes('n')) { y = Math.min(redondo(p.y), db - 6); hh = db - y; }
        if (aspecto) { hh = Math.round(w * aspecto); if (h.includes('n')) y = db - hh; }
        const s = snap({ x, y, w, h: hh }, 0, 0, m.altKey); // pega los bordes que se mueven a márgenes y centro
        if (!aspecto && !m.altKey) { if (h.includes('e') && s.vx.length) w = redondo(s.vx[0] - x); if (h.includes('s') && s.vy.length) hh = redondo(s.vy[0] - y); }
        dibujarSnap(s.vx, s.vy); props = { x, y, w, h: hh };
      }
      const ahora = Date.now(); if (ahora - ult < 40) return; ult = ahora;
      // vista previa: se recalcula la lámina con el cambio sin guardarlo
      const tmp = JSON.parse(JSON.stringify(E().p.pieza.laminas[i])); P.ajustarCapa(tmp, l.id, props);
      const lam2 = P.resolver(tmp, E().p.pieza.formato, i, E().p.pieza.laminas.length), nuevo = M.renderPieza(lam2, { video: true });
      S.pz.replaceWith(nuevo); S.pz = nuevo; S.lam = lam2; const l2 = lam2.layers.find((q) => q.id === l.id);
      if (l2 && S.selcaja) { const c = caja(l2); Object.assign(S.selcaja.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' }); }
    };
    const up = () => { S.inter.removeEventListener('pointermove', mv); S.inter.removeEventListener('pointerup', up); S.inter.removeEventListener('pointercancel', up); limpiarSnap(); if (props) confirmar(l.id, props, 'Cambiar tamaño de ' + P.nombreCapa(l)); else pintar(); };
    S.inter.addEventListener('pointermove', mv); S.inter.addEventListener('pointerup', up); S.inter.addEventListener('pointercancel', up);
  }

  // ---------------------------------------------------------------- crear capas libres
  function agregar(label, capa) {
    const e = E(), ap = api(), i = e.i;
    ap.cambiar(label, (p) => P.agregarExtra(p.pieza.laminas[i], capa), { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] });
    e.sel = capa.id; e.herr = 'sel'; ap.ponerHerr('sel'); e.tab = 'capas'; ap.pTabs(); pintar(); ap.pPanel();
  }
  // escribir sobre la pieza: una caja de texto en el lugar del texto, en unidades del lienzo (la escala la pone la capa)
  function editorEnLugar({ x, y, w, size, peso, texto, alCerrar }) {
    if (!S) return; let listo = false;
    const ta = el('textarea', { class: 'txt-enlugar', rows: 1, placeholder: 'Escribí acá', 'aria-label': 'Escribir el texto sobre la pieza', style: `left:${x}px;top:${y}px;width:${w}px;font:${peso} ${size}px/1.2 Inter,sans-serif;min-height:${Math.round(size * 1.3)}px;padding:${Math.round(size * 0.12)}px ${Math.round(size * 0.2)}px` });
    ta.value = texto || ''; const alto = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    const cerrar = (guardar) => { if (listo) return; listo = true; const v = ta.value; ta.remove(); alCerrar(guardar ? v : null); };
    ta.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); cerrar(false); } else if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); cerrar(true); } });
    ta.addEventListener('pointerdown', (ev) => ev.stopPropagation()); ta.addEventListener('dblclick', (ev) => ev.stopPropagation());
    ta.addEventListener('input', alto); ta.addEventListener('blur', () => cerrar(true));
    S.inter.append(ta); alto(); ta.focus(); if (ta.value) ta.select();
  }
  function crear(ev, pt) {
    const e = E(), h = e.herr, { lam, D } = S; ev.preventDefault();
    if (h === 'texto') {
      // el texto se escribe directamente sobre la pieza, a un tamaño legible; la capa se crea al terminar (un solo paso de deshacer)
      const x = clamp(redondo(pt.x), MG, W - MG - 400), y = clamp(redondo(pt.y), MG, D.h - MG - 120), size = 72, color = colorSobre(lam);
      editorEnLugar({ x, y, w: Math.min(W - MG - x, 720), size, peso: 500, texto: '', alCerrar: (t) => { if (t && t.trim()) agregar('Agregar texto', M.nuevoTexto({ texto: t, x, y, w: Math.min(W - MG - x, 720), size, peso: 500, color })); else E().r.lienzo && api().ponerHerr('sel'); } });
      return;
    }
    const p0 = pt; S.inter.setPointerCapture(ev.pointerId);
    const prev = el('div', { class: 'previa' }); S.inter.append(prev); let p1 = p0;
    const rect = () => { const x = Math.min(p0.x, p1.x), y = Math.min(p0.y, p1.y), w = Math.abs(p1.x - p0.x), hh = Math.abs(p1.y - p0.y); return { x, y, w, h: hh }; };
    const mv = (m) => { p1 = pto(m); const r = rect(); if (h === 'linea') { const hor = r.w >= r.h; Object.assign(prev.style, { left: r.x + 'px', top: r.y + 'px', width: (hor ? r.w : 5) + 'px', height: (hor ? 5 : r.h) + 'px', background: M.COL.coral }); } else Object.assign(prev.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); };
    const up = () => {
      S.inter.removeEventListener('pointermove', mv); S.inter.removeEventListener('pointerup', up); prev.remove(); const r = rect(), chico = r.w < 8 && r.h < 8;
      const hayCoral = lam.layers.some((l) => !l.oculta && ((l.tipo === 'rect' && l.fill === M.COL.coral) || (l.tipo === 'punto' && l.color === M.COL.coral) || (l.tipo === 'linea' && l.color === M.COL.coral) || (l.tipo === 'texto' && l.color === M.COL.coral)));
      if (h === 'linea') {
        const hor = chico ? true : r.w >= r.h, base = { tipo: 'linea', id: 'libre-' + C.uid(), rol: 'libre', libre: true, op: 1, color: hayCoral ? colorSobre(lam) : M.COL.coral };
        const c = chico ? { ...base, x: redondo(r.x), y: redondo(r.y), w: 110, h: 5 } : hor ? { ...base, x: redondo(r.x), y: redondo(p0.y), w: redondo(r.w), h: 5 } : { ...base, x: redondo(p0.x), y: redondo(r.y), w: 5, h: redondo(r.h) };
        agregar('Agregar línea', c);
      } else {
        const c = chico ? { x: redondo(r.x), y: redondo(r.y), w: 300, h: 200 } : { x: redondo(r.x), y: redondo(r.y), w: redondo(r.w), h: redondo(r.h) };
        agregar('Agregar forma', { tipo: 'rect', id: 'libre-' + C.uid(), rol: 'libre', libre: true, ...c, fill: lam.fondo === M.COL.miel ? M.COL.tinta : M.COL.miel });
      }
    };
    S.inter.addEventListener('pointermove', mv); S.inter.addEventListener('pointerup', up);
  }
  async function crearImagen(pt) {
    const ap = api(), e = E(); const ids = await ap.elegirMaterial({ titulo: 'Elegir la imagen', filtro: 'foto' }); if (!ids) { e.herr = 'sel'; ap.ponerHerr('sel'); return; }
    const m = C.medio(ids[0]); if (!m) return; const w = 460, h = Math.round(w * (m.alto / m.ancho)); C.vincularMaterial(e.p, [m.id]);
    agregar('Agregar imagen', { tipo: 'foto', id: 'libre-' + C.uid(), rol: 'libre', libre: true, x: clamp(redondo(pt.x), 0, W - w), y: clamp(redondo(pt.y), 0, S.D.h - h), w, h, foto: { mediaId: m.id, foco: { x: 0.5, y: 0.5 }, tratamiento: 'bn', ancho: m.ancho } });
  }
  function doble(ev) {
    const id = ev.target.dataset && ev.target.dataset.hit; if (!id) return; const e = E(), ap = api(), l = S.lam.layers.find((x) => x.id === id); if (!l) return;
    e.sel = id;
    if (l.tipo === 'texto' && l.libre) {
      // texto libre: se edita sobre la pieza
      const i = e.i; ap.pTabs(); ap.pPanel(); dibujarInter();
      editorEnLugar({ x: l.x, y: l.y, w: Math.max(l.w, 360), size: l.size, peso: l.peso || 500, texto: M.textoDe(l).plano, alCerrar: (t) => { if (t != null && t !== M.textoDe(l).plano) ap.cambiar('Texto libre', (p) => P.ajustarCapa(p.pieza.laminas[i], l.id, { plano: t.trim() || ' ' }), { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] }); } });
      return;
    }
    if (l.tipo === 'texto') {
      e.tab = 'contenido'; ap.pTabs(); ap.pPanel(); dibujarInter();
      const campo = l.libre ? 'texto-libre' : /^item/.test(l.id) ? 'items' : l.rol; const t = e.r.panel.querySelector(`[data-campo="${campo}"]`); if (t) { t.focus(); if (t.select) t.select(); }
    } else if (l.tipo === 'foto' && !l.libre) { e.tab = 'foto'; ap.pTabs(); ap.pPanel(); dibujarInter(); } else { e.tab = 'capas'; ap.pTabs(); ap.pPanel(); dibujarInter(); }
  }

  // ---------------------------------------------------------------- teclado
  function tecla(ev) {
    const e = E(), ap = api(), l = S && capaSel();
    if (ev.key === 'Escape') { if (e.herr !== 'sel') { ap.ponerHerr('sel'); return; } if (e.sel) { e.sel = null; dibujarInter(); if (e.tab === 'capas') ap.pPanel(); } return; }
    if (!l) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (dir) { ev.preventDefault(); if (l.bloq || esFotoReceta(l)) return; const s = ev.shiftKey ? 10 : 1; confirmar(l.id, { x: l.x + dir[0] * s, y: l.y + dir[1] * s }, 'Mover ' + P.nombreCapa(l) + ' con el teclado', 'flecha:' + l.id); return; }
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault(); const i = e.i;
      if (l.libre) ap.cambiar('Borrar ' + P.nombreCapa(l), (p) => P.quitarExtra(p.pieza.laminas[i], l.id), { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] });
      else ap.cambiar('Ocultar ' + P.nombreCapa(l), (p) => { const x = p.pieza.laminas[i]; if (!x.ocultas.includes(l.id)) x.ocultas.push(l.id); }, { solo: i, parts: ['lienzo', 'tira', 'chq', 'panel'] });
    }
  }
  C.Lienzo = { pintar, cursor, tecla, dibujarInter, seleccionar };
})(window.CCG);
