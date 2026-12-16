/* pruebas.js: #pruebas, sólo en desarrollo. Muestra las 8 recetas con fotos de ejemplo, su Chequeo y el export PNG. */
'use strict';
(function (C) {
  if (!window.CCG_DEV) return;
  const { el, aviso, slug } = C;
  const F = (n, t = 'bn', foco = { x: 0.5, y: 0.5 }) => ({ src: 'dev-media/' + n, tratamiento: t, foco });
  const CASOS = [
    ['foto-degrade', { foto: F('fachada-terminada.jpg'), serif: 'así arrancó la losa', titular: 'Hormigón en marcha', apoyo: 'Una etapa a la vez, con seguimiento de obra.', etiqueta: 'Obra en proceso' }],
    ['foto-bloque', { foto: F('ampliacion-frente.jpg', 'duotono'), serif: 'así quedó el frente', titular: 'Terminaciones prolijas', apoyo: 'Cada detalle se ve cuando la obra termina.', etiqueta: 'Antes y después' }],
    ['tira-miel', { foto: F('obra-gruesa-estructura.jpg', 'bn', { x: 0.4, y: 0.5 }), serif: 'quienes hacen la obra', titular: 'El equipo', apoyo: 'Cada día en la obra.', etiqueta: 'Equipo' }],
    ['caja-crema', { foto: F('refaccion-cocina.jpg'), serif: 'de cero a terminada', titular: 'La cocina nueva', etiqueta: 'Antes y después' }],
    ['lista', { serif: 'antes de ampliar', titular: 'Revisá estas tres', items: ['El terreno y los planos', 'Las instalaciones existentes', 'Los tiempos de cada etapa'], fondo: 'crema' }],
    ['cita-miel', { serif: 'lo que no se nota es porque está bien hecho', etiqueta: 'Prueba social' }],
    ['agregado-a', { titular: 'Ampliar *o mudarse*, primero pensalo.' }],
    ['agregado-b', { titular: 'elegí materiales que duren', fondo: 'miel' }],
  ];
  const MALOS = [
    ['foto-degrade', { foto: F('refaccion-pintura.jpg'), serif: 'una frase que además es demasiado larga para la línea', titular: 'Reformas integrales de viviendas unifamiliares completas', apoyo: 'La mejor calidad y compromiso para el hogar de tus sueños!', etiqueta: 'Obra en proceso' }, 'Caso malo: textos largos, frase prohibida y exclamación'],
    ['caja-crema', { serif: 'sin foto', titular: 'Presupuesto', etiqueta: 'Prueba' }, 'Caso malo: falta la foto'],
  ];
  function descargar(blob, nombre) {
    if (!C.cap.downloads) { aviso('Las descargas no están disponibles en este navegador.', 'error'); return; }
    C.cap.downloads.save({ filename: nombre, data: blob }).catch((e) => { if (!e || e.code !== 'declined') aviso('No se pudo guardar el archivo.', 'error'); });
  }
  function tarjeta(r, datos, titulo, medir = true) {
    const lam = C.Motor.armar(r, datos, '4:5'), lam2 = C.Motor.armar(r, datos, '9:16');
    const chq = el('div', { class: 'chq' }), info = el('p', { class: 'mu', id: 'dim-' + r }, '');
    const pintarChq = (med) => { const lista = C.Motor.chequear(lam, med, C.config().frasesProhibidas); chq.replaceChildren(...lista.map((x) => el('div', { class: x.estado }, el('b', {}, x.estado === 'ok' ? 'Ok' : x.estado === 'aviso' ? 'Aviso' : 'Error'), el('span', {}, x.regla), el('span', {}, x.detalle)))); };
    pintarChq({});
    if (medir) C.Motor.medirFondos(lam).then(pintarChq);
    const bajar = el('button', { class: 'sec', type: 'button', onclick: async () => {
      const b = await C.Motor.exportarPNG(lam); const im = await createImageBitmap(b); info.textContent = `PNG exportado: ${im.width}×${im.height}, ${Math.round(b.size / 1024)} KB`; window.__ultimoPNG = b; descargar(b, `ccg-${slug(titulo)}-01.png`);
    } }, 'Bajar PNG 1080×1350');
    return el('div', { class: 'prueba', 'data-receta': r }, el('div', { class: 'piezas' }, C.Motor.miniatura(lam, 360), C.Motor.miniatura(lam2, 202, { zonas: true })),
      el('div', {}, el('h3', {}, titulo || (C.Motor.receta(r) || {}).nombre), chq, el('div', { style: 'display:flex;gap:16px;align-items:center;margin-top:12px' }, bajar, info)));
  }
  C.registrar('pruebas', {
    async montar(c) {
      await C.Motor.iniciar();
      c.replaceChildren(el('div', { class: 'cab' }, el('h1', { class: 'tit-sec' }, 'Pruebas'), el('span', { class: 'mu', style: 'margin-bottom:6px' }, 'Sólo desarrollo: las 8 recetas con fotos de ejemplo, en 4:5 y 9:16 (con zonas seguras), y su Chequeo.')));
      const caja = el('div', { class: 'pruebas' }); c.append(caja);
      CASOS.forEach(([r, d]) => caja.append(tarjeta(r, d, C.Motor.receta(r).nombre)));
      caja.append(el('h2', { style: 'font-size:28px;font-weight:300' }, 'Casos con errores'));
      MALOS.forEach(([r, d, t]) => caja.append(tarjeta(r, d, t)));
    },
  });
})(window.CCG);
