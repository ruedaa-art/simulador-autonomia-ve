/*
 * EV Range Lab — coche.js
 * ------------------------------------------------------------------
 * Ilustración esquemática (vista lateral) de cada tipo de carrocería.
 * No reproduce el diseño exacto de ningún modelo: es un dibujo genérico
 * de berlina, compacto o SUV con el color del vehículo en la aplicación.
 * Si existe una foto con licencia en img/<id>.jpg, la app la usa en su lugar.
 */
(function (raiz) {
  'use strict';

  // Geometría de cada carrocería (coordenadas en un lienzo de 620 × 250)
  const FORMAS = {
    berlina:  { x0: 38, x1: 586, suelo: 198, cintura: 146, capo: 138, techo: 84, parabrisas: 210, techoIni: 300, techoFin: 360, trasera: 548, colaSuave: true, ruedas: [150, 470], r: 41 },
    compacto: { x0: 52, x1: 566, suelo: 200, cintura: 140, capo: 128, techo: 70, parabrisas: 190, techoIni: 268, techoFin: 450, trasera: 548, ruedas: [158, 458], r: 42 },
    suv:      { x0: 40, x1: 584, suelo: 196, cintura: 132, capo: 118, techo: 58, parabrisas: 190, techoIni: 262, techoFin: 470, trasera: 566, ruedas: [156, 474], r: 46 }
  };
  const CARROCERIA = { tesla: 'berlina', byd: 'compacto', hyundai: 'suv' };

  function rueda(cx, cy, r) {
    let radios = '';
    for (let i = 0; i < 5; i++) {
      const a = i * 72 * Math.PI / 180;
      radios += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * r * 0.55).toFixed(1) + '" y2="' + (cy + Math.sin(a) * r * 0.55).toFixed(1) + '" stroke="#8d949e" stroke-width="5" stroke-linecap="round"/>';
    }
    return '<g class="rueda"><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#23272e"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.64).toFixed(1) + '" fill="#d5d9df"/>' + radios +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.16).toFixed(1) + '" fill="#6b727c"/></g>';
  }

  /** Devuelve el SVG del coche. id: 'tesla' | 'byd' | 'hyundai'. */
  function svg(id, color) {
    const f = FORMAS[CARROCERIA[id] || 'berlina'];
    const b = f.suelo - 14;   // línea inferior de la carrocería
    const cuerpo =
      'M' + f.x0 + ',' + b +
      ' Q' + (f.x0 - 4) + ',' + (f.capo + 6) + ' ' + (f.x0 + 40) + ',' + f.capo +
      ' L' + f.parabrisas + ',' + (f.capo - 8) +
      ' Q' + (f.techoIni - 46) + ',' + f.techo + ' ' + f.techoIni + ',' + f.techo +
      ' L' + f.techoFin + ',' + f.techo +
      (f.colaSuave
        ? ' C' + (f.techoFin + 70) + ',' + (f.techo + 2) + ' ' + (f.trasera - 40) + ',' + (f.cintura - 30) + ' ' + f.trasera + ',' + (f.cintura - 20)
        : ' Q' + (f.trasera - 30) + ',' + (f.techo + 6) + ' ' + f.trasera + ',' + (f.cintura - 18)) +
      ' L' + (f.x1 - 14) + ',' + (f.cintura - 10) +
      ' Q' + (f.x1 + 4) + ',' + (f.cintura - 4) + ' ' + f.x1 + ',' + b + ' Z';
    const vy = f.capo - 10;   // base de las ventanillas
    const ventanas =
      'M' + (f.parabrisas + 26) + ',' + vy +
      ' Q' + (f.techoIni - 34) + ',' + (f.techo + 9) + ' ' + (f.techoIni + 4) + ',' + (f.techo + 9) +
      ' L' + (f.techoFin - 4) + ',' + (f.techo + 9) +
      (f.colaSuave
        ? ' C' + (f.techoFin + 50) + ',' + (f.techo + 10) + ' ' + (f.trasera - 90) + ',' + (vy - 14) + ' ' + (f.trasera - 60) + ',' + (vy - 4) + ' Z'
        : ' Q' + (f.trasera - 44) + ',' + (f.techo + 14) + ' ' + (f.trasera - 26) + ',' + (vy - 4) + ' Z');
    const pilar = (f.techoIni + f.techoFin) / 2 + 6;
    const arco = function (cx) { return '<circle cx="' + cx + '" cy="' + f.suelo + '" r="' + (f.r + 7) + '" fill="#e9ecf0"/>'; };
    return '<svg class="coche-svg" viewBox="0 0 620 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ilustración esquemática del vehículo">' +
      '<defs><linearGradient id="brillo-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
      '<g class="lineas-velocidad" stroke="#c3c9d2" stroke-width="4" stroke-linecap="round"><line x1="610" y1="110" x2="600" y2="110"/><line x1="616" y1="150" x2="596" y2="150"/><line x1="612" y1="185" x2="602" y2="185"/></g>' +
      '<ellipse cx="310" cy="' + (f.suelo + f.r - 2) + '" rx="270" ry="10" fill="#000" opacity=".10"/>' +
      '<g class="carroceria">' +
        '<path d="' + cuerpo + '" fill="' + color + '"/>' +
        '<path d="' + cuerpo + '" fill="url(#brillo-' + id + ')"/>' +
        '<path d="' + ventanas + '" fill="#26313d" opacity=".88"/>' +
        '<line x1="' + pilar + '" y1="' + (f.techo + 8) + '" x2="' + (pilar - 4) + '" y2="' + vy + '" stroke="' + color + '" stroke-width="7"/>' +
        '<line x1="' + pilar + '" y1="' + (vy + 6) + '" x2="' + (pilar + 2) + '" y2="' + (b - 8) + '" stroke="#000" stroke-opacity=".18" stroke-width="2"/>' +
        '<rect x="' + (pilar - 52) + '" y="' + (vy + 18) + '" width="22" height="5" rx="2.5" fill="#000" opacity=".25"/>' +
        '<rect x="' + (pilar + 26) + '" y="' + (vy + 18) + '" width="22" height="5" rx="2.5" fill="#000" opacity=".25"/>' +
        '<path d="M' + (f.x0 + 6) + ',' + (f.capo + 10) + ' q16,-6 34,-4" stroke="#fff6cf" stroke-width="7" stroke-linecap="round" fill="none"/>' +
        '<path d="M' + (f.x1 - 4) + ',' + (f.cintura + 2) + ' q-10,-2 -20,0" stroke="#e0473f" stroke-width="7" stroke-linecap="round" fill="none"/>' +
        '<rect x="' + (f.x0 + 50) + '" y="' + (b - 6) + '" width="' + (f.x1 - f.x0 - 100) + '" height="6" rx="3" fill="#000" opacity=".22"/>' +
      '</g>' +
      arco(f.ruedas[0]) + arco(f.ruedas[1]) + rueda(f.ruedas[0], f.suelo, f.r) + rueda(f.ruedas[1], f.suelo, f.r) +
      '</svg>';
  }

  raiz.EVRL = raiz.EVRL || {};
  raiz.EVRL.coche = { svg: svg, CARROCERIA: CARROCERIA };
})(typeof self !== 'undefined' ? self : this);
