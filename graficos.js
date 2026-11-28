/*
 * EV Range Lab — graficos.js
 * ------------------------------------------------------------------
 * Gráficos SVG propios, sin dependencias externas (funcionan sin conexión).
 *   EVRL.graficos.lineas(contenedor, config)   → gráfico de líneas / área
 *   EVRL.graficos.barrasH(contenedor, config)  → barras horizontales agrupadas
 *   EVRL.graficos.exportarPNG(svg, nombre, escala)
 *   EVRL.graficos.exportarSVG(svg, nombre)
 * Los colores se escriben como atributos (no variables CSS) para que
 * el SVG exportado sea idéntico al que se ve en pantalla.
 */
(function (raiz) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const TINTA = '#191919', TINTA2 = '#5f6672', REJILLA = '#e6e8ec', EJE = '#b9bec7', FONDO = '#ffffff';
  const FUENTE = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const nf = function (x, dec) {
    if (x === null || x === undefined || !isFinite(x)) return '—';
    return x.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };

  function el(tag, attrs, padre) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (padre) padre.appendChild(e);
    return e;
  }
  function texto(padre, x, y, t, attrs) {
    const e = el('text', Object.assign({ x: x, y: y, fill: TINTA2, 'font-size': 12, 'font-family': FUENTE }, attrs || {}), padre);
    e.textContent = t;
    return e;
  }

  /** Marcas de eje «bonitas» (1, 2, 2,5, 5 × 10ⁿ). */
  function marcas(min, max, n) {
    if (!(max > min)) { max = min + 1; }
    const bruto = (max - min) / (n || 5);
    const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const r = bruto / mag;
    const paso = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
    const ini = Math.floor(min / paso + 1e-9) * paso, fin = Math.ceil(max / paso - 1e-9) * paso;
    const out = [];
    for (let v = ini; v <= fin + paso * 1e-6; v += paso) out.push(Math.abs(v) < paso * 1e-9 ? 0 : v);
    return { valores: out, paso: paso, min: ini, max: fin };
  }
  function decimalesPaso(paso) { let d = 0; while (d < 4 && Math.abs(Math.round(paso * Math.pow(10, d)) - paso * Math.pow(10, d)) > 1e-6) d++; return d; }

  /** Reduce una serie larga para dibujarla (mantiene extremos locales). */
  function reducir(pts, maxPts) {
    if (pts.length <= maxPts) return pts;
    const cubo = Math.ceil(pts.length / (maxPts / 2));
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i += cubo) {
      let mn = pts[i], mx = pts[i];
      for (let j = i; j < Math.min(i + cubo, pts.length - 1); j++) {
        if (pts[j][1] < mn[1]) mn = pts[j];
        if (pts[j][1] > mx[1]) mx = pts[j];
      }
      if (mn[0] <= mx[0]) { out.push(mn); if (mx !== mn) out.push(mx); } else { out.push(mx); out.push(mn); }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /**
   * Gráfico de líneas.
   * config = { titulo, subtitulo, ejeX, ejeY, decX, decY, yMin, yMax, cero (incluir 0),
   *            series: [{ nombre, color, puntos: [[x,y],...], area, discontinua, marcadores, huecos: [indices] }],
   *            alto, nota }
   */
  function lineas(contenedor, cfg) {
    contenedor.innerHTML = '';
    const W = anchoDe(contenedor);
    const conLeyenda = cfg.series.length > 1 || cfg.leyenda;
    const ley = conLeyenda ? disponerLeyenda(cfg.series.map(function (s) { return s.nombre; }), W, 64) : { filas: 0, pos: [] };
    const H = (cfg.alto || (W < 520 ? 300 : 340)) + Math.max(0, ley.filas - 1) * 18 + (cfg.subtitulo && cfg.subtitulo.length * 6.3 > W - 84 ? 15 : 0);
    const subL = cfg.subtitulo ? partir(cfg.subtitulo, Math.floor((W - 84) / 6.3)) : [];
    const M = { izq: 64, der: 20, sup: 36 + subL.length * 16, inf: conLeyenda ? 52 + ley.filas * 18 : 48 };
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': cfg.titulo, xmlns: NS, 'font-family': FUENTE, style: 'display:block;max-width:100%;height:auto' }, contenedor);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: FONDO }, svg);
    texto(svg, M.izq, 20, cfg.titulo, { fill: TINTA, 'font-size': 15, 'font-weight': 600 });
    subL.forEach(function (l, i) { texto(svg, M.izq, 38 + i * 15, l, { 'font-size': 12 }); });

    const todos = [];
    cfg.series.forEach(function (s) { s.puntos.forEach(function (p) { if (isFinite(p[0]) && isFinite(p[1])) todos.push(p); }); });
    if (!todos.length) { texto(svg, W / 2, H / 2, 'Sin datos', { 'text-anchor': 'middle' }); return svg; }
    let xmin = Math.min.apply(null, todos.map(function (p) { return p[0]; })), xmax = Math.max.apply(null, todos.map(function (p) { return p[0]; }));
    let ymin = cfg.yMin != null ? cfg.yMin : Math.min.apply(null, todos.map(function (p) { return p[1]; }));
    let ymax = cfg.yMax != null ? cfg.yMax : Math.max.apply(null, todos.map(function (p) { return p[1]; }));
    if (cfg.cero) { ymin = Math.min(0, ymin); ymax = Math.max(0, ymax); }
    if (ymax - ymin < 1e-9) { ymin -= 1; ymax += 1; }
    if (xmax - xmin < 1e-12) { xmax = xmin + 1; }
    const tx = cfg.xCategorias ? { valores: cfg.xCategorias.map(function (c, i) { return i; }), paso: 1, min: xmin, max: xmax } : marcas(xmin, xmax, 6);
    const ty = marcas(ymin, ymax, 5);
    if (cfg.yMin == null) ymin = ty.min; if (cfg.yMax == null) ymax = ty.max;
    if (!cfg.xCategorias && cfg.xExacto === false) { xmin = tx.min; xmax = tx.max; }
    const iw = W - M.izq - M.der, ih = H - M.sup - M.inf;
    const sx = function (x) { return M.izq + (x - xmin) / (xmax - xmin) * iw; };
    const sy = function (y) { return M.sup + ih - (y - ymin) / (ymax - ymin) * ih; };
    const dx = cfg.decX != null ? cfg.decX : decimalesPaso(tx.paso), dy = cfg.decY != null ? cfg.decY : decimalesPaso(ty.paso);

    const g = el('g', {}, svg);
    ty.valores.forEach(function (v) {
      if (v < ymin - 1e-9 || v > ymax + 1e-9) return;
      el('line', { x1: M.izq, x2: M.izq + iw, y1: sy(v), y2: sy(v), stroke: Math.abs(v) < 1e-12 ? EJE : REJILLA, 'stroke-width': 1 }, g);
      texto(g, M.izq - 8, sy(v) + 4, nf(v, dy), { 'text-anchor': 'end' });
    });
    tx.valores.forEach(function (v) {
      if (v < xmin - 1e-9 || v > xmax + 1e-9) return;
      el('line', { x1: sx(v), x2: sx(v), y1: M.sup + ih, y2: M.sup + ih + 4, stroke: EJE }, g);
      texto(g, sx(v), M.sup + ih + 18, cfg.xCategorias ? cfg.xCategorias[v] : nf(v, dx), { 'text-anchor': 'middle' });
    });
    el('line', { x1: M.izq, x2: M.izq + iw, y1: M.sup + ih, y2: M.sup + ih, stroke: EJE }, g);
    texto(g, M.izq + iw / 2, M.sup + ih + 36, cfg.ejeX, { 'text-anchor': 'middle', fill: TINTA2 });
    const ty0 = texto(g, 0, 0, cfg.ejeY, { 'text-anchor': 'middle', transform: 'translate(16,' + (M.sup + ih / 2) + ') rotate(-90)' });
    ty0.setAttribute('x', 0); ty0.setAttribute('y', 0);

    // Series
    const dib = [];
    cfg.series.forEach(function (s) {
      const pts = reducir(s.puntos.filter(function (p) { return isFinite(p[0]) && isFinite(p[1]); }), 1600);
      if (!pts.length) return;
      const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + sx(p[0]).toFixed(2) + ',' + sy(p[1]).toFixed(2); }).join('');
      if (s.area) {
        const base = sy(Math.max(ymin, Math.min(ymax, 0 >= ymin ? Math.max(ymin, 0) : ymin)));
        el('path', { d: d + 'L' + sx(pts[pts.length - 1][0]).toFixed(2) + ',' + base + 'L' + sx(pts[0][0]).toFixed(2) + ',' + base + 'Z', fill: s.color, 'fill-opacity': 0.14, stroke: 'none' }, svg);
      }
      el('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.discontinua ? '6 4' : null }, svg);
      if (s.marcadores) {
        s.puntos.forEach(function (p, i) {
          if (!isFinite(p[1])) return;
          const hueco = s.huecos && s.huecos.indexOf(i) >= 0;
          el('circle', { cx: sx(p[0]), cy: sy(p[1]), r: 4.5, fill: hueco ? FONDO : s.color, stroke: hueco ? s.color : FONDO, 'stroke-width': 2 }, svg);
        });
      }
      dib.push({ s: s, pts: s.puntos.filter(function (p) { return isFinite(p[0]) && isFinite(p[1]); }) });
    });

    // Leyenda (texto en tinta; la marca de color identifica la serie)
    if (conLeyenda) {
      cfg.series.forEach(function (s, i) {
        const lx = ley.pos[i][0], ly = H - 14 - (ley.filas - 1 - ley.pos[i][1]) * 18;
        el('line', { x1: lx, x2: lx + 18, y1: ly - 4, y2: ly - 4, stroke: s.color, 'stroke-width': 3, 'stroke-dasharray': s.discontinua ? '5 3' : null }, svg);
        texto(svg, lx + 24, ly, s.nombre, { fill: TINTA });
      });
    }
    if (cfg.nota) texto(svg, W - M.der, H - 4, cfg.nota, { 'text-anchor': 'end', 'font-size': 10.5 });

    // Capa interactiva: cruz y tooltip
    const capa = el('g', { 'pointer-events': 'none', visibility: 'hidden', 'data-exportar': 'no' }, svg);
    const linea = el('line', { y1: M.sup, y2: M.sup + ih, stroke: '#8a909a', 'stroke-dasharray': '3 3' }, capa);
    const puntos = dib.map(function (o) { return el('circle', { r: 4.5, fill: o.s.color, stroke: FONDO, 'stroke-width': 2 }, capa); });
    const caja = el('g', {}, capa);
    const fondo = el('rect', { rx: 6, fill: '#ffffff', stroke: '#cfd3da' }, caja);
    const lineasTt = [];
    const zona = el('rect', { x: M.izq, y: M.sup, width: iw, height: ih, fill: 'transparent', 'data-exportar': 'no' }, svg);
    function mover(ev) {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) * W / r.width;
      const xv = xmin + (px - M.izq) / iw * (xmax - xmin);
      capa.setAttribute('visibility', 'visible');
      const filas = [];
      dib.forEach(function (o, k) {
        const p = cercano(o.pts, xv);
        if (!p) { puntos[k].setAttribute('visibility', 'hidden'); return; }
        puntos[k].setAttribute('visibility', 'visible');
        puntos[k].setAttribute('cx', sx(p[0])); puntos[k].setAttribute('cy', sy(p[1]));
        filas.push({ c: o.s.color, t: o.s.nombre + ': ' + nf(p[1], cfg.decTooltip != null ? cfg.decTooltip : Math.max(dy, 2)) + (cfg.unidadY ? ' ' + cfg.unidadY : ''), x: p[0] });
      });
      const xr = filas.length ? filas[0].x : xv;
      linea.setAttribute('x1', sx(xr)); linea.setAttribute('x2', sx(xr));
      while (lineasTt.length) caja.removeChild(lineasTt.pop());
      const cab = cfg.xCategorias ? cfg.xCategorias[Math.round(xr)] : (cfg.ejeX.split(' (')[0] + ': ' + nf(xr, Math.max(dx, cfg.decXTooltip || 0)) + (cfg.unidadX ? ' ' + cfg.unidadX : ''));
      const tx0 = texto(caja, 10, 18, cab, { fill: TINTA, 'font-weight': 600 }); lineasTt.push(tx0);
      filas.forEach(function (f, i) {
        lineasTt.push(el('circle', { cx: 14, cy: 33 + i * 17, r: 4, fill: f.c }, caja));
        lineasTt.push(texto(caja, 24, 37 + i * 17, f.t, { fill: TINTA }));
      });
      const anchoTt = Math.max(cab.length, Math.max.apply(null, filas.map(function (f) { return f.t.length + 3; }).concat([0]))) * 6.8 + 20;
      const altoTt = 26 + filas.length * 17;
      fondo.setAttribute('width', anchoTt); fondo.setAttribute('height', altoTt);
      let bx = sx(xr) + 12; if (bx + anchoTt > W - 4) bx = sx(xr) - anchoTt - 12;
      caja.setAttribute('transform', 'translate(' + bx + ',' + (M.sup + 4) + ')');
    }
    zona.addEventListener('pointermove', mover);
    zona.addEventListener('pointerdown', mover);
    zona.addEventListener('pointerleave', function () { capa.setAttribute('visibility', 'hidden'); });
    return svg;
  }

  /** Ancho real del contenedor (el gráfico se dibuja a tamaño real para que el texto sea legible). */
  function anchoDe(c) { const w = c.clientWidth || (c.parentNode && c.parentNode.clientWidth) || 820; return Math.max(320, Math.min(1400, Math.round(w))); }
  /** Coloca los elementos de la leyenda en filas que caben en el ancho disponible. */
  function disponerLeyenda(nombres, W, x0) {
    const pos = []; let x = x0, fila = 0;
    nombres.forEach(function (n) {
      const ancho = 34 + n.length * 6.6;
      if (x + ancho > W - 10 && x > x0) { fila++; x = x0; }
      pos.push([x, fila]); x += ancho;
    });
    return { filas: fila + 1, pos: pos };
  }
  /** Parte un texto en líneas de como máximo n caracteres. */
  function partir(txt, n) {
    const out = [];
    String(txt).split('\n').forEach(function (bloque) {
      let linea = '';
      bloque.split(' ').forEach(function (p) { if ((linea + ' ' + p).trim().length > n && linea) { out.push(linea); linea = p; } else linea = (linea + ' ' + p).trim(); });
      if (linea) out.push(linea);
    });
    return out;
  }

  function cercano(pts, x) {
    if (!pts.length) return null;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid][0] < x) lo = mid; else hi = mid; }
    return Math.abs(pts[lo][0] - x) <= Math.abs(pts[hi][0] - x) ? pts[lo] : pts[hi];
  }

  /**
   * Barras horizontales agrupadas.
   * config = { titulo, subtitulo, ejeX, categorias: [..], series: [{ nombre, color, valores: [..] }], dec, unidad }
   */
  function barrasH(contenedor, cfg) {
    contenedor.innerHTML = '';
    const nS = cfg.series.length, nC = cfg.categorias.length;
    const W = anchoDe(contenedor);
    const izq = Math.round(Math.min(300, Math.max(130, W * 0.32)));
    const etiquetas = cfg.categorias.map(function (c) { return partir(c, Math.floor((izq - 16) / 6.8)); });
    const altoBarra = 14, hueco = 2;
    const altoGrupo = Math.max(nS * (altoBarra + hueco) + 16, Math.max.apply(null, etiquetas.map(function (e) { return e.length; })) * 15 + 12);
    const ley = disponerLeyenda(cfg.series.map(function (s) { return s.nombre; }), W, 16);
    const M = { izq: izq, der: 56, sup: cfg.subtitulo ? 56 : 40, inf: 48 + ley.filas * 18 };
    const H = M.sup + M.inf + nC * altoGrupo;
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': cfg.titulo, xmlns: NS, 'font-family': FUENTE, style: 'display:block;max-width:100%;height:auto' }, contenedor);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: FONDO }, svg);
    texto(svg, 16, 20, cfg.titulo, { fill: TINTA, 'font-size': 15, 'font-weight': 600 });
    if (cfg.subtitulo) texto(svg, 16, 38, cfg.subtitulo, { 'font-size': 12 });
    const todos = []; cfg.series.forEach(function (s) { s.valores.forEach(function (v) { if (isFinite(v)) todos.push(v); }); });
    const t = marcas(Math.min(0, Math.min.apply(null, todos)), Math.max(0, Math.max.apply(null, todos)), 5);
    const iw = W - M.izq - M.der;
    const sx = function (x) { return M.izq + (x - t.min) / (t.max - t.min) * iw; };
    t.valores.forEach(function (v) {
      el('line', { x1: sx(v), x2: sx(v), y1: M.sup - 6, y2: H - M.inf, stroke: v === 0 ? EJE : REJILLA }, svg);
      texto(svg, sx(v), H - M.inf + 16, nf(v, decimalesPaso(t.paso)), { 'text-anchor': 'middle' });
    });
    texto(svg, M.izq + iw / 2, H - M.inf + 34, cfg.ejeX, { 'text-anchor': 'middle' });
    cfg.categorias.forEach(function (c, i) {
      const y0 = M.sup + i * altoGrupo;
      const lineasC = etiquetas[i];
      lineasC.forEach(function (lc, k) { texto(svg, M.izq - 10, y0 + altoGrupo / 2 - 4 + (k - (lineasC.length - 1) / 2) * 14, lc, { 'text-anchor': 'end', fill: TINTA }); });
      cfg.series.forEach(function (s, j) {
        const v = s.valores[i];
        if (!isFinite(v)) return;
        const y = y0 + 6 + j * (altoBarra + hueco);
        const x0 = sx(Math.min(0, v)), x1 = sx(Math.max(0, v));
        const r = el('rect', { x: x0, y: y, width: Math.max(1, x1 - x0), height: altoBarra, rx: 3, fill: s.color }, svg);
        const ti = el('title', {}, r); ti.textContent = s.nombre + ' — ' + String(c).replace('\n', ' ') + ': ' + nf(v, cfg.dec || 1) + (cfg.unidad ? ' ' + cfg.unidad : '');
        texto(svg, x1 + 6, y + altoBarra - 3, nf(v, cfg.dec || 1), { fill: TINTA, 'font-size': 11 });
      });
    });
    cfg.series.forEach(function (s, i) {
      const lx = ley.pos[i][0], ly = H - 14 - (ley.filas - 1 - ley.pos[i][1]) * 18;
      el('rect', { x: lx, y: ly - 10, width: 12, height: 12, rx: 3, fill: s.color }, svg);
      texto(svg, lx + 18, ly, s.nombre, { fill: TINTA });
    });
    return svg;
  }

  /**
   * Gráfico sencillo para la vista principal: tipografía grande, pocas marcas,
   * área suave y etiquetas en puntos clave.
   * config = { series: [{ nombre, color, puntos, area }], marcas: [{ x, y, texto, color }],
   *            fmtY(v), fmtX(v), yMin, yMax, alto, sufijoX }
   */
  function simple(contenedor, cfg) {
    contenedor.innerHTML = '';
    const W = anchoDe(contenedor), H = cfg.alto || (W < 480 ? 230 : 260);
    const M = { izq: W < 480 ? 46 : 56, der: 22, sup: 26, inf: 34 };
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': cfg.titulo || 'gráfico', xmlns: NS, 'font-family': FUENTE, style: 'display:block;max-width:100%;height:auto' }, contenedor);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: FONDO }, svg);
    const todos = []; cfg.series.forEach(function (s) { s.puntos.forEach(function (p) { if (isFinite(p[1])) todos.push(p); }); });
    if (!todos.length) return svg;
    const xmin = Math.min.apply(null, todos.map(function (p) { return p[0]; })), xmax0 = Math.max.apply(null, todos.map(function (p) { return p[0]; }));
    const xmax = cfg.xMax != null ? cfg.xMax : xmax0;
    let ymin = cfg.yMin != null ? cfg.yMin : Math.min.apply(null, todos.map(function (p) { return p[1]; }));
    let ymax = cfg.yMax != null ? cfg.yMax : Math.max.apply(null, todos.map(function (p) { return p[1]; }));
    if (ymax - ymin < 1e-9) { ymax = ymin + 1; }
    const ty = marcas(ymin, ymax, 4);
    if (cfg.yMin == null) ymin = ty.min; if (cfg.yMax == null) ymax = ty.max;
    const iw = W - M.izq - M.der, ih = H - M.sup - M.inf;
    const sx = function (x) { return M.izq + (x - xmin) / ((xmax - xmin) || 1) * iw; };
    const sy = function (y) { return M.sup + ih - (y - ymin) / (ymax - ymin) * ih; };
    const fy = cfg.fmtY || function (v) { return nf(v, decimalesPaso(ty.paso)); };
    const fx = cfg.fmtX || function (v) { return nf(v, 0) + (cfg.sufijoX || ''); };
    ty.valores.forEach(function (v) {
      if (v < ymin - 1e-9 || v > ymax + 1e-9) return;
      el('line', { x1: M.izq, x2: M.izq + iw, y1: sy(v), y2: sy(v), stroke: '#e8ebef', 'stroke-width': 1 }, svg);
      texto(svg, M.izq - 10, sy(v) + 5, fy(v), { 'text-anchor': 'end', 'font-size': 13, fill: '#7a818c' });
    });
    const nX = W < 480 ? 2 : 4;
    for (let i = 0; i <= nX; i++) {
      const xv = xmin + (xmax - xmin) * i / nX;
      texto(svg, sx(xv), H - 10, fx(xv), { 'text-anchor': i === 0 ? 'start' : (i === nX ? 'end' : 'middle'), 'font-size': 13, fill: '#7a818c' });
    }
    const dib = [];
    cfg.series.forEach(function (s, k) {
      const pts = reducir(s.puntos.filter(function (p) { return isFinite(p[1]); }), 700);
      if (!pts.length) return;
      const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1); }).join('');
      if (s.area) {
        const idg = 'g' + Math.random().toString(36).slice(2, 8);
        const defs = el('defs', {}, svg), lg = el('linearGradient', { id: idg, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        el('stop', { offset: 0, 'stop-color': s.color, 'stop-opacity': 0.28 }, lg); el('stop', { offset: 1, 'stop-color': s.color, 'stop-opacity': 0.03 }, lg);
        const base = sy(Math.max(ymin, Math.min(ymax, 0)));
        el('path', { d: d + 'L' + sx(pts[pts.length - 1][0]).toFixed(1) + ',' + base + 'L' + sx(pts[0][0]).toFixed(1) + ',' + base + 'Z', fill: 'url(#' + idg + ')' }, svg);
      }
      el('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': s.grosor || 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.discontinua ? '7 5' : null }, svg);
      dib.push({ s: s, pts: s.puntos.filter(function (p) { return isFinite(p[1]); }) });
    });
    (cfg.marcas || []).forEach(function (m) {
      el('circle', { cx: sx(m.x), cy: sy(m.y), r: 5.5, fill: m.color, stroke: '#fff', 'stroke-width': 2.5 }, svg);
      if (m.texto) {
        const ax = sx(m.x) < M.izq + 24 ? 'start' : (sx(m.x) > M.izq + iw - 24 ? 'end' : 'middle');
        texto(svg, sx(m.x), sy(m.y) - 12, m.texto, { 'text-anchor': ax, 'font-size': 13.5, 'font-weight': 650, fill: TINTA });
      }
    });
    if (cfg.series.length > 1) {
      const ley = disponerLeyenda(cfg.series.map(function (s) { return s.nombre; }), W, M.izq);
      cfg.series.forEach(function (s, i) {
        const lx = ley.pos[i][0] + 0, ly = 14 + ley.pos[i][1] * 16;
        el('line', { x1: lx, x2: lx + 16, y1: ly - 4, y2: ly - 4, stroke: s.color, 'stroke-width': 3 }, svg);
        texto(svg, lx + 21, ly, s.nombre, { fill: TINTA, 'font-size': 12 });
      });
    }
    // Interacción: punto y valor bajo el dedo o el ratón
    const capa = el('g', { 'pointer-events': 'none', visibility: 'hidden', 'data-exportar': 'no' }, svg);
    const linea = el('line', { y1: M.sup, y2: M.sup + ih, stroke: '#9aa1ab', 'stroke-dasharray': '3 3' }, capa);
    const circ = dib.map(function (o) { return el('circle', { r: 6, fill: o.s.color, stroke: '#fff', 'stroke-width': 2.5 }, capa); });
    const caja = el('g', {}, capa), fondo = el('rect', { rx: 7, fill: '#1d2433' }, caja), txt = texto(caja, 10, 19, '', { fill: '#fff', 'font-size': 13 });
    const zona = el('rect', { x: M.izq, y: 0, width: iw, height: H, fill: 'transparent', 'data-exportar': 'no' }, svg);
    function mover(ev) {
      const r = svg.getBoundingClientRect();
      const xv = xmin + ((ev.clientX - r.left) * W / r.width - M.izq) / iw * (xmax - xmin);
      capa.setAttribute('visibility', 'visible');
      const partes = []; let xr = xv;
      dib.forEach(function (o, k) {
        const p = cercano(o.pts, xv); if (!p) return; xr = p[0];
        circ[k].setAttribute('cx', sx(p[0])); circ[k].setAttribute('cy', sy(p[1]));
        partes.push((dib.length > 1 ? o.s.nombre + ': ' : '') + fy(p[1]));
      });
      linea.setAttribute('x1', sx(xr)); linea.setAttribute('x2', sx(xr));
      txt.textContent = fx(xr) + ' · ' + partes.join(' · ');
      const ancho = txt.textContent.length * 7 + 20;
      fondo.setAttribute('width', ancho); fondo.setAttribute('height', 28);
      let bx = sx(xr) + 10; if (bx + ancho > W - 4) bx = sx(xr) - ancho - 10;
      caja.setAttribute('transform', 'translate(' + Math.max(2, bx) + ',2)');
    }
    zona.addEventListener('pointermove', mover); zona.addEventListener('pointerdown', mover);
    zona.addEventListener('pointerleave', function () { capa.setAttribute('visibility', 'hidden'); });
    return svg;
  }

  // ---------------- Exportación ----------------
  function serializar(svg) {
    const copia = svg.cloneNode(true);
    copia.querySelectorAll('[data-exportar="no"]').forEach(function (n) { n.parentNode.removeChild(n); });
    copia.removeAttribute('style');
    const vb = svg.viewBox.baseVal;
    copia.setAttribute('width', vb.width); copia.setAttribute('height', vb.height);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(copia);
  }
  function descargar(blob, nombre) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function exportarSVG(svg, nombre) {
    descargar(new Blob([serializar(svg)], { type: 'image/svg+xml;charset=utf-8' }), nombre + '.svg');
  }
  /** PNG de alta resolución (escala 3 ≈ 2460 px de ancho, adecuado para la memoria impresa). */
  function exportarPNG(svg, nombre, escala) {
    escala = escala || 3;
    const vb = svg.viewBox.baseVal;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([serializar(svg)], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = function () {
      const c = document.createElement('canvas');
      c.width = vb.width * escala; c.height = vb.height * escala;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(function (b) { descargar(b, nombre + '.png'); }, 'image/png');
    };
    img.src = url;
  }

  raiz.EVRL = raiz.EVRL || {};
  raiz.EVRL.graficos = { simple: simple, lineas: lineas, barrasH: barrasH, exportarPNG: exportarPNG, exportarSVG: exportarSVG, descargar: descargar, nf: nf };
})(typeof self !== 'undefined' ? self : this);
