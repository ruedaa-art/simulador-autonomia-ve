/*
 * EV Range Lab — pruebas.js
 * ------------------------------------------------------------------
 * Casos de prueba del motor. Se ejecutan:
 *   · en Node:        node tests/ejecutar-node.js
 *   · en el navegador: abrir tests/index.html (o pestaña «Pruebas» de la app)
 * Los valores esperados de las pruebas de aceptación proceden de la
 * especificación v1.0, §5 (modelo, no datos reales).
 */
(function (raiz, fabrica) {
  const esNode = typeof module === 'object' && module.exports;
  const dep = esNode
    ? { datos: require('../js/datos.js'), motor: require('../js/motor.js'), experimentos: require('../js/experimentos.js'), exportar: require('../js/exportar.js') }
    : raiz.EVRL;
  const modulo = fabrica(dep.datos, dep.motor, dep.experimentos, dep.exportar);
  if (esNode) module.exports = modulo;
  else { raiz.EVRL = raiz.EVRL || {}; raiz.EVRL.pruebas = modulo; }
})(typeof self !== 'undefined' ? self : this, function (datos, motor, experimentos, exportar) {
  'use strict';

  const casos = [];
  function caso(grupo, nombre, fn) { casos.push({ grupo: grupo, nombre: nombre, fn: fn }); }

  function cerca(obtenido, esperado, tol, etiqueta) {
    if (!(Math.abs(obtenido - esperado) <= tol)) {
      throw new Error((etiqueta || 'valor') + ': obtenido ' + fmt(obtenido) + ', esperado ' + fmt(esperado) + ' ± ' + tol);
    }
    return (etiqueta || 'valor') + ' = ' + fmt(obtenido) + ' (esperado ' + fmt(esperado) + ' ± ' + tol + ')';
  }
  function cierto(cond, msg) { if (!cond) throw new Error(msg); return msg; }
  function fmt(x) { return typeof x === 'number' ? (Math.round(x * 1e6) / 1e6).toString() : String(x); }
  const ref = function (id) { return motor.entradaReferencia(id); };
  const sim = function (e) { return motor.simular(e, { detalle: true }); };

  // ------------------------------------------------------------------
  // A. Pruebas de aceptación de la especificación (§5)
  // ------------------------------------------------------------------
  const esperado = { tesla: [12.01, 79.98], byd: [14.18, 75.69], hyundai: [13.98, 78.62] };
  Object.keys(esperado).forEach(function (id) {
    caso('Aceptación', 'Referencia ' + datos.VEHICULOS[id].nombre + ': consumo y SOC final', function () {
      const r = sim(ref(id));
      return [cerca(r.consumoNeto, esperado[id][0], 0.02, 'consumo (kWh/100 km)'), cerca(r.socFinal, esperado[id][1], 0.02, 'SOC final (%)')];
    });
  });
  caso('Aceptación', 'Tesla, llano, 120 km/h', function () {
    const e = ref('tesla'); e.trayecto.simple.velocidad = 120;
    return cerca(sim(e).consumoNeto, 16.45, 0.02, 'consumo (kWh/100 km)');
  });
  caso('Aceptación', 'Tesla: área frontal y masa con un ocupante', function () {
    const r = sim(ref('tesla'));
    return [cerca(r.vehiculo.area, 2.2659725, 1e-9, 'área (m²)'), cerca(r.masa.total, 1838, 1e-9, 'masa total (kg)')];
  });
  caso('Aceptación', 'Regeneración desactivada: 0 kWh y nunca gasta menos que con regeneración', function () {
    const msgs = [];
    datos.ORDEN_VEHICULOS.forEach(function (id) {
      const con = experimentos.referencia(id); con.trayecto.modo = 'tramos'; con.trayecto.tramos.lista = experimentos.montana(6);
      const sin = motor.copiaProfunda(con); sin.parametros.etaR = 0;
      const rc = sim(con), rs = sim(sin);
      cierto(rs.energiaRegenerada === 0, 'Energía recuperada con ηr = 0 debe ser 0');
      cierto(rc.energiaNeta <= rs.energiaNeta + 1e-12, 'Con regeneración no puede gastarse más');
      msgs.push(id + ': sin reg. ' + rs.energiaNeta.toFixed(3) + ' kWh ≥ con reg. ' + rc.energiaNeta.toFixed(3) + ' kWh');
    });
    return msgs;
  });
  caso('Aceptación', 'SOC lleno y bajada: el SOC nunca supera el 100 %', function () {
    const e = ref('tesla'); e.trayecto.simple.pendiente = -10; e.trayecto.simple.distancia = 20; e.parametros.etaR = 0.9;
    const r = sim(e);
    const max = Math.max.apply(null, r.detalle.soc);
    return [cierto(max <= 100 + 1e-9, 'SOC máximo = ' + max.toFixed(6) + ' %'), cierto(r.energiaRegLimitadaBateria > 0, 'Recuperación limitada por batería llena: ' + r.energiaRegLimitadaBateria.toFixed(3) + ' kWh')];
  });
  caso('Aceptación', 'SOC inicial 0 %: no arranca', function () {
    const e = ref('byd'); e.condiciones.socInicial = 0;
    const r = sim(e);
    return [cierto(r.estado === 'sin_energia', 'estado = ' + r.estado), cierto(r.distanciaRealKm === 0, 'distancia real = 0 km')];
  });
  caso('Aceptación', 'Batería agotada a mitad de tramo: para, SOC ≥ 0 y distancia real ≤ solicitada', function () {
    const e = ref('byd'); e.condiciones.socInicial = 5; e.trayecto.simple.distancia = 100;
    const r = sim(e);
    const esperadoKm = 58.3 * 0.05 / (r.energiaTraccion + r.energiaAuxiliar) * r.distanciaRealKm; // coherencia
    return [cierto(r.estado === 'agotada', 'estado = ' + r.estado), cierto(r.socFinal >= 0 && r.socFinal < 1e-9, 'SOC final = ' + r.socFinal),
      cierto(r.distanciaRealKm < r.distanciaSolicitadaKm, 'distancia real ' + r.distanciaRealKm.toFixed(3) + ' km < 100 km'),
      cerca(r.distanciaRealKm, 58.3 * 0.05 / (14.175176 / 100), 0.01, 'distancia hasta agotar (km)'), cerca(esperadoKm, r.distanciaRealKm, 1e-6, 'coherencia')];
  });
  caso('Aceptación', 'Consistencia energética: Cútil·(SOC0 − SOCf)/100 = Etr + Eaux − Ereg', function () {
    const msgs = [];
    const entradas = [ref('tesla'), (function () { const e = ref('hyundai'); e.trayecto.modo = 'tramos'; e.trayecto.tramos.lista = experimentos.montana(6); return e; })(),
      (function () { const e = ref('byd'); e.trayecto.modo = 'ciclo'; return e; })()];
    entradas.forEach(function (e) {
      const r = sim(e);
      cierto(Math.abs(r.comprobacionEnergetica) < 1e-9, e.vehiculo + ' / ' + e.trayecto.modo + ': desajuste ' + r.comprobacionEnergetica.toExponential(2) + ' kWh');
      msgs.push(e.vehiculo + ' / ' + e.trayecto.modo + ': desajuste ' + r.comprobacionEnergetica.toExponential(2) + ' kWh');
    });
    return msgs;
  });
  caso('Aceptación', 'Reproducibilidad: mismas entradas, resultados idénticos y misma huella', function () {
    const e = ref('hyundai'); e.trayecto.modo = 'ciclo';
    const a = sim(e), b = sim(e);
    return [cierto(a.consumoNeto === b.consumoNeto && a.socFinal === b.socFinal, 'consumo idéntico: ' + a.consumoNeto), cierto(a.huella === b.huella, 'huella ' + a.huella)];
  });

  // ------------------------------------------------------------------
  // B. Pruebas adicionales propuestas (modificación 11)
  // ------------------------------------------------------------------
  caso('Adicionales', 'Convergencia: paso de 1 s frente a 0,1 s en el ciclo urbano', function () {
    const e1 = ref('tesla'); e1.trayecto.modo = 'ciclo'; e1.trayecto.ciclo.distancia = 10;
    const e2 = motor.copiaProfunda(e1); e2.parametros.pasoMax = 0.1;
    const a = motor.simular(e1, { detalle: false }).consumoNeto, b = motor.simular(e2, { detalle: false }).consumoNeto;
    const dif = 100 * Math.abs(a - b) / b;
    return cierto(dif < 0.1, 'diferencia ' + dif.toFixed(4) + ' % (< 0,1 %); 1 s: ' + a.toFixed(4) + ', 0,1 s: ' + b.toFixed(4));
  });
  caso('Adicionales', 'Energía potencial: subir 300 m frente al cálculo a mano', function () {
    const e = ref('tesla'); e.trayecto.simple.distancia = 10; e.trayecto.simple.pendiente = datos.pendienteParaDesnivel(10, 300);
    const r = sim(e);
    const m = 1838, g = 9.81, v = 25, L = 10000;
    const th = Math.atan(e.trayecto.simple.pendiente / 100);
    const Fa = 0.5 * 1.225 * 0.22 * 2.2659725 * v * v;
    const W = (Fa + 0.010 * m * g * Math.cos(th)) * L + m * g * 300;
    const Etr = W / 3.6e6 / 0.9;
    return [cerca(r.desnivelNeto, 300, 1e-6, 'desnivel (m)'), cerca(r.energiaTraccion, Etr, 1e-9, 'energía de tracción (kWh)'),
      cerca(m * g * 300 / 3.6e6, 1.5025, 0.0001, 'ΔEp = m·g·Δh (kWh)')];
  });
  caso('Adicionales', 'Límite de potencia de regeneración activo', function () {
    const e = ref('tesla'); e.trayecto.simple.velocidad = 130; e.trayecto.simple.pendiente = -15; e.trayecto.simple.distancia = 5;
    e.parametros.etaR = 0.9; e.parametros.pRegMax = 30; e.condiciones.socInicial = 50;
    const r = sim(e);
    const esperadoE = 30 * r.duracionS / 3600;
    return [cerca(r.energiaRegenerada, esperadoE, 1e-9, 'energía recuperada = 30 kW · t (kWh)'), cierto(r.energiaRegLimitadaPotencia > 0, 'energía perdida por el límite: ' + r.energiaRegLimitadaPotencia.toFixed(3) + ' kWh')];
  });
  caso('Adicionales', 'Deceleración suave: el aire y la rodadura bastan, no hay regeneración', function () {
    const e = ref('tesla'); e.trayecto.modo = 'tramos'; e.dinamica.deceleracion = 0.2;
    e.trayecto.tramos = { lista: [{ tipo: 'tramo', longitud: 5, pendiente: 0, velocidad: 120 }, { tipo: 'tramo', longitud: 5, pendiente: 0, velocidad: 100 }], inicio: 'velocidad', final: 'velocidad' };
    const r = sim(e);
    return [cierto(r.energiaRegenerada === 0, 'energía recuperada = ' + r.energiaRegenerada + ' kWh'), cierto(r.energiaFrenadoMecanica === 0, 'sin frenado mecánico')];
  });
  caso('Adicionales', 'Geometría del ciclo urbano: 785,75 m y 88,15 s por ciclo', function () {
    const e = ref('tesla'); e.trayecto.modo = 'ciclo'; e.trayecto.ciclo.distancia = 0.785751 * 3;
    const r = sim(e);
    const v = 50 / 3.6;
    const L = v * v / 2 + v * 45 + v * v / 3;
    const T = v / 1 + 45 + v / 1.5 + 20;
    return [cerca(L, 785.751, 0.001, 'longitud del ciclo (m)'), cerca(T, 88.148, 0.001, 'duración del ciclo (s)'), cerca(r.duracionS, 3 * T - 20, 0.6, 'duración de 3 ciclos sin la última parada (s)')];
  });
  caso('Adicionales', 'Ciclo urbano de 100 km: último ciclo parcial señalado', function () {
    const e = ref('tesla'); e.trayecto.modo = 'ciclo';
    const r = sim(e);
    return [cerca(r.distanciaRealKm, 100, 1e-6, 'distancia real (km)'), cierto(r.avisos.some(function (a) { return a.indexOf('parcial') >= 0; }), 'aviso de ciclo parcial presente')];
  });
  caso('Adicionales', 'Modelo empírico: Paux a 23 °C y −7 °C, sin doble cómputo de la calefacción', function () {
    const p = datos.parametrosPorDefecto(); p.modeloTermico = 'empirico';
    const cal = motor.calibracionEmpirica('tesla', p);
    const a23 = motor.potenciaAuxiliar(23, { climatizacion: 'auto' }, p, 'tesla');
    const a7 = motor.potenciaAuxiliar(-7, { climatizacion: 'auto' }, p, 'tesla');
    return [cerca(a23.total, 0.5, 1e-12, 'Paux(23 °C) (kW)'), cerca(a7.total, 0.5 + cal.deltaP, 1e-12, 'Paux(−7 °C) (kW)'),
      cierto(a7.calefaccion === 0, 'término físico de calefacción = 0 en modo empírico'),
      cerca(cal.deltaP, (23.936 - 13.529) * 23.266 / 100 / 0.5, 1e-9, 'ΔP Tesla (kW)')];
  });
  caso('Adicionales', 'Modelo físico: ejemplo de la especificación (−7 °C → 3,50 kW; 23 °C → 0,50 kW)', function () {
    const p = datos.parametrosPorDefecto();
    return [cerca(motor.potenciaAuxiliar(-7, { climatizacion: 'auto' }, p, 'byd').total, 3.5, 1e-12, 'Paux(−7 °C)'),
      cerca(motor.potenciaAuxiliar(23, { climatizacion: 'auto' }, p, 'byd').total, 0.5, 1e-12, 'Paux(23 °C)'),
      cerca(motor.potenciaAuxiliar(-7, { climatizacion: 'off' }, p, 'byd').total, 0.5, 1e-12, 'Paux(−7 °C, clima desactivado)')];
  });
  caso('Adicionales', 'Densidad del aire: 1,225 kg/m³ a 15 °C con la opción variable', function () {
    const p = datos.parametrosPorDefecto(); p.densidadVariable = true;
    return [cerca(motor.densidadAire(15, p), 1.225, 0.001, 'ρ(15 °C)'), cerca(motor.densidadAire(-7, p), 1.3263, 0.001, 'ρ(−7 °C)'),
      cerca(motor.densidadAire(-7, datos.parametrosPorDefecto()), 1.225, 0, 'ρ constante por defecto')];
  });
  caso('Adicionales', 'Autonomía: solo en perfiles repetibles con desnivel neto cero', function () {
    const r1 = sim(ref('tesla'));
    const e2 = ref('tesla'); e2.trayecto.modo = 'tramos'; e2.trayecto.tramos.lista = experimentos.subidaNeta(300);
    const e3 = ref('tesla'); e3.trayecto.simple.pendiente = -6; e3.trayecto.simple.distancia = 10;
    const e4 = ref('tesla'); e4.trayecto.modo = 'tramos'; e4.trayecto.tramos.lista = experimentos.montana(6);
    const r2 = sim(e2), r3 = sim(e3), r4 = sim(e4);
    return [cerca(r1.autonomia, 100 * 60 / r1.consumoNeto, 1e-9, 'autonomía de referencia (km)'),
      cierto(r2.autonomia === null, 'subida neta: autonomía no aplicable (' + r2.motivoAutonomia + ')'),
      cierto(r3.autonomia === null, 'bajada aislada: autonomía no aplicable'),
      cierto(r4.autonomia !== null, 'montaña ida y vuelta: autonomía calculada (' + r4.autonomia.toFixed(1) + ' km)')];
  });
  caso('Adicionales', 'Experimentos de desnivel neto: +300 m y +600 m exactos', function () {
    const ex = experimentos.EXPERIMENTOS.desnivelNeto;
    const r3 = sim(ex.construir('byd', 300)), r6 = sim(ex.construir('byd', 600));
    return [cerca(r3.desnivelNeto, 300, 1e-6, 'desnivel (m)'), cerca(r6.desnivelNeto, 600, 1e-6, 'desnivel (m)'), cerca(r6.distanciaRealKm, 100, 1e-9, 'distancia (km)')];
  });
  caso('Adicionales', 'Filtro de viabilidad: BYD acelerando a 2 m/s² hasta 130 km/h', function () {
    const e = ref('byd'); e.trayecto.modo = 'tramos'; e.dinamica.aceleracion = 2;
    e.trayecto.tramos = { lista: [{ tipo: 'tramo', longitud: 1, pendiente: 0, velocidad: 130 }], inicio: 'parado', final: 'velocidad' };
    const r = sim(e), r0 = sim(ref('byd'));
    return [cierto(r.inviable, 'marcado como no viable (máx. ' + r.potenciaMecanicaMaxKW.toFixed(1) + ' kW > 150 kW)'), cierto(!r0.inviable, 'la referencia es viable')];
  });
  caso('Adicionales', 'Tramo demasiado corto: se avisa y no se fuerza la velocidad', function () {
    const e = ref('tesla'); e.trayecto.modo = 'tramos';
    e.trayecto.tramos = { lista: [{ tipo: 'tramo', longitud: 0.1, pendiente: 0, velocidad: 120 }, { tipo: 'parada', duracion: 10 }], inicio: 'parado', final: 'parar' };
    const r = sim(e);
    const vmax = Math.max.apply(null, r.detalle.v) * 3.6;
    return [cierto(r.avisos.some(function (a) { return a.indexOf('demasiado corto') >= 0; }), 'aviso presente'), cierto(vmax < 120, 'velocidad máxima ' + vmax.toFixed(1) + ' km/h < 120 km/h'),
      cerca(r.distanciaRealKm, 0.1, 1e-9, 'distancia (km)')];
  });
  caso('Adicionales', 'Perfil importado con velocidades > 130 km/h', function () {
    const e = ref('tesla'); e.trayecto.modo = 'perfil';
    e.trayecto.perfil = { nombre: 'prueba', puntos: [[0, 0, 0], [20, 140, 0], [80, 140, 0], [100, 0, 0]] };
    const r = sim(e);
    const vmax = Math.max.apply(null, r.detalle.v) * 3.6;
    const dist = (140 / 3.6) * (10 + 60 + 10) / 1000;
    return [cerca(vmax, 140, 1e-9, 'velocidad máxima (km/h)'), cerca(r.distanciaRealKm, dist, 1e-9, 'distancia (km)')];
  });
  caso('Adicionales', 'Masa: convención «incluye conductor» y aviso de masa máxima', function () {
    const e = ref('byd'); e.ajustesVehiculo.masaIncluyeConductor = true;
    const r = sim(e);
    const e2 = ref('byd'); e2.condiciones.ocupantes = 5; e2.condiciones.equipaje = 100;
    const r2 = sim(e2);
    return [cerca(r.masa.total, 1658, 1e-9, 'masa con conductor incluido (kg)'), cierto(r2.masa.excede, 'aviso de masa máxima: ' + r2.masa.total + ' kg > 2068 kg'),
      cierto(r2.estado === 'completado', 'el cálculo no se recorta')];
  });
  caso('Adicionales', 'CSV: coma decimal y «;» por defecto; formato internacional opcional', function () {
    const x = { id: 'p1', resultado: sim(ref('tesla')) };
    const es = exportar.csvResumen([x], 'es'), int = exportar.csvResumen([x], 'int');
    const filaEs = es.split('\r\n')[1], filaInt = int.split('\r\n')[1];
    return [cierto(filaEs.indexOf('12,01') >= 0 && filaEs.indexOf(';') > 0, 'castellano contiene «12,01…» y «;»'),
      cierto(filaInt.indexOf('12.01') >= 0, 'internacional contiene «12.01…»'),
      cierto(es.indexOf(datos.VERSION_MODELO) >= 0 && es.indexOf(x.resultado.huella) >= 0, 'incluye versión del modelo y huella')];
  });
  caso('Adicionales', 'Compensación de la regeneración en montaña ±6 %', function () {
    const c = experimentos.compensacion(['tesla'], null, [6])[0];
    return [cierto(c.compensacion > 0 && c.compensacion < 100, 'compensación ' + c.compensacion.toFixed(1) + ' % (entre 0 y 100 %)'),
      cierto(c.conReg < c.sinReg, 'con regeneración ' + c.conReg.toFixed(3) + ' < sin regeneración ' + c.sinReg.toFixed(3) + ' kWh')];
  });

  // ------------------------------------------------------------------
  function ejecutarTodas() {
    return casos.map(function (c) {
      const t0 = Date.now();
      try {
        let det = c.fn();
        if (!Array.isArray(det)) det = [det];
        return { grupo: c.grupo, nombre: c.nombre, ok: true, detalle: det, ms: Date.now() - t0 };
      } catch (e) {
        return { grupo: c.grupo, nombre: c.nombre, ok: false, detalle: [e.message], ms: Date.now() - t0 };
      }
    });
  }

  return { casos: casos, ejecutarTodas: ejecutarTodas };
});
