/* estrategia.js: ficha del mes (lo que se usa para proponer ideas), documento de estrategia y la vista "Estrategia" del Calendario.
   La ficha y el documento viven en config/estrategia. Los temas con su peso (pilares) y "qué no decir" (frasesProhibidas)
   viven en config/base: se editan acá y son los mismos que usan la IA y el Chequeo. */
'use strict';
(function (C) {
  const { el, aviso, campo, hoyISO, MESES, may, deISO } = C;
  

  const DOCUMENTO = `# Qué buscamos
Conseguir personas que quieran refaccionar, remodelar o arreglar su casa, con trabajos de corto plazo y trato directo. Las obras grandes se atienden, pero no son el foco.

Instagram funciona como una vidriera con un mostrador de WhatsApp: la persona ve trabajos concretos, entiende que un solo equipo resuelve todo y nos escribe.

# A quién le hablamos
- Dueños de casa o PH con una tarea pendiente: baño, cocina, humedad, pintura, electricidad vieja o una ampliación chica.
- Quienes compraron hace poco y quieren dejar la casa lista antes de mudarse.
- Quienes quieren renovar un departamento y se preocupan por el ruido, los horarios y las molestias.

Contratar una obra da miedo: a que se alargue, a que suba el presupuesto, a que quede mal. Cada publicación tiene que bajar ese miedo.

# Posicionamiento
Un solo equipo. Toda tu obra.

- Albañilería, electricidad, plomería y pintura con un mismo equipo.
- Plazos y precios claros antes de empezar.
- Trabajo prolijo, que se ve en el orden de la obra y en el resultado.

# Tono
Un arquitecto cercano que explica sin tecnicismos. Concreto, sobrio y seguro. Siempre de vos.

- Hablamos de tareas concretas, con frases cortas.
- Usamos números sólo cuando son reales: plazos, metros, ambientes.
- Evitamos los superlativos vacíos y las promesas que no podemos cumplir.

# Temas
- Obra en proceso: se trabaja ordenado y hay un equipo real.
- Antes y después: la prueba del resultado.
- Cuánto sale y plazos: ayuda a perder el miedo al presupuesto.
- Educación útil: qué hacer antes de una obra y errores comunes.
- Prueba social: lo que cuentan los clientes.
- Equipo y marca: quiénes hacen la obra.

El peso de cada tema se define en la ficha del mes.

# Ritmo
Cada semana: un reel, un carrusel e historias en dos días distintos. Es un ritmo pensado para sostenerlo. Si cambia, se actualiza en la ficha.

- Fotos y videos verticales, de obras propias.
- El antes y el después, desde el mismo ángulo.
- Permiso del cliente antes de mostrar su casa.

# Llamado a la acción
Mandanos una foto del espacio y te decimos cuánto sale.

Una sola acción por publicación. Las consultas se contestan dentro de la hora, en horario de trabajo.

# Cómo medimos
- Mensajes que llegan por WhatsApp.
- Consultas con zona, tipo de trabajo y presupuesto posible.
- Visitas, presupuestos enviados y trabajos cerrados.

Los seguidores y los me gusta son señales, no el objetivo. Una vez por mes revisamos qué publicaciones trajeron consultas.`;

  const FICHA_BASE = { objetivo: 'Conseguir consultas por WhatsApp de personas que quieran refaccionar o arreglar su casa, con trabajos de corto plazo.', reels: 1, carruseles: 1, historias: 2, actualizada: '' };
  const ficha = () => ({ ...FICHA_BASE, documento: DOCUMENTO, ...(C.Store.get('config', 'estrategia') || {}) });
  const guardarFicha = (cambios) => C.Store.guardar('config', { ...ficha(), ...cambios, id: 'estrategia' }, 0);

  const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  function textoRitmo(f = ficha()) {
    const p = [[f.reels, 'reel', 'reels'], [f.carruseles, 'carrusel', 'carruseles'], [f.historias, 'historia', 'historias']].filter((x) => x[0] > 0).map((x) => cuenta(...x));
    return p.length > 1 ? `${p.slice(0, -1).join(', ')} y ${p[p.length - 1]}` : p[0] || '';
  }
  const mesDe = (iso) => MESES[deISO(iso).getMonth()];
  const vencida = (f = ficha()) => !!f.actualizada && f.actualizada.slice(0, 7) < hoyISO().slice(0, 7);

  // texto simple: # título, ## subtítulo, - lista, línea en blanco separa párrafos. Todo entra como nodos de texto.
  function documento(texto) {
    const caja = el('article', { class: 'doc' });
    let parrafo = [], lista = null;
    const cerrar = () => { if (parrafo.length) caja.append(el('p', {}, parrafo.join(' '))); parrafo = []; lista = null; };
    String(texto || '').split('\n').forEach((linea) => {
      const t = linea.trim(); let m;
      if (!t) cerrar();
      else if ((m = /^(#{1,3})\s+(.*)$/.exec(t))) { cerrar(); caja.append(el(m[1].length === 1 ? 'h2' : 'h3', {}, m[2])); }
      else if ((m = /^[-*]\s+(.*)$/.exec(t))) { if (parrafo.length) cerrar(); if (!lista) { lista = el('ul'); caja.append(lista); } lista.append(el('li', {}, m[1])); }
      else { lista = null; parrafo.push(t); }
    });
    cerrar();
    if (!caja.firstChild) caja.append(el('p', { class: 'mu' }, 'El documento está vacío.'));
    return caja;
  }

  // ---------------------------------------------------------------- vista
  const S = { borrador: null, doc: null }; // lo que se está editando y todavía no se guardó
  const editando = () => !!S.borrador || S.doc !== null;

  function leer() {
    const f = ficha(), cfg = C.config();
    return { objetivo: f.objetivo, reels: f.reels, carruseles: f.carruseles, historias: f.historias, temas: cfg.pilares.map((p) => ({ ...p })), noDecir: cfg.frasesProhibidas.join('\n') };
  }

  function seccionFicha(repintar) {
    const f = ficha(), B = S.borrador || leer();
    const error = el('div', { class: 'error-txt', role: 'alert' });
    const guardar = el('button', { class: 'primary', type: 'button', disabled: !S.borrador && !vencida(f), onclick: enviar }, 'Guardar ficha');
    const descartar = el('button', { class: 'u', type: 'button', onclick: () => { S.borrador = null; repintar(); } }, 'Descartar');
    descartar.hidden = !S.borrador;
    const marcar = () => { S.borrador = B; guardar.disabled = false; descartar.hidden = false; };

    const objetivo = el('textarea', { rows: 3, maxlength: 400, oninput: () => { B.objetivo = objetivo.value; marcar(); } }); objetivo.value = B.objetivo;
    const numero = (clave, etiqueta) => {
      const i = el('input', { type: 'number', min: 0, max: 7, step: 1, inputmode: 'numeric', oninput: () => { B[clave] = i.value === '' ? '' : Math.max(0, Math.min(7, Math.round(+i.value) || 0)); marcar(); } });
      i.value = B[clave]; return campo(etiqueta, i);
    };
    const total = el('span', { class: 'pil-total' });
    const sumar = () => { const t = B.temas.reduce((s, p) => s + (+p.pct || 0), 0); total.textContent = `Suman ${t} %${t === 100 ? '' : '. Tienen que sumar 100.'}`; total.className = 'pil-total' + (t === 100 ? '' : ' mal'); return t; };
    const temas = el('div', { class: 'temas' });
    const filas = () => {
      temas.replaceChildren(...B.temas.map((p, i) => {
        const n = el('input', { type: 'text', value: p.nombre, maxlength: 40, 'aria-label': 'Nombre del tema', oninput: () => { p.nombre = n.value; marcar(); } });
        const pc = el('input', { type: 'number', min: 0, max: 100, value: p.pct, 'aria-label': `Peso de ${p.nombre || 'este tema'} en porcentaje`, oninput: () => { p.pct = +pc.value || 0; sumar(); marcar(); } });
        return el('div', { class: 'pil-fila' }, n, el('span', { class: 'pct' }, pc, el('span', { class: 'mu' }, '%')), el('button', { class: 'ib-tacho', type: 'button', 'aria-label': 'Eliminar el tema ' + p.nombre, onclick: () => { B.temas.splice(i, 1); filas(); marcar(); } }, C.icono('tacho')));
      })); sumar();
    };
    filas();
    const no = el('textarea', { rows: 4, placeholder: 'Una frase por línea', oninput: () => { B.noDecir = no.value; marcar(); } }); no.value = B.noDecir;

    function enviar() {
      error.textContent = '';
      if ([B.reels, B.carruseles, B.historias].some((x) => x === '')) { error.textContent = 'Completá cuántas piezas van por semana. Puede ser 0.'; return; }
      if (B.temas.some((p) => !p.nombre.trim())) { error.textContent = 'Hay un tema sin nombre.'; return; }
      if (sumar() !== 100) { error.textContent = 'Los temas tienen que sumar 100 %.'; return; }
      S.borrador = null;
      C.guardarConfig({ ...C.config(), pilares: B.temas.map((p) => ({ nombre: p.nombre.trim(), pct: +p.pct || 0 })), frasesProhibidas: B.noDecir.split('\n').map((s) => s.trim()).filter(Boolean) });
      guardarFicha({ objetivo: B.objetivo.trim(), reels: B.reels, carruseles: B.carruseles, historias: B.historias, actualizada: hoyISO() });
      aviso('Ficha guardada.'); repintar();
    }

    const d = f.actualizada && deISO(f.actualizada);
    return el('section', { class: 'ficha', 'aria-label': 'Ficha del mes' },
      el('div', { class: 'est-cab' }, el('h2', {}, `Ficha de ${MESES[deISO(hoyISO()).getMonth()]}`), el('span', { class: 'mu' }, d ? `Actualizada el ${d.getDate()} de ${MESES[d.getMonth()]}` : 'Con los valores iniciales')),
      vencida(f) ? el('p', { class: 'est-vieja', role: 'status' }, `Esta ficha es de ${mesDe(f.actualizada)}. Revisala antes de proponer ideas.`) : null,
      campo('Objetivo del mes', objetivo),
      el('fieldset', {}, el('legend', { class: 'lab' }, 'Por semana'), el('div', { class: 'ritmo' }, numero('reels', 'Reels'), numero('carruseles', 'Carruseles'), numero('historias', 'Días con historias'))),
      el('fieldset', {}, el('legend', { class: 'lab' }, 'Temas y su peso'), temas, el('div', { class: 'temas-pie' }, el('button', { class: 'u', type: 'button', onclick: () => { B.temas.push({ nombre: '', pct: 0 }); filas(); marcar(); } }, 'Agregar tema'), total)),
      campo('Qué no decir', no, 'Claude evita estas frases y el Chequeo las marca.'),
      error, el('div', { class: 'est-acc' }, guardar, descartar));
  }

  function seccionDocumento(repintar) {
    const cab = el('div', { class: 'est-cab' }, el('h2', {}, 'Estrategia'));
    const s = el('section', { class: 'hoja', 'aria-label': 'Documento de estrategia' }, cab);
    if (S.doc === null) {
      cab.append(el('button', { class: 'sec', type: 'button', onclick: () => { S.doc = ficha().documento; repintar(); } }, 'Editar'));
      s.append(documento(ficha().documento));
    } else {
      const t = el('textarea', { class: 'doc-ed', 'aria-label': 'Texto de la estrategia', oninput: () => { S.doc = t.value; } }); t.value = S.doc;
      s.append(el('p', { class: 'mu' }, 'Para dar formato: # título, ## subtítulo, - lista. Una línea en blanco separa párrafos.'), t,
        el('div', { class: 'est-acc' }, el('button', { class: 'primary', type: 'button', onclick: () => { guardarFicha({ documento: S.doc }); S.doc = null; aviso('Estrategia guardada.'); repintar(); } }, 'Guardar'),
          el('button', { class: 'u', type: 'button', onclick: () => { S.doc = null; repintar(); } }, 'Cancelar')));
    }
    return s;
  }

  const vista = (repintar) => el('div', { class: 'estrategia' }, seccionFicha(repintar), el('div', { class: 'est-doc' }, seccionDocumento(repintar),
    null));

  C.Estrategia = { ficha, textoRitmo, vencida, mesDe, documento, vista, editando };
})(window.CCG);
