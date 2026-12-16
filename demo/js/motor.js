/* motor.js: motor de piezas.
   1. recetas paramétricas: (datos, formato) => capas con medidas fijas
   2. render DOM a 1080 de ancho (se escala con transform para mostrar)
   3. Chequeo (función pura que devuelve la lista)
   4. export PNG exacto con fuentes cargadas */
'use strict';
(function (C) {
  const { el } = C;
  const W = 1080, M = 70, U = 940;
  const COL = { tinta: '#111111', crema: '#FFF8E8', miel: '#FFD84D', carbon: '#2B2B2A', arena: '#D9D5CA', gris: '#8C8A84', coral: '#FF5B3E' };
  const NOMBRE_COL = Object.fromEntries(Object.entries(COL).map(([k, v]) => [v, k]));
  const dim = (fmt) => (fmt === '9:16'
    ? { w: W, h: 1920, story: true, zt: 250, zb: 1920 - 340, logoY: 270 }
    : { w: W, h: 1350, story: false, zt: M, zb: 1350 - M, logoY: 60 });
  const FAMILIA = { Inter: "'Inter',Helvetica,Arial,sans-serif", Newsreader: "'Newsreader',Georgia,serif" };

  // ---------------------------------------------------------------- fuentes y medición
  let fuentesOk = false;
  async function fuentes() {
    try {
      await Promise.all(['200 80px Newsreader', '400 40px Inter', '500 24px Inter', '700 130px Inter'].map((f) => document.fonts.load(f)));
      await document.fonts.ready;
    } catch (e) { /* si falla, se usan las de reserva */ }
    fuentesOk = true; metricas = {};
  }
  let metricas = {};
  function metr(font) {
    if (metricas[font]) return metricas[font];
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.font = `400 200px ${FAMILIA[font]}`;
    const m = c.measureText('H');
    const r = { asc: m.fontBoundingBoxAscent / 200, desc: m.fontBoundingBoxDescent / 200, cap: m.actualBoundingBoxAscent / 200 };
    if (fuentesOk) metricas[font] = r; return r;
  }
  // distancia del borde superior de la caja hasta la primera línea base
  const base0 = (font, size, lh) => { const m = metr(font); return (lh * size - (m.asc + m.desc) * size) / 2 + m.asc * size; };

  let host;
  const hostMedida = () => { if (!host || !document.contains(host)) { host = el('div', { id: 'medida', 'aria-hidden': 'true', style: 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none' }); document.body.append(host); } return host; };
  const css = (e) => `font-family:${FAMILIA[e.font]};font-weight:${e.peso};font-size:${e.size}px;line-height:${e.lh};letter-spacing:${e.ls}em;${e.ws ? `word-spacing:${e.ws}em;` : ''}`;

  // Parte el texto en líneas como lo haría el navegador. Devuelve [{ini, fin}] sobre el texto plano.
  function partir(plano, e, w) {
    const d = el('div', { style: css(e) + `width:${w}px;white-space:pre-wrap;overflow-wrap:normal;word-break:normal;font-kerning:normal` }, plano);
    hostMedida().append(d);
    const nodo = d.firstChild, lineas = [], rg = document.createRange();
    let ini = null, top0 = null, ultimo = 0, anchoMax = 0;
    const cerrar = (fin) => {
      let a = ini, b = fin; while (a < b && /\s/.test(plano[a])) a++; while (b > a && /\s/.test(plano[b - 1])) b--;
      if (b > a) { rg.setStart(nodo, a); rg.setEnd(nodo, b); anchoMax = Math.max(anchoMax, rg.getBoundingClientRect().width); lineas.push({ ini: a, fin: b }); }
    };
    if (nodo) for (let i = 0; i < plano.length; i++) {
      if (/\s/.test(plano[i])) continue;
      rg.setStart(nodo, i); rg.setEnd(nodo, i + 1);
      const r = rg.getClientRects()[0]; if (!r) continue;
      const top = Math.round(r.top);
      if (top0 === null) { top0 = top; ini = i; } else if (Math.abs(top - top0) > e.size * e.lh * 0.5) { cerrar(i); ini = i; top0 = top; }
      ultimo = i + 1;
    }
    if (ini !== null) cerrar(ultimo);
    const desborda = d.scrollWidth > w + 1 || anchoMax > w + 1;
    d.remove();
    return { lineas, desborda, anchoMax };
  }

  // texto con marcas *palabra* para un segundo color
  function parsear(txt) {
    const rangos = []; let plano = '';
    String(txt || '').split(/(\*[^*]+\*)/).forEach((t) => { if (/^\*[^*]+\*$/.test(t)) { rangos.push([plano.length, plano.length + t.length - 2]); plano += t.slice(1, -1); } else plano += t; });
    return { plano, rangos };
  }
  const mayus = (s) => String(s || '').toLocaleUpperCase('es');
  const limpiar = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  // capa de texto: mide, parte en líneas y guarda las líneas ya partidas (el render no depende del ancho del navegador)
  function capaTexto(o) {
    const { plano, rangos } = o.rangos ? { plano: o.plano, rangos: o.rangos } : { plano: o.plano, rangos: [] };
    const p = partir(plano, o.e, o.w);
    const lineas = p.lineas.map(({ ini, fin }) => {
      const runs = []; let pos = ini;
      const cortes = [...new Set([ini, fin, ...rangos.flat().filter((n) => n > ini && n < fin)])].sort((a, b) => a - b);
      for (let k = 0; k < cortes.length - 1; k++) { const a = cortes[k], b = cortes[k + 1]; const marcado = rangos.some(([r0, r1]) => a >= r0 && b <= r1); runs.push({ t: plano.slice(a, b), c: marcado ? o.color2 : o.color }); pos = b; }
      return runs;
    });
    const lhPx = o.e.size * o.e.lh, mt = metr(o.e.font), b0 = base0(o.e.font, o.e.size, o.e.lh), n = Math.max(1, lineas.length);
    const vy = b0 - mt.cap * o.e.size * (o.e.font === 'Newsreader' ? 1.12 : 1), vh = (n - 1) * lhPx + (o.e.font === 'Newsreader' ? 0.22 : 0.02) * o.e.size + (b0 - vy);
    return { vy, vh, maxLineas: o.maxLineas || (o.rot ? 2 : 3), tipo: 'texto', id: o.id, rol: o.rol, x: o.x, y: o.y, w: o.w, h: Math.max(1, lineas.length) * lhPx, lineas, font: o.e.font, peso: o.e.peso, size: o.e.size, ls: o.e.ls, lh: o.e.lh, ws: o.e.ws || 0, color: o.color, align: o.align || 'left', rot: o.rot || 0, op: o.op ?? 1, desborda: p.desborda, margen: o.margen, minSize: o.minSize, ajusteOk: o.ajusteOk !== false, anchoReal: p.anchoMax };
  }
  // baja el tamaño hasta que entre en maxLineas (y en maxAlto); si no entra, queda en el mínimo con ajusteOk=false
  function ajustar(plano, base, w, { max, min, paso = 5, maxLineas = 3, maxAlto = 1e9, encoger = false }) {
    let size = max, ult = null;
    for (; size >= min; size -= paso) {
      const e = { ...base, size }; const p = partir(plano, e, w);
      ult = { size, p }; if (p.lineas.length <= maxLineas && !p.desborda && p.lineas.length * size * base.lh <= maxAlto) return { size, ok: true };
    }
    // un titular que no entra ni en el mínimo se sigue achicando para no pisar el logo; el Chequeo lo marca igual
    if (encoger) for (let chico = min - 4; chico >= 48; chico -= 4) {
      const p = partir(plano, { ...base, size: chico }, w);
      if (p.lineas.length <= maxLineas + 1 && !p.desborda && p.lineas.length * chico * base.lh <= maxAlto) return { size: chico, ok: false };
    }
    return { size: min, ok: false, lineas: ult && ult.p.lineas.length };
  }

  // ---------------------------------------------------------------- constructores de capas
  const rect = (id, x, y, w, h, fill, rol = 'fondo') => ({ tipo: 'rect', id, rol, x, y, w, h, fill });
  // degradé tinta: opaco (desde) en los primeros `solido` px del borde de origen y después se desvanece. dir 'arriba' = opaco abajo.
  const degrade = (id, x, y, w, h, o = {}) => ({ tipo: 'degrade', id, rol: 'fondo', x, y, w, h, color: COL.tinta, desde: o.desde ?? 0.88, solido: Math.max(0, Math.round(o.solido ?? 0)), dir: o.dir || 'arriba' });
  const foto = (id, x, y, w, h, f) => ({ tipo: 'foto', id, rol: 'foto', x, y, w, h, foto: f ? { ...f } : null });
  const barra = (id, x, yBase) => rect(id, x, yBase, 110, 5, COL.coral, 'barra');
  const logo = (D, color) => ({ tipo: 'logo', id: 'logo', rol: 'logo', x: M, y: D.logoY, w: 130, h: 130 * 120 / 268, color });
  // degradé suave en la esquina del logo: sólo se suma cuando la foto no deja leerlo
  const scrimLogo = (D) => degrade('scrim-logo', 0, 0, W, D.logoY + 58 + 120, { dir: 'abajo', desde: 0.62, solido: D.logoY + 40 });
  function progreso(D, i, n, base) { const w = n * 40 + (n - 1) * 8; return { tipo: 'progreso', id: 'progreso', rol: 'avance', x: W - M - w, y: D.logoY + 10, w, h: 3, n, i, base }; }

  // bloque de estilo base: barra + línea serif + titular + apoyo + etiqueta, con las separaciones de la regla
  function bloqueBase(d, D, o) {
    const x = o.x ?? M, w = o.w ?? U, tx = [];
    const titulo = mayus(limpiar(d.titular)), serifTxt = limpiar(d.serif).toLocaleLowerCase('es');
    const baseT = { font: 'Inter', peso: 700, lh: 0.9, ls: -0.04 }, baseS = { font: 'Newsreader', peso: 200, lh: 1, ls: -0.01 };
    const rT = titulo && !o.sinTitular ? ajustar(titulo, baseT, w, { max: o.maxT ?? 150, min: o.minT ?? 120, maxLineas: 3, encoger: true }) : null;
    const rS = serifTxt ? ajustar(serifTxt, baseS, w, { max: o.serifMax ?? 84, min: 67, paso: 3, maxLineas: 1 }) : null;
    const T = rT ? rT.size : 0, S = rS ? rS.size : 0;
    const mT = metr('Inter'), mS = metr('Newsreader');
    const cT = rT ? capaTexto({ id: 'titular', rol: 'titular', plano: titulo, e: { ...baseT, size: T }, x, y: 0, w, color: o.cTitular, minSize: o.minT ?? 120, ajusteOk: rT.ok }) : null;
    const cS = rS ? capaTexto({ id: 'serif', rol: 'serif', plano: serifTxt, e: { ...baseS, size: S }, x, y: 0, w, color: o.cSerif }) : null;
    // posiciones relativas con la caja del titular en y=0
    let yT = 0, ySerif = null, yBar = null;
    if (cT) {
      const capTop = base0('Inter', T, 0.9) - mT.cap * T;
      if (cS) { const acento = /[ÁÉÍÓÚÑÜ]/.test(cT.lineas[0].map((r) => r.t).join('')) ? 0.2 * T : 0; /* el acento de una mayúscula sube sobre la altura de mayúscula: se suma al aire para que no roce la serif */ const baselineS = capTop - 0.32 * T - acento; ySerif = baselineS - base0('Newsreader', S, 1) - (cS.lineas.length - 1) * S; }
    } else if (cS) ySerif = 0;
    if (cS && o.conBarra !== false) { const firstBase = ySerif + base0('Newsreader', S, 1); yBar = firstBase - 1.2 * S - 5; }
    else if (cT && o.conBarra !== false) yBar = (base0('Inter', T, 0.9) - mT.cap * T) - 56;
    const partes = [];
    if (yBar !== null) partes.push(['barra', yBar, 5]);
    if (cS) partes.push(['serif', ySerif, cS.h]);
    if (cT) partes.push(['titular', yT, cT.h]);
    let fin = cT ? cT.h : cS ? ySerif + cS.h : 0;
    let cA = null, cE = null;
    if (limpiar(d.apoyo)) {
      const baseA = { font: 'Inter', peso: 400, lh: 1.3, ls: 0 }; const tam = o.apoyoSize ?? (D.story ? 38 : 36);
      const lastBase = cT ? yT + base0('Inter', T, 0.9) + (cT.lineas.length - 1) * T * 0.9 : fin;
      const yA = (cT ? lastBase + 46 : fin + 40) - (base0('Inter', tam, 1.3) - metr('Inter').cap * tam);
      cA = capaTexto({ id: 'apoyo', rol: 'apoyo', plano: limpiar(d.apoyo), e: { ...baseA, size: tam }, x, y: yA, w: o.wApoyo ?? Math.min(w, 760), color: o.cApoyo, op: 0.9 });
      partes.push(['apoyo', yA, cA.h]); fin = yA + cA.h;
    }
    if (limpiar(d.etiqueta)) {
      const baseE = { font: 'Inter', peso: 500, lh: 1.25, ls: 0.1 };
      const yE = fin + (cA || cT ? 34 : 0);
      cE = capaTexto({ id: 'etiqueta', rol: 'etiqueta', plano: mayus(limpiar(d.etiqueta)), e: { ...baseE, size: 24 }, x, y: yE, w, color: o.cEtiqueta });
      partes.push(['etiqueta', yE, cE.h]); fin = yE + cE.h;
    }
    const top = Math.min(...partes.map((p) => p[1]), 0), bottom = Math.max(...partes.map((p) => p[1] + p[2]), 0);
    const dy = o.anclaje === 'arriba' ? o.y - top : o.y - bottom;
    if (yBar !== null) tx.push(barra('barra', x, yBar + dy));
    if (cS) cS.y = ySerif; if (cT) cT.y = yT;
    for (const c of [cS, cT, cA, cE]) if (c) { c.y += dy; tx.push(c); }
    return { capas: tx, top: top + dy, bottom: bottom + dy, ok: rT ? rT.ok : true, rT };
  }

  // ---------------------------------------------------------------- recetas
  const FOTOS_FALTA = (d) => d.foto || null;
  const R = {};
  R['foto-degrade'] = (d, D, c) => {
    const b = bloqueBase(d, D, { anclaje: 'abajo', y: D.zb - c.reserva, cTitular: COL.crema, cSerif: COL.crema, cApoyo: COL.crema, cEtiqueta: COL.crema });
    // el degradé arranca arriba de todo el bloque de texto: opaco detrás del texto y se desvanece por encima
    const tope = Math.max(0, Math.floor(b.top - 40)), y0 = Math.max(0, tope - 360);
    const scrim = degrade('scrim', 0, 0, W, D.logoY + 58 + 150, { dir: 'abajo', desde: 0.5, solido: D.logoY + 58 + 20 });
    return { fondo: COL.tinta, layers: [foto('foto', 0, 0, W, D.h, FOTOS_FALTA(d)), scrim, degrade('degrade', 0, y0, W, D.h - y0, { solido: D.h - tope }), ...b.capas, logo(D, COL.crema)] };
  };
  R['foto-bloque'] = (d, D, c) => {
    const b = bloqueBase(d, D, { anclaje: 'abajo', y: D.zb - c.reserva, cTitular: COL.crema, cSerif: COL.crema, cApoyo: COL.crema, cEtiqueta: COL.crema });
    const fh = Math.round(Math.min(D.h * 0.6, b.top - 60));
    return { fondo: COL.tinta, layers: [foto('foto', 0, 0, W, fh, FOTOS_FALTA(d)), ...b.capas, logo(D, COL.crema)] };
  };
  R['tira-miel'] = (d, D, c) => {
    const x0 = 300 + M, w2 = W - M - x0;
    const b = bloqueBase({ ...d, titular: '' }, D, { x: x0, w: w2, anclaje: 'abajo', y: D.zb - c.reserva, sinTitular: true, cTitular: COL.crema, cSerif: COL.crema, cApoyo: COL.crema, cEtiqueta: COL.crema, wApoyo: w2 });
    const largo = D.zb - (D.logoY + 58 + 60);
    const titulo = mayus(limpiar(d.titular)); const base = { font: 'Inter', peso: 700, lh: 0.9, ls: -0.04 };
    const r = titulo ? ajustar(titulo, base, largo, { max: 150, min: 120, maxLineas: 2, encoger: true }) : null;
    const t = r ? capaTexto({ id: 'titular', rol: 'titular', plano: titulo, e: { ...base, size: r.size }, x: 0, y: D.zb - largo, w: largo, color: COL.tinta, rot: -90, margen: 20, minSize: 120, ajusteOk: r.ok }) : null;
    if (t) t.x = Math.round((300 - t.vh) / 2 - t.vy);
    const tope = Math.max(0, Math.floor(b.top - 40)), y0 = Math.max(0, tope - 360);
    return { fondo: COL.miel, colorExtras: COL.crema, layers: [foto('foto', 300, 0, W - 300, D.h, FOTOS_FALTA(d)), degrade('degrade', 300, y0, W - 300, D.h - y0, { solido: D.h - tope }), rect('tira', 0, 0, 300, D.h, COL.miel), ...(t ? [t] : []), ...b.capas, logo(D, COL.tinta)] };
  };
  R['caja-crema'] = (d, D, c) => {
    const x = M + 44, w = U - 88, baseE = { font: 'Inter', peso: 500, lh: 1.25, ls: 0.1 };
    const bottomCaja = D.zb - c.reserva - 20, pad = 44;
    // se arma de abajo hacia arriba: titular, serif, etiqueta; la caja crece hacia arriba si hace falta
    const b = bloqueBase({ ...d, etiqueta: '' }, D, { x, w, anclaje: 'abajo', y: bottomCaja - pad, conBarra: true, maxT: 96, minT: 80, serifMax: 72, cTitular: COL.tinta, cSerif: COL.tinta, cApoyo: COL.tinta, cEtiqueta: COL.tinta, apoyoSize: 32 });
    // la etiqueta va arriba de la serif en esta receta
    const caps = b.capas; let top = b.top;
    const etiqueta = limpiar(d.etiqueta) ? capaTexto({ id: 'etiqueta', rol: 'etiqueta', plano: mayus(limpiar(d.etiqueta)), e: { ...baseE, size: 24 }, x, y: top - 24 - 30, w, color: COL.tinta }) : null;
    if (etiqueta) { top = etiqueta.y; caps.unshift(etiqueta); }
    const hCaja = Math.max(380, bottomCaja - (top - pad)), sobra = hCaja - (bottomCaja - (top - pad));
    caps.forEach((k) => { k.y -= sobra / 2; }); // el contenido queda centrado en la caja
    // lámina 1 de carrusel: DESLIZÁ queda sobre la foto, debajo de la caja; necesita un degradé para leerse
    const pie = c.reserva ? [degrade('degrade-pie', 0, D.h - 260, W, 260, { desde: 0.8, solido: D.h - D.zb + 40 })] : [];
    return { fondo: COL.tinta, layers: [foto('foto', 0, 0, W, D.h, FOTOS_FALTA(d)), ...pie, rect('caja', M, bottomCaja - hCaja, U, hCaja, COL.crema, 'caja'), ...caps, logo(D, COL.crema)] };
  };
  R['lista'] = (d, D, c) => {
    const fondo = d.fondo === 'tinta' ? COL.tinta : COL.crema; const txt = fondo === COL.tinta ? COL.crema : COL.tinta;
    const b = bloqueBase({ ...d, apoyo: '', etiqueta: '' }, D, { anclaje: 'arriba', y: D.logoY + 58 + 90, conBarra: false, maxT: 130, minT: 120, cTitular: txt, cSerif: txt });
    const items = (d.items || []).map(limpiar).filter(Boolean).slice(0, 5);
    let y0 = b.bottom + 64; const filas = Math.max(items.length, 1), rowH = Math.min(168, Math.floor((D.zb - c.reserva - y0) / filas));
    // con pocos ítems quedaba media pieza vacía: se separan más y todo el bloque se centra en el espacio libre
    const dy = Math.floor(Math.max(0, D.zb - c.reserva - (y0 + filas * rowH)) / 2); y0 += dy; b.capas.forEach((k) => { k.y += dy; });
    const ls = [];
    const linea = (id, y) => ({ tipo: 'linea', id, rol: 'linea', x: M, y, w: U, h: 2, color: txt, op: 0.3 });
    ls.push(linea('l0', y0));
    items.forEach((t, i) => {
      const base = { font: 'Inter', peso: 500, lh: 1.2, ls: -0.01 };
      const r = ajustar(t, base, U - 46, { max: rowH > 130 ? 48 : 44, min: 34, paso: 2, maxLineas: 1 });
      const ct = capaTexto({ id: 'item' + i, rol: 'item', plano: t, e: { ...base, size: r.size }, x: M + 46, y: 0, w: U - 46, color: txt, ajusteOk: r.ok });
      ct.y = Math.round(y0 + i * rowH + (rowH - ct.h) / 2);
      ls.push(ct, { tipo: 'punto', id: 'punto' + i, rol: i === 0 ? 'acento' : 'punto', x: M, y: Math.round(y0 + i * rowH + rowH / 2 - 9), w: 18, h: 18, color: i === 0 ? COL.coral : COL.gris }, linea('l' + (i + 1), y0 + (i + 1) * rowH));
    });
    return { fondo, layers: [...b.capas, ...ls, logo(D, txt)] };
  };
  R['cita-miel'] = (d, D, c) => {
    const base = { font: 'Newsreader', peso: 200, lh: 1, ls: -0.01 };
    let q = limpiar(d.serif || d.titular).toLocaleLowerCase('es'); if (q && !/^[“"«]/.test(q)) q = '“' + q + '”';
    const top0 = D.logoY + 58 + 150, bot = D.zb - c.reserva - 110;
    const r = q ? ajustar(q, base, U, { max: 112, min: 72, paso: 4, maxLineas: 7, maxAlto: bot - top0 }) : null;
    const t = r ? capaTexto({ id: 'serif', rol: 'serif', plano: q, e: { ...base, size: r.size }, x: M, y: 0, w: U, color: COL.tinta, ajusteOk: r.ok, minSize: 72 }) : null;
    const ls = [];
    if (t) {
      t.y = Math.round(top0 + Math.max(0, (bot - top0 - t.h) / 2)); ls.push(barra('barra', M, t.y + base0('Newsreader', r.size, 1) - 1.2 * r.size - 5), t);
    }
    const firma = limpiar(d.etiqueta);
    if (firma) ls.push(capaTexto({ id: 'etiqueta', rol: 'etiqueta', plano: mayus(firma), e: { font: 'Inter', peso: 500, lh: 1.25, ls: 0.1, size: 24 }, x: M, y: D.zb - c.reserva - 30, w: U, color: COL.tinta }));
    return { fondo: COL.miel, layers: [...ls, logo(D, COL.tinta)] };
  };
  function agregado(d, D, c, { font, peso, ls, lh, max, min, fondo, c1, c2, ws }) {
    const { plano, rangos } = parsear(limpiar(d.titular || d.serif));
    const base = { font, peso, lh, ls, ws }; const top0 = D.logoY + 58 + 80, bot = D.zb - c.reserva;
    const r = plano ? ajustar(plano, base, U, { max, min, paso: 10, maxLineas: 12, maxAlto: bot - top0, encoger: true }) : null;
    const t = r ? capaTexto({ id: 'titular', rol: 'titular', plano, rangos, e: { ...base, size: r.size }, x: M, y: 0, w: U, color: c1, color2: c2, ajusteOk: r.ok, minSize: min, maxLineas: 6 }) : null;
    if (t) t.y = Math.round(bot - t.h);
    return { fondo, layers: [...(t ? [t] : []), logo(D, fondo === COL.tinta ? COL.crema : COL.tinta)] };
  }
  R['agregado-a'] = (d, D, c) => agregado(d, D, c, { font: 'Inter', peso: 400, ls: -0.08, lh: 0.88, max: 200, min: 90, fondo: COL.tinta, c1: COL.crema, c2: COL.miel });
  R['agregado-b'] = (d, D, c) => agregado(d, D, c, { font: 'Newsreader', peso: 200, ls: -0.08, lh: 0.94, ws: 0.06, max: 190, min: 120, fondo: d.fondo === 'crema' ? COL.crema : COL.miel, c1: COL.tinta, c2: COL.tinta });

  const RECETAS = [
    { id: 'foto-degrade', nombre: 'Foto completa', foto: true, campos: ['serif', 'titular', 'apoyo', 'etiqueta'], cap: { serif: 40, titular: 36, apoyo: 110, etiqueta: 30 } },
    { id: 'foto-bloque', nombre: 'Foto arriba, bloque tinta', foto: true, campos: ['serif', 'titular', 'apoyo', 'etiqueta'], cap: { serif: 40, titular: 36, apoyo: 110, etiqueta: 30 } },
    { id: 'tira-miel', nombre: 'Tira miel con título vertical', foto: true, campos: ['serif', 'titular', 'apoyo', 'etiqueta'], cap: { serif: 30, titular: 26, apoyo: 90, etiqueta: 26 } },
    { id: 'caja-crema', nombre: 'Caja crema sobre foto', foto: true, campos: ['serif', 'titular', 'etiqueta'], cap: { serif: 32, titular: 26, etiqueta: 26 } },
    { id: 'lista', nombre: 'Sólo tipografía con lista', foto: false, campos: ['serif', 'titular', 'items'], cap: { serif: 40, titular: 30, items: [3, 5], item: 44 } },
    { id: 'cita-miel', nombre: 'Cita sobre miel', foto: false, campos: ['serif', 'etiqueta'], cap: { serif: 150, etiqueta: 30 } },
    { id: 'agregado-a', nombre: 'Frase grande, sans', foto: false, campos: ['titular'], cap: { titular: 70 } },
    { id: 'agregado-b', nombre: 'Frase grande, serif', foto: false, campos: ['titular'], cap: { titular: 60 } },
  ];
  const receta = (id) => RECETAS.find((r) => r.id === id);

  // lámina = receta + datos + formato, ya resuelta en capas
  function armar(recetaId, datos, fmt, ctx = {}) {
    if (!R[recetaId]) throw new Error('Receta desconocida: ' + recetaId);
    const D = dim(fmt), deslizar = !!ctx.deslizar, reserva = deslizar ? 56 : 0;
    const d = { ...datos, foto: datos.foto ? { tratamiento: 'bn', foco: { x: 0.5, y: 0.5 }, ...datos.foto } : null };
    const res = R[recetaId](d, D, { reserva });
    const layers = res.layers;
    if (ctx.scrimLogo && layers.some((l) => l.tipo === 'foto') && !layers.some((l) => l.id === 'scrim')) { const k = layers.findIndex((l) => l.tipo === 'logo'); if (k >= 0) layers.splice(k, 0, scrimLogo(D)); }
    const capaLogo = layers.find((l) => l.tipo === 'logo'); const colorBase = res.colorExtras || (capaLogo ? capaLogo.color : COL.crema);
    if (ctx.total > 1) layers.push(progreso(D, ctx.indice || 0, ctx.total, colorBase));
    if (deslizar) layers.push(capaTexto({ id: 'deslizar', rol: 'deslizar', plano: 'DESLIZÁ', e: { font: 'Inter', peso: 500, lh: 1.25, ls: 0.1, size: 24 }, x: W - M - 200, y: D.zb - 30, w: 200, align: 'right', color: colorBase }));
    return { receta: recetaId, datos: C.copia({ ...datos, foto: datos.foto || null }), fmt, fondo: res.fondo, layers, rol: ctx.rol || '' };
  }

  // ---------------------------------------------------------------- render DOM
  let logoSVG = null;
  async function cargarLogo() {
    try { const t = await (await fetch('assets/logo-ccg.svg')).text(); logoSVG = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement; } catch (e) { logoSVG = null; }
  }
  function nodoLogo(l) {
    const w = el('div', { class: 'p-logo', style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;color:${l.color}` });
    if (logoSVG) { const s = document.importNode(logoSVG, true); s.setAttribute('width', l.w); s.setAttribute('height', l.h); s.setAttribute('preserveAspectRatio', 'xMidYMid meet'); s.style.cssText = 'display:block'; w.append(s); }
    return w;
  }
  const FILTROS = { bn: 'grayscale(1) contrast(1.25) brightness(1.06)', duotono: 'grayscale(1) contrast(1.5) brightness(1.14)', color: 'none' };
  const medioDe = (f) => (f && f.mediaId ? C.medio(f.mediaId) : null);
  const esVideo = (f) => { const m = medioDe(f); return !!m && m.tipo === 'video'; };
  // para imagen fija: foto, o el póster si es un video
  const srcDe = (f) => { const m = medioDe(f); if (m) return m.tipo === 'video' ? C.urlDe(m.thumbId) : C.urlDe(m.assetId); return (f && f.src) || ''; };
  const srcVideo = (f) => { const m = medioDe(f); return m && m.tipo === 'video' ? C.urlDe(m.assetId) : ''; };
  function nodoFoto(l, opts = {}) {
    const f = l.foto, src = srcDe(f);
    const w = el('div', { class: 'p-foto', style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;overflow:hidden;background:${f && f.tratamiento === 'duotono' ? COL.tinta : COL.carbon};isolation:isolate` });
    const t = (f && f.tratamiento) || 'bn', fo = (f && f.foco) || { x: 0.5, y: 0.5 };
    const estilo = `position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:${(fo.x * 100).toFixed(1)}% ${(fo.y * 100).toFixed(1)}%;filter:${FILTROS[t] || 'none'}`;
    if (opts.video && esVideo(f)) {
      const v = el('video', { src: srcVideo(f), muted: true, loop: true, playsinline: true, autoplay: true, preload: 'auto', style: estilo }); v.muted = true;
      if (src) v.setAttribute('poster', src);
      w.append(v); v.play && v.play().catch(() => {});
    } else if (src) w.append(el('img', { src, alt: '', decoding: 'sync', style: estilo }));
    if (t === 'duotono' && (src || (opts.video && esVideo(f)))) w.append(el('div', { style: `position:absolute;inset:0;background:${COL.miel};mix-blend-mode:multiply` }));
    return w;
  }
  function nodoTexto(l) {
    const rot = l.rot === -90;
    const caja = el('div', { class: 'p-texto', 'data-id': l.id, style: `position:absolute;left:${l.x}px;top:${rot ? l.y + l.w : l.y}px;width:${l.w}px;height:${l.h}px;${rot ? 'transform-origin:0 0;transform:rotate(-90deg);' : ''}font-family:${FAMILIA[l.font]};font-weight:${l.peso};font-size:${l.size}px;line-height:${l.lh};letter-spacing:${l.ls}em;${l.ws ? `word-spacing:${l.ws}em;` : ''}white-space:pre;text-align:${l.align};opacity:${l.op};color:${l.color};font-kerning:normal` });
    l.lineas.forEach((runs, i) => {
      const linea = el('div', { style: `height:${l.size * l.lh}px;white-space:pre` }); runs.forEach((r) => linea.append(el('span', { style: r.c !== l.color ? `color:${r.c}` : null }, r.t))); caja.append(linea);
    });
    return caja;
  }
  function nodoCapa(l, opts) {
    switch (l.tipo) {
      case 'foto': return nodoFoto(l, opts);
      case 'rect': return el('div', { style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;background:${l.fill}` });
      case 'degrade': {
        const a = l.desde, sol = l.solido || 0, h = l.h, fade = Math.max(1, h - sol), dir = l.dir === 'abajo' ? 'to bottom' : 'to top', c = (k) => `rgba(17,17,17,${(a * k).toFixed(3)})`;
        return el('div', { style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;background:linear-gradient(${dir},${c(1)} 0px,${c(1)} ${sol}px,${c(0.62)} ${(sol + fade * 0.3).toFixed(0)}px,${c(0.24)} ${(sol + fade * 0.62).toFixed(0)}px,${c(0)} ${h}px)` });
      }
      case 'linea': return el('div', { style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;background:${l.color};opacity:${l.op}` });
      case 'punto': return el('div', { style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;border-radius:50%;background:${l.color}` });
      case 'logo': return nodoLogo(l);
      case 'progreso': { const n = el('div', { style: `position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;display:flex;gap:8px` }); for (let i = 0; i < l.n; i++) n.append(el('div', { style: `width:40px;height:3px;background:${i === l.i ? COL.coral : l.base};opacity:${i === l.i ? 1 : 0.4}` })); return n; }
      case 'texto': return nodoTexto(l);
      default: return el('div');
    }
  }
  // opts.sinTexto: sin texto, logo ni avance (para medir el fondo). opts.zonas: overlay de zonas seguras
  function renderPieza(lam, opts = {}) {
    const D = dim(lam.fmt);
    const raiz = el('div', { class: 'pieza', style: `position:relative;width:${W}px;height:${D.h}px;overflow:hidden;background:${opts.sinVideo ? 'transparent' : lam.fondo}` });
    for (const l of lam.layers) { if (l.oculta) continue; if (opts.sinTexto && ['texto', 'logo', 'progreso'].includes(l.tipo)) continue; if (opts.sinVideo && l.tipo === 'foto' && esVideo(l.foto)) continue; const nd = nodoCapa(l, opts); nd.dataset.capa = l.id; raiz.append(nd); }
    if (opts.zonas && D.story) {
      raiz.append(el('div', { style: `position:absolute;left:0;top:0;width:${W}px;height:250px;background:rgba(58,31,148,.18);border-bottom:2px dashed #6a3fe0` }), el('div', { style: `position:absolute;left:0;bottom:0;width:${W}px;height:340px;background:rgba(58,31,148,.18);border-top:2px dashed #6a3fe0` }));
    }
    return raiz;
  }
  // miniatura escalada con transform; ancho en px
  function miniatura(lam, ancho, opts) {
    const D = dim(lam.fmt), k = ancho / W;
    const p = renderPieza(lam, opts); p.style.transformOrigin = '0 0'; p.style.transform = `scale(${k})`;
    return el('div', { class: 'mini-pieza', style: `position:relative;width:${ancho}px;height:${Math.round(D.h * k)}px;overflow:hidden;flex:none` }, p);
  }

  // ---------------------------------------------------------------- Chequeo (§3.2): función pura
  const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lumHex = (h) => { const [r, g, b] = hexRGB(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
  const contraste = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  // caja visual: de la altura de mayúscula a la línea base (más el descendente), y el ancho real del texto
  const bbox = (l) => {
    if (l.tipo !== 'texto') return { x: l.x, y: l.y, w: l.w, h: l.h };
    const ancho = l.anchoReal ? Math.min(l.w, l.anchoReal) : l.w;
    if (l.rot === -90) return { x: l.x + l.vy, y: l.y + l.w - ancho, w: l.vh, h: ancho };
    return { x: l.align === 'right' ? l.x + l.w - ancho : l.x, y: l.y + l.vy, w: ancho, h: l.vh };
  };
  const NOM_CAPA = { titular: 'el titular', serif: 'la línea serif', apoyo: 'el apoyo', etiqueta: 'la etiqueta', item: 'un ítem', deslizar: 'DESLIZÁ' };
  const nom = (l) => NOM_CAPA[l.rol] || 'un texto';
  const toca = (a, b) => a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2;

  // ---- largo de los textos: una sola regla para el contador, la Composición y el Chequeo
  const NOM_CAMPO = { serif: 'La línea serif', titular: 'El titular', apoyo: 'El apoyo', etiqueta: 'La etiqueta' };
  function largos(lam) {
    const r = receta(lam.receta), out = []; if (!r) return out;
    const d = lam.datos || {}, textos = lam.layers.filter((l) => l.tipo === 'texto' && !l.oculta);
    ['serif', 'titular', 'apoyo', 'etiqueta'].forEach((k) => {
      if (!r.campos.includes(k)) return;
      const cap = typeof r.cap[k] === 'number' ? r.cap[k] : 0, n = String(d[k] || '').length;
      const capa = textos.find((l) => l.rol === k || (k === 'serif' && lam.receta === 'cita-miel' && l.rol === 'serif') || (lam.receta === 'agregado-b' && k === 'titular' && l.rol === 'titular'));
      const noEntra = !!capa && n > 0 && (capa.desborda || capa.ajusteOk === false || (k === 'titular' && capa.lineas.length > (capa.maxLineas || 3)));
      let motivo = '';
      if (cap && n > cap) motivo = `${NOM_CAMPO[k]} es muy largo para esta composición (máximo ${cap}).`;
      else if (noEntra) motivo = `${NOM_CAMPO[k]} no entra en esta composición. Acortalo.`;
      out.push({ campo: k, n, cap, ok: !motivo, motivo, capa: capa ? capa.id : null });
    });
    if (r.campos.includes('items')) {
      const its = (d.items || []).map((x) => String(x || '')), capI = r.cap.item || 44;
      const largo = its.findIndex((x) => x.length > capI), capa = textos.find((l) => /^item\d/.test(l.id) && (l.desborda || l.ajusteOk === false));
      const motivo = largo >= 0 ? `El ítem ${largo + 1} es muy largo para esta composición (máximo ${capI}).` : capa ? 'Un ítem no entra en esta composición. Acortalo.' : '';
      out.push({ campo: 'items', n: its.length, cap: capI, ok: !motivo, motivo, capa: capa ? capa.id : null });
    }
    return out;
  }
  // "CCG" tipeado: la marca va con el logo. Vale para hashtags y @usuario, que se ignoran.
  const sinEtiquetas = (t) => String(t || '').replace(/[@#][\w.]+/g, ' ');
  const ccgTipeado = (t) => /(^|[^\p{L}\p{N}])ccg(?![\p{L}\p{N}])/iu.test(sinEtiquetas(t));
  // textos de arranque de una lámina nueva: se pueden dejar o reemplazar
  const TEXTOS_GUIA = new Set(['Escribí tu promesa', 'Contá una sola idea', 'Una idea por lámina', 'Un dato que se vea', 'Tres cosas', 'Primer punto', 'Segundo punto', 'Tercer punto']);
  const esGuia = (d) => !!d && (TEXTOS_GUIA.has(String(d.titular || '').trim()) || (d.items || []).some((x) => TEXTOS_GUIA.has(String(x).trim())));

  // med = {lum: {idCapa: luminancia}, dist: {logo: [luminancias]}} medido sobre el render; prohibidas = frases a evitar; extra = {caption}
  function chequear(lam, med = {}, prohibidas = [], extra = {}) {
    const D = dim(lam.fmt), out = [];
    const add = (regla, estado, detalle, capa) => out.push({ regla, estado, detalle, capa: capa || null });
    const textos = lam.layers.filter((l) => l.tipo === 'texto' && !l.oculta);
    const visibles = lam.layers.filter((l) => !l.oculta);

    // márgenes
    const fuera = []; const zona = [];
    textos.forEach((l) => {
      if (l.rol === 'deslizar') return;
      const b = bbox(l), m = l.margen ?? M, xr = b.x + b.w;
      if (b.x < m - 0.5 || xr > W - m + 0.5 || b.y < M - 0.5 || b.y + b.h > D.h - M + 0.5) fuera.push(l);
      else if (D.story && (b.y < D.zt - 0.5 || b.y + b.h > D.zb + 0.5)) zona.push(l);
    });
    if (fuera.length) add('Márgenes', 'error', `Hay texto fuera de los márgenes de ${M} px: ${[...new Set(fuera.map(nom))].join(', ')}.`, fuera[0].id);
    else if (zona.length) add('Márgenes', 'error', `En 9:16 ${[...new Set(zona.map(nom))].join(', ')} cae en la zona que tapa Instagram.`, zona[0].id);
    else add('Márgenes', 'ok', `Todo el texto está dentro de los márgenes de ${M} px.`);

    // titular
    const tit = textos.find((l) => l.rol === 'titular');
    if (tit) {
      const max = tit.maxLineas;
      if (tit.desborda) add('Titular', 'error', 'Una palabra del titular no entra en el ancho disponible. Acortalo.', tit.id);
      else if (tit.ajusteOk === false && tit.size < (tit.minSize || 120)) add('Titular', 'error', `Es muy largo para ${tit.minSize || 120} px: lo achiqué a ${Math.round(tit.size)} px para que entre. Acortalo o cambiá la composición.`, tit.id);
      else if (tit.minSize && tit.size < tit.minSize - 0.5) add('Titular', 'error', `El titular tiene que ser de ${tit.minSize} px o más y está en ${Math.round(tit.size)} px.`, tit.id);
      else if (tit.lineas.length > max || tit.ajusteOk === false) add('Titular', 'error', `No entra en ${max} líneas a ${tit.minSize || 120} px. Acortalo o cambiá la composición.`, tit.id);
      else add('Titular', 'ok', `${tit.lineas.length} ${tit.lineas.length === 1 ? 'línea' : 'líneas'} a ${tit.size} px.`);
    } else if (['foto-degrade', 'foto-bloque', 'tira-miel', 'caja-crema', 'lista', 'agregado-a', 'agregado-b'].includes(lam.receta)) add('Titular', 'error', 'Falta el titular.');
    const malLargo = largos(lam).filter((x) => !x.ok);
    if (malLargo.length) add('Largo de los textos', 'error', malLargo[0].motivo, malLargo[0].capa);
    else if (receta(lam.receta)) add('Largo de los textos', 'ok', 'Todos los textos entran en esta composición.');
    if (esGuia(lam.datos)) add('Texto guía', 'aviso', 'Todavía tiene el texto de ejemplo. Escribí el tuyo en Contenido.');

    // colores de texto
    const colores = new Set(); textos.filter((l) => l.rol !== 'deslizar').forEach((l) => l.lineas.forEach((r) => r.forEach((s) => colores.add(s.c))));
    const nc = [...colores].map((c) => NOMBRE_COL[c] || c);
    add('Colores de texto', colores.size > 2 ? 'error' : 'ok', colores.size > 2 ? `Hay ${colores.size} colores de texto (${nc.join(', ')}). El máximo es 2.` : `${colores.size} ${colores.size === 1 ? 'color' : 'colores'} de texto (${nc.join(', ') || 'sin texto'}).`);

    // coral
    const esCoral = (l) => (l.tipo === 'rect' && l.rol !== 'caja' && l.fill === COL.coral && l.w * l.h < W * D.h * 0.2) || (l.tipo === 'linea' && l.color === COL.coral && (l.op ?? 1) > 0.5) || (l.tipo === 'punto' && l.color === COL.coral) || (l.tipo === 'texto' && (l.color === COL.coral || l.lineas.some((r) => r.some((s) => s.c === COL.coral))));
    const coralDetalles = visibles.filter(esCoral);
    const coralFondo = lam.fondo === COL.coral || visibles.some((l) => l.tipo === 'rect' && l.fill === COL.coral && l.w * l.h >= W * D.h * 0.2);
    if (coralFondo) add('Coral', 'error', 'El coral no puede ser fondo. Es sólo un detalle chico.');
    else if (coralDetalles.length > 1) add('Coral', 'error', `Hay ${coralDetalles.length} detalles en coral. Dejá uno solo.`);
    else add('Coral', 'ok', coralDetalles.length ? 'Un solo detalle en coral.' : 'Sin coral en esta pieza.');

    // logo
    const lg = lam.layers.find((l) => l.tipo === 'logo');
    if (!lg || lg.oculta) add('Logo', 'error', 'Falta el logo.');
    else if (Math.abs(lg.x - M) > 1 || Math.abs(lg.y - D.logoY) > 1 || Math.abs(lg.w - 130) > 1 || Math.abs(lg.h / lg.w - 120 / 268) > 0.005) add('Logo', 'error', `El logo tiene que ir a 130 px de ancho en (${M}, ${D.logoY}) sin deformarse.`, 'logo');
    else add('Logo', 'ok', `Logo de 130 px en (${M}, ${D.logoY}).`);

    // foto
    const fotos = lam.layers.filter((l) => l.tipo === 'foto');
    if (receta(lam.receta) && receta(lam.receta).foto) {
      if (!fotos.length || !fotos[0].foto || !srcDe(fotos[0].foto)) add('Foto', 'error', 'Falta la foto. Elegí una desde Material.', 'foto');
      else {
        const f = fotos[0].foto, tr = f.tratamiento || 'bn', md = medioDe(f), anc = (md && md.ancho) || f.ancho;
        if (md && md.tipo === 'video' && md.duracion && (md.duracion > 8.5 || md.duracion < 2.5)) add('Foto', 'aviso', `El video dura ${String(Math.round(md.duracion * 10) / 10).replace('.', ',')} s y la regla pide de 3 a 8 s. Recortalo antes de subirlo o usá otro.`, 'foto');
        else if (anc && anc < fotos[0].w * 0.7) add('Foto', 'aviso', 'La foto es chica para este formato y puede verse borrosa.', 'foto');
        else add('Foto', 'ok', md && md.tipo === 'video' ? 'Video con texto encima.' : tr === 'bn' ? 'Foto en blanco y negro.' : tr === 'duotono' ? 'Foto en duotono miel.' : 'Foto en color.');
      }
    }

    // contraste
    const bajos = [], sinMedir = []; let peor = 99;
    const contrasteDe = (l) => {
      const b = bbox(l), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const col = l.color;
      let lumFondo = null, cubierto = false;
      for (let i = lam.layers.length - 1; i >= 0; i--) {
        const s = lam.layers[i]; if (s === l || s.oculta) continue;
        if (!['rect', 'foto', 'degrade'].includes(s.tipo)) continue;
        if (cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h) { cubierto = true; lumFondo = s.tipo === 'rect' ? lumHex(s.fill) : (med.lum && med.lum[l.id] != null ? med.lum[l.id] : null); break; }
      }
      if (!cubierto) lumFondo = lumHex(lam.fondo);
      if (lumFondo === null) { sinMedir.push(l); return null; }
      return contraste(lumHex(col), lumFondo);
    };
    textos.forEach((l) => {
      const grande = l.size >= 60 || (l.peso >= 700 && l.size >= 40);
      const r = contrasteDe(l); if (r === null) return; peor = Math.min(peor, r);
      if (r < (grande ? 3 : 4.5)) bajos.push([l, r]);
    });
    if (bajos.length) add('Contraste', 'error', `Poco contraste en ${[...new Set(bajos.map(([l]) => nom(l)))].join(', ')} (${bajos[0][1].toFixed(1).replace('.', ',')}:1). Probá otro tratamiento de foto o mover el foco.`, bajos[0][0].id);
    else if (sinMedir.length) add('Contraste', 'aviso', 'Todavía no se pudo medir el contraste sobre la foto.');
    else add('Contraste', 'ok', textos.length ? `Contraste suficiente (el más bajo, ${peor.toFixed(1).replace('.', ',')}:1).` : 'Sin texto que medir.');
    // logo: se mide sobre los píxeles reales que quedan debajo de él (foto, degradé y tratamiento ya aplicados)
    if (lg && !lg.oculta) {
      const dist = med.dist && med.dist.logo;
      if (dist && dist.length) {
        const r = evaluarLogo(dist, lg.color), pc = Math.round(r.frac * 100), pr = r.peor.toFixed(1).replace('.', ',');
        if (r.frac > 0.1) add('Contraste del logo', 'error', `El logo se pierde en el ${pc} % de la zona donde está (peor caso ${pr}:1). Probá otro tratamiento de foto o mover el foco.`, 'logo');
        else if (r.frac > 0.03) add('Contraste del logo', 'aviso', `El logo se lee, pero en el ${pc} % de su zona queda justo (peor caso ${pr}:1).`, 'logo');
        else add('Contraste del logo', 'ok', `Medido sobre los píxeles de la pieza: el logo se lee en toda su zona (peor caso ${pr}:1).`);
      } else {
        const r = contrasteDe(lg);
        if (r === null) add('Contraste del logo', 'aviso', 'Todavía no se pudo medir el contraste del logo sobre la foto.');
        else if (r < 3) add('Contraste del logo', 'error', `El logo no se lee sobre este fondo (${r.toFixed(1).replace('.', ',')}:1).`, 'logo');
        else add('Contraste del logo', 'ok', `El logo se lee sobre el fondo (${r.toFixed(1).replace('.', ',')}:1).`);
      }
    }

    // textos que se tocan
    const choques = [];
    textos.forEach((a, i) => textos.slice(i + 1).forEach((b) => { if (toca(bbox(a), bbox(b))) choques.push([a, b]); }));
    add('Textos superpuestos', choques.length ? 'error' : 'ok', choques.length ? `Se tocan ${nom(choques[0][0])} y ${nom(choques[0][1])}.` : 'Ningún texto se toca con otro.', choques.length ? choques[0][0].id : null);

    // voz
    const todo = textos.map((l) => l.lineas.map((r) => r.map((s) => s.t).join('')).join(' ')).join(' ');
    const frases = prohibidas.filter((f) => f && C.norm(todo).includes(C.norm(f)));
    const cap = String(extra.caption || '');
    const frasesCap = prohibidas.filter((f) => f && C.norm(cap).includes(C.norm(f)));
    if (frases.length) add('Voz', 'error', `Hay una frase prohibida: "${frases[0]}".`);
    else if (frasesCap.length) add('Voz', 'error', `El texto del posteo tiene una frase prohibida: "${frasesCap[0]}".`);
    else if (ccgTipeado(todo)) add('Voz', 'error', 'Está escrito "CCG" en un texto de la pieza. La marca va con el logo: sacalo o usá @ccgconstruccionessas.');
    else if (ccgTipeado(cap)) add('Voz', 'error', 'Está escrito "CCG" en el texto del posteo. La marca va con el logo: sacalo o usá @ccgconstruccionessas.');
    else if (/[!¡]|[—–]|\p{Extended_Pictographic}/u.test(todo + ' ' + cap)) add('Voz', 'aviso', 'Hay signos de exclamación, rayas largas o emojis. La voz de la marca no los usa.');
    else add('Voz', 'ok', 'Sin exclamaciones, rayas largas, emojis ni "CCG" escrito.');

    if (lam.receta === 'lista') { const n = (lam.datos.items || []).filter(Boolean).length; if (n < 3 || n > 5) out.push({ regla: 'Ítems', estado: 'aviso', detalle: `La lista lleva de 3 a 5 ítems y tiene ${n}.`, capa: null }); }
    return out;
  }
  // cada error de las listas del Chequeo (una por lámina), listo para mostrar en un diálogo
  const listarErrores = (listas, estado = 'error') => listas.flatMap((l, i) => l.filter((x) => x.estado === estado).map((x) => `${listas.length > 1 ? `Lámina ${i + 1} · ` : ''}${x.regla}: ${x.detalle}`));
  const resumenChequeo = (lista) => ({ errores: lista.filter((x) => x.estado === 'error').length, avisos: lista.filter((x) => x.estado === 'aviso').length });

  // contraste del logo contra TODOS los píxeles que tiene debajo: fracción que queda por debajo de 3:1 y peor caso (percentil 5 %)
  function evaluarLogo(dist, colorHexLogo) {
    const lt = lumHex(colorHexLogo), cs = dist.map((v) => contraste(lt, v)); const mal = cs.filter((c) => c < 3).length;
    const orden = cs.slice().sort((x, y) => x - y);
    return { frac: mal / cs.length, peor: orden[Math.max(0, Math.floor(orden.length * 0.05))] };
  }
  // luminancia de lo que hay detrás de cada texto y del logo: la pieza se renderiza sin texto ni logo en un canvas chico.
  // lum[id] = peor caso (percentil 10 %); dist.logo = luminancia de cada píxel de la zona del logo
  async function medirFondos(lam) {
    const D = dim(lam.fmt); const lum = {}, dist = {};
    if (!lam.layers.some((l) => l.tipo === 'foto' && l.foto && srcDe(l.foto))) return { lum, dist };
    const fuera = hostFuera(); const nodo = renderPieza(lam, { sinTexto: true }); fuera.append(nodo);
    try {
      await esperarImagenes(nodo);
      const k = 0.25, cv = await htmlToImage.toCanvas(nodo, { width: W, height: D.h, pixelRatio: k, cacheBust: false });
      const g = cv.getContext('2d', { willReadFrequently: true });
      lam.layers.filter((l) => l.tipo === 'texto' || l.tipo === 'logo').forEach((l) => {
        const b = bbox(l); const x = Math.max(0, Math.floor(b.x * k)), y = Math.max(0, Math.floor(b.y * k)), w = Math.max(1, Math.min(cv.width - x, Math.ceil(b.w * k))), h = Math.max(1, Math.min(cv.height - y, Math.ceil(b.h * k)));
        const px = g.getImageData(x, y, w, h).data, vals = [];
        for (let i = 0; i < px.length; i += 4) vals.push(0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2]));
        if (l.tipo === 'logo') dist.logo = vals.slice();
        vals.sort((a, b2) => a - b2);
        // el peor caso, no el promedio: texto claro se lee mal sobre el 10 % más claro del fondo; texto oscuro, sobre el 10 % más oscuro
        const claro = lumHex(l.color || '#FFF8E8') > 0.4;
        lum[l.id] = vals[Math.max(0, Math.min(vals.length - 1, Math.floor(vals.length * (claro ? 0.9 : 0.1))))];
      });
    } catch (e) { /* sin medición: el Chequeo avisa */ } finally { nodo.remove(); }
    return { lum, dist };
  }

  // Color del logo según los píxeles reales debajo de él: crema si se lee; si no, tinta; si ninguno alcanza, crema con un degradé suave en la esquina.
  async function colorLogo(lam) {
    const lg = lam.layers.find((l) => l.tipo === 'logo'); if (!lg || lg.oculta) return null;
    const D = dim(lam.fmt), sinScrim = lam.layers.filter((l) => l.id !== 'scrim-logo');
    const conLogo = (layers, color) => ({ ...lam, layers: layers.map((l) => (l.tipo === 'logo' ? { ...l, color } : l)) });
    const base = await medirFondos(conLogo(sinScrim, COL.crema)); const d0 = base.dist && base.dist.logo; if (!d0) return null;
    const rC = evaluarLogo(d0, COL.crema), rT = evaluarLogo(d0, COL.tinta);
    if (rC.frac <= 0.03) return { color: COL.crema, scrim: false, rCrema: rC, rTinta: rT };
    if (rT.frac <= 0.03) return { color: COL.tinta, scrim: false, rCrema: rC, rTinta: rT };
    // ninguno de los dos alcanza: degradé suave en la esquina
    const k = sinScrim.findIndex((l) => l.tipo === 'logo'), conS = sinScrim.slice(); conS.splice(k, 0, scrimLogo(D));
    const d1 = (await medirFondos(conLogo(conS, COL.crema))).dist; const rS = d1 && d1.logo ? evaluarLogo(d1.logo, COL.crema) : null;
    if (rS && rS.frac < Math.min(rC.frac, rT.frac)) return { color: COL.crema, scrim: true, rCrema: rS, rTinta: rT };
    return rT.frac < rC.frac ? { color: COL.tinta, scrim: false, rCrema: rC, rTinta: rT } : { color: COL.crema, scrim: false, rCrema: rC, rTinta: rT };
  }
  async function chequearCompleto(lam, prohibidas = [], extra = {}) { const med = await medirFondos(lam); return chequear(lam, med, prohibidas, extra); }

  // ---------------------------------------------------------------- export PNG
  let fuera;
  const hostFuera = () => { if (!fuera || !document.contains(fuera)) { fuera = el('div', { id: 'fuera', 'aria-hidden': 'true', style: 'position:fixed;left:-20000px;top:0;pointer-events:none' }); document.body.append(fuera); } return fuera; };
  const esperarImagenes = (n) => Promise.all([...n.querySelectorAll('img')].map((i) => (i.complete && i.naturalWidth ? i.decode().catch(() => {}) : new Promise((res) => { i.onload = () => i.decode().then(res, res); i.onerror = res; }))));
  async function exportarPNG(lam) {
    await fuentes();
    const D = dim(lam.fmt), nodo = renderPieza(lam); const caja = el('div', { style: 'position:fixed;left:-20000px;top:0' }, nodo); document.body.append(caja);
    try {
      await esperarImagenes(nodo); await document.fonts.ready;
      return await htmlToImage.toBlob(nodo, { width: W, height: D.h, pixelRatio: 1, cacheBust: false });
    } finally { caja.remove(); }
  }

  async function iniciar() { await Promise.all([fuentes(), cargarLogo()]); }
  // texto de una capa ya partida: plano y rangos del segundo color (para volver a partirlo con otro ancho o tamaño)
  function textoDe(l) {
    const plano = l.lineas.map((r) => r.map((s) => s.t).join('')).join(' '); const rangos = []; let pos = 0, c2 = null;
    l.lineas.forEach((runs, i) => { runs.forEach((s) => { if (s.c !== l.color) { rangos.push([pos, pos + s.t.length]); c2 = s.c; } pos += s.t.length; }); pos += 1; });
    return { plano, rangos, color2: c2 };
  }
  function reflow(l, cambios = {}) {
    const t = cambios.plano != null ? { plano: cambios.plano, rangos: [], color2: null } : textoDe(l);
    const color = cambios.color || l.color, color2 = cambios.color ? null : t.color2;
    const n = capaTexto({ id: l.id, rol: l.rol, plano: t.plano, rangos: color2 ? t.rangos : [], color2, e: { font: l.font, peso: l.peso, size: cambios.size || l.size, ls: l.ls, lh: l.lh, ws: l.ws }, x: l.x, y: l.y, w: cambios.w || l.w, color, align: l.align, rot: l.rot, op: l.op, margen: l.margen, minSize: l.minSize, maxLineas: l.maxLineas, ajusteOk: true });
    return { ...n, libre: l.libre, manual: l.manual, oculta: l.oculta, bloq: l.bloq };
  }
  function nuevoTexto({ texto, x, y, w, size = 44, peso = 500, font = 'Inter', color = COL.crema, ls = -0.01, lh = 1.2 }) {
    return { ...capaTexto({ id: 'libre-' + C.uid(), rol: 'libre', plano: limpiar(texto) || 'Texto', e: { font, peso, size, ls, lh }, x, y, w, color, ajusteOk: true }), libre: true };
  }
  C.Motor = { listarErrores, largos, ccgTipeado, esGuia, TEXTOS_GUIA, scrimLogo, evaluarLogo, W, M, U, COL, NOMBRE_COL, RECETAS, receta, dim, armar, renderPieza, miniatura, chequear, chequearCompleto, colorLogo, resumenChequeo, medirFondos, exportarPNG, iniciar, fuentes, bbox, textoDe, reflow, nuevoTexto, esVideo, srcDe, srcVideo, medioDe, hostFuera, esperarImagenes, capaTexto, limpiar, base0, metr };
})(window.CCG);
