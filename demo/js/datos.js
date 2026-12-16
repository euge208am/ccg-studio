/* datos.js: capacidades de claude.ai, almacenamiento (posts / media / config) con autoguardado y subida de material. */
'use strict';
(function (C) {
  const { el, uid, copia, hoyISO, aISO, aviso } = C;

  // ---------------------------------------------------------------- capacidades (nunca bloquean el render)
  const cap = { db: null, user: null, sample: null, assets: null, downloads: null, mcp: null, listo: false };
  C.cap = cap;
  C.usuario = { nombre: '' };
  async function iniciarCapacidades() {
    if (!window.claude || !window.claude.use) { cap.listo = true; return; }
    const pedir = (n) => window.claude.use(n).catch(() => null);
    const [db, user, sample, assets, downloads, mcp] = await Promise.all(['db', 'user', 'sample', 'assets', 'downloads', 'mcp'].map(pedir));
    Object.assign(cap, { db, user, sample, assets, downloads, mcp, listo: true });
    if (user) {
      try {
        if (typeof user.name === 'string') C.usuario.nombre = user.name;
        else if (typeof user.id === 'function' && typeof user.profiles === 'function') {
          const id = await user.id(); const ps = id ? await user.profiles([id]) : null;
          const n = ps && ps[id] && ps[id].name; if (typeof n === 'string') C.usuario.nombre = n.split(' ')[0];
        }
      } catch (e) { /* sin nombre: se muestra Equipo */ }
    }
    if (!C.usuario.nombre) C.usuario.nombre = 'Equipo';
    Store.iniciar();
  }

  // ---------------------------------------------------------------- Store: una colección = documentos con id
  const estadoGuardado = { texto: '', cb: null };
  function marcarEstado() {
    const pendiente = Store.sucios.size > 0;
    let t;
    if (Store.modo === 'local') t = 'Sin conexión, se guarda en este navegador';
    else t = Store.error && pendiente ? 'No se guardó' : pendiente ? 'Guardando…' : 'Guardado';
    estadoGuardado.texto = t; estadoGuardado.cb && estadoGuardado.cb(t, Store.error);
  }
  const Store = {
    modo: 'local', datos: {}, subs: {}, abiertas: {}, cola: {}, pend: {}, sucios: new Set(), borrados: new Set(), error: false,
    iniciar() {
      this.modo = cap.db ? 'db' : 'local';
      // las colecciones ya abiertas se vuelven a abrir con el modo correcto
      const abiertas = Object.keys(this.abiertas); this.abiertas = {}; abiertas.forEach((c) => this._abrir(c)); marcarEstado();
    },
    _abrir(col) {
      if (this.abiertas[col]) return; this.abiertas[col] = true;
      if (this.modo === 'db') {
        cap.db.collection(col).onSnapshot((s) => {
          const nuevo = new Map(s.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
          for (const clave of this.sucios) { const [c, id] = clave.split('/'); if (c === col && this.datos[col]?.has(id)) nuevo.set(id, this.datos[col].get(id)); }
          for (const clave of this.borrados) { const [c, id] = clave.split('/'); if (c === col) nuevo.delete(id); }
          this.datos[col] = nuevo; this._emitir(col);
        }, () => aviso('No se pudieron leer los datos compartidos. Recargá la página.', 'error'));
      } else {
        let raw = {}; try { raw = JSON.parse(localStorage.getItem('ccg2:' + col) || '{}'); } catch (e) { raw = {}; }
        this.datos[col] = new Map(Object.entries(raw).map(([k, v]) => [k, { id: k, ...v }]));
        setTimeout(() => this._emitir(col), 0);
      }
    },
    sub(col, cb) { this._abrir(col); (this.subs[col] ||= []).push(cb); if (this.datos[col]) cb(this.lista(col)); },
    _emitir(col) { const l = this.lista(col); (this.subs[col] || []).forEach((cb) => cb(l)); },
    lista(col) { return [...(this.datos[col]?.values() || [])]; },
    get(col, id) { return this.datos[col]?.get(id); },
    guardar(col, obj, demora = 300) {
      const { id, ...resto } = copia(obj); const doc = { id, ...resto };
      (this.datos[col] ||= new Map()).set(id, doc); this._emitir(col);
      const clave = col + '/' + id; clearTimeout(this.pend[clave]); this.sucios.add(clave); this.borrados.delete(clave); marcarEstado();
      this.pend[clave] = setTimeout(() => { delete this.pend[clave]; this._escribir(col, id); }, demora);
    },
    _escribir(col, id) {
      const clave = col + '/' + id; const doc = this.datos[col]?.get(id); if (!doc) { this.sucios.delete(clave); marcarEstado(); return; }
      const { id: _i, ...resto } = doc;
      if (this.modo === 'db') {
        this.cola[clave] = (this.cola[clave] || Promise.resolve()).then(() => cap.db.doc(clave).set(copia(resto))).then(() => {
          if (this.datos[col]?.get(id) === doc) { this.sucios.delete(clave); this.error = false; marcarEstado(); }
        }).catch((e) => { this.error = true; marcarEstado(); aviso(e?.code === 'quota_exceeded' ? 'La base de datos está llena.' : 'No se pudo guardar. Probá de nuevo en un rato.', 'error'); });
      } else { this._guardarLocal(col); this.sucios.delete(clave); marcarEstado(); }
    },
    // lo que está esperando la demora de guardado se escribe ya (al cerrar o recargar la página)
    vaciar() { for (const clave of [...this.sucios]) { if (!this.pend[clave]) continue; clearTimeout(this.pend[clave]); delete this.pend[clave]; const [col, id] = clave.split('/'); this._escribir(col, id); } },
    _guardarLocal(col) {
      const todo = {}; for (const [k, v] of this.datos[col]) { const { id: _x, ...r } = v; todo[k] = r; }
      try { localStorage.setItem('ccg2:' + col, JSON.stringify(todo)); } catch (e) { aviso('Este navegador no tiene lugar para guardar más.', 'error'); }
    },
    borrar(col, id) {
      this.datos[col]?.delete(id); this._emitir(col); const clave = col + '/' + id; clearTimeout(this.pend[clave]); this.sucios.delete(clave);
      if (this.modo === 'db') { this.borrados.add(clave); (this.cola[clave] || Promise.resolve()).then(() => cap.db.doc(clave).delete()).then(() => this.borrados.delete(clave)).catch(() => { this.borrados.delete(clave); aviso('No se pudo borrar.', 'error'); }); }
      else this._guardarLocal(col);
    },
  };
  C.Store = Store; C.estadoGuardado = estadoGuardado;

  // ---------------------------------------------------------------- publicaciones
  const ESTADOS = [['idea', 'Idea'], ['diseno', 'En diseño'], ['revision', 'En revisión'], ['aprobado', 'Aprobado'], ['subido', 'Subido']];
  const TIPOS = [['reel', 'Reel'], ['carrusel', 'Carrusel'], ['historia', 'Historia']];
  // "post" (una sola foto) ya no se ofrece, pero las publicaciones viejas lo conservan
  const nombreTipo = (t) => (t === 'post' ? 'Post' : (TIPOS.find((x) => x[0] === t) || ['', t])[1]);
  const nombreEstado = (e) => (ESTADOS.find((x) => x[0] === e) || ['', e])[1];
  function nuevoPost(base = {}) {
    const p = { id: uid(), fecha: hoyISO(), tipo: 'carrusel', pilar: '', titulo: 'Publicación nueva', estado: 'idea', nota: '', media: [], pieza: null, caption: '', comentarios: [], historial: [], actualizado: Date.now(), ...base };
    Store.guardar('posts', p, 0); return p;
  }
  function guardarPost(p) { p.actualizado = Date.now(); Store.guardar('posts', p); }
  const posts = () => Store.lista('posts');
  const post = (id) => Store.get('posts', id);

  // ---------------------------------------------------------------- config (Base)
  const CONFIG_BASE = {
    driveFolderId: '',
    pilares: [{ nombre: 'Obra en proceso', pct: 25 }, { nombre: 'Antes y después', pct: 20 }, { nombre: 'Cuánto sale y plazos', pct: 20 }, { nombre: 'Educación útil', pct: 15 }, { nombre: 'Prueba social', pct: 10 }, { nombre: 'Equipo y marca', pct: 10 }],
    voz: 'Cercana, directa y sobria. Español rioplatense (vos). Frases cortas, de arquitecto cercano. Sin signos de exclamación, sin emojis, sin rayas largas.',
    frasesProhibidas: ['calidad y compromiso', 'el hogar de tus sueños', 'los mejores del mercado', 'trayectoria y experiencia'],
    recetasOff: [], reglas: 'Márgenes de 70 px. Un solo detalle coral. Máximo 2 colores de texto. Foto real de obra. Logo arriba a la izquierda.',
  };
  const config = () => ({ ...copia(CONFIG_BASE), ...(Store.get('config', 'base') || {}) });
  function guardarConfig(c) { Store.guardar('config', { ...c, id: 'base' }, 0); }

  // ---------------------------------------------------------------- material (media)
  const LIMITE = 32 * 1024 * 1024;
  const urlDe = (assetId) => (!assetId ? '' : (cap.assets && cap.assets.urlFor ? cap.assets.urlFor(assetId) : '') || '/_blob/' + assetId);
  const medios = () => Store.lista('media');
  const medio = (id) => Store.get('media', id);
  const cargarImg = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo leer la imagen.')); i.src = url; });
  function aJpeg(fuente, w, h, max, calidad = 0.82) {
    const k = Math.min(1, max / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(fuente, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', calidad));
  }
  // Lee un video y saca un póster: el cuadro a 0,5 s (si dura menos, a la mitad). Si el cuadro sale negro, prueba otros momentos.
  const esperarEvento = (obj, ev, ms) => new Promise((res) => { let ok = false; const f = () => { if (!ok) { ok = true; obj.removeEventListener(ev, f); res(true); } }; obj.addEventListener(ev, f); setTimeout(() => { if (!ok) { ok = true; obj.removeEventListener(ev, f); res(false); } }, ms); });
  async function irA(v, t) {
    v.currentTime = t; await esperarEvento(v, 'seeked', 3000);
    if (v.requestVideoFrameCallback) await new Promise((res) => { let h = false; v.requestVideoFrameCallback(() => { h = true; res(); }); setTimeout(() => { if (!h) res(); }, 800); });
    else await new Promise((res) => setTimeout(res, 200));
  }
  function brillo(c) {
    const g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 16) { s += d[i] + d[i + 1] + d[i + 2]; n += 3; } return n ? s / n : 0;
  }
  async function leerVideo(url, max = 480) {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('No se pudo leer el video. Probá con un MP4.')); });
    if (!isFinite(v.duration)) { // WebM grabado en el navegador: sin duración en el encabezado
      v.currentTime = 1e101; await new Promise((res) => { v.ontimeupdate = () => { v.ontimeupdate = null; res(); }; setTimeout(res, 2000); });
    }
    if (v.readyState < 2) await esperarEvento(v, 'loadeddata', 3000);
    const dur = isFinite(v.duration) ? v.duration : 2;
    const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight, 1)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(v.videoWidth * k)); c.height = Math.max(2, Math.round(v.videoHeight * k));
    let poster = null;
    for (const t of [Math.min(0.5, dur / 2), dur * 0.25, dur * 0.5, dur * 0.75, 0.05]) {
      await irA(v, Math.max(0, Math.min(t, Math.max(0, dur - 0.05))));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      poster = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
      if (brillo(c) > 6) break;
    }
    return { v, poster, ancho: v.videoWidth, alto: v.videoHeight, duracion: dur };
  }
  // Sube un archivo a assets y crea el registro de material. Lanza Error con un mensaje para mostrar.
  async function subirMaterial(file, { fecha, subidoPor, nombre, onPaso = () => {} } = {}) {
    if (!cap.assets) throw new Error('Para subir material hace falta abrir la herramienta desde su link en Claude, con permiso de edición.');
    const esVideo = /^video\//.test(file.type) || /\.(mp4|mov|webm)$/i.test(file.name);
    const esFoto = /^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!esVideo && !esFoto) throw new Error('Formato no admitido. Usá fotos JPG, PNG o WebP, o videos MP4, MOV o WebM.');
    if (file.size > LIMITE) throw new Error(`Pesa ${C.fmtMB(file.size)} y el máximo es 32 MB. ${esVideo ? 'Comprimilo o recortalo antes de subirlo.' : 'Reducí su tamaño antes de subirlo.'}`);
    const url = URL.createObjectURL(file);
    try {
      let ancho = 0, alto = 0, duracion = 0, thumb;
      if (esVideo) { const r = await leerVideo(url); ancho = r.ancho; alto = r.alto; duracion = r.duracion; thumb = r.poster; }
      else { const i = await cargarImg(url); ancho = i.naturalWidth; alto = i.naturalHeight; thumb = await aJpeg(i, ancho, alto, 480); }
      onPaso(0.35);
      const a = await cap.assets.upload(file.type ? file : new Blob([file], { type: esVideo ? 'video/mp4' : 'image/jpeg' }));
      onPaso(0.8);
      const t = thumb ? await cap.assets.upload(thumb) : null;
      const m = { id: uid(), assetId: a.id, thumbId: t ? t.id : '', posterV: esVideo ? 2 : 0, tipo: esVideo ? 'video' : 'foto', nombre: nombre || file.name, fecha: fecha || aISO(new Date(file.lastModified || Date.now())), ancho, alto, duracion, bytes: file.size, subidoPor: subidoPor || C.usuario.nombre || '', usadoEn: [] };
      Store.guardar('media', m, 0); onPaso(1); return m;
    } catch (e) {
      throw new Error(e && e.message ? e.message : 'No se pudo subir el archivo. Probá de nuevo.');
    } finally { URL.revokeObjectURL(url); }
  }
  // videos subidos antes del póster a 0,5 s: se rehace la miniatura una sola vez
  async function regenerarPoster(m) {
    if (!cap.assets || m.tipo !== 'video' || m.posterV === 2) return false;
    try {
      const r = await leerVideo(urlDe(m.assetId)); if (!r.poster) return false;
      const t = await cap.assets.upload(r.poster); const viejo = m.thumbId; m.thumbId = t.id; m.posterV = 2; if (!m.duracion) m.duracion = r.duracion; Store.guardar('media', m, 0);
      if (viejo) cap.assets.delete(viejo).catch(() => {}); return true;
    } catch (e) { m.posterV = 2; Store.guardar('media', m, 0); return false; }
  }
  async function borrarMaterial(m) {
    // quita del banco y de las publicaciones que lo usaban; el archivo en assets se borra sólo si la capacidad lo permite
    posts().forEach((p) => { if ((p.media || []).includes(m.id)) { p.media = p.media.filter((x) => x !== m.id); guardarPost(p); } });
    Store.borrar('media', m.id);
    if (cap.assets) { for (const id of [m.assetId, m.thumbId]) if (id) await cap.assets.delete(id).catch(() => {}); }
  }
  function borrarPost(p) {
    medios().forEach((m) => { if ((m.usadoEn || []).includes(p.id)) { m.usadoEn = m.usadoEn.filter((x) => x !== p.id); Store.guardar('media', m, 0); } });
    Store.borrar('posts', p.id);
  }
  function vincularMaterial(p, ids) {
    p.media = [...new Set([...(p.media || []), ...ids])]; guardarPost(p);
    ids.forEach((id) => { const m = medio(id); if (m && !(m.usadoEn || []).includes(p.id)) { m.usadoEn = [...(m.usadoEn || []), p.id]; Store.guardar('media', m, 0); } });
  }

  // ---------------------------------------------------------------- carga de piezas en miniaturas: fotos como objeto simple
  const fotoDe = (m, foco = { x: 0.5, y: 0.5 }, tratamiento = 'bn') => ({ src: urlDe(m.assetId), mediaId: m.id, foco, tratamiento });

  Object.assign(C, { ESTADOS, TIPOS, nombreEstado, nombreTipo, nuevoPost, guardarPost, posts, post, config, guardarConfig, CONFIG_BASE, urlDe, medios, medio, subirMaterial, regenerarPoster, borrarMaterial, borrarPost, vincularMaterial, fotoDe, LIMITE, iniciarCapacidades, cargarImg });
})(window.CCG);
