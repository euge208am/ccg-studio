/* verfeed.js: cómo se va a ver la pieza en Instagram (inicio, perfil o historia). */
'use strict';
(function (C) {
  const { el, abrir } = C;
  const CUENTA = 'ccgconstruccionessas';
  const lamsDe = (p) => (p.pieza && p.pieza.laminas) || [];
  const mini = (p, lam, ancho) => C.Motor.miniatura({ ...lam, fmt: lam.fmt || p.pieza.formato || '4:5' }, ancho);
  const avatar = () => el('i', {}, 'CCG');

  // carrusel: una lámina a la vez, con flechas y puntos
  function visor(p, ancho) {
    const lams = lamsDe(p); let i = 0;
    const pantalla = el('div', { class: 'vf-pantalla' }), puntos = el('div', { class: 'vf-puntos' });
    const ant = el('button', { type: 'button', class: 'vf-flecha izq', 'aria-label': 'Lámina anterior', onclick: () => ir(i - 1) }, '‹');
    const sig = el('button', { type: 'button', class: 'vf-flecha der', 'aria-label': 'Lámina siguiente', onclick: () => ir(i + 1) }, '›');
    function ir(n) {
      i = Math.max(0, Math.min(lams.length - 1, n));
      pantalla.replaceChildren(mini(p, lams[i], ancho));
      puntos.replaceChildren(...(lams.length > 1 ? lams.map((_, k) => el('span', { class: k === i ? 'on' : '' })) : []));
      ant.hidden = i === 0; sig.hidden = i === lams.length - 1;
    }
    const caja = el('div', { class: 'vf-visor' }, pantalla, ant, sig);
    ir(0); return { caja, puntos, mover: (d) => ir(i + d) };
  }

  function inicio(p, v) {
    const texto = (p.caption || '').trim();
    return el('div', { class: 'vf-tel' }, el('div', { class: 'vf-cab' }, avatar(), el('b', {}, CUENTA)), v.caja, v.puntos,
      texto ? el('p', { class: 'vf-texto' }, el('b', {}, CUENTA), ' ', texto) : el('p', { class: 'vf-texto mu' }, 'Todavía no hay texto del posteo. Se escribe en la pestaña Posteo.'));
  }
  function perfil(p, ancho) {
    // la pieza abierta, junto con lo ya aprobado o subido, ordenado por fecha como en la cuenta
    const lista = C.posts().filter((x) => x.id !== p.id && x.tipo !== 'historia' && ['aprobado', 'subido'].includes(x.estado)).concat(p).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 12);
    const lado = Math.floor((ancho - 4) / 3), alto = Math.round(lado * 1.25);
    const celda = (x) => {
      const c = el('div', { class: 'vf-celda' + (x.id === p.id ? ' esta' : ''), style: `width:${lado}px;height:${alto}px`, title: x.titulo });
      const lam = lamsDe(x)[0];
      if (lam) { const m = mini(x, lam, lado); if ((lam.fmt || x.pieza.formato) === '9:16') m.style.marginTop = -Math.round((lado * 16 / 9 - alto) / 2) + 'px'; c.append(m); }
      else { const md = (x.media || []).map(C.medio).find(Boolean); if (md) c.append(el('img', { src: C.urlDe(md.thumbId || md.assetId), alt: '' })); }
      return c;
    };
    const vacias = Array.from({ length: Math.max(0, 9 - lista.length) }, () => el('div', { class: 'vf-celda vacia', style: `width:${lado}px;height:${alto}px` }));
    return el('div', { class: 'vf-tel' }, el('div', { class: 'vf-cab' }, avatar(), el('b', {}, CUENTA)), el('div', { class: 'vf-grilla' }, lista.map(celda), vacias),
      el('p', { class: 'mu', style: 'margin:10px 12px' }, 'La marcada es esta. Las demás son las aprobadas o subidas.'));
  }
  function historia(p, v) {
    return el('div', { class: 'vf-tel vf-historia' }, v.caja, el('div', { class: 'vf-historia-cab' }, avatar(), el('b', {}, CUENTA)), v.puntos);
  }

  C.verEnFeed = function (p) {
    if (!lamsDe(p).length) return;
    const esHistoria = p.tipo === 'historia';
    const ancho = esHistoria ? Math.max(200, Math.min(340, Math.floor((window.innerHeight - 220) * 9 / 16))) : Math.max(260, Math.min(360, Math.floor((window.innerHeight - 330) * 0.8)));
    const cuerpo = el('div', { class: 'vf' });
    let modo = 'inicio', v = null;
    const tabs = esHistoria ? null : el('div', { class: 'vf-tabs', role: 'tablist' }, [['inicio', 'En el inicio'], ['perfil', 'En el perfil']].map(([k, t]) => el('button', { type: 'button', role: 'tab', 'data-k': k, onclick: () => { modo = k; pintar(); } }, t)));
    const area = el('div');
    function pintar() {
      v = visor(p, ancho);
      area.replaceChildren(esHistoria ? historia(p, v) : modo === 'inicio' ? inicio(p, v) : perfil(p, ancho));
      if (tabs) [...tabs.children].forEach((b) => { const on = b.dataset.k === modo; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    }
    cuerpo.append(...[tabs, area].filter(Boolean)); pintar();
    const tecla = (e) => { if (e.key === 'ArrowLeft') v.mover(-1); else if (e.key === 'ArrowRight') v.mover(1); else return; e.preventDefault(); e.stopPropagation(); };
    document.addEventListener('keydown', tecla, true);
    abrir({ titulo: esHistoria ? 'Cómo se ve la historia' : 'Cómo se ve en Instagram', cuerpo, ancho: ancho + 64, onCerrar: () => document.removeEventListener('keydown', tecla, true) });
  };
})(window.CCG);
