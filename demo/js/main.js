/* main.js: ruteo por hash, header y arranque. */
'use strict';
(function (C) {
  const { $, $$, el } = C;
  const SECCIONES = C.Secciones;
  let actual = null, token = 0;

  function ruta() {
    const [r, ...resto] = (location.hash.replace(/^#\/?/, '') || 'calendario').split('/');
    return [r, resto.join('/')];
  }
  async function pintar() {
    const [r, arg] = ruta(); const sec = SECCIONES[r];
    const main = $('#vista');
    if (!sec || (r === 'pruebas' && !window.CCG_DEV)) { location.replace('#calendario'); return; }
    $$('nav a, .menu-u a').forEach((a) => { const on = a.dataset.r === r; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.classList.remove('vacio-on');
    if (actual && C.cerrarDialogos) C.cerrarDialogos(); // con atrás/adelante, un diálogo no puede quedar encima de otra pantalla
    if (actual && actual.sec.salir) actual.sec.salir();
    const mi = ++token; main.replaceChildren();
    actual = { sec, r, arg };
    try { await sec.montar(main, arg); } catch (e) { if (mi === token) { console.error(e); main.replaceChildren(el('div', { class: 'vacio' }, el('h2', {}, 'No se pudo abrir esta sección.'), el('p', {}, 'Recargá la página. Si vuelve a pasar, avisale a Eugenia.'))); } }
    main.scrollTop = 0; document.title = 'CCG Studio · ' + (r === 'base' ? 'Ajustes' : C.may(r));
  }
  let pendiente = false;
  function cambio() {
    if (pendiente || !actual || !actual.sec.alCambiar) return; pendiente = true;
    requestAnimationFrame(() => { pendiente = false; if (actual && actual.sec.alCambiar) actual.sec.alCambiar(); });
  }
  C.irA = (h) => { if (location.hash === h) pintar(); else location.hash = h; };

  async function arrancar() {
    C.estadoGuardado.cb = (t, err) => { const n = $('#estado-guardado'); n.textContent = t; n.classList.toggle('error', !!err); };
    window.addEventListener('hashchange', () => { if (C.listo) pintar(); });
    // al recargar o cerrar, lo último que se tipeó no se puede perder
    const vaciar = () => { if (actual && actual.sec.vaciar) actual.sec.vaciar(); C.Store.vaciar(); };
    window.addEventListener('pagehide', vaciar); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') vaciar(); });
    // Si Claude tarda en dar permisos, no se bloquea: pasados 8 s se trabaja en este navegador y se sigue esperando.
    const caps = C.iniciarCapacidades();
    const motor = C.Motor.iniciar();
    const espera = new Promise((r) => setTimeout(() => r('tarde'), 8000));
    const r = await Promise.race([caps.then(() => 'ok'), espera]);
    if (r === 'tarde') { C.Store.iniciar(); caps.then(() => { cambio(); $('#quien').textContent = C.usuario.nombre; }); }
    ['posts', 'media', 'config'].forEach((c) => C.Store.sub(c, cambio));
    $('#quien').textContent = C.usuario.nombre;
    // esperar la primera lectura de publicaciones, material y ajustes antes de abrir un link directo (si no, sale "No encuentro
    // esa publicación" o, al recargar, "no elegiste material")
    const primera = (c) => new Promise((ok) => { if (C.Store.datos[c]) ok(); else C.Store.sub(c, () => ok()); });
    await Promise.race([Promise.all(['posts', 'media', 'config'].map(primera)), new Promise((ok) => setTimeout(ok, 6000))]);
    await motor; C.listo = true; await pintar();
  }
  // menú del usuario: Ajustes (la Base de la marca) queda fuera de la navegación principal
  function menuUsuario() {
    const b = $('#quien'), m = $('#menu-u'); if (!b || !m) return;
    const cerrar = () => { m.hidden = true; b.setAttribute('aria-expanded', 'false'); };
    b.addEventListener('click', (e) => { e.stopPropagation(); m.hidden = !m.hidden; b.setAttribute('aria-expanded', m.hidden ? 'false' : 'true'); });
    m.addEventListener('click', cerrar); document.addEventListener('click', cerrar);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) { cerrar(); b.focus(); } });
  }
  document.addEventListener('DOMContentLoaded', () => { menuUsuario(); arrancar(); });
})(window.CCG);
