/* ia.js: pedidos a Claude (capacidad sample). Siempre con progreso, Cancelar y error entendible. */
'use strict';
(function (C) {
  const { sumarDias, lunesDe, hoyISO, nombreTipo } = C;

  const MENSAJES = {
    no_ia: 'Claude se activa cuando abrís la herramienta desde su link publicado en Claude. En este navegador no está disponible, pero podés cargar las ideas a mano.',
    not_granted: 'No diste permiso para usar Claude en esta herramienta. Si querés usarlo, abrí el link de nuevo y aceptá el permiso.',
    sampling_disabled: 'Claude no está disponible en esta cuenta.',
    rate_limited: 'Se alcanzó el límite de uso por ahora. Esperá un rato y probá de nuevo; no reintento solo.',
    session_expired: 'Venció tu sesión. Volvé a abrir la herramienta desde Claude.',
    invalid_json: 'Claude respondió en un formato que no pude leer. Probá de nuevo.',
    cancelled: 'Se canceló el pedido.',
    sin_opciones: 'Ninguna de las opciones pasó el Chequeo. Probá de nuevo o armala a mano.',
    prompt_too_large: 'Hay demasiada información para un solo pedido. Probá con una semana con menos material.',
  };
  const mensajeError = (e) => MENSAJES[e && e.code] || 'No se pudo completar el pedido. Probá de nuevo en un rato.';

  // Corre un pedido con cancelación. Devuelve {controlador} para el botón Cancelar.
  async function pedir(prompt, { signal, imagenes } = {}) {
    const s = C.cap.sample; if (!s) throw { code: 'no_ia' };
    let limites = null; try { limites = s.limits ? await s.limits() : null; } catch (e) { limites = null; }
    const opts = { signal, cache: false, modelTier: 'default' };
    if (imagenes && imagenes.length && limites && limites.images) opts.images = imagenes;
    return s.json(prompt, opts);
  }
  const hay = () => !!C.cap.sample;

  // ---------------------------------------------------------------- Proponer ideas para la semana (§5.1)
  async function miniBlob(m) {
    try { const r = await fetch(C.urlDe(m.thumbId || m.assetId)); return await r.blob(); } catch (e) { return null; }
  }
  async function proponerIdeas({ semana, signal }) {
    const cfg = C.config(), ficha = C.Estrategia.ficha(), ritmo = C.Estrategia.textoRitmo(ficha), hoy = hoyISO(), desde = sumarDias(semana, -28);
    const quiere = { reel: ficha.reels, carrusel: ficha.carruseles, historia: ficha.historias };
    const previas = C.posts().filter((p) => p.fecha >= desde && p.fecha < sumarDias(semana, 7)).sort((a, b) => a.fecha.localeCompare(b.fecha));
    // todo el material sirve (puede ser de hace meses): primero lo que no se usó, y dentro de eso lo más nuevo
    const usos = (m) => (m.usadoEn || []).length;
    const material = C.medios().sort((a, b) => (usos(a) - usos(b)) || b.fecha.localeCompare(a.fecha)).slice(0, 24);
    const vistas = material.filter((m) => m.tipo === 'foto').slice(0, 8);
    const prompt = [
      'TAREA: proponer_ideas',
      'Sos quien piensa el contenido de Instagram de CCG Construcciones (@ccgconstruccionessas), una constructora de casas de barrio. Proponé las publicaciones de la semana indicada siguiendo la estrategia.',
      `VOZ: ${cfg.voz}`,
      `FRASES Y TEMAS QUE NO HAY QUE DECIR: ${cfg.frasesProhibidas.join(' | ') || 'ninguno'}`,
      `OBJETIVO DEL MES: ${ficha.objetivo || 'sin definir'}`,
      `SEMANA: ${semana} a ${sumarDias(semana, 6)}`,
      `HOY: ${hoy}. Ninguna fecha puede ser anterior a hoy.`,
      `RITMO: reels=${quiere.reel} carruseles=${quiere.carrusel} historias=${quiere.historia}`,
      `Proponé exactamente ${ritmo}. Cada historia va en un día distinto.`,
      `PILARES: ${cfg.pilares.map((p) => p.nombre).join('|')}`,
      'PESO DE CADA PILAR: ' + cfg.pilares.map((p) => `${p.nombre} ${p.pct} %`).join(', '),
      'PUBLICACIONES DE LAS ÚLTIMAS 4 SEMANAS Y DE ESTA (fecha | tipo | pilar | título):',
      previas.length ? previas.map((p) => `- ${p.fecha} | ${nombreTipo(p.tipo)} | ${p.pilar || 'sin pilar'} | ${p.titulo}`).join('\n') : '- ninguna todavía',
      'MATERIAL DISPONIBLE (id | fecha | tipo | nombre | veces usado):',
      material.length ? material.map((m) => `- ${m.id} | ${m.fecha} | ${m.tipo} | ${m.nombre} | ${usos(m)}`).join('\n') : '- no hay material',
      `MATERIAL_IDS: ${material.map((m) => m.id).join(',')}`,
      vistas.length ? `IMÁGENES ADJUNTAS, en este orden: ${vistas.map((m) => m.id).join(', ')}` : '',
      'REGLAS: una sola idea por publicación. Equilibrá los pilares según su peso y lo ya publicado, sin repetir lo reciente. Tipo "reel", "carrusel" o "historia". Fecha dentro de la semana. El título es corto y firme (hasta 60 caracteres). La nota dice qué mostrar y qué decir en una o dos frases. No inventes precios, plazos, direcciones ni nombres de clientes. Voseo, sin exclamaciones, sin emojis, sin rayas largas. Cada publicación lleva en mediaIds de 1 a 4 ids de la lista de material (queda vacío sólo si no hay material). Para un reel preferí videos. Preferí los menos usados, y que el título y la nota coincidan con lo que se ve.',
      'Devolvé sólo JSON: {"propuestas":[{"fecha":"AAAA-MM-DD","tipo":"reel|carrusel|historia","pilar":"uno de PILARES","titulo":"","nota":"","mediaIds":[]}]}',
      'DOCUMENTO DE ESTRATEGIA:',
      String(ficha.documento || '').slice(0, 6000),
    ].join('\n');
    const blobs = (await Promise.all(vistas.map(miniBlob))).filter(Boolean);
    const r = await pedir(prompt, { signal, imagenes: blobs });
    const out = validarPropuestas(r, { semana, quiere, pilares: cfg.pilares.map((p) => p.nombre), medios: new Set(C.medios().map((m) => m.id)) });
    // si Claude dejó alguna sin material, se le sugiere uno (se puede quitar o cambiar antes de aceptar)
    const libres = material.filter((m) => !out.propuestas.some((p) => p.mediaIds.includes(m.id)));
    out.propuestas.forEach((p) => {
      if (p.mediaIds.length) return;
      let k = libres.findIndex((m) => m.tipo === (p.tipo === 'reel' ? 'video' : 'foto')); if (k < 0 && p.tipo === 'reel') k = libres.findIndex((m) => m.tipo === 'foto');
      if (k >= 0) p.mediaIds = [libres.splice(k, 1)[0].id];
    });
    return out;
  }
  // Validación propia: deja exactamente el ritmo pedido (recorta lo que sobra, completa lo que falta) y corrige las fechas.
  const RELLENO = { reel: ['Un recorrido por la obra', 'Mostrar en pocos segundos cómo va el trabajo.'], carrusel: ['Paso a paso de una obra', 'Una etapa por lámina, con fotos reales.'], historia: ['Hoy en la obra', 'Una foto del día y una frase corta.'] };
  function validarPropuestas(r, { semana, quiere, pilares, medios }) {
    const lista = r && Array.isArray(r.propuestas) ? r.propuestas : null; if (!lista) throw { code: 'invalid_json' };
    let corregidas = 0;
    // en la semana en curso no sirve proponer días que ya pasaron
    const hoy = hoyISO(), fin = sumarDias(semana, 6), desde = hoy > semana && hoy <= fin ? hoy : semana;
    const dias = []; for (let d = desde; d <= fin; d = sumarDias(d, 1)) dias.push(d);
    const orden = [1, 3, 0, 4, 2, 5, 6].filter((k) => k < dias.length).map((k) => dias[k]);
    const avisos = [], out = [], historias = new Set();
    const pilarDe = (p) => { let x = pilares.find((n) => C.norm(n) === C.norm(p)); if (!x) { x = pilares[out.length % (pilares.length || 1)] || ''; corregidas++; } return x; };
    Object.entries(quiere).forEach(([tipo, n]) => {
      if (tipo === 'historia' && n > dias.length) { avisos.push(`A esa semana le quedan ${dias.length} días, así que van ${dias.length} historias.`); n = dias.length; }
      const mias = lista.filter((p) => p && p.tipo === tipo && typeof p.titulo === 'string' && p.titulo.trim()).slice(0, n);
      if (mias.length < n) { avisos.push('Completé piezas que faltaban. Revisá su título y su nota.'); while (mias.length < n) mias.push({ tipo, titulo: RELLENO[tipo][0], nota: RELLENO[tipo][1] }); }
      mias.forEach((p) => {
        let fecha = typeof p.fecha === 'string' && p.fecha >= desde && p.fecha <= fin ? p.fecha : '';
        if (tipo === 'historia' && historias.has(fecha)) fecha = '';
        if (!fecha) { const usadas = new Set(out.map((x) => x.fecha)); fecha = orden.find((d) => !usadas.has(d) && !historias.has(d)) || orden.find((d) => tipo !== 'historia' || !historias.has(d)) || desde; if (p.fecha) corregidas++; }
        if (tipo === 'historia') historias.add(fecha);
        out.push({ fecha, tipo, pilar: pilarDe(p.pilar), titulo: p.titulo.trim().slice(0, 80), nota: String(p.nota || '').trim().slice(0, 400), mediaIds: (Array.isArray(p.mediaIds) ? p.mediaIds : []).filter((id) => medios.has(id)).slice(0, 4) });
      });
    });
    if (!out.length) throw { code: 'invalid_json' };
    out.sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (corregidas) avisos.push('Ajusté datos que no coincidían con lo pedido.');
    return { propuestas: out, avisos: avisos.join(' ') };
  }

  // ---------------------------------------------------------------- Generar opciones de pieza (§5.4)
  const RESUMEN_REGLAS = [
    'Formato 1080x1350 (4:5) o 1080x1920 (9:16). Márgenes de 70 px. Un solo detalle coral por pieza. Máximo 2 colores de texto. Logo arriba a la izquierda.',
    'Texto en dos niveles: línea serif en minúscula (2 a 5 palabras) y titular en mayúsculas (2 a 4 palabras). Apoyo opcional de una o dos frases.',
    'Foto real de obra: blanco y negro en edificios y fachadas, duotono miel para sumar color, color sólo si la foto es muy buena. Más fotos que bloques de color.',
    'Una serie no repite la misma composición. Carrusel: 1 gancho (promesa de 8 palabras o menos), 2 a 4 desarrollo (una idea por lámina), 1 prueba (foto o video real), 1 cierre (una sola acción, repetir @ccgconstruccionessas). Video: 1 o 2 láminas, de 3 a 8 s, se entiende sin sonido.',
    'Voseo, frases cortas, sin exclamaciones, sin emojis, sin rayas largas. Nunca inventar precios, plazos, años, teléfonos, direcciones ni nombres de clientes u obras.',
  ];
  const TRATAMIENTOS = ['bn', 'duotono', 'color'];
  const limpiaTxt = (s) => String(s == null ? '' : s).replace(/\p{Extended_Pictographic}/gu, '').replace(/[¡!]/g, '').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim();
  // palabras que no pueden quedar al final de una frase cortada ("la cocina de" no es una frase)
  const COLGANTES = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'e', 'a', 'al', 'en', 'con', 'para', 'por', 'que', 'se', 'su', 'sus', 'tu', 'tus', 'lo', 'mi', 'sin', 'sobre', 'como', 'más', 'muy']);
  function sinColgantes(s) { const p = s.split(' '); while (p.length > 1 && COLGANTES.has(C.norm(p[p.length - 1]))) p.pop(); return p.join(' '); }
  function recorta(s, max) {
    s = limpiaTxt(s); if (!max || s.length <= max) return s;
    const corte = s.slice(0, max + 1), k = corte.lastIndexOf(' '); return sinColgantes((k > max * 0.5 ? corte.slice(0, k) : s.slice(0, max)).replace(/[,.;:\s]+$/, '')).replace(/[,.;:\s]+$/, '');
  }
  // la marca va con el logo: "CCG" tipeado se saca del texto (@ccgconstruccionessas y #hashtags quedan)
  const quitarCCG = (s) => String(s || '').replace(/(^|[^\p{L}\p{N}@#_])ccg(?![\p{L}\p{N}])/giu, '$1').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
  // estados de obra que la idea no dice: si la nota habla de una etapa o un día, nada puede estar "terminado"
  function reglasEstado(post) {
    const idea = C.norm((post.nota || '') + ' ' + (post.titulo || ''));
    const etapa = /\bdia \d|\betapa|\bavance|en proceso|\bpaso|como va|va la |\bsemana \d|arranc|empez|obra gruesa|\blosa|estructura|cimient|\bhoy\b/.test(idea);
    const terminadoOk = /termin|final|listo|entreg|qued[oa]/.test(idea), antesOk = /antes y despues|antes\/despues/.test(idea);
    return (t) => { const n = C.norm(t); return (etapa && !terminadoOk && /termin|qued[oó]|entreg|\blist[oa]\b|finaliz|de cero a/.test(n)) || (!antesOk && /antes y despues/.test(n)); };
  }
  // si Claude nombra una composición por su id interno, se muestra su nombre
  const humano = (t) => C.Motor.RECETAS.filter((r) => r.id.includes('-')).reduce((x, r) => x.split(r.id).join(r.nombre.toLowerCase()), String(t || ''));
  const numero = (v, min, max, def) => { const n = Number(v); return isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

  function listaFotos(post) { return (post.media || []).map(C.medio).filter(Boolean); }
  function recetasPermitidas(cfg, hayFotos) { return C.Motor.RECETAS.filter((r) => !(cfg.recetasOff || []).includes(r.id) && (hayFotos || !r.foto)); }
  const capTxt = (r) => Object.entries(r.cap).map(([k, v]) => (typeof v === 'number' ? `${k} ${v}` : k === 'items' ? `items ${v[0]} a ${v[1]}` : '')).filter(Boolean).join(', ');
  function ultimasRecetas(excluir) {
    const out = []; C.posts().filter((p) => p.id !== excluir && p.pieza && p.pieza.laminas && p.pieza.laminas.length).sort((a, b) => b.fecha.localeCompare(a.fecha)).forEach((p) => p.pieza.laminas.forEach((l) => { if (out.length < 6) out.push(l.receta); }));
    return out;
  }
  async function fotosParaPrompt(medios) {
    const blobs = [];
    for (const m of medios.slice(0, 6)) {
      try { const r = await fetch(C.urlDe(m.tipo === 'video' ? m.thumbId : m.assetId)); const b = await r.blob(); const url = URL.createObjectURL(b); try { const i = await C.cargarImg(url); blobs.push(await new Promise((res) => { const k = Math.min(1, 768 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); c.toBlob(res, 'image/jpeg', 0.8); })); } finally { URL.revokeObjectURL(url); } } catch (e) { /* esa foto no se manda */ }
    }
    return blobs;
  }
  async function generarOpciones({ post, signal }) {
    const cfg = C.config(), medios = listaFotos(post), carr = post.tipo === 'carrusel';
    const permitidas = recetasPermitidas(cfg, medios.length > 0);
    const prompt = [
      'TAREA: generar_opciones',
      'Sos quien arma piezas de Instagram para CCG Construcciones (@ccgconstruccionessas), una constructora de casas de barrio. Armá 3 opciones distintas entre sí para la publicación indicada. Cada opción usa una composición (receta) diferente.',
      'REGLAS DE MARCA:\n' + RESUMEN_REGLAS.map((x) => '- ' + x).join('\n'),
      `VOZ: ${cfg.voz}`,
      `FRASES PROHIBIDAS: ${cfg.frasesProhibidas.join(' | ') || 'ninguna'}`,
      `PILAR: ${post.pilar || 'sin pilar'}`,
      `TIPO: ${carr ? 'carrusel' : post.tipo}`,
      post.tipo === 'historia' ? 'HISTORIA: pieza vertical 1080x1920 que se ve pocos segundos. Poco texto. Instagram tapa 250 px arriba y 340 abajo.' : '',
      `TITULO DE LA PUBLICACION: ${post.titulo}`,
      `PILAR: ${post.pilar || 'sin pilar'}`,
      `IDEA: ${(post.nota || '').trim() || post.titulo}`,
      'LA IDEA ES OBLIGATORIA: cada opción tiene que contar exactamente esa idea, con otra composición y otro enfoque, pero nunca otro tema. Si la idea habla de una etapa o de un día (ej: día 3, la losa, el avance), la pieza muestra una obra en proceso: no escribas "terminado", "quedó", "entregado" ni "antes y después" si la idea o la foto no lo muestran. No inventes estados de obra, plazos, cantidades ni logros.',
      'EL TITULAR Y LA LÍNEA SERIF TIENEN QUE SER ACORDES A LA FOTO de esa opción (mirá la imagen de su índice): describen lo que se ve y lo que dice la idea, no otra cosa.',
      'NO ESCRIBAS "CCG" en ningún texto: la marca va con el logo. Si hace falta nombrarla, usá @ccgconstruccionessas.',
      `FECHA: ${post.fecha}`,
      'RECETAS DISPONIBLES (id | nombre | necesita foto | límites de caracteres):',
      permitidas.map((r) => `- ${r.id} | ${r.nombre} | ${r.foto ? 'sí' : 'no'} | ${capTxt(r)}`).join('\n'),
      `RECETAS USADAS ÚLTIMAMENTE (no repetir): ${ultimasRecetas(post.id).join(', ') || 'ninguna'}`,
      `MATERIAL ELEGIDO (índice | tipo | nombre | orientación${medios.some((m) => m.tipo === 'video') ? ' | duración' : ''}):`,
      medios.length ? medios.map((m, i) => `${i} | ${m.tipo} | ${m.nombre} | ${m.ancho >= m.alto ? 'horizontal' : 'vertical'}${m.tipo === 'video' ? ' | ' + Math.round(m.duracion || 0) + ' s' : ''}`).join('\n') : 'ninguno: usá sólo recetas sin foto',
      `CANTIDAD_FOTOS: ${medios.length}`,
      carr ? 'CARRUSEL: cada opción lleva "laminas" con 5 o 6 láminas en este orden de roles: gancho, desarrollo (2 o 3), prueba, cierre. En cada lámina poné receta, fotoIndex (o videoIndex si usás un video), serif, titular, apoyo, items. El gancho es una promesa de 8 palabras o menos. El cierre invita a escribir por mensaje y repite @ccgconstruccionessas en etiqueta.' : 'UNA SOLA PIEZA por opción, sin "laminas".',
      'Todos los textos van en español rioplatense, sin exclamaciones, sin emojis, sin rayas largas. No inventes datos. El caption es el texto del posteo (hasta 400 caracteres, sin hashtags inventados de marcas, sin escribir "CCG").',
      'Devolvé sólo JSON: {"opciones":[{"receta":"id","tratamiento":"bn|duotono|color","foco":{"x":0.5,"y":0.5},"fotoIndex":0,"serif":"","titular":"","apoyo":"","etiqueta":"","items":[],"caption":"","laminas":[{"rol":"gancho|desarrollo|prueba|cierre","receta":"id","fotoIndex":0,"serif":"","titular":"","apoyo":"","etiqueta":"","items":[]}]}]}',
    ].join('\n');
    const imgs = await fotosParaPrompt(medios);
    const r = await pedir(prompt, { signal, imagenes: imgs });
    return validarOpciones(r, { post, medios, cfg, permitidas, carr });
  }

  // Validación propia. Corrige y avisa; si no hay nada usable, invalid_json.
  function validarOpciones(r, { post, medios, cfg, permitidas, carr }) {
    const lista = r && Array.isArray(r.opciones) ? r.opciones : null; if (!lista) throw { code: 'invalid_json' };
    const avisos = new Set(); const ids = new Set(permitidas.map((x) => x.id));
    const defecto = ids.has('foto-degrade') ? 'foto-degrade' : ids.has('cita-miel') ? 'cita-miel' : permitidas[0] && permitidas[0].id;
    if (!defecto) throw { code: 'invalid_json' };
    const prohib = (cfg.frasesProhibidas || []).map(C.norm).filter(Boolean);
    const inventa = reglasEstado(post);
    const campo = (v, max) => {
      const crudo = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(), plano = limpiaTxt(v), sin = quitarCCG(plano);
      let t = recorta(sin, max);
      if (t !== sin) avisos.add('Acorté textos que no entraban.');
      if (plano !== crudo) avisos.add('Saqué exclamaciones, emojis o rayas largas.');
      if (sin !== plano) avisos.add('Saqué "CCG" escrito: la marca va con el logo.');
      if (t && inventa(t)) { t = ''; avisos.add('Saqué un texto que mostraba la obra como terminada: la idea habla de una etapa.'); }
      if (prohib.some((f) => C.norm(t).includes(f))) { t = ''; avisos.add('Saqué una frase prohibida.'); }
      return t;
    };
    function lamina(o, extra = {}) {
      o = o && typeof o === 'object' ? o : {};
      let receta = typeof o.receta === 'string' ? o.receta : ''; if (!ids.has(receta)) { if (receta) avisos.add('Cambié una composición que no estaba disponible.'); receta = defecto; }
      const rc = C.Motor.receta(receta), cap = rc.cap;
      const idx = o.videoIndex != null ? o.videoIndex : o.fotoIndex; let k = Math.round(numero(idx, 0, Math.max(0, medios.length - 1), 0)); if (!medios[k]) k = 0;
      const m = medios[k];
      const fotoObj = () => (m ? { mediaId: m.id, tratamiento: TRATAMIENTOS.includes(o.tratamiento) ? o.tratamiento : (extra.tratamiento || 'bn'), foco: { x: numero(o.foco && o.foco.x, 0, 1, 0.5), y: numero(o.foco && o.foco.y, 0, 1, 0.5) }, ancho: m.ancho } : null);
      const f = rc.foto ? fotoObj() : null;
      const datos = { foto: f, serif: campo(o.serif, cap.serif), titular: campo(o.titular, cap.titular), apoyo: rc.campos.includes('apoyo') ? campo(o.apoyo, cap.apoyo) : '', etiqueta: rc.campos.includes('etiqueta') ? campo(o.etiqueta, cap.etiqueta) : '', items: [], fondo: o.fondo === 'tinta' ? 'tinta' : o.fondo === 'crema' ? 'crema' : undefined };
      if (receta === 'lista') {
        datos.items = (Array.isArray(o.items) ? o.items : []).map((t) => campo(t, cap.item)).filter(Boolean).slice(0, 5);
        // al cambiar la lista por una composición con foto, hay que darle la foto: sin ella la opción se descartaba entera
        if (datos.items.length < 3) { avisos.add('Una lista venía con menos de 3 ítems y la cambié de composición.'); receta = ids.has('foto-bloque') && m ? 'foto-bloque' : defecto; if (C.Motor.receta(receta).foto) datos.foto = fotoObj(); }
      }
      const nec = ['foto-degrade', 'foto-bloque', 'tira-miel', 'caja-crema', 'lista', 'agregado-a'].includes(receta);
      if (nec && !datos.titular) { datos.titular = campo(datos.serif || post.titulo, C.Motor.receta(receta).cap.titular || 36); datos.serif = datos.serif === datos.titular ? '' : datos.serif; avisos.add('Completé un titular que faltaba.'); }
      if (receta === 'cita-miel' && !datos.serif) datos.serif = campo(datos.titular || post.titulo, 150);
      if (receta === 'agregado-b' && !datos.titular) datos.titular = campo(datos.serif || post.titulo, 60);
      if (receta === 'cita-miel' || receta === 'agregado-a' || receta === 'agregado-b') { datos.foto = null; }
      return { receta, datos, rol: ['gancho', 'desarrollo', 'prueba', 'cierre'].includes(o.rol) ? o.rol : '' };
    }
    const opciones = lista.slice(0, 3).map((o) => {
      const base = lamina(o);
      const out = { receta: base.receta, datos: base.datos, caption: recorta(quitarCCG(o && o.caption), 600) };
      if (carr) {
        let ls = Array.isArray(o && o.laminas) ? o.laminas.slice(0, 8).map((x) => lamina(x, { tratamiento: base.datos.foto && base.datos.foto.tratamiento })) : [];
        if (ls.length < 3) { avisos.add('Claude armó menos de 3 láminas; sumá las que falten.'); if (!ls.length) ls = [{ ...base, rol: 'gancho' }]; }
        ls.forEach((x, i) => { if (!x.rol) x.rol = i === 0 ? 'gancho' : i === ls.length - 1 ? 'cierre' : 'desarrollo'; });
        ls[0].rol = 'gancho'; if (ls.length > 1) ls[ls.length - 1].rol = ls[ls.length - 1].rol === 'prueba' ? 'cierre' : ls[ls.length - 1].rol;
        out.laminas = ls;
      }
      return out;
    });
    if (!opciones.length) throw { code: 'invalid_json' };
    return { opciones, avisos: [...avisos].join(' ') };
  }

  // ---------------------------------------------------------------- Pedile a Claude: cambios sobre la pieza (§5.3)
  function resumenPieza(post) {
    const medios = listaFotos(post);
    return (post.pieza ? post.pieza.laminas : []).map((l, i) => ({ lamina: i + 1, rol: l.rol || '', receta: l.receta, serif: l.datos.serif || '', titular: l.datos.titular || '', apoyo: l.datos.apoyo || '', etiqueta: l.datos.etiqueta || '', items: l.datos.items || [], fotoIndex: l.datos.foto && l.datos.foto.mediaId ? Math.max(0, medios.findIndex((m) => m.id === l.datos.foto.mediaId)) : null, tratamiento: l.datos.foto ? l.datos.foto.tratamiento : null }));
  }
  async function editarPieza({ post, instruccion, signal }) {
    const cfg = C.config(), medios = listaFotos(post), permitidas = recetasPermitidas(cfg, medios.length > 0);
    const prompt = [
      'TAREA: editar_pieza',
      'Sos quien edita una pieza de Instagram de CCG Construcciones. Aplicá el pedido con los cambios mínimos necesarios sobre la pieza actual y devolvé sólo lo que cambia.',
      'REGLAS DE MARCA:\n' + RESUMEN_REGLAS.map((x) => '- ' + x).join('\n'),
      `VOZ: ${cfg.voz}`, `FRASES PROHIBIDAS: ${cfg.frasesProhibidas.join(' | ') || 'ninguna'}`,
      `TIPO: ${post.tipo}`, `TITULO: ${post.titulo}`, `IDEA: ${(post.nota || '').trim() || 'sin nota'}`,
      'RECETAS DISPONIBLES (id | nombre | límites de caracteres):', permitidas.map((r) => `- ${r.id} | ${r.nombre} | ${capTxt(r)}`).join('\n'),
      `CANTIDAD_FOTOS: ${medios.length}`,
      'PIEZA_JSON: ' + JSON.stringify(resumenPieza(post)),
      `INSTRUCCION: ${instruccion}`,
      'Si el pedido es acortar: reescribí cada frase completa y más corta, con sentido propio. Nunca cortes una frase a la mitad ni la dejes terminada en "de", "la", "y" o similares. No escribas "CCG".',
      'Devolvé sólo JSON: {"mensaje":"qué hiciste en una o dos frases","cambios":[{"lamina":1,"receta":"id opcional","serif":"","titular":"","apoyo":"","etiqueta":"","items":[],"rol":"opcional","tratamiento":"opcional","fotoIndex":0}],"agregar":[{"despues":1,"rol":"desarrollo","receta":"id","serif":"","titular":"","apoyo":"","items":[],"fotoIndex":0}],"quitar":[],"caption":"opcional"}. En cambios incluí sólo los campos que cambian.',
    ].join('\n');
    const imgs = await fotosParaPrompt(medios.slice(0, 3));
    const r = await pedir(prompt, { signal, imagenes: imgs });
    return validarCambios(r, { post, medios, cfg, permitidas });
  }
  function validarCambios(r, { post, medios, cfg, permitidas }) {
    if (!r || typeof r !== 'object') throw { code: 'invalid_json' };
    const n = post.pieza.laminas.length, ids = new Set(permitidas.map((x) => x.id)), avisos = new Set(); const prohib = (cfg.frasesProhibidas || []).map(C.norm).filter(Boolean);
    const campo = (v, max) => { let t = recorta(quitarCCG(v), max); if (prohib.some((f) => C.norm(t).includes(f))) { t = ''; avisos.add('Saqué una frase prohibida.'); } return t; };
    const parcial = (o, rc) => {
      const d = {}; const cap = (rc && rc.cap) || { serif: 150, titular: 60, apoyo: 110, etiqueta: 30, item: 44 };
      ['serif', 'titular', 'apoyo', 'etiqueta'].forEach((k) => { if (typeof o[k] === 'string') d[k] = campo(o[k], typeof cap[k] === 'number' ? cap[k] : 150); });
      if (Array.isArray(o.items)) d.items = o.items.map((t) => campo(t, 44)).filter(Boolean).slice(0, 5);
      if (o.tratamiento && TRATAMIENTOS.includes(o.tratamiento)) d.tratamiento = o.tratamiento;
      if (o.fotoIndex != null && medios.length) { const k = Math.round(numero(o.fotoIndex, 0, medios.length - 1, 0)); d.mediaId = medios[k].id; }
      if (o.rol && ['gancho', 'desarrollo', 'prueba', 'cierre'].includes(o.rol)) d.rol = o.rol;
      if (typeof o.receta === 'string' && ids.has(o.receta)) d.receta = o.receta; else if (o.receta) avisos.add('Ignoré una composición que no está disponible.');
      return d;
    };
    const cambios = (Array.isArray(r.cambios) ? r.cambios : []).map((o) => { const k = Math.round(Number(o && o.lamina)); if (!(k >= 1 && k <= n)) return null; return { lamina: k, ...parcial(o, C.Motor.receta(o.receta || post.pieza.laminas[k - 1].receta)) }; }).filter(Boolean).slice(0, 12);
    const agregar = (post.tipo !== 'historia' && Array.isArray(r.agregar) ? r.agregar : []).slice(0, 3).map((o) => { const d = parcial(o, C.Motor.receta(o.receta)); return { despues: Math.round(numero(o.despues, 0, n, n)), ...d, receta: d.receta || (medios.length ? 'foto-bloque' : 'lista') }; });
    const quitar = (Array.isArray(r.quitar) ? r.quitar : []).map((x) => Math.round(Number(x))).filter((x) => x >= 1 && x <= n).slice(0, 2);
    const caption = typeof r.caption === 'string' ? recorta(quitarCCG(r.caption), 600) : null;
    return { mensaje: humano(recorta(r.mensaje, 400)) || (cambios.length || agregar.length || quitar.length || caption ? 'Listo, apliqué el cambio.' : 'No encontré qué cambiar con ese pedido.'), cambios, agregar, quitar, caption, avisos: [...avisos].join(' ') };
  }
  C.IA = { quitarCCG, reglasEstado, hay, pedir, mensajeError, proponerIdeas, validarPropuestas, generarOpciones, validarOpciones, editarPieza, validarCambios, listaFotos, limpiaTxt, recorta };
})(window.CCG);
