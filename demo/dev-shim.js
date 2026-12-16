/* Modo desarrollo: si la página NO corre dentro de claude.ai (no existe window.claude), se arma un window.claude falso.
   db en localStorage, assets en IndexedDB (con blob URLs), downloads que abre la imagen en un diálogo,
   sample con respuestas de ejemplo (800 ms de demora) y mcp null (o simulado con ?mcp=1).
   Parámetros útiles: ?sindb (sin base compartida), ?sinia (sin Claude), ?iaerror=rate_limited|not_granted. */
(function () {
  if (window.claude) return;
  const q = new URLSearchParams(location.search);
  window.CCG_DEV = true;
  const esperar = (ms, signal) => new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej({ code: 'cancelled' }); });
  });
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };

  // ---- db
  const subs = {};
  const dbDatos = leer('shim:db', {});
  const guardarDb = () => localStorage.setItem('shim:db', JSON.stringify(dbDatos));
  const emitir = (col) => (subs[col] || []).forEach((cb) => cb({ docs: Object.entries(dbDatos).filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({ id: k.split('/')[1], data: () => JSON.parse(JSON.stringify(v)) })) }));
  const db = {
    collection: (col) => ({ onSnapshot(cb) { (subs[col] ||= []).push(cb); setTimeout(() => emitir(col), 0); return () => {}; } }),
    doc: (path) => ({
      async set(obj) { dbDatos[path] = obj; guardarDb(); await esperar(120); emitir(path.split('/')[0]); },
      async delete() { await esperar(120); delete dbDatos[path]; guardarDb(); emitir(path.split('/')[0]); },
    }),
  };

  window.addEventListener('storage', (e) => {
    if (e.key !== 'shim:db') return; const nuevo = leer('shim:db', {});
    Object.keys(dbDatos).forEach((k) => delete dbDatos[k]); Object.assign(dbDatos, nuevo); Object.keys(subs).forEach(emitir);
  });

  // ---- assets (IndexedDB)
  const urls = {};
  const abrirIdb = () => new Promise((res, rej) => { const r = indexedDB.open('ccg-shim', 1); r.onupgradeneeded = () => r.result.createObjectStore('blobs'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = async (modo, fn) => { const d = await abrirIdb(); return new Promise((res, rej) => { const t = d.transaction('blobs', modo); const out = fn(t.objectStore('blobs')); t.oncomplete = () => res(out.result); t.onerror = () => rej(t.error); }); };
  const assets = {
    async upload(blob) {
      if (blob.size > 32 * 1024 * 1024) throw { code: 'too_large', message: 'Pesa más de 32 MB.' };
      await esperar(150);
      const id = 'dev' + Math.random().toString(36).slice(2, 10);
      await tx('readwrite', (s) => s.put(blob, id));
      urls[id] = URL.createObjectURL(blob);
      return { id, url: urls[id], sizeBytes: blob.size, contentType: blob.type };
    },
    async list() { const ids = Object.keys(urls); return { assets: ids.map((id) => ({ id, url: urls[id] })), usage: {} }; },
    async delete(id) { await tx('readwrite', (s) => s.delete(id)); delete urls[id]; },
    urlFor: (id) => urls[id] || '',
  };
  const precargar = async () => {
    try { const d = await abrirIdb(); await new Promise((res) => { const t = d.transaction('blobs'); const s = t.objectStore('blobs'); const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { urls[cur.key] = URL.createObjectURL(cur.value); cur.continue(); } else res(); }; c.onerror = res; }); } catch (e) { /* sin IndexedDB */ }
  };

  // ---- downloads (demo): descarga real en el navegador
  const downloads = {
    async save({ filename, data }) {
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };

  // ---- sample (respuestas de ejemplo)
  function propuestas(prompt) {
    const sem = (prompt.match(/SEMANA: (\d{4}-\d{2}-\d{2})/) || [])[1] || new Date().toISOString().slice(0, 10);
    const pilares = ((prompt.match(/PILARES: (.*)/) || [])[1] || 'Obra en proceso|Antes y después|Educación útil').split('|').map((s) => s.trim());
    const sumar = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const q_ = prompt.match(/RITMO: reels=(\d+) carruseles=(\d+) historias=(\d+)/) || [0, 1, 1, 2];
    const videos = [...prompt.matchAll(/^- (\S+) \| [\d-]+ \| video \|/gm)].map((m) => m[1]), fotos = [...prompt.matchAll(/^- (\S+) \| [\d-]+ \| foto \|/gm)].map((m) => m[1]);
    const base = {
      reel: [['Un recorrido por la obra', 'Mostrar en pocos segundos cómo va el trabajo, etapa por etapa.'], ['El equipo en la obra', 'Clips cortos del equipo trabajando.']],
      carrusel: [['Tres cosas para revisar antes de ampliar', 'Lista corta con voz cercana, una idea por lámina.'], ['Antes y después de la cocina', 'Dos fotos del mismo ángulo, sin precios ni plazos.']],
      historia: [['Cómo va la losa', 'Una foto de la estructura y una frase sobre la etapa.'], ['Mandanos una foto de tu espacio', 'Invitar a escribir por mensaje, con una foto de una obra.'], ['Detalle de terminación', 'Un plano cerrado de una terminación prolija.']],
    };
    const dias = { reel: [2, 3], carrusel: [4, 5], historia: [0, 3, 1, 5, 6] };
    const out = []; let v = 0, f = 0;
    ['reel', 'carrusel', 'historia'].forEach((tipo, k) => {
      for (let i = 0; i < +q_[k + 1]; i++) {
        const [titulo, nota] = base[tipo][i % base[tipo].length];
        const mediaIds = tipo === 'reel' && videos.length ? [videos[v++ % videos.length]] : fotos.length ? [fotos[f++ % fotos.length]] : [];
        out.push({ fecha: sumar(sem, dias[tipo][i % dias[tipo].length]), tipo, pilar: pilares[out.length % pilares.length], titulo, nota, mediaIds });
      }
    });
    return { propuestas: out };
  }

  // ---- respuestas de ejemplo para Generar y Pedile a Claude.
  // Siguen la idea de la publicación y los nombres de las fotos: si la nota habla de una etapa o un día, nada sale "terminado";
  // "antes y después" sólo aparece si la idea lo pide; nunca se escribe "CCG" (la marca va con el logo).
  const TEMAS = [
    { id: 'losa', re: /losa|hormig|estructura|cimient|obra gruesa/, serif: ['así arrancó la losa', 'una etapa a la vez', 'donde empieza todo'], tit: ['Hormigón en marcha', 'Estructura firme', 'Etapa por etapa'], apoyo: ['Cada etapa se controla en obra antes de pasar a la siguiente.', 'Primero la base, después todo lo demás.', 'Lo que se ve terminado empieza acá.'], etq: 'Obra en proceso',
      pasos: [['paso uno', 'Armado de la losa', 'Se prepara y se controla el armado antes de hormigonar.'], ['paso dos', 'Hormigonado', 'Se vuelca de una vez para que la losa quede pareja.'], ['paso tres', 'Curado y control', 'Se espera el tiempo justo antes de seguir.']], items: ['Preparación del terreno', 'Armado de la estructura', 'Hormigonado y curado'], caption: 'Así arranca una losa: preparación, armado y hormigonado, una etapa a la vez y con seguimiento de obra. Escribinos por mensaje y vemos tu casa.' },
    { id: 'cocina', re: /cocina/, serif: ['la cocina en obra', 'una etapa por vez', 'paso a paso'], tit: ['Cocina en marcha', 'Así avanza la cocina', 'Obra en la cocina'], apoyo: ['Cada etapa se controla antes de pasar a la siguiente.', 'Primero las instalaciones, después los revestimientos.', 'Se avanza un paso por vez, con seguimiento de obra.'], etq: 'Obra en proceso',
      pasos: [['el punto de partida', 'Cómo arrancó', 'Obra en marcha, sin retoques.'], ['el proceso', 'Instalaciones y revestimientos', 'Se resuelve cada etapa en orden.'], ['lo que sigue', 'La próxima etapa', 'Se avanza con seguimiento.']], items: ['Instalaciones nuevas', 'Revestimientos', 'Mesada y terminaciones'], caption: 'Así avanza la cocina, etapa por etapa y con seguimiento de obra. Escribinos por mensaje y vemos tu casa.',
      fin: { serif: ['la cocina terminada', 'un ambiente nuevo', 'lista para usar'], tit: ['La cocina nueva', 'Cocina terminada', 'Así quedó la cocina'], apoyo: ['Cada detalle se resuelve en obra.', 'Se ve mejor cuando está terminada.', 'Terminaciones prolijas y mesada a nivel.'], pasos: [['la cocina', 'Así quedó', 'Terminaciones prolijas y mesada a nivel.'], ['los detalles', 'Cada terminación', 'Se revisa todo antes de entregar.'], ['el uso', 'Lista para usar', 'Un ambiente nuevo en la casa.']], items: ['Instalaciones nuevas', 'Revestimientos y mesada', 'Terminaciones y pintura'], caption: 'La cocina terminada: instalaciones, revestimientos y terminaciones prolijas. Escribinos por mensaje y vemos tu casa.' } },
    { id: 'ampliar', re: /ampli|crecer|mudarse/, serif: ['tu casa puede crecer', 'antes de ampliar', 'pensalo primero'], tit: ['Ampliar o mudarse', 'Crecer sin mudarte', 'Una casa más grande'], apoyo: ['Antes de decidir, mirá qué se puede hacer con lo que ya tenés.', 'Una ampliación bien pensada rinde más.', 'Se empieza por revisar el terreno y los planos.'], etq: 'Educación útil',
      pasos: [['primero', 'Revisá el terreno', 'Medidas, planos y lo que permite el barrio.'], ['después', 'Las instalaciones', 'Qué se puede aprovechar y qué hay que rehacer.'], ['por último', 'Las etapas', 'Se ordena la obra para vivir mientras se trabaja.']], items: ['El terreno y los planos', 'Las instalaciones existentes', 'Los tiempos de cada etapa'], caption: 'Ampliar o mudarse: tres cosas para pensar antes de decidir. Escribinos por mensaje y lo miramos juntos.' },
    { id: 'recorrido', re: /recorrido|visita guiada|casa terminada/, serif: ['un recorrido por la casa', 'ambiente por ambiente', 'así quedó'], tit: ['Recorrido por la casa', 'Ambiente por ambiente', 'Una casa terminada'], apoyo: ['Se entra por el frente y se camina cada espacio.', 'Cada ambiente tal como quedó.', 'Un recorrido corto, sin voz.'], etq: 'Casa terminada',
      pasos: [['la entrada', 'El frente', 'Se empieza por la entrada.'], ['adentro', 'Los ambientes', 'Se recorre cada espacio.'], ['al fondo', 'El patio', 'Se termina en el fondo de la casa.']], items: ['El frente', 'Los ambientes', 'El patio'], caption: 'Un recorrido corto por una casa terminada, ambiente por ambiente. Escribinos por mensaje y vemos tu casa.' },
    { id: 'equipo', re: /equipo|oficio|gente|trabajan/, serif: ['quienes hacen la obra', 'cada día en la obra', 'el equipo de siempre'], tit: ['El equipo en obra', 'Manos de oficio', 'Gente de obra'], apoyo: ['Cada día, la obra se cuida con las mismas manos.', 'Oficio y seguimiento en cada etapa.', 'Quienes están en obra son quienes la terminan.'], etq: 'Equipo y marca',
      pasos: [['en la obra', 'Cada mañana', 'Se revisa el plan del día antes de empezar.'], ['en equipo', 'Cada oficio', 'Albañiles, electricistas y pintores coordinados.'], ['al final', 'Cada detalle', 'Se entrega recorriendo la casa con vos.']], items: ['Albañilería y estructura', 'Instalaciones', 'Terminaciones'], caption: 'El equipo detrás de cada obra. Escribinos por mensaje y conocé cómo trabajamos.' },
    { id: 'termin', re: /termin|pintura|zocalo|detalle|frente|fachada/, serif: ['los detalles se van viendo', 'terminaciones en marcha', 'detalle por detalle'], tit: ['Terminaciones en marcha', 'Pintura en proceso', 'Detalles que importan'], apoyo: ['Zócalos, encuentros y pintura se resuelven al final de cada etapa.', 'Lo que no se nota es porque está bien hecho.', 'Cada detalle se revisa antes de seguir.'], etq: 'Obra en proceso',
      pasos: [['detalle uno', 'Zócalos a nivel', 'Se miden y se colocan al final.'], ['detalle dos', 'Encuentros prolijos', 'Donde se juntan dos materiales.'], ['detalle tres', 'Pintura pareja', 'Tres manos, siempre.']], items: ['Zócalos a nivel', 'Encuentros prolijos', 'Pintura pareja'], caption: 'Los detalles se resuelven al final de cada etapa: zócalos, encuentros y pintura. Escribinos por mensaje y vemos tu casa.',
      fin: { serif: ['los detalles se ven', 'así quedó el frente', 'lo que no se nota'], tit: ['Terminaciones prolijas', 'Pintura pareja', 'Detalles que importan'], apoyo: ['Zócalos a nivel, encuentros prolijos, pintura pareja.', 'Lo que no se nota es porque está bien hecho.', 'Cada detalle se ve cuando la obra termina.'] } },
    { id: 'cuanto', re: /cuanto|presupuesto|plazo|costo|precio/, serif: ['antes de pedir presupuesto', 'qué decidir primero', 'ordená tu obra'], tit: ['Planificá tu obra', 'Presupuesto claro', 'Decidí con tiempo'], apoyo: ['Con tres decisiones tomadas, el presupuesto sale más claro.', 'Primero qué querés hacer, después cuánto y cuándo.', 'Se empieza por una visita a la casa.'], etq: 'Cuánto sale y plazos',
      pasos: [['decisión uno', 'Qué se hace', 'Ampliar, refaccionar o construir.'], ['decisión dos', 'Qué se prioriza', 'Lo urgente primero, lo demás por etapas.'], ['decisión tres', 'Cómo se avanza', 'Etapas con seguimiento.']], items: ['Qué querés hacer', 'Qué es prioridad', 'Cómo se avanza por etapas'], caption: 'Tres decisiones para ordenar tu obra antes de pedir un presupuesto. Escribinos por mensaje y la miramos juntos.' },
  ];
  const TEMA_BASE = { id: 'base', serif: ['así trabajamos', 'una obra a la vez', 'lo que se ve y lo que no'], tit: ['Obra bien hecha', 'Etapa por etapa', 'Casa de barrio'], apoyo: ['Seguimiento de obra en cada etapa.', 'Cada obra se cuida de principio a fin.', 'Trabajo prolijo y a la vista.'], etq: 'Obra en proceso',
    pasos: [['primero', 'Entender la casa', 'Una visita para mirar qué hay.'], ['después', 'Ordenar la obra', 'Etapas claras y seguimiento.'], ['al final', 'Entregar prolijo', 'Se recorre la casa juntos.']], items: ['Visita a la casa', 'Etapas ordenadas', 'Entrega prolija'], caption: 'Así trabajamos: una obra a la vez y con seguimiento en cada etapa. Escribinos por mensaje y vemos tu casa.' };
  const linea = (p, k) => ((p.match(new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ': (.*)$', 'm')) || [])[1] || '').trim();
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'y', 'o', 'a', 'al', 'en', 'con', 'para', 'por', 'que', 'se', 'su', 'tu', 'lo', 'sin', 'mas', 'muy', 'como']);
  const cierra = (ws) => { const w = ws.slice(); while (w.length > 1 && STOP.has(norm(w[w.length - 1]).replace(/[^a-z]/g, ''))) w.pop(); return w.join(' '); };
  // acortar sin cortar a la mitad: se queda con la primera cláusula completa o con las primeras palabras sin dejar un conector colgando
  const acortar = (t, k) => {
    t = String(t || '').trim(); const ws = t.split(/\s+/).filter(Boolean); if (ws.length <= k) return t;
    const clausula = t.split(/[,;:.]\s+|\s+y\s+/)[0].trim(); if (clausula && clausula.split(/\s+/).length >= 2 && clausula.split(/\s+/).length <= k && clausula.length < t.length) return clausula.replace(/[,;:.]+$/, '');
    // sin puntuación: se corta antes de un conector (de, que, para, en...) para que la frase quede completa
    for (let j = Math.min(k, ws.length - 1); j >= 2; j--) { const sig = norm(ws[j]).replace(/[^a-z]/g, ''), ult = norm(ws[j - 1]).replace(/[^a-z]/g, ''); if (['de', 'del', 'que', 'para', 'en', 'con', 'antes', 'y', 'o'].includes(sig) && !STOP.has(ult)) return ws.slice(0, j).join(' ').replace(/[,;:.]+$/, ''); }
    return cierra(ws.slice(0, k)).replace(/[,;:.]+$/, '');
  };
  // contexto de una publicación: qué dice la idea y qué muestran las fotos (por su nombre)
  function contexto(prompt) {
    const idea = linea(prompt, 'IDEA'), titulo = linea(prompt, 'TITULO DE LA PUBLICACION') || linea(prompt, 'TITULO');
    const nombres = [...prompt.matchAll(/^\d+ \| (?:foto|video) \| ([^|]+) \|/gm)].map((m) => m[1].trim());
    const txt = norm(idea + ' ' + titulo), fotos = norm(nombres.join(' '));
    const etapa = /\bdia \d|\betapa|\bavance|en proceso|\bpaso|como va|va la |\bsemana \d|arranc|empez|obra gruesa|\blosa|estructura|cimient|\bhoy\b/.test(txt);
    const term = /termin|final|listo|entreg|qued[oa]/.test(txt) || (!etapa && /termin|final/.test(fotos));
    const antes = /antes y despues|antes\/despues|antes - despues/.test(txt);
    const dia = (txt.match(/\bdia (\d+)/) || [])[1] || '';
    let tema = TEMAS.find((t) => t.re.test(txt)) || TEMAS.find((t) => t.re.test(fotos)) || TEMA_BASE;
    const usaFin = !!tema.fin && term && !etapa;
    const v = usaFin ? { ...tema, ...tema.fin } : tema;
    const etq = antes ? 'Antes y después' : v.etq;
    return { tema: v, dia, etapa, term, antes, etq: etq.slice(0, 26), titulo, idea };
  }
  window.__shimGenerar = (prompt) => {
    const cx = contexto(prompt), tema = { ...cx.tema }, carr = linea(prompt, 'TIPO') === 'carrusel';
    if (cx.dia) { tema.serif = [`día ${cx.dia} de obra`, tema.serif[1], tema.serif[2]]; }
    const nFotos = +linea(prompt, 'CANTIDAD_FOTOS') || 0;
    const permitidas = [...prompt.matchAll(/^- ([a-z-]+) \|/gm)].map((m) => m[1]).filter((x, i, a) => a.indexOf(x) === i);
    const usadas = linea(prompt, 'RECETAS USADAS ÚLTIMAMENTE (no repetir)').split(',').map((x) => x.trim());
    const videos = [...prompt.matchAll(/^(\d+) \| video \|/gm)].map((m) => +m[1]), fotosIdx = [...prompt.matchAll(/^(\d+) \| foto \|/gm)].map((m) => +m[1]);
    const fIdx = (k) => (fotosIdx.length ? fotosIdx[k % fotosIdx.length] : 0);
    const ok = (r) => permitidas.includes(r);
    const pref = (lista) => { const l = lista.filter(ok); const nuevas = l.filter((r) => !usadas.includes(r)); return (nuevas.length >= 3 ? nuevas : [...nuevas, ...l.filter((r) => !nuevas.includes(r))]); };
    const conFoto = nFotos ? pref(['foto-degrade', 'caja-crema', 'tira-miel', 'foto-bloque']) : [];
    const tipografia = pref(['lista', 'cita-miel', 'agregado-a', 'agregado-b']);
    const listaIdea = /revisar|cosas|antes de|decidir/.test(norm(cx.idea + ' ' + cx.titulo));
    const orden = nFotos ? [conFoto[0], conFoto[1] || conFoto[0], listaIdea && ok('lista') ? 'lista' : (conFoto[2] || conFoto[0])] : [tipografia[0], tipografia[1] || tipografia[0], tipografia[2] || tipografia[0]];
    const trat = ['bn', 'duotono', 'bn'], focos = [{ x: 0.5, y: 0.4 }, { x: 0.4, y: 0.5 }, { x: 0.6, y: 0.45 }];
    const datosDe = (receta, v, extra = {}) => {
      const o = { receta, tratamiento: trat[v], foco: focos[v], fotoIndex: fIdx(v), serif: tema.serif[v], titular: tema.tit[v], apoyo: tema.apoyo[v], etiqueta: cx.etq, items: [], ...extra };
      if (receta === 'lista') { o.items = tema.items; o.serif = tema.serif[v]; }
      if (receta === 'cita-miel') { o.serif = tema.apoyo[v].replace(/\.$/, '').toLowerCase(); o.etiqueta = '@ccgconstruccionessas'; }
      if (receta === 'agregado-a') { const w = tema.tit[v].split(' '); w[w.length - 1] = '*' + w[w.length - 1].toLowerCase() + '*'; o.titular = w.join(' '); }
      if (receta === 'agregado-b') o.titular = tema.serif[v];
      return o;
    };
    const opciones = [0, 1, 2].map((v) => {
      const receta = orden[v], base = { ...datosDe(receta, v), caption: cx.dia ? `Día ${cx.dia} de obra. ${tema.caption}` : tema.caption };
      if (!carr) return base;
      const laminas = [];
      laminas.push({ rol: 'gancho', ...datosDe(nFotos ? (conFoto[v] || 'foto-degrade') : (ok('agregado-a') ? 'agregado-a' : 'cita-miel'), v), titular: tema.tit[v], serif: tema.serif[v] });
      tema.pasos.slice(0, v === 1 ? 2 : 3).forEach((p, i) => {
        const r = (i === 1 && ok('lista') && v !== 2) ? 'lista' : (nFotos ? (i % 2 ? 'caja-crema' : 'foto-bloque') : 'cita-miel');
        laminas.push({ rol: 'desarrollo', receta: ok(r) ? r : (nFotos ? 'foto-bloque' : 'cita-miel'), tratamiento: trat[(v + i) % 3], foco: focos[(v + i) % 3], fotoIndex: fIdx(i + 1 + v), serif: p[0], titular: p[1], apoyo: p[2], etiqueta: '', items: tema.items });
      });
      laminas.push({ rol: 'prueba', receta: nFotos ? 'foto-degrade' : 'cita-miel', tratamiento: 'bn', foco: focos[v], ...(videos.length ? { videoIndex: videos[0] } : { fotoIndex: fIdx(v + 2) }), serif: 'obra real', titular: videos.length ? 'Así se ve en obra' : 'Obra real', apoyo: 'Fotos reales de una obra en marcha.', etiqueta: '' });
      laminas.push({ rol: 'cierre', receta: ok('cita-miel') ? 'cita-miel' : 'agregado-b', serif: 'mandanos una foto de tu casa y la miramos juntos', titular: 'mandanos una foto de tu casa y la miramos juntos', etiqueta: '@ccgconstruccionessas', items: [] });
      return { ...base, laminas };
    });
    return { opciones };
  };
  const NOMBRE_REC = { 'foto-degrade': 'Foto completa', 'foto-bloque': 'Foto arriba, bloque tinta', 'tira-miel': 'Tira miel con título vertical', 'caja-crema': 'Caja crema sobre foto', lista: 'Sólo tipografía con lista', 'cita-miel': 'Cita sobre miel', 'agregado-a': 'Frase grande, sans', 'agregado-b': 'Frase grande, serif' };
  window.__shimEditar = (prompt) => {
    let pieza = []; try { pieza = JSON.parse(linea(prompt, 'PIEZA_JSON')); } catch (e) { pieza = []; }
    const inst = linea(prompt, 'INSTRUCCION').toLowerCase(), n = pieza.length, nFotos = +linea(prompt, 'CANTIDAD_FOTOS') || 0;
    const permitidas = [...prompt.matchAll(/^- ([a-z-]+) \|/gm)].map((m) => m[1]);
    if (/corto|acort|menos texto|resum|breve/.test(inst)) {
      // cada frase se reescribe completa y más corta: nunca queda cortada a la mitad
      const cambios = pieza.filter((l) => l.receta !== 'cita-miel').map((l) => ({ lamina: l.lamina, apoyo: '', titular: String(l.titular || '').split(/\s+/).filter(Boolean).length > 5 ? acortar(l.titular, 5) : l.titular, serif: String(l.serif || '').split(/\s+/).filter(Boolean).length > 6 ? acortar(l.serif, 6) : l.serif, items: (l.items || []).slice(0, 3).map((t) => acortar(t, 5)) }));
      return { mensaje: 'Acorté los textos: saqué el apoyo y dejé frases completas, más cortas.', cambios, agregar: [], quitar: [] };
    }
    if (/portada|primera|inicio/.test(inst)) {
      const ciclo = ['foto-degrade', 'caja-crema', 'tira-miel', 'foto-bloque'].filter((r) => permitidas.includes(r)); const act = pieza[0] ? pieza[0].receta : '';
      const nueva = nFotos ? ciclo[(ciclo.indexOf(act) + 1) % ciclo.length] : (act === 'cita-miel' ? 'agregado-b' : 'cita-miel');
      return { mensaje: 'Probé otra portada con la composición ' + (NOMBRE_REC[nueva] || nueva) + ' y la misma foto.', cambios: [{ lamina: 1, receta: nueva, tratamiento: pieza[0] && pieza[0].tratamiento === 'bn' ? 'duotono' : 'bn' }], agregar: [], quitar: [] };
    }
    if (/sum|agreg|otra l[aá]mina|una m[aá]s/.test(inst)) {
      return { mensaje: 'Sumé una lámina de desarrollo antes del cierre.', cambios: [], agregar: [{ despues: Math.max(1, n - 1), rol: 'desarrollo', receta: nFotos ? 'foto-bloque' : 'cita-miel', serif: 'un detalle más', titular: 'Se ve en los detalles', apoyo: 'Cada terminación se revisa antes de entregar.', fotoIndex: 0 }], quitar: [] };
    }
    if (/duotono/.test(inst)) return { mensaje: 'Pasé las fotos a duotono miel.', cambios: pieza.filter((l) => l.tratamiento).map((l) => ({ lamina: l.lamina, tratamiento: 'duotono' })), agregar: [], quitar: [] };
    if (/blanco y negro|bn|b\/n/.test(inst)) return { mensaje: 'Pasé las fotos a blanco y negro.', cambios: pieza.filter((l) => l.tratamiento).map((l) => ({ lamina: l.lamina, tratamiento: 'bn' })), agregar: [], quitar: [] };
    if (/sac[aá]|quit[aá]|borr[aá]/.test(inst) && n > 2) return { mensaje: 'Saqué la lámina anterior al cierre.', cambios: [], agregar: [], quitar: [n - 1] };
    return { mensaje: 'No encontré qué cambiar con ese pedido. En el modo de prueba entiendo: más corto, otra portada, sumar lámina, duotono, blanco y negro o sacar una lámina.', cambios: [], agregar: [], quitar: [] };
  };


  // ---- guion y edición de reels: siguen el título y la idea del reel
  window.__shimGuion = (prompt) => {
    const cx = contexto(prompt), tema = cx.tema, titulo = (cx.titulo || '').replace(/^[^:]*:\s*/, '').trim() || tema.tit[0];
    const escenas = [
      { que: 'Plano general, de lejos y con buena luz, sin gente tapando', texto: acortar(titulo, 6).slice(0, 40), dur: 3 },
      ...tema.pasos.map((p, i) => ({ que: ['Detalle cerrado de lo que se ve en la obra', 'Plano medio, con el movimiento natural del lugar', 'Panorámica lenta de lo que se muestra'][i], texto: p[1], dur: 4 })),
      { que: 'Cierre en la entrada, con calma', texto: 'Escribinos y vemos tu casa', dur: 3 },
    ];
    return { escenas, caption: tema.caption };
  };
  window.__shimEditarReel = (prompt) => {
    let reel = {}; try { reel = JSON.parse(linea(prompt, 'REEL_JSON')); } catch (e) { reel = {}; }
    const inst = linea(prompt, 'INSTRUCCION').toLowerCase(), textos = reel.textos || [], guion = reel.guion || [];
    const pal = (t, k) => acortar(t, k);
    if (/corto|acort|menos|resum|breve/.test(inst)) return { mensaje: 'Acorté los textos en pantalla a lo esencial, con frases completas.', textos: textos.map((x) => ({ n: x.n, texto: pal(x.texto, x.estilo === 'serif' ? 4 : 3) })), guion: guion.map((s) => ({ n: s.n, texto: pal(s.texto, 3) })) };
    if (/t[ií]tulo|titular|otro/.test(inst)) { const i = textos.findIndex((x) => x.estilo === 'titular'); if (i >= 0) return { mensaje: 'Probé otro titular, más directo.', textos: [{ n: textos[i].n, texto: ['Obra a la vista', 'Así se construye', 'Etapa por etapa'][(textos[i].texto || '').length % 3] }] }; return { mensaje: 'Todavía no hay un titular para cambiar.', textos: [] }; }
    if (/guion|gui[oó]n|escena/.test(inst)) return { ...window.__shimGuion(prompt), mensaje: 'Armé un guion nuevo con cuatro escenas y un cierre.' };
    return { mensaje: 'No encontré qué cambiar con ese pedido. En el modo de prueba entiendo: más corto, otro título o armar un guion.', textos: [] };
  };

  const sample = {
    async json(prompt, opts = {}) {
      await esperar(800, opts.signal);
      if (q.get('iaerror')) throw { code: q.get('iaerror') };
      if (/TAREA: proponer_ideas/.test(prompt)) return propuestas(prompt);
      if (/TAREA: generar_opciones/.test(prompt)) return window.__shimGenerar(prompt);
      if (/TAREA: editar_pieza/.test(prompt)) return window.__shimEditar(prompt);
      if (/TAREA: proponer_guion/.test(prompt)) return window.__shimGuion(prompt);
      if (/TAREA: editar_reel/.test(prompt)) return window.__shimEditarReel(prompt);
      throw { code: 'invalid_json' };
    },
    async limits() { return { images: true }; },
  };

  // ---- mcp simulado, sólo con ?mcp=1
  const mcp = {
    async callTool(server, tool, input) {
      await esperar(300);
      const hoy = new Date().toISOString().slice(0, 10);
      if (tool === 'get_file_metadata') return { payload: { id: input.fileId || 'x', name: 'Obras CCG (simulada)', mimeType: 'application/vnd.google-apps.folder' } };
      if (tool === 'search_files') return { payload: { files: [
        { id: 'sim-1', name: '2026-12-10', mimeType: 'application/vnd.google-apps.folder' },
        { id: 'sim-2', name: 'frente.jpg', mimeType: 'image/jpeg', createdTime: hoy + 'T10:00:00Z', parents: ['sim-1'] },
      ] } };
      throw { code: 'tool_error', message: 'La descarga simulada no está implementada.' };
    },
  };

  const caps = {
    db: q.has('sindb') ? null : db,
    user: { name: 'Eugenia', isOwner: async () => true, canEdit: async () => true },
    sample: q.has('sinia') ? null : sample,
    assets, downloads,
    mcp: q.has('mcp') ? mcp : null,
  };
  const listo = precargar();
  window.claude = { use: async (n) => { await listo; return caps[n] ?? null; } };
})();
