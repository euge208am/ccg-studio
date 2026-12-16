/* ejemplos.js: datos de ejemplo, sólo en modo desarrollo (dev-shim activo). */
'use strict';
(function (C) {
  if (!window.CCG_DEV) return;
  const { aviso, hoyISO, sumarDias, lunesDe } = C;
  const FOTOS = [['fachada-terminada.jpg', 0], ['refaccion-cocina.jpg', 0], ['obra-gruesa-estructura.jpg', 1], ['ampliacion-frente.jpg', 3], ['refaccion-pintura.jpg', 3], ['obra-nueva-casa.jpg', 3], ['f050b1e2a62c87494e5b6573d31fef2e897ef243.jpg', 7], ['5a9c823888481b04fa4e46c64e160bdfa22bb7c4.jpg', 9], ['c3e8702c58dbff4d3eea88038e2c0e9d210aae60.jpg', 12]];

  async function videoEjemplo() {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
    const rec = new MediaRecorder(c.captureStream(24), { mimeType: 'video/webm' }); const trozos = []; rec.ondataavailable = (e) => trozos.push(e.data); rec.start();
    const t0 = performance.now();
    await new Promise((res) => { (function f() { const t = (performance.now() - t0) / 1000; g.fillStyle = '#2B2B2A'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#FFD84D'; g.fillRect(40 + t * 150, 120, 120, 120); if (t < 2.5) requestAnimationFrame(f); else res(); })(); });
    const fin = new Promise((r) => { rec.onstop = r; }); rec.stop(); await fin;
    return new File([new Blob(trozos, { type: 'video/webm' })], 'recorrido-obra.webm', { type: 'video/webm' });
  }
  // clips de stock (Mixkit, licencia gratuita) para probar Reels. Sólo existen en dev-media/, que no se publica.
  const VIDEOS = [['albanil-muro-ladrillos.mp4', 2], ['obra-casa-trabajadores.mp4', 2], ['obreros-en-obra.mp4', 3], ['estructura-edificio.mp4', 5], ['obreros-descansando.mp4', 5], ['obra-vista-general.mp4', 6]];
  async function cargarVideos() {
    if (!C.cap.assets) { aviso('Sin assets no se puede cargar material.', 'error'); return []; }
    const hoy = hoyISO(), out = [], ya = new Set(C.medios().map((m) => m.nombre));
    for (const [nombre, atras] of VIDEOS) {
      if (ya.has(nombre)) continue;
      try { const r = await fetch('dev-media/videos/' + nombre); if (!r.ok) throw new Error('no está'); const b = await r.blob(); out.push(await C.subirMaterial(new File([b], nombre, { type: 'video/mp4' }), { fecha: sumarDias(hoy, -atras), subidoPor: 'Cande' })); } catch (e) { console.warn('video de stock', nombre, e); }
    }
    if (out.length) aviso(`${out.length} clips de ejemplo cargados.`); return out;
  }
  async function cargarMaterial() {
    if (!C.cap.assets) { aviso('Sin assets no se puede cargar material.', 'error'); return []; }
    const hoy = hoyISO(), out = [];
    for (const [nombre, atras] of FOTOS) {
      const r = await fetch('dev-media/' + nombre); const b = await r.blob();
      out.push(await C.subirMaterial(new File([b], nombre, { type: 'image/jpeg' }), { fecha: sumarDias(hoy, -atras), subidoPor: 'Cande' }));
    }
    await cargarVideos();
    try { out.push(await C.subirMaterial(await videoEjemplo(), { fecha: sumarDias(hoy, -1), subidoPor: 'Cande' })); } catch (e) { console.warn('video de ejemplo', e); }
    aviso('Material de ejemplo cargado.'); return out;
  }
  const foto = (m, foco, tratamiento = 'bn') => ({ mediaId: m.id, foco, tratamiento, ancho: m.ancho });
  async function cargar() {
    let ms = C.medios().filter((m) => m.tipo === 'foto'); if (ms.length < 6) { await cargarMaterial(); ms = C.medios().filter((m) => m.tipo === 'foto'); }
    ms.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre)); if (ms.length >= 8) ms = [4, 6, 2, 7, 1, 5, 6, 0].map((i) => ms[i]); const F = (i, foco = { x: 0.5, y: 0.5 }, t) => foto(ms[i % ms.length], foco, t);
    const lunes = lunesDe(hoyISO()), d = (n) => sumarDias(lunes, n), A = '4:5';
    const pieza = (laminas, formato = A) => ({ formato, laminas });
    const lam = (r, datos, ctx) => C.Motor.armar(r, datos, A, ctx);
    const P = (o) => { const p = C.nuevoPost(o); if (o.media && o.media.length) C.vincularMaterial(C.post(p.id), o.media); return p; };
    const base = [
      { fecha: d(-13), tipo: 'post', pilar: 'Obra en proceso', titulo: 'Arrancamos la losa', estado: 'subido', caption: 'Así arrancó la losa de una ampliación. Escribinos por mensaje y vemos tu casa.', media: [ms[0].id], pieza: pieza([lam('foto-degrade', { foto: F(0, { x: 0.5, y: 0.4 }), serif: 'así arrancó la losa', titular: 'Hormigón en marcha', apoyo: 'Una etapa a la vez, con seguimiento de obra.', etiqueta: 'Obra en proceso' })]) },
      { fecha: d(-10), tipo: 'post', pilar: 'Antes y después', titulo: 'Antes y después: cocina', estado: 'subido', media: [ms[1].id], pieza: pieza([lam('caja-crema', { foto: F(1, { x: 0.5, y: 0.5 }), serif: 'de cero a terminada', titular: 'La cocina nueva', etiqueta: 'Antes y después' })]) },
      { fecha: d(-7), tipo: 'post', pilar: 'Educación útil', titulo: 'Tres cosas para revisar antes de ampliar', estado: 'subido', pieza: pieza([lam('lista', { serif: 'antes de ampliar', titular: 'Revisá estas tres', items: ['El terreno y los planos', 'Las instalaciones existentes', 'Los tiempos de cada etapa'], fondo: 'crema' })]) },
      { fecha: d(-4), tipo: 'post', pilar: 'Antes y después', titulo: 'Así quedó el frente', estado: 'subido', media: [ms[3].id], pieza: pieza([lam('foto-bloque', { foto: F(3, { x: 0.5, y: 0.5 }, 'duotono'), serif: 'así quedó el frente', titular: 'Terminaciones prolijas', apoyo: 'Cada detalle se ve cuando la obra termina.' })]) },
      { fecha: d(0), tipo: 'carrusel', pilar: 'Obra en proceso', titulo: 'Ampliación etapa por etapa', estado: 'aprobado', caption: 'Cuatro etapas de una ampliación, de la estructura a las terminaciones.', media: [ms[2].id, ms[5].id], pieza: pieza([
        lam('foto-degrade', { foto: F(2), serif: 'etapa por etapa', titular: 'Así se amplía una casa', etiqueta: 'Obra en proceso' }, { indice: 0, total: 4, deslizar: true, rol: 'gancho' }),
        lam('lista', { serif: 'lo que vas a ver', titular: 'Tres etapas', items: ['Estructura y losa', 'Cerramientos y techo', 'Instalaciones y terminaciones'], fondo: 'tinta' }, { indice: 1, total: 4, rol: 'desarrollo' }),
        lam('foto-bloque', { foto: F(5), serif: 'la prueba', titular: 'Obra real', apoyo: 'Fotos de una obra en marcha.' }, { indice: 2, total: 4, rol: 'prueba' }),
        lam('cita-miel', { serif: 'mandanos una foto de tu casa y la miramos juntos', etiqueta: '@ccgconstruccionessas' }, { indice: 3, total: 4, rol: 'cierre' })]) },
      { fecha: d(1), tipo: 'post', pilar: 'Equipo y marca', titulo: 'El equipo detrás de la obra', estado: 'aprobado', media: [ms[4].id], pieza: pieza([lam('tira-miel', { foto: F(4, { x: 0.5, y: 0.4 }), serif: 'quienes hacen la obra', titular: 'El equipo', apoyo: 'Cada día en la obra.', etiqueta: 'Equipo' })]) },
      { fecha: d(2), tipo: 'post', pilar: 'Educación útil', titulo: '¿Ampliar o mudarse?', estado: 'revision', pieza: pieza([lam('agregado-a', { titular: 'Ampliar *o mudarse*, primero pensalo.' })]) },
      { fecha: d(3), tipo: 'post', pilar: 'Educación útil', titulo: 'Terminaciones que importan', estado: 'revision', media: [ms[6].id], pieza: pieza([lam('foto-bloque', { foto: F(6, { x: 0.5, y: 0.5 }, 'bn'), serif: 'los detalles se ven', titular: 'Pintura pareja', apoyo: 'Zócalos, encuentros y terminaciones.' })]) },
      { fecha: d(5), tipo: 'post', pilar: 'Prueba social', titulo: 'Lo que dicen del equipo', estado: 'diseno', pieza: pieza([lam('cita-miel', { serif: 'lo que no se nota es porque está bien hecho', etiqueta: 'Prueba social' })]) },
      { fecha: d(8), tipo: 'post', pilar: 'Educación útil', titulo: 'Materiales: qué elegir', estado: 'diseno', pieza: pieza([lam('agregado-b', { titular: 'elegí materiales que duren' })]) },
      { fecha: d(9), tipo: 'reel', pilar: 'Antes y después', titulo: 'Recorrido de casa terminada', estado: 'diseno', nota: 'Recorrido corto por la casa terminada, sin voz.' },
      { fecha: d(10), tipo: 'historia', pilar: 'Equipo y marca', titulo: 'Saludo de fin de año', estado: 'idea', nota: 'Foto del equipo y un saludo corto.' },
      { fecha: d(12), tipo: 'carrusel', pilar: 'Cuánto sale y plazos', titulo: 'Planificá tu obra de marzo', estado: 'idea', nota: 'Qué decidir antes de pedir un presupuesto.' },
    ];
    base.forEach(P); aviso('Datos de ejemplo cargados.');
  }
  C.Ejemplos = { cargar, cargarMaterial, cargarVideos, videoEjemplo };
})(window.CCG);
