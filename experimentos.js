/*
 * EV Range Lab — experimentos.js
 * ------------------------------------------------------------------
 * Diseño experimental (especificación §5 y modificaciones 1–2):
 * cada experimento cambia UNA variable respecto a la condición de
 * referencia y ejecuta el motor para cada valor (no se interpola).
 */
(function (raiz, fabrica) {
  const esNode = typeof module === 'object' && module.exports;
  const datos = esNode ? require('./datos.js') : raiz.EVRL.datos;
  const motor = esNode ? require('./motor.js') : raiz.EVRL.motor;
  const modulo = fabrica(datos, motor);
  if (esNode) module.exports = modulo;
  else { raiz.EVRL = raiz.EVRL || {}; raiz.EVRL.experimentos = modulo; }
})(typeof self !== 'undefined' ? self : this, function (datos, motor) {
  'use strict';

  /** Entrada de referencia: 100 km llanos, 90 km/h, 23 °C, 1 ocupante de 75 kg, SOC 100 %, ηr 60 %, clima automático. */
  function referencia(idVeh, parametros) {
    const e = motor.entradaReferencia(idVeh);
    if (parametros) e.parametros = Object.assign({}, e.parametros, parametros);
    return e;
  }
  function conTramos(e, lista) {
    e.trayecto.modo = 'tramos';
    e.trayecto.tramos = { lista: lista, inicio: 'velocidad', final: 'velocidad' };
    return e;
  }
  function montana(pend) {
    return [
      { tipo: 'tramo', longitud: 40, pendiente: 0, velocidad: 90 },
      { tipo: 'tramo', longitud: 10, pendiente: pend, velocidad: 90 },
      { tipo: 'tramo', longitud: 10, pendiente: -pend, velocidad: 90 },
      { tipo: 'tramo', longitud: 40, pendiente: 0, velocidad: 90 }
    ];
  }
  function subidaNeta(dh) {
    return [
      { tipo: 'tramo', longitud: 45, pendiente: 0, velocidad: 90 },
      { tipo: 'tramo', longitud: 10, pendiente: datos.pendienteParaDesnivel(10, dh), velocidad: 90 },
      { tipo: 'tramo', longitud: 45, pendiente: 0, velocidad: 90 }
    ];
  }

  /*
   * Cada experimento:
   *   valores          → valores de análisis
   *   valorReferencia  → valor que coincide con la referencia (variación 0)
   *   construir(id, valor, params) → entrada del motor
   *   factor           → true si entra en la comparación de factores de la hipótesis
   */
  const EXPERIMENTOS = {
    velocidad: {
      nombre: 'Velocidad', grupo: 'Hipótesis: velocidad', unidad: 'km/h', factor: true,
      descripcion: '100 km llanos a velocidad constante (modo simple).',
      valores: [50, 70, 90, 110, 120], valorReferencia: 90,
      construir: function (id, v, p) { const e = referencia(id, p); e.trayecto.simple.velocidad = v; return e; }
    },
    desnivelNeto: {
      nombre: 'Desnivel neto positivo', grupo: 'Hipótesis: desnivel', unidad: 'm', factor: true,
      descripcion: '45 km llanos + 10 km de subida + 45 km llanos a 90 km/h. La pendiente se calcula para ganar exactamente 300 o 600 m.',
      valores: [0, 300, 600], valorReferencia: 0,
      construir: function (id, dh, p) {
        const e = referencia(id, p);
        if (dh === 0) return e;
        return conTramos(e, subidaNeta(dh));
      }
    },
    desnivelIdaVuelta: {
      nombre: 'Subida y bajada (desnivel neto cero)', grupo: 'Hipótesis: desnivel y regeneración', unidad: '% de pendiente', factor: true,
      descripcion: '40 km llanos + 10 km de subida + 10 km de bajada + 40 km llanos (orden del preajuste montaña). Mide sobre todo la energía que no se recupera al bajar.',
      valores: [0, 3, 6], valorReferencia: 0,
      construir: function (id, s, p) {
        const e = referencia(id, p);
        if (s === 0) return e;
        return conTramos(e, montana(s));
      }
    },
    temperaturaFisica: {
      nombre: 'Temperatura (modelo físico)', grupo: 'Hipótesis: temperatura', unidad: '°C', factor: true,
      descripcion: 'Referencia con climatización automática y modelo térmico físico simplificado.',
      valores: [-7, 0, 10, 23, 35], valorReferencia: 23,
      construir: function (id, T, p) { const e = referencia(id, p); e.parametros.modeloTermico = 'fisico'; e.condiciones.temperatura = T; return e; }
    },
    temperaturaEmpirica: {
      nombre: 'Temperatura (modelo empírico Green NCAP)', grupo: 'Hipótesis: temperatura', unidad: '°C', factor: true,
      descripcion: 'Referencia con el escenario térmico empírico de cada vehículo (calibrado con sus ensayos a 23 °C y −7 °C).',
      valores: [-7, 0, 10, 23, 35], valorReferencia: 23,
      construir: function (id, T, p) { const e = referencia(id, p); e.parametros.modeloTermico = 'empirico'; e.condiciones.temperatura = T; return e; }
    },
    temperaturaSinClima: {
      nombre: 'Temperatura sin climatización', grupo: 'Complementario', unidad: '°C', factor: false,
      descripcion: 'Modelo físico con la climatización desactivada: aísla el efecto de la densidad del aire (si está activada).',
      valores: [-7, 0, 10, 23, 35], valorReferencia: 23,
      construir: function (id, T, p) { const e = referencia(id, p); e.parametros.modeloTermico = 'fisico'; e.condiciones.climatizacion = 'off'; e.condiciones.temperatura = T; return e; }
    },
    ocupacion: {
      nombre: 'Ocupación', grupo: 'Hipótesis: peso adicional', unidad: 'ocupantes', factor: true,
      descripcion: '100 km llanos, sin equipaje, 75 kg por ocupante.',
      valores: [1, 2, 3, 4, 5], valorReferencia: 1,
      construir: function (id, n, p) { const e = referencia(id, p); e.condiciones.ocupantes = n; return e; }
    },
    equipaje: {
      nombre: 'Equipaje', grupo: 'Hipótesis: peso adicional', unidad: 'kg', factor: true,
      descripcion: '100 km llanos, un ocupante.',
      valores: [0, 25, 50, 100], valorReferencia: 0,
      construir: function (id, kg, p) { const e = referencia(id, p); e.condiciones.equipaje = kg; return e; }
    },
    regeneracion: {
      nombre: 'Rendimiento regenerativo', grupo: 'Frenada regenerativa', unidad: '%', factor: false,
      descripcion: 'Perfil de montaña (±6 %, desnivel neto cero), mismo SOC inicial.',
      valores: [0, 30, 60, 80], valorReferencia: 60,
      construir: function (id, r, p) { const e = conTramos(referencia(id, p), montana(6)); e.parametros.etaR = r / 100; return e; }
    },
    pendienteTramo: {
      nombre: 'Pendiente constante en un tramo', grupo: 'Complementario', unidad: '%', factor: false,
      descripcion: 'Tramo aislado de 10 km a 90 km/h con pendiente constante. Es una medida local: no se compara con los recorridos de 100 km.',
      valores: [-6, -3, 0, 3, 6], valorReferencia: 0,
      construir: function (id, s, p) { const e = referencia(id, p); e.trayecto.simple.distancia = 10; e.trayecto.simple.pendiente = s; return e; }
    },
    trayectos: {
      nombre: 'Tipos de trayecto', grupo: 'Comparación descriptiva', unidad: '', factor: false,
      descripcion: 'Urbano, autopista y montaña de 100 km. Comparación descriptiva: no aísla variables.',
      valores: ['llano', 'urbano', 'autopista', 'montana'], valorReferencia: 'llano',
      etiquetas: { llano: 'Llano 90 km/h', urbano: 'Urbano', autopista: 'Autopista 120 km/h', montana: 'Montaña ±6 %' },
      construir: function (id, clave, p) {
        const e = referencia(id, p);
        if (clave === 'llano') return e;
        if (clave === 'urbano') { e.trayecto.modo = 'ciclo'; e.trayecto.ciclo = { velocidad: 50, crucero: 45, parada: 20, distancia: 100 }; return e; }
        if (clave === 'autopista') { e.trayecto.simple.velocidad = 120; return e; }
        return conTramos(e, montana(6));
      }
    }
  };

  /** Resumen numérico de un resultado del motor (sin el detalle por pasos). */
  function resumen(r) {
    return {
      estado: r.estado, inviable: r.inviable, consumo: r.consumoNeto, energiaNeta: r.energiaNeta,
      socFinal: r.socFinal, regenerada: r.energiaRegenerada, traccion: r.energiaTraccion, auxiliar: r.energiaAuxiliar,
      autonomia: r.autonomia, distancia: r.distanciaRealKm, desnivelNeto: r.desnivelNeto, huella: r.huella, avisos: r.avisos
    };
  }

  /** Ejecuta un experimento para los vehículos indicados. */
  function ejecutar(clave, vehiculos, parametros) {
    const ex = EXPERIMENTOS[clave];
    vehiculos = vehiculos || datos.ORDEN_VEHICULOS;
    const filas = [];
    vehiculos.forEach(function (id) {
      const ref = resumen(motor.simular(ex.construir(id, ex.valorReferencia, parametros), { detalle: false }));
      ex.valores.forEach(function (valor) {
        const r = resumen(motor.simular(ex.construir(id, valor, parametros), { detalle: false }));
        filas.push({
          vehiculo: id, valor: valor, etiqueta: ex.etiquetas ? ex.etiquetas[valor] : String(valor),
          r: r, variacion: motor.variacion(r.consumo, ref.consumo),
          diferenciaKWh: (r.energiaNeta - ref.energiaNeta)
        });
      });
    });
    const out = { clave: clave, experimento: ex, filas: filas };
    if (clave === 'regeneracion') out.compensacion = compensacion(vehiculos, parametros);
    return out;
  }

  /**
   * ¿Cuánto compensa la regeneración el consumo extra de subir y bajar?
   *   extra sin regeneración = E(montaña, ηr = 0) − E(llano)
   *   extra con regeneración = E(montaña, ηr)     − E(llano)
   *   compensación (%)       = 100 · (1 − extra con / extra sin)
   */
  function compensacion(vehiculos, parametros, pendientes) {
    pendientes = pendientes || [3, 6];
    const filas = [];
    vehiculos.forEach(function (id) {
      const llano = motor.simular(referencia(id, parametros), { detalle: false });
      pendientes.forEach(function (s) {
        const sin = conTramos(referencia(id, parametros), montana(s)); sin.parametros.etaR = 0;
        const con = conTramos(referencia(id, parametros), montana(s));
        const rs = motor.simular(sin, { detalle: false }), rc = motor.simular(con, { detalle: false });
        const extraSin = rs.energiaNeta - llano.energiaNeta, extraCon = rc.energiaNeta - llano.energiaNeta;
        filas.push({
          vehiculo: id, pendiente: s, etaR: con.parametros.etaR, llano: llano.energiaNeta, sinReg: rs.energiaNeta, conReg: rc.energiaNeta,
          extraSin: extraSin, extraCon: extraCon, regenerada: rc.energiaRegenerada,
          compensacion: extraSin > 1e-9 ? 100 * (1 - extraCon / extraSin) : null
        });
      });
    });
    return filas;
  }

  /**
   * Comparación de factores: amplitud del cambio de consumo (máx − mín de la variación %)
   * dentro de los intervalos fijados. No se generaliza fuera de ellos.
   */
  function compararFactores(vehiculos, parametros) {
    vehiculos = vehiculos || datos.ORDEN_VEHICULOS;
    const claves = Object.keys(EXPERIMENTOS).filter(function (k) { return EXPERIMENTOS[k].factor; });
    const porVehiculo = {};
    vehiculos.forEach(function (id) {
      porVehiculo[id] = claves.map(function (k) {
        const res = ejecutar(k, [id], parametros);
        const vars = res.filas.map(function (f) { return f.variacion; }).filter(function (v) { return v !== null; });
        const kwh = res.filas.map(function (f) { return f.diferenciaKWh; });
        return {
          clave: k, nombre: EXPERIMENTOS[k].nombre, grupo: EXPERIMENTOS[k].grupo,
          intervalo: EXPERIMENTOS[k].valores[0] + ' a ' + EXPERIMENTOS[k].valores[EXPERIMENTOS[k].valores.length - 1] + ' ' + EXPERIMENTOS[k].unidad,
          min: Math.min.apply(null, vars), max: Math.max.apply(null, vars),
          amplitud: Math.max.apply(null, vars) - Math.min.apply(null, vars),
          amplitudKWh: Math.max.apply(null, kwh) - Math.min.apply(null, kwh),
          filas: res.filas
        };
      }).sort(function (a, b) { return b.amplitud - a.amplitud; });
    });
    return porVehiculo;
  }

  /** Variantes de parámetros para el análisis de incertidumbre (uno cada vez, especificación §6). */
  function variantesIncertidumbre() {
    const P = datos.PARAMETROS;
    return [
      { id: 'base', nombre: 'Valores de referencia', cambios: {} },
      { id: 'crrMin', nombre: 'Crr = ' + P.crr.rango[0], cambios: { crr: P.crr.rango[0] } },
      { id: 'crrMax', nombre: 'Crr = ' + P.crr.rango[1], cambios: { crr: P.crr.rango[1] } },
      { id: 'etaMin', nombre: 'ηt = ' + P.etaT.rango[0], cambios: { etaT: P.etaT.rango[0] } },
      { id: 'etaMax', nombre: 'ηt = ' + P.etaT.rango[1], cambios: { etaT: P.etaT.rango[1] } },
      { id: 'termMin', nombre: 'kCalef = ' + P.kCalef.rango[0] + ', kRefrig = ' + P.kRefrig.rango[0], cambios: { kCalef: P.kCalef.rango[0], kRefrig: P.kRefrig.rango[0] } },
      { id: 'termMax', nombre: 'kCalef = ' + P.kCalef.rango[1] + ', kRefrig = ' + P.kRefrig.rango[1], cambios: { kCalef: P.kCalef.rango[1], kRefrig: P.kRefrig.rango[1] } },
      { id: 'rho', nombre: 'Densidad del aire según la temperatura', cambios: { densidadVariable: true } }
    ];
  }

  /** Repite la comparación de factores con cada variante e indica si cambia el orden. */
  function analisisIncertidumbre(vehiculos, parametrosBase) {
    vehiculos = vehiculos || datos.ORDEN_VEHICULOS;
    const variantes = variantesIncertidumbre();
    const salida = {};
    vehiculos.forEach(function (id) {
      let ordenBase = null;
      salida[id] = variantes.map(function (va) {
        const p = Object.assign({}, parametrosBase || {}, va.cambios);
        const fac = compararFactores([id], p)[id];
        const orden = fac.map(function (f) { return f.clave; });
        if (!ordenBase) ordenBase = orden;
        return { variante: va, orden: orden, factores: fac, cambiaOrden: orden.join('|') !== ordenBase.join('|') };
      });
    });
    return salida;
  }

  return {
    EXPERIMENTOS: EXPERIMENTOS,
    referencia: referencia,
    montana: montana,
    subidaNeta: subidaNeta,
    ejecutar: ejecutar,
    compensacion: compensacion,
    compararFactores: compararFactores,
    variantesIncertidumbre: variantesIncertidumbre,
    analisisIncertidumbre: analisisIncertidumbre
  };
});
