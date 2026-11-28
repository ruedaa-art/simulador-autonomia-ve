/*
 * EV Range Lab — motor.js
 * ------------------------------------------------------------------
 * Motor de cálculo del simulador. No depende de la interfaz.
 *
 * Pasos:
 *   1. masaTotal()        → masa del vehículo + ocupantes + equipaje
 *   2. potenciaAuxiliar() → consumo de servicios y climatización (kW)
 *   3. planificar()       → convierte el trayecto en «fases» de movimiento
 *                           (acelerar, velocidad constante, frenar, parada)
 *   4. simular()          → recorre las fases en pasos de ≤ 1 s y hace el
 *                           balance energético de cada paso (especificación §4)
 *
 * Unidades internas del Sistema Internacional: kg, m, s, m/s, N, J.
 * Las energías eléctricas se expresan en kWh (1 kWh = 3 600 000 J).
 */
(function (raiz, fabrica) {
  const datos = (typeof module === 'object' && module.exports) ? require('./datos.js') : raiz.EVRL.datos;
  const modulo = fabrica(datos);
  if (typeof module === 'object' && module.exports) module.exports = modulo;
  else { raiz.EVRL = raiz.EVRL || {}; raiz.EVRL.motor = modulo; }
})(typeof self !== 'undefined' ? self : this, function (datos) {
  'use strict';

  const J_POR_KWH = 3600000;
  const EPS = 1e-9;

  // ================================================================
  // Utilidades
  // ================================================================
  function copiaProfunda(o) { return JSON.parse(JSON.stringify(o)); }
  const kmhAms = function (v) { return v / 3.6; };

  /** Huella (FNV-1a de 32 bits) de un objeto: identifica de forma reproducible la configuración. */
  function huella(obj) {
    const txt = JSON.stringify(ordenarClaves(obj));
    let h = 0x811c9dc5;
    for (let i = 0; i < txt.length; i++) {
      h ^= txt.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }
  function ordenarClaves(o) {
    if (Array.isArray(o)) return o.map(ordenarClaves);
    if (o && typeof o === 'object') {
      const r = {};
      Object.keys(o).sort().forEach(function (k) { r[k] = ordenarClaves(o[k]); });
      return r;
    }
    return o;
  }

  // ================================================================
  // Entrada por defecto (condición de referencia de la especificación §5)
  // ================================================================
  function entradaReferencia(idVehiculo) {
    return {
      vehiculo: idVehiculo || 'tesla',
      ajustesVehiculo: {},              // p. ej. { capacidadUtil: 68.73, cx: 0.23, masaIncluyeConductor: true }
      parametros: datos.parametrosPorDefecto(),
      condiciones: {
        temperatura: 23,                // °C
        climatizacion: 'auto',          // 'auto' | 'off'
        ocupantes: 1,
        masaOcupante: 75,               // kg
        equipaje: 0,                    // kg
        socInicial: 100                 // %
      },
      dinamica: { aceleracion: 1.0, deceleracion: 1.5 },   // m/s²
      trayecto: {
        modo: 'simple',                 // 'simple' | 'tramos' | 'ciclo' | 'perfil'
        simple: { velocidad: 90, pendiente: 0, distancia: 100 },
        tramos: { lista: datos.tramosDePreajuste('montana'), inicio: 'velocidad', final: 'velocidad' },
        ciclo: { velocidad: 50, crucero: 45, parada: 20, distancia: 100 },
        perfil: { nombre: '', puntos: [] }   // puntos: [[t_s, v_kmh, pendiente_%], ...]
      }
    };
  }

  // ================================================================
  // 1. Vehículo efectivo y masa total
  // ================================================================
  /** Mezcla los datos publicados del vehículo con los ajustes del usuario. */
  function vehiculoEfectivo(entrada) {
    const base = datos.VEHICULOS[entrada.vehiculo];
    if (!base) throw new Error('Vehículo desconocido: ' + entrada.vehiculo);
    const a = entrada.ajustesVehiculo || {};
    const p = entrada.parametros;
    const v = {
      id: base.id, nombre: base.nombre,
      masa: num(a.masa, base.masa.v),
      masaIncluyeConductor: a.masaIncluyeConductor != null ? !!a.masaIncluyeConductor : base.masaIncluyeConductor,
      potenciaKW: num(a.potencia, base.potencia.v),
      capacidadUtil: num(a.capacidadUtil, base.capacidadUtil.v),
      cx: num(a.cx, base.cx.v),
      anchura: num(a.anchura, base.anchura.v),
      altura: num(a.altura, base.altura.v),
      masaMaxima: num(a.masaMaxima, base.masaMaxima.v),
      masaMaximaTipo: base.masaMaxima.tipo
    };
    v.area = p.factorArea * v.anchura * v.altura;           // A = 0,85 · anchura · altura
    return v;
  }
  function num(x, defecto) { return (x === undefined || x === null || x === '' || isNaN(Number(x))) ? defecto : Number(x); }

  /**
   * Masa total = masa publicada + ocupantes · masa por ocupante + equipaje
   *              − 75 kg solo si la masa publicada ya incluye al conductor.
   */
  function masaTotal(veh, cond, parametros) {
    const ocupantes = cond.ocupantes * cond.masaOcupante;
    const descuento = veh.masaIncluyeConductor ? parametros.masaConductor : 0;
    const total = veh.masa + ocupantes + cond.equipaje - descuento;
    const avisos = [];
    if (total > veh.masaMaxima + EPS) {
      avisos.push('La masa total (' + total.toFixed(0) + ' kg) supera la masa máxima de ' +
        (veh.masaMaximaTipo === 'referencia' ? 'referencia' : 'la ficha') + ' (' + veh.masaMaxima + ' kg' +
        (veh.masaMaximaTipo === 'referencia' ? ', versión equivalente, no certificada' : '') +
        '). El cálculo se realiza igualmente, pero la configuración no sería legal.');
    }
    return {
      total: total, vehiculo: veh.masa, ocupantes: ocupantes, equipaje: cond.equipaje,
      descuentoConductor: descuento, maxima: veh.masaMaxima, excede: total > veh.masaMaxima + EPS, avisos: avisos
    };
  }

  // ================================================================
  // 2. Densidad del aire y potencia auxiliar
  // ================================================================
  /** ρ constante, o ρ = p / (R · T) si la opción de densidad variable está activada. */
  function densidadAire(temperatura, p) {
    if (!p.densidadVariable) return p.rho;
    return p.presion / (p.rAire * (temperatura + 273.15));
  }

  /**
   * Potencia térmica adicional equivalente del modelo empírico (kW) para un vehículo.
   * Se obtiene de dos ensayos de Green NCAP con el MISMO ciclo (WLTC+):
   *   ΔP = (c(−7 °C) − c(23 °C)) [kWh/100 km] · d_WLTC [km] / 100 / t_WLTC [h]
   * Se usa el consumo medido desde la BATERÍA (no desde la red).
   */
  function calibracionEmpirica(idVehiculo, p) {
    const ens = datos.VEHICULOS[idVehiculo].greenNCAP.ensayos;
    const dc = ens.frio7.bateria - ens.wltcFrio.bateria;                 // kWh/100 km
    const energiaCiclo = dc * p.wltcDistancia / 100;                       // kWh en un ciclo
    const deltaP = energiaCiclo / (p.wltcDuracion / 3600);                 // kW
    const pendiente = deltaP / (p.tRefEmpirico - p.tCalEmpirico);         // kW por °C
    return { incrementoConsumo: dc, energiaCiclo: energiaCiclo, deltaP: deltaP, kEquivalente: pendiente };
  }

  /**
   * Paux = Pbase + Pclima  (kW)
   * Modelo físico (especificación §3):
   *   Pclima = kCalef · máx(0, 18 − T) + kRefrig · máx(0, T − 24)
   * Modelo empírico (modificación 1): el término de calefacción se SUSTITUYE
   *   (no se suma, para no contar dos veces la calefacción) por la interpolación
   *   lineal entre los ensayos de Green NCAP a 23 °C (incremento 0) y −7 °C (ΔP).
   *   Para T > 24 °C se mantiene la refrigeración del modelo físico (no hay datos de calor).
   */
  function potenciaAuxiliar(temperatura, cond, p, idVehiculo) {
    const r = { base: p.pAuxBase, calefaccion: 0, refrigeracion: 0, empirico: 0, total: 0, avisos: [], modo: p.modeloTermico };
    if (p.modeloTermico === 'empirico') {
      const cal = calibracionEmpirica(idVehiculo, p);
      if (temperatura < p.tRefEmpirico) {
        r.empirico = cal.kEquivalente * (p.tRefEmpirico - temperatura);
        if (temperatura < p.tCalEmpirico) r.avisos.push('Temperatura por debajo de −7 °C: el modelo empírico extrapola fuera de los ensayos.');
      }
      r.refrigeracion = p.kRefrig * Math.max(0, temperatura - p.tConfortMax);
      if (cond.climatizacion === 'off') r.avisos.push('El modelo empírico incluye la calefacción medida por Green NCAP; no puede desactivarse la climatización en este modo.');
    } else if (cond.climatizacion !== 'off') {
      r.calefaccion = p.kCalef * Math.max(0, p.tConfortMin - temperatura);
      r.refrigeracion = p.kRefrig * Math.max(0, temperatura - p.tConfortMax);
    }
    r.clima = r.calefaccion + r.refrigeracion + r.empirico;
    r.total = r.base + r.clima;
    return r;
  }

  // ================================================================
  // 3. Planificación del movimiento
  // Fase = { tipo, v0, v1 (m/s), a (m/s²), dist (m), dur (s), pendiente (%), tramo }
  // ================================================================
  function planificar(entrada) {
    const tr = entrada.trayecto;
    const dyn = entrada.dinamica;
    const avisos = [];
    let fases = [];
    let distanciaSolicitada = 0;      // m
    let limiteDistancia = null;       // m (solo en modo ciclo)
    let repetible = false;

    if (tr.modo === 'simple') {
      const v = kmhAms(tr.simple.velocidad);
      const L = tr.simple.distancia * 1000;
      fases.push({ tipo: 'crucero', v0: v, v1: v, a: 0, dist: L, dur: L / v, pendiente: tr.simple.pendiente, tramo: 0 });
      distanciaSolicitada = L;
      repetible = true;
    } else if (tr.modo === 'tramos') {
      const r = planificarTramos(tr.tramos, dyn, avisos);
      fases = r.fases; distanciaSolicitada = r.distancia; repetible = true;
    } else if (tr.modo === 'ciclo') {
      const r = planificarCiclo(tr.ciclo, dyn, avisos);
      fases = r.fases; distanciaSolicitada = r.distancia; limiteDistancia = r.distancia; repetible = true;
    } else if (tr.modo === 'perfil') {
      const r = planificarPerfil(tr.perfil, avisos);
      fases = r.fases; distanciaSolicitada = r.distancia; repetible = true;
    } else {
      throw new Error('Modo de trayecto desconocido: ' + tr.modo);
    }
    return { fases: fases, avisos: avisos, distanciaSolicitada: distanciaSolicitada, limiteDistancia: limiteDistancia, repetible: repetible };
  }

  /**
   * Tramos con velocidad objetivo. Reglas:
   *  - En cada frontera, la velocidad no puede superar la menor de las dos velocidades objetivo
   *    (se llega al tramo más lento ya frenado; se acelera dentro del tramo más rápido).
   *  - Las paradas imponen velocidad 0 en su posición durante «duracion» segundos.
   *  - Pasada hacia delante (límite de aceleración) y hacia atrás (límite de frenada):
   *    v_fin² ≤ v_ini² + 2·a·L  y  v_ini² ≤ v_fin² + 2·d·L.
   *  - Si un tramo es demasiado corto para alcanzar su velocidad, se avisa y no se fuerza.
   */
  function planificarTramos(cfg, dyn, avisos) {
    const a = dyn.aceleracion, dcc = dyn.deceleracion;
    // Separar en tramos de movimiento y paradas asociadas a las fronteras
    const tramos = [];          // { L (m), vt (m/s), pendiente, idx }
    const paradaTras = [];      // segundos de parada tras el tramo i (índice en «tramos»); -1 = al inicio
    let paradaInicial = 0;
    (cfg.lista || []).forEach(function (t, idx) {
      if (t.tipo === 'parada') {
        const dur = Math.max(0, Number(t.duracion) || 0);
        if (tramos.length === 0) paradaInicial += dur;
        else paradaTras[tramos.length - 1] = (paradaTras[tramos.length - 1] || 0) + dur;
      } else {
        const L = Number(t.longitud) * 1000;
        if (!(L > 0)) { avisos.push('Tramo ' + (idx + 1) + ': longitud no válida; se omite.'); return; }
        const vt = kmhAms(Number(t.velocidad));
        if (!(vt > 0)) { avisos.push('Tramo ' + (idx + 1) + ': velocidad no válida; se omite.'); return; }
        tramos.push({ L: L, vt: vt, pendiente: Number(t.pendiente) || 0, idx: idx });
      }
    });
    const n = tramos.length;
    if (n === 0) return { fases: [], distancia: 0 };

    // Velocidades máximas en las fronteras b[0..n] (b[0] = inicio, b[n] = final)
    const b = new Array(n + 1);
    b[0] = (cfg.inicio === 'parado' || paradaInicial > 0) ? 0 : tramos[0].vt;
    for (let i = 1; i < n; i++) b[i] = paradaTras[i - 1] ? 0 : Math.min(tramos[i - 1].vt, tramos[i].vt);
    b[n] = (cfg.final === 'parar' || paradaTras[n - 1]) ? 0 : tramos[n - 1].vt;
    const fijoInicio = b[0];

    // Pasada hacia delante
    for (let i = 1; i <= n; i++) {
      const alcanzable = Math.sqrt(b[i - 1] * b[i - 1] + 2 * a * tramos[i - 1].L);
      if (b[i] > alcanzable) b[i] = alcanzable;
    }
    // Pasada hacia atrás
    for (let i = n - 1; i >= 0; i--) {
      const frenable = Math.sqrt(b[i + 1] * b[i + 1] + 2 * dcc * tramos[i].L);
      if (b[i] > frenable) b[i] = frenable;
    }
    if (b[0] < fijoInicio - 1e-6) {
      avisos.push('La velocidad inicial no permite frenar a tiempo con la deceleración elegida; se ha reducido a ' + (b[0] * 3.6).toFixed(1) + ' km/h.');
    }

    const fases = [];
    if (paradaInicial > 0) fases.push({ tipo: 'parada', v0: 0, v1: 0, a: 0, dist: 0, dur: paradaInicial, pendiente: tramos[0].pendiente, tramo: tramos[0].idx });
    let distancia = 0;
    for (let i = 0; i < n; i++) {
      const t = tramos[i];
      const vin = b[i], vout = b[i + 1], vt = t.vt, L = t.L;
      // Punto en que se cruzarían la curva de aceleración y la de frenada
      const xc = (vout * vout - vin * vin + 2 * dcc * L) / (2 * (a + dcc));
      const vpico = Math.sqrt(Math.max(0, vin * vin + 2 * a * xc));
      if (vpico >= vt - 1e-9) {
        // Acelerar hasta vt, mantener y frenar hasta vout
        const x1 = (vt * vt - vin * vin) / (2 * a);
        const x3 = (vt * vt - vout * vout) / (2 * dcc);
        const x2 = L - x1 - x3;
        empujarFase(fases, 'acel', vin, vt, a, x1, t);
        empujarFase(fases, 'crucero', vt, vt, 0, x2, t);
        empujarFase(fases, 'decel', vt, vout, -dcc, x3, t);
      } else {
        avisos.push('Tramo ' + (t.idx + 1) + ': es demasiado corto para alcanzar ' + (vt * 3.6).toFixed(0) +
          ' km/h con las aceleraciones elegidas; velocidad máxima alcanzada ' + (vpico * 3.6).toFixed(1) + ' km/h.');
        empujarFase(fases, 'acel', vin, vpico, a, xc, t);
        empujarFase(fases, 'decel', vpico, vout, -dcc, L - xc, t);
      }
      distancia += L;
      if (paradaTras[i]) fases.push({ tipo: 'parada', v0: 0, v1: 0, a: 0, dist: 0, dur: paradaTras[i], pendiente: t.pendiente, tramo: t.idx });
    }
    return { fases: fases, distancia: distancia };
  }

  function empujarFase(fases, tipo, v0, v1, a, dist, t) {
    if (dist <= 1e-9) return;
    let dur;
    if (tipo === 'crucero') dur = dist / v0;
    else dur = Math.abs(v1 - v0) / Math.abs(a);
    if (!(dur > 1e-12)) return;
    fases.push({ tipo: tipo, v0: v0, v1: v1, a: a, dist: dist, dur: dur, pendiente: t.pendiente, tramo: t.idx });
  }

  /** Ciclo urbano sintético repetido hasta la distancia pedida (el último ciclo puede quedar parcial). */
  function planificarCiclo(c, dyn, avisos) {
    const v = kmhAms(c.velocidad);
    const a = dyn.aceleracion, dcc = dyn.deceleracion;
    const xa = v * v / (2 * a), xc = v * c.crucero, xd = v * v / (2 * dcc);
    const longitudCiclo = xa + xc + xd;
    const objetivo = c.distancia * 1000;
    const nCiclos = Math.ceil(objetivo / longitudCiclo - 1e-9);
    const fases = [];
    const t = { pendiente: 0, idx: 0 };
    for (let i = 0; i < nCiclos; i++) {
      t.idx = i;
      empujarFase(fases, 'acel', 0, v, a, xa, Object.assign({}, t));
      empujarFase(fases, 'crucero', v, v, 0, xc, Object.assign({}, t));
      empujarFase(fases, 'decel', v, 0, -dcc, xd, Object.assign({}, t));
      if (c.parada > 0) fases.push({ tipo: 'parada', v0: 0, v1: 0, a: 0, dist: 0, dur: c.parada, pendiente: 0, tramo: i });
    }
    const completos = Math.floor(objetivo / longitudCiclo + 1e-9);
    const resto = objetivo - completos * longitudCiclo;
    if (resto > 1e-6) {
      avisos.push('Ciclo urbano: ' + completos + ' ciclos completos de ' + longitudCiclo.toFixed(1) + ' m y un último ciclo parcial de ' +
        resto.toFixed(1) + ' m (se detiene al alcanzar ' + c.distancia + ' km).');
    }
    return { fases: fases, distancia: objetivo, longitudCiclo: longitudCiclo, duracionCiclo: v / a + c.crucero + v / dcc + c.parada };
  }

  /** Perfil importado velocidad-tiempo: la velocidad varía linealmente entre muestras. Admite > 130 km/h. */
  function planificarPerfil(perfil, avisos) {
    const pts = (perfil.puntos || []).filter(function (p) { return isFinite(p[0]) && isFinite(p[1]); });
    const fases = [];
    let distancia = 0;
    for (let i = 1; i < pts.length; i++) {
      const dt = pts[i][0] - pts[i - 1][0];
      if (!(dt > 0)) { avisos.push('Perfil: tiempos no crecientes en la fila ' + (i + 1) + '; se omite.'); continue; }
      const v0 = Math.max(0, kmhAms(pts[i - 1][1])), v1 = Math.max(0, kmhAms(pts[i][1]));
      const dist = (v0 + v1) / 2 * dt;
      const pend = isFinite(pts[i - 1][2]) ? Number(pts[i - 1][2]) : 0;
      fases.push({ tipo: v0 === 0 && v1 === 0 ? 'parada' : 'perfil', v0: v0, v1: v1, a: (v1 - v0) / dt, dist: dist, dur: dt, pendiente: pend, tramo: i - 1 });
      distancia += dist;
    }
    if (pts.length < 2) avisos.push('El perfil importado necesita al menos dos puntos.');
    return { fases: fases, distancia: distancia };
  }

  // ================================================================
  // 4. Simulación (balance energético por pasos, especificación §4.1–4.3)
  // ================================================================
  /**
   * @param {object} entradaOriginal  configuración completa (ver entradaReferencia)
   * @param {object} [opciones]       { detalle: true } guarda cada paso para gráficos y CSV
   */
  function simular(entradaOriginal, opciones) {
    opciones = opciones || {};
    const guardarDetalle = opciones.detalle !== false;
    const entrada = copiaProfunda(entradaOriginal);
    const p = entrada.parametros;
    const cond = entrada.condiciones;
    const veh = vehiculoEfectivo(entrada);
    const masa = masaTotal(veh, cond, p);
    const m = masa.total;
    const rho = densidadAire(cond.temperatura, p);
    const aux = potenciaAuxiliar(cond.temperatura, cond, p, veh.id);
    const plan = planificar(entrada);
    const avisos = [].concat(masa.avisos, aux.avisos, plan.avisos);
    const pMaxW = veh.potenciaKW * 1000;
    const Cu = veh.capacidadUtil;
    const g = p.g;

    // Estado
    const E0 = Cu * cond.socInicial / 100;
    let E = E0;
    let t = 0, x = 0, h = 0;
    let estado = 'completado';
    let inviable = false, pasosInviables = 0, pMecMax = 0, pRegMaxAlcanzada = 0;
    const tot = { traccion: 0, auxiliar: 0, frenoMec: 0, regPotencial: 0, regEfectiva: 0, regLimitadaPotencia: 0, regLimitadaBateria: 0, subida: 0, bajada: 0 };
    const det = guardarDetalle ? { t: [0], x: [0], v: [plan.fases.length ? plan.fases[0].v0 : 0], pendiente: [plan.fases.length ? plan.fases[0].pendiente : 0], h: [0], soc: [cond.socInicial], eTr: [0], eAux: [0], eReg: [0], pBat: [0] } : null;
    let vFinal = plan.fases.length ? plan.fases[0].v0 : 0;
    const vInicial = vFinal;

    if (cond.socInicial <= 0 || E0 <= 0) {
      estado = 'sin_energia';
      avisos.push('SOC inicial 0 %: el vehículo no puede arrancar.');
    }

    const dtMax = p.pasoMax;
    const limite = plan.limiteDistancia;

    bucle:
    for (let f = 0; f < plan.fases.length && estado === 'completado'; f++) {
      const fase = plan.fases[f];
      const ac = (fase.tipo === 'crucero' || fase.tipo === 'parada') ? 0 : (fase.v1 - fase.v0) / fase.dur;
      const theta = Math.atan(fase.pendiente / 100);
      const senT = Math.sin(theta), cosT = Math.cos(theta);
      let tf = 0;                                     // tiempo transcurrido en la fase
      while (tf < fase.dur - 1e-9) {
        let dt = Math.min(dtMax, fase.dur - tf);
        let v0 = fase.v0 + ac * tf;
        let v1 = (fase.tipo === 'crucero') ? fase.v0 : fase.v0 + ac * (tf + dt);
        if (fase.tipo === 'parada') { v0 = 0; v1 = 0; }
        let vm = (v0 + v1) / 2;
        let d = vm * dt;
        let ultimo = false;
        // Modo ciclo: detenerse exactamente al alcanzar la distancia pedida
        if (limite !== null && x + d > limite + 1e-9) {
          const resto = limite - x;
          dt = tiempoParaDistancia(v0, ac, resto, dt);
          v1 = (fase.tipo === 'crucero') ? v0 : v0 + ac * dt;
          vm = (v0 + v1) / 2; d = resto; ultimo = true;
        }

        // ---- Energía mecánica del intervalo (§4.1) ----
        const dh = d * senT;
        const Fa = 0.5 * rho * veh.cx * veh.area * vm * vm;
        const Fr = p.crr * m * g * cosT;
        const dEp = m * g * dh;
        const dEc = 0.5 * m * (v1 * v1 - v0 * v0);
        const W = (d === 0 && v0 === 0 && v1 === 0) ? 0 : (Fa + Fr) * d + dEp + dEc;

        // ---- Balance eléctrico (§4.2) ----
        const eTr = Math.max(W, 0) / (J_POR_KWH * p.etaT);
        const eFreno = Math.max(-W, 0) / J_POR_KWH;
        const limPot = p.pRegMax * dt / 3600;
        const eRegPot = Math.min(p.etaR * eFreno, limPot);
        const eAux = aux.total * dt / 3600;
        const hueco = Cu - E + eAux + eTr;
        const eReg = Math.max(0, Math.min(eRegPot, hueco));
        let Enueva = E - eTr - eAux + eReg;

        // Filtro aproximado de viabilidad: potencia mecánica frente a potencia máxima publicada
        if (W > 0 && dt > 0) {
          const pMec = W / dt;
          if (pMec > pMecMax) pMecMax = pMec;
          if (pMec > pMaxW + 1e-6) { inviable = true; pasosInviables++; }
        }
        if (dt > 0 && eReg / dt * 3600 > pRegMaxAlcanzada) pRegMaxAlcanzada = eReg / dt * 3600;

        let fr = 1;
        if (Enueva < 0) {
          // Batería agotada dentro del paso: se subdivide el paso (proporción lineal)
          const consumo = eTr + eAux - eReg;
          fr = consumo > 0 ? E / consumo : 0;
          Enueva = 0;
          estado = 'agotada';
        }
        const vFin = v0 + (v1 - v0) * fr;
        tot.traccion += eTr * fr; tot.auxiliar += eAux * fr; tot.frenoMec += eFreno * fr;
        tot.regPotencial += eRegPot * fr; tot.regEfectiva += eReg * fr;
        if (p.etaR * eFreno > limPot + 1e-15) tot.regLimitadaPotencia += (p.etaR * eFreno - limPot) * fr;
        if (eRegPot > hueco + 1e-15) tot.regLimitadaBateria += (eRegPot - Math.max(0, hueco)) * fr;
        if (dh > 0) tot.subida += dh * fr; else tot.bajada -= dh * fr;
        E = Enueva;
        t += dt * fr; x += d * fr; h += dh * fr; tf += dt;
        vFinal = vFin;
        if (det) {
          det.t.push(t); det.x.push(x); det.v.push(vFin); det.pendiente.push(fase.pendiente); det.h.push(h);
          det.soc.push(100 * E / Cu); det.eTr.push(eTr * fr); det.eAux.push(eAux * fr); det.eReg.push(eReg * fr);
          det.pBat.push(dt * fr > 0 ? (eTr + eAux - eReg) * fr / (dt * fr) * 3600 : 0);
        }
        if (estado !== 'completado' || ultimo) break bucle;
      }
    }

    if (estado === 'agotada') avisos.push('La batería se ha agotado a los ' + (x / 1000).toFixed(2) + ' km; la simulación termina en ese punto.');
    if (inviable) avisos.push('Escenario no viable: en ' + pasosInviables + ' pasos la potencia mecánica necesaria (máx. ' +
      (pMecMax / 1000).toFixed(1) + ' kW) supera la potencia máxima publicada (' + veh.potenciaKW + ' kW). Filtro aproximado: la potencia publicada es de pico, no continua.');

    // ---- Indicadores (§4.3 y modificación 5) ----
    const distKm = x / 1000;
    const eNeta = E0 - E;                                    // kWh extraídos netos
    const consumoNeto = distKm > 0 ? 100 * eNeta / distKm : null;
    const desnivelNeto = h;
    let autonomia = null, motivoAutonomia = '';
    if (estado !== 'completado') motivoAutonomia = estado === 'agotada' ? 'La batería se agotó antes de terminar el recorrido.' : 'No se ha podido recorrer el trayecto.';
    else if (!plan.repetible) motivoAutonomia = 'El perfil no es repetible.';
    else if (Math.abs(desnivelNeto) > 0.5) motivoAutonomia = 'Desnivel neto distinto de cero (' + desnivelNeto.toFixed(1) + ' m): el perfil no puede repetirse indefinidamente.';
    else if (Math.abs(vFinal - vInicial) > 0.05) motivoAutonomia = 'El recorrido no termina a la misma velocidad con la que empieza.';
    else if (!(consumoNeto > 0)) motivoAutonomia = 'El balance energético neto no es positivo.';
    else autonomia = 100 * Cu / consumoNeto;
    // Excepción razonada: un ciclo urbano truncado termina en movimiento, pero el ciclo en sí es repetible
    if (autonomia === null && entrada.trayecto.modo === 'ciclo' && estado === 'completado' && consumoNeto > 0) {
      autonomia = 100 * Cu / consumoNeto; motivoAutonomia = '';
    }

    const resultado = {
      versionModelo: datos.VERSION_MODELO,
      huella: huella(entrada),
      entrada: entrada,
      vehiculo: veh,
      masa: masa,
      densidadAire: rho,
      auxiliar: aux,
      estado: estado,
      estadoTexto: { completado: 'Completado', agotada: 'Batería agotada', sin_energia: 'Sin energía inicial' }[estado],
      inviable: inviable,
      avisos: avisos,
      distanciaSolicitadaKm: plan.distanciaSolicitada / 1000,
      distanciaRealKm: distKm,
      duracionS: t,
      velocidadMediaKmh: t > 0 ? distKm / (t / 3600) : 0,
      energiaInicial: E0,
      energiaFinal: E,
      socInicial: cond.socInicial,
      socFinal: 100 * E / Cu,
      energiaTraccion: tot.traccion,
      energiaAuxiliar: tot.auxiliar,
      energiaFrenadoMecanica: tot.frenoMec,
      energiaRegenerablePotencial: tot.regPotencial,
      energiaRegenerada: tot.regEfectiva,
      energiaRegLimitadaPotencia: tot.regLimitadaPotencia,
      energiaRegLimitadaBateria: tot.regLimitadaBateria,
      energiaNeta: eNeta,
      consumoNeto: consumoNeto,
      autonomia: autonomia,
      motivoAutonomia: motivoAutonomia,
      desnivelPositivo: tot.subida,
      desnivelNegativo: tot.bajada,
      desnivelNeto: desnivelNeto,
      potenciaMecanicaMaxKW: pMecMax / 1000,
      potenciaRegMaxKW: pRegMaxAlcanzada,
      detalle: det
    };
    resultado.comprobacionEnergetica = Cu * (resultado.socInicial - resultado.socFinal) / 100 - (tot.traccion + tot.auxiliar - tot.regEfectiva);
    return resultado;
  }

  /** Tiempo τ ≤ dt para recorrer «resto» metros con v(t) = v0 + a·t. */
  function tiempoParaDistancia(v0, a, resto, dt) {
    if (resto <= 0) return 0;
    if (Math.abs(a) < 1e-12) return v0 > 0 ? Math.min(dt, resto / v0) : dt;
    const disc = v0 * v0 + 2 * a * resto;
    if (disc < 0) return dt;
    const tau = (-v0 + Math.sqrt(disc)) / a;
    return Math.min(dt, Math.max(0, tau));
  }

  // ================================================================
  // Utilidades de análisis
  // ================================================================
  /** Variación porcentual respecto a la referencia (especificación §5). */
  function variacion(valor, referencia) {
    if (valor === null || referencia === null || !isFinite(valor) || !isFinite(referencia) || referencia === 0) return null;
    return 100 * (valor - referencia) / referencia;
  }

  /** Asigna un valor en una ruta del tipo 'condiciones.temperatura'. */
  function asignarRuta(obj, ruta, valor) {
    const partes = ruta.split('.');
    let o = obj;
    for (let i = 0; i < partes.length - 1; i++) {
      if (o[partes[i]] === undefined || o[partes[i]] === null) o[partes[i]] = {};
      o = o[partes[i]];
    }
    o[partes[partes.length - 1]] = valor;
    return obj;
  }
  function leerRuta(obj, ruta) {
    return ruta.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }

  return {
    J_POR_KWH: J_POR_KWH,
    entradaReferencia: entradaReferencia,
    vehiculoEfectivo: vehiculoEfectivo,
    masaTotal: masaTotal,
    densidadAire: densidadAire,
    calibracionEmpirica: calibracionEmpirica,
    potenciaAuxiliar: potenciaAuxiliar,
    planificar: planificar,
    simular: simular,
    variacion: variacion,
    asignarRuta: asignarRuta,
    leerRuta: leerRuta,
    huella: huella,
    copiaProfunda: copiaProfunda
  };
});
