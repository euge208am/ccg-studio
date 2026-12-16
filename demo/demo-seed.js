/* Demo: carga 8 fotos de banco y publicaciones de ejemplo la primera vez. */
'use strict';
(function (C) {
  window.CCG_DEV = false; // oculta las herramientas de desarrollo
  const FOTOS = ['2026-10-08_demolicion-cocina-01', '2026-10-29_mamposteria-columna-muro-01', '2026-10-29_mamposteria-esquina-ladrillo-hueco-01', '2026-10-29_mamposteria-mezcla-mortero-01', '2026-11-19_losa-armado-ladrillos-01', '2026-11-19_losa-hormigonado-01', '2026-12-03_cocina-mesada-granito-01', '2026-12-15_casa-terminada-ladrillo-visto-01'];
  const KEY = 'ccg-demo-seeded';
  async function borrarTodo() {
    Object.keys(localStorage).filter((k) => /^(shim:|ccg)/.test(k)).forEach((k) => localStorage.removeItem(k));
    await new Promise((r) => { const q = indexedDB.deleteDatabase('ccg-shim'); q.onsuccess = q.onerror = q.onblocked = r; });
  }
  async function sembrar() {
    while (!C.listo) await new Promise((r) => setTimeout(r, 100));
    if (localStorage.getItem(KEY)) return;
    const capa = document.createElement('div'); capa.id = 'demo-loading'; capa.textContent = 'Loading demo…'; document.body.append(capa);
    try {
      for (const nombre of FOTOS) {
        const r = await fetch('ejemplos/' + nombre + '.jpg'); const [fecha, base] = nombre.split('_');
        await C.subirMaterial(new File([await r.blob()], base + '.jpg', { type: 'image/jpeg' }), { fecha });
      }
      await C.Ejemplos.cargar();
      localStorage.setItem(KEY, '1');
      setTimeout(() => location.reload(), 1500);
    } catch (e) { console.error(e); capa.remove(); }
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('demo-reset').addEventListener('click', async () => { await borrarTodo(); location.reload(); });
    sembrar();
  });
})(window.CCG);
