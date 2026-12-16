/* pieza.js: modelo de la pieza editable.
   Una lámina guarda: receta + datos (lo que el usuario escribe y elige) + manual (capas de la receta tocadas a mano, por id)
   + extras (capas libres) + ocultas / bloq / orden. Las capas (layers) se recalculan siempre desde eso con resolver(),
   así la receta no pisa lo editado a mano y "Restablecer" es borrar el override. */
'use strict';
(function (C) {
  const M = C.Motor, { copia, uid } = C;
  const ROLES = [['gancho', 'Gancho'], ['desarrollo', 'Desarrollo'], ['prueba', 'Prueba'], ['cierre', 'Cierre']];
  const nombreRol = (r) => (ROLES.find((x) => x[0] === r) || ['', ''])[1];
  const PALETA = [['tinta', 'Tinta'], ['crema', 'Crema'], ['miel', 'Miel'], ['carbon', 'Carbón'], ['arena', 'Arena'], ['gris', 'Gris'], ['coral', 'Coral']];
  const NOMBRES_CAPA = { foto: 'Foto', degrade: 'Degradé', 'degrade-pie': 'Degradé de abajo', scrim: 'Degradé del logo', 'scrim-logo': 'Degradé del logo', barra: 'Barra coral', serif: 'Línea serif', titular: 'Titular', apoyo: 'Apoyo', etiqueta: 'Etiqueta', logo: 'Logo', progreso: 'Avance del carrusel', deslizar: 'DESLIZÁ', tira: 'Tira miel', caja: 'Caja crema', l0: 'Línea fina', punto0: 'Punto coral' };
  function nombreCapa(l) {
    if (l.libre) return l.tipo === 'texto' ? ((t) => (!t || t === 'Texto' ? 'Texto libre' : 'Texto: ' + t.slice(0, 22)))(M.textoDe(l).plano.trim()) : l.tipo === 'foto' ? 'Imagen' : l.tipo === 'linea' ? 'Línea' : 'Forma';
    if (NOMBRES_CAPA[l.id]) return NOMBRES_CAPA[l.id];
    if (/^item\d/.test(l.id)) return 'Ítem ' + (+l.id.slice(4) + 1);
    if (/^punto\d/.test(l.id)) return 'Punto ' + (+l.id.slice(5) + 1);
    if (/^l\d/.test(l.id)) return 'Línea fina ' + (+l.id.slice(1) + 1);
    return l.rol || l.id;
  }

  const ctxDe = (i, n, rol, l) => ({ indice: i, total: n, deslizar: n > 1 && i === 0, rol: rol || '', scrimLogo: !!(l && l.scrimLogo) });
  const CLAVES_MANUAL = ['x', 'y', 'w', 'h'];

  function aplicarManual(c, m) {
    if (!m || !Object.keys(m).length) return c;
    let r;
    if (c.tipo === 'texto') {
      const base = { ...c, x: m.x ?? c.x, y: m.y ?? c.y };
      r = (m.w != null || m.size != null || m.color != null) ? M.reflow(base, { w: m.w, size: m.size, color: m.color }) : base;
      r.x = m.x ?? c.x; r.y = m.y ?? c.y;
    } else {
      r = { ...c }; CLAVES_MANUAL.forEach((k) => { if (m[k] != null) r[k] = m[k]; });
      if (m.color) { if (c.tipo === 'rect') r.fill = m.color; else r.color = m.color; }
    }
    r.manual = true; return r;
  }

  // Recalcula las capas de una lámina. i/n: posición en el carrusel (para avance y DESLIZÁ).
  function resolver(l, formato, i = 0, n = 1) {
    const base = M.armar(l.receta, l.datos, formato, ctxDe(i, n, l.rol, l));
    const man = l.manual || {}, ocultas = new Set(l.ocultas || []), bloq = new Set(l.bloq || []);
    let layers = base.layers.map((c) => aplicarManual(c.tipo === 'logo' && l.logoColor ? { ...c, color: l.logoColor } : c, man[c.id]));
    layers = layers.concat((l.extras || []).map((e) => ({ ...e })));
    if (l.orden && l.orden.length) {
      const pos = new Map(l.orden.map((id, k) => [id, k]));
      const conocidas = layers.filter((c) => pos.has(c.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id)), nuevas = layers.filter((c) => !pos.has(c.id));
      layers = [...conocidas, ...nuevas];
    }
    layers.forEach((c) => { if (ocultas.has(c.id)) c.oculta = true; else delete c.oculta; if (bloq.has(c.id)) c.bloq = true; else delete c.bloq; });
    return { ...l, fmt: formato, fondo: l.fondoColor || base.fondo, datos: copia(l.datos), layers, rol: l.rol || '', manual: man, extras: l.extras || [], ocultas: [...ocultas], bloq: [...bloq], orden: l.orden || null, logoColor: l.logoColor || null, scrimLogo: !!l.scrimLogo };
  }
  function reconstruir(pieza) {
    const n = pieza.laminas.length;
    pieza.laminas = pieza.laminas.map((l, i) => resolver(l, pieza.formato || '4:5', i, n));
    return pieza;
  }
  // textos de arranque para una lámina nueva: nunca sale vacía ni en rojo; se reemplazan en Contenido
  const GUIA = {
    gancho: { serif: 'una promesa corta', titular: 'Escribí tu promesa' },
    desarrollo: { serif: 'paso a paso', titular: 'Contá una sola idea', apoyo: 'Una frase corta que la explique.' },
    prueba: { serif: 'se ve en obra', titular: 'Un dato que se vea', apoyo: 'Lo que muestra la foto, en una frase.' },
    cierre: { serif: 'mandanos una foto de tu casa y la miramos juntos', titular: 'Escribinos', etiqueta: '@ccgconstruccionessas' },
  };
  function textosGuia(receta, rol, datos = {}) {
    const g = GUIA[rol] || GUIA.desarrollo, r = M.receta(receta), out = { ...datos };
    const poner = (k, v) => { if (r && r.campos.includes(k) && !String(out[k] || '').trim()) out[k] = v; };
    poner('serif', g.serif); poner('titular', g.titular); poner('apoyo', g.apoyo); poner('etiqueta', g.etiqueta);
    if (receta === 'lista') { out.titular = out.titular && out.titular !== g.titular ? out.titular : 'Tres cosas'; if (!(out.items || []).filter((x) => String(x).trim()).length) out.items = ['Primer punto', 'Segundo punto', 'Tercer punto']; }
    if (receta === 'cita-miel' && !String(out.serif || '').trim()) out.serif = g.serif;
    if (receta === 'cita-miel') { out.titular = ''; }
    return out;
  }
  function nuevaLamina(receta, datos, rol = '', conGuia = false) {
    if (conGuia) datos = textosGuia(receta, rol, datos || {});
    return { receta, datos: { foto: null, serif: '', titular: '', apoyo: '', etiqueta: '', items: [], ...copia(datos || {}) }, rol, manual: {}, extras: [], ocultas: [], bloq: [], orden: null };
  }
  // piezas guardadas por la fase 1 (sin manual/extras): se completan
  function normalizar(pieza) {
    if (!pieza) return pieza;
    pieza.formato = pieza.formato || '4:5';
    pieza.laminas = (pieza.laminas || []).map((l) => ({ manual: {}, extras: [], ocultas: [], bloq: [], orden: null, ...l, datos: { foto: null, serif: '', titular: '', apoyo: '', etiqueta: '', items: [], ...(l.datos || {}) } }));
    return pieza;
  }
  const sinCapas = (pieza) => ({ formato: pieza.formato, laminas: pieza.laminas.map(({ layers, fondo, fmt, ...r }) => copia(r)) });
  const conCapas = (p) => reconstruir(normalizar(copia(p)));

  // ---------------------------------------------------------------- operaciones sobre una lámina (usan los datos persistentes)
  const esLibre = (id) => /^libre-/.test(id);
  function ajustarCapa(l, id, props) {
    if (esLibre(id)) {
      const k = l.extras.findIndex((e) => e.id === id); if (k < 0) return;
      let e = { ...l.extras[k] };
      if (e.tipo === 'texto') { if (props.w != null || props.size != null || props.color != null || props.plano != null) e = M.reflow(e, props); if (props.x != null) e.x = props.x; if (props.y != null) e.y = props.y; }
      else { CLAVES_MANUAL.forEach((q) => { if (props[q] != null) e[q] = props[q]; }); if (props.color) { if (e.tipo === 'rect') e.fill = props.color; else e.color = props.color; } if (props.foto) e.foto = { ...e.foto, ...props.foto }; }
      l.extras[k] = e;
    } else l.manual[id] = { ...(l.manual[id] || {}), ...props };
  }
  const restablecerCapa = (l, id) => { delete l.manual[id]; l.ocultas = l.ocultas.filter((x) => x !== id); };
  const restablecerLamina = (l) => { l.manual = {}; l.ocultas = []; l.orden = null; l.fondoColor = null; };
  const hayManual = (l) => Object.keys(l.manual || {}).length > 0;
  function agregarExtra(l, capa) { l.extras.push(capa); }
  function quitarExtra(l, id) { l.extras = l.extras.filter((e) => e.id !== id); l.ocultas = l.ocultas.filter((x) => x !== id); l.bloq = l.bloq.filter((x) => x !== id); if (l.orden) l.orden = l.orden.filter((x) => x !== id); }
  function alternar(l, lista, id) { l[lista] = l[lista].includes(id) ? l[lista].filter((x) => x !== id) : [...l[lista], id]; }
  function mover(l, id, dir) { // dir +1 sube (hacia el frente), -1 baja
    const ids = (l.orden && l.orden.length ? l.orden : l.layers.map((c) => c.id)).filter((x) => l.layers.some((c) => c.id === x));
    l.layers.forEach((c) => { if (!ids.includes(c.id)) ids.push(c.id); });
    const k = ids.indexOf(id), j = k + dir; if (k < 0 || j < 0 || j >= ids.length) return false;
    [ids[k], ids[j]] = [ids[j], ids[k]]; l.orden = ids; return true;
  }

  // ---------------------------------------------------------------- compatibilidad de una composición con el contenido actual
  // Devuelve {ok, motivo, lam}. lam sirve para la miniatura.
  function encaja(l, recetaId, formato, cfg, i = 0, n = 1) {
    const r = M.receta(recetaId); if (!r) return { ok: false, motivo: 'No existe.' };
    const d = l.datos, esVideo = M.esVideo(d.foto);
    if ((cfg.recetasOff || []).includes(recetaId)) return { ok: false, motivo: 'Está apagada en Ajustes.' };
    if (r.foto && !(d.foto && (d.foto.mediaId || d.foto.src))) return { ok: false, motivo: 'Necesita una foto. Elegila en la pestaña Foto.' };
    if (!r.foto && esVideo) return { ok: false, motivo: 'La lámina es un video y esta composición no lleva foto.' };
    const vacio = (k) => !String(d[k] || '').trim();
    if (['foto-degrade', 'foto-bloque', 'tira-miel', 'caja-crema', 'lista', 'agregado-a'].includes(recetaId) && vacio('titular')) return { ok: false, motivo: 'Necesita un titular.' };
    if (recetaId === 'agregado-b' && vacio('titular') && vacio('serif')) return { ok: false, motivo: 'Necesita una frase en el titular.' };
    if (recetaId === 'cita-miel' && vacio('serif') && vacio('titular')) return { ok: false, motivo: 'Necesita una frase en la línea serif.' };
    if (recetaId === 'lista' && (d.items || []).filter((x) => String(x).trim()).length < 3) return { ok: false, motivo: 'Necesita al menos 3 ítems en Contenido.' };
    let lam; try { lam = resolver({ ...l, receta: recetaId, manual: {}, extras: [], ocultas: [], bloq: [], orden: null }, formato, i, n); } catch (e) { return { ok: false, motivo: 'No se pudo armar.' }; }
    const mal = M.largos(lam).find((x) => !x.ok);
    if (mal) return { ok: false, motivo: mal.motivo, lam };
    return { ok: true, lam };
  }

  C.Pieza = { textosGuia, ROLES, nombreRol, PALETA, nombreCapa, ctxDe, resolver, reconstruir, nuevaLamina, normalizar, sinCapas, conCapas, ajustarCapa, restablecerCapa, restablecerLamina, hayManual, agregarExtra, quitarExtra, alternar, mover, encaja, esLibre };
})(window.CCG);
