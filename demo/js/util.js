/* util.js: atajos de HTML, fechas, avisos y diálogos propios (nada de alert/confirm/prompt). */
'use strict';
window.CCG = window.CCG || {};
window.CCG.Secciones = {};
window.CCG.registrar = (nombre, sec) => { window.CCG.Secciones[nombre] = sec; };
(function (C) {
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  // Todo texto entra con nodos de texto: nunca innerHTML con datos.
  function el(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const h of hijos.flat()) if (h != null && h !== false) e.append(h.nodeType ? h : document.createTextNode(h));
    return e;
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ---- fechas (siempre texto AAAA-MM-DD, hora local)
  const pad = (n) => String(n).padStart(2, '0');
  const aISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deISO = (s) => new Date(s + 'T12:00:00');
  const hoyISO = () => aISO(new Date());
  const sumarDias = (iso, n) => { const d = deISO(iso); d.setDate(d.getDate() + n); return aISO(d); };
  const lunesDe = (iso) => { const d = deISO(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return aISO(d); };
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const DIAS3 = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const may = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fmtCorta = (iso) => { if (!iso) return 'Sin fecha'; const d = deISO(iso); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
  const fmtLarga = (iso) => { if (!iso) return 'Sin fecha'; const d = deISO(iso); return `${may(DIAS[d.getDay()])} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
  const fmtMB = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const fmtDur = (s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;

  // ---- íconos propios: trazo 1.5, sin librerías
  const ICONOS = {
    cerrar: 'M5 5l14 14M19 5L5 19', mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7',
    check: 'M5 12.5l4.5 4.5L19 7.5', play: 'M8 5.5v13l11-6.5z', subir: 'M12 16V5M7 10l5-5 5 5M5 19h14', nube: 'M7 18a4 4 0 010-8 5.5 5.5 0 0110.5 1.2A3.4 3.4 0 0117 18z',
    tacho: 'M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6',
    foto: 'M4 6h16v12H4zM4 15l5-5 4 4 2-2 5 5', video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3',
  };
  function icono(nombre, tam = 16) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', tam); s.setAttribute('height', tam);
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.5'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONOS[nombre]); s.append(p); return s;
  }

  // ---- avisos
  // clave: los avisos de una misma acción repetida (deshacer varias veces) se reemplazan en vez de apilarse
  function aviso(texto, tipo = 'ok', clave = '') {
    const t = el('div', { class: 'toast' + (tipo === 'error' ? ' error' : ''), role: tipo === 'error' ? 'alert' : 'status', 'data-clave': clave || texto }, texto);
    $$('#avisos .toast').filter((x) => x.dataset.clave === t.dataset.clave).forEach((x) => x.remove());
    $$('#avisos .toast').slice(0, -2).forEach((x) => x.remove());
    $('#avisos').append(t); setTimeout(() => t.remove(), tipo === 'error' ? 6500 : 3200);
  }

  // ---- diálogos propios. Esc cierra, el foco queda adentro y vuelve al botón que lo abrió.
  const pila = [];
  function abrir({ titulo, cuerpo, acciones = [], ancho = 520, onCerrar, ancha = false }) {
    const previo = document.activeElement;
    const fondo = el('div', { class: 'dlg-fondo' });
    const caja = el('div', { class: 'dlg' + (ancha ? ' ancha' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo || 'Diálogo', style: `max-width:${ancho}px` });
    const cerrar = (valor) => { const i = pila.indexOf(api); if (i >= 0) pila.splice(i, 1); fondo.remove(); if (previo && previo.focus && document.contains(previo)) previo.focus(); if (onCerrar) onCerrar(valor); };
    const api = { cerrar, caja, fondo };
    if (titulo) caja.append(el('div', { class: 'dlg-cab' }, el('h2', {}, titulo), el('button', { class: 'dlg-x', 'aria-label': 'Cerrar', onclick: () => cerrar(null) }, icono('cerrar'))));
    caja.append(el('div', { class: 'dlg-cuerpo' }, cuerpo));
    if (acciones.length) caja.append(el('div', { class: 'dlg-pie' }, acciones.map((a) => el('button', { class: a.clase || 'u', type: 'button', onclick: async (e) => { const r = a.onclick ? await a.onclick(e, api) : undefined; if (r !== false) cerrar(a.valor); } }, a.texto))));
    // clic afuera: no cierra si es el segundo clic de un doble clic al abrir, ni si ya hay algo escrito (se perdería)
    const abierto = performance.now(); let iniciales = null;
    const campos = () => [...caja.querySelectorAll('textarea,input[type=text]')].map((n) => n.value).join('\u0001');
    fondo.append(caja); fondo.addEventListener('mousedown', (e) => { if (e.target !== fondo || api.fijo || performance.now() - abierto < 500 || (iniciales !== null && campos() !== iniciales)) return; cerrar(null); });
    setTimeout(() => { iniciales = campos(); }, 0);
    document.body.append(fondo); pila.push(api);
    setTimeout(() => { const f = caja.querySelector('[autofocus]') || caja.querySelector('input,textarea,select') || caja.querySelector('button.primary') || caja.querySelector('button'); if (f) f.focus(); }, 0);
    return api;
  }
  document.addEventListener('keydown', (e) => {
    const top = pila[pila.length - 1]; if (!top) return;
    if (e.key === 'Escape') { e.stopPropagation(); top.cerrar(null); }
    if (e.key === 'Tab') { // el foco no se escapa del diálogo
      const f = [...top.caja.querySelectorAll('button,input,select,textarea,[tabindex="0"]')].filter((n) => !n.disabled && n.offsetParent);
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }, true);
  const hayDialogo = () => pila.length > 0;
  const cerrarDialogos = () => { pila.slice().forEach((d) => d.cerrar(null)); };

  // detalle: lista de textos (por ejemplo, cada error del Chequeo) que se muestra debajo del mensaje
  function confirmar({ titulo, texto, ok = 'Aceptar', cancelar = 'Cancelar', peligro = false, detalle = null }) {
    return new Promise((res) => {
      abrir({ titulo, cuerpo: [el('p', {}, texto), detalle && detalle.length ? el('ul', { class: 'lista-errores' }, detalle.map((t) => el('li', {}, t))) : null], acciones: [{ texto: cancelar, valor: false, clase: 'u' }, { texto: ok, valor: true, clase: peligro ? 'primary peligro' : 'primary' }], onCerrar: (v) => res(v === true) });
    });
  }
  function avisoDialogo(titulo, texto, ok = 'Entendido') {
    return new Promise((res) => abrir({ titulo, cuerpo: typeof texto === 'string' ? el('p', {}, texto) : texto, acciones: [{ texto: ok, clase: 'primary', valor: true }], onCerrar: res }));
  }

  // campo de formulario con etiqueta
  let nCampo = 0;
  function campo(etiqueta, control, ayuda) {
    const id = 'c' + (++nCampo); control.id = id;
    return el('div', { class: 'campo' }, el('label', { class: 'lab', for: id }, etiqueta), control, ayuda ? el('span', { class: 'mu' }, ayuda) : null);
  }
  const select = (opciones, valor) => { const s = el('select', {}, opciones.map(([v, t]) => el('option', { value: v }, t))); s.value = valor; return s; };

  Object.assign(C, { $, $$, el, uid, copia, norm, slug, pad, aISO, deISO, hoyISO, sumarDias, lunesDe, MESES, DIAS, DIAS3, may, fmtCorta, fmtLarga, fmtMB, fmtDur, icono, aviso, abrir, confirmar, avisoDialogo, campo, select, hayDialogo, cerrarDialogos });
})(window.CCG);
