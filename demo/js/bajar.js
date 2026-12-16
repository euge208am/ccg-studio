/* bajar.js: "Bajar para Instagram". PNG por lámina con nombre numerado, video de lámina y copia del posteo. */
'use strict';
(function (C) {
  const { el, aviso } = C;
  const M = C.Motor, X = C.Exportar;

  function abrir(E, api) {
    api.flush(); if (!api.hayPieza()) { aviso('Armá la pieza antes de bajarla.', 'error'); return; }
    const ls = E.p.pieza.laminas, post = E.p, dl = C.cap.downloads;
    const archivos = ls.map((l, i) => (X.esLaminaVideo(l) ? { i, video: true, nombre: X.nombreVideo(post, i), tipo: 'Video ' + X.extVideo().toUpperCase() } : { i, video: false, nombre: X.nombrePNG(post, i), tipo: 'PNG' }));
    const D = M.dim(E.p.pieza.formato);
    const lista = el('div', { class: 'bj-lista' }), estados = [];
    archivos.forEach((a) => { const st = el('span', { class: 'mu' }, 'Pendiente'); estados.push(st); lista.append(el('div', { class: 'bj-fila' }, el('span', { class: 'nom' }, a.nombre), el('span', { class: 'mu' }, a.tipo + (a.video ? '' : ` · 1080 × ${D.h}`)), st)); });
    const detalleErr = el('ul', { class: 'lista-errores' }), resumen = el('p', {}, 'Revisando la pieza…'), barra = el('div', { class: 'progreso', style: 'visibility:hidden' }, el('i')), nota = el('p', { class: 'mu' });
    const pie = el('div', { class: 'bj-pie' });
    const cuerpo = el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, el('p', { class: 'mu' }, `Se ${archivos.length === 1 ? 'baja 1 archivo' : `bajan ${archivos.length} archivos`}` + ((E.p.caption || '').trim() ? ' y se copia el texto del posteo para pegar en Instagram.' : '. Esta publicación no tiene texto del posteo, así que no se copia nada. Podés escribirlo en la pestaña Posteo.')), lista, resumen, detalleErr, barra, nota, pie);
    const dlg = C.abrir({ titulo: 'Bajar para Instagram', cuerpo, ancha: true, onCerrar: () => ctl && ctl.abort() });
    let ctl = null, errores = 0, corriendo = false;
    const boton = (t, clase, f, dis) => el('button', { class: clase, type: 'button', disabled: !!dis, onclick: f }, t);
    function pintarPie() {
      pie.replaceChildren();
      if (corriendo) { pie.append(boton('Cancelar', 'u', () => ctl.abort())); return; }
      pie.append(boton('Cerrar', 'u', () => dlg.cerrar()));
      if (errores) pie.append(boton('Revisar', 'sec', () => { dlg.cerrar(); E.tab = 'chequeo'; api.pTabs(); api.pPanel(); }));
      pie.append(boton(errores ? 'Bajar igual' : 'Bajar', 'primary', correr, !dl));
    }
    async function correr() {
      if (!dl) return; ctl = new AbortController(); corriendo = true; errores = errores; barra.style.visibility = 'visible'; pintarPie(); nota.textContent = '';
      let hechos = 0, fallas = 0;
      try {
        for (let k = 0; k < archivos.length; k++) {
          if (ctl.signal.aborted) throw { code: 'cancelled' };
          const a = archivos[k], lam = api.lamActual && E.p.pieza.laminas[a.i]; estados[k].textContent = a.video ? 'Grabando…' : 'Generando…';
          try {
            let blob, nombre = a.nombre;
            if (a.video) { const r = await X.exportarVideo(lam, { signal: ctl.signal, onProgreso: (v) => { estados[k].textContent = `Grabando ${Math.round(v * 100)} %`; } }); blob = r.blob; nombre = a.nombre.replace(/\.(mp4|webm)$/, '.' + r.ext); }
            else blob = await M.exportarPNG(lam);
            if (!blob) throw new Error('No se pudo generar la imagen.');
            await dl.save({ filename: nombre, data: blob }); estados[k].textContent = `Listo · ${C.fmtMB(blob.size)}`; hechos++;
          } catch (e) { if (e && e.code === 'cancelled') throw e; fallas++; estados[k].textContent = 'No se pudo: ' + ((e && e.message) || 'error al generar'); estados[k].style.color = 'var(--err)'; }
        }
      } catch (e) { if (e && e.code === 'cancelled') { nota.textContent = 'Se canceló. Lo que ya se bajó quedó bajado.'; archivos.forEach((a, k) => { if (/…|%/.test(estados[k].textContent)) estados[k].textContent = 'Cancelado'; }); } }
      corriendo = false; barra.style.visibility = 'hidden';
      if (!ctl.signal.aborted) {
        const cap = (E.p.caption || '').trim();
        if (cap) { const ok = await C.copiarTexto(cap); nota.textContent = (fallas ? `${hechos} de ${archivos.length} archivos bajados. ` : `Listo: ${hechos} ${hechos === 1 ? 'archivo bajado' : 'archivos bajados'}. `) + (ok ? 'El texto del posteo quedó copiado.' : 'No pude copiar el texto del posteo: copialo desde la pestaña Posteo.'); }
        else nota.textContent = `${hechos} de ${archivos.length} archivos bajados. Esta publicación todavía no tiene texto del posteo.`;
      }
      pintarPie();
    }
    pintarPie();
    api.chequeoTodo().then((listas) => {
      const r = listas.reduce((s, l) => { const q = M.resumenChequeo(l); return { e: s.e + q.errores, a: s.a + q.avisos }; }, { e: 0, a: 0 }); errores = r.e;
      resumen.textContent = r.e ? `El Chequeo marca ${r.e} ${r.e === 1 ? 'error' : 'errores'}${r.a ? ` y ${r.a} ${r.a === 1 ? 'aviso' : 'avisos'}` : ''}. Conviene revisarlos antes de subir.` : r.a ? `El Chequeo no marca errores y tiene ${r.a} ${r.a === 1 ? 'aviso' : 'avisos'}.` : 'El Chequeo no marca errores.';
      detalleErr.replaceChildren(...M.listarErrores(listas).map((t) => el('li', {}, t)));
      resumen.style.color = r.e ? 'var(--err)' : ''; if (!dl) nota.textContent = 'Acá no se puede bajar archivos. Abrí la herramienta desde su link en Claude.'; pintarPie();
    }).catch(() => { resumen.textContent = 'No se pudo revisar la pieza, pero podés bajarla igual.'; pintarPie(); });
  }
  C.Bajar = { abrir };
})(window.CCG);
