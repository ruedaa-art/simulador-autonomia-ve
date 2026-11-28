/*
 * EV Range Lab — exportar.js
 * ------------------------------------------------------------------
 * Generación de CSV (resumen y detalle por paso) y JSON reproducible.
 * Formato por defecto (modificación 4): separador «;» y coma decimal,
 * apto para hojas de cálculo en castellano. Formato internacional:
 * separador «,» y punto decimal. Codificación UTF-8 con BOM.
 * Cada exportación incluye la versión del modelo, la huella de la
 * configuración y todos los parámetros (modificación 12).
 */
(function (raiz, fabrica) {
  const esNode = typeof module === 'object' && module.exports;
  const datos = esNode ? require('./datos.js') : raiz.EVRL.datos;
  const modulo = fabrica(datos);
  if (esNode) module.exports = modulo;
  else { raiz.EVRL = raiz.EVRL || {}; raiz.EVRL.exportar = modulo; }
})(typeof self !== 'undefined' ? self : this, function (datos) {
  'use strict';

  const FORMATOS = {
    es: { nombre: 'Castellano (separador «;», coma decimal)', sep: ';', dec: ',' },
    int: { nombre: 'Internacional (separador «,», punto decimal)', sep: ',', dec: '.' }
  };

  function celda(valor, fmt, decimales) {
    if (valor === null || valor === undefined || (typeof valor === 'number' && !isFinite(valor))) return '';
    if (typeof valor === 'number') {
      let s = decimales != null ? valor.toFixed(decimales) : String(Math.round(valor * 1e6) / 1e6);
      if (fmt.dec !== '.') s = s.replace('.', fmt.dec);
      return s;
    }
    if (typeof valor === 'boolean') return valor ? 'sí' : 'no';
    let s = String(valor);
    if (s.indexOf(fmt.sep) >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function tabla(cabecera, filas, formato) {
    const fmt = FORMATOS[formato] || FORMATOS.es;
    const lineas = [cabecera.map(function (c) { return celda(c, fmt); }).join(fmt.sep)];
    filas.forEach(function (f) { lineas.push(f.map(function (v) { return celda(v, fmt); }).join(fmt.sep)); });
    return '﻿' + lineas.join('\r\n') + '\r\n';
  }

  /** Columnas del CSV de resumen (especificación §7 + trazabilidad). */
  const COLUMNAS_RESUMEN = [
    ['id', function (r, x) { return x.id; }],
    ['version_modelo', function (r) { return r.versionModelo; }],
    ['huella_configuracion', function (r) { return r.huella; }],
    ['fecha', function (r, x) { return x.fecha || ''; }],
    ['vehiculo', function (r) { return r.vehiculo.nombre; }],
    ['trayecto', function (r) { return r.entrada.trayecto.modo; }],
    ['capacidad_util_kWh', function (r) { return r.vehiculo.capacidadUtil; }],
    ['masa_vehiculo_kg', function (r) { return r.masa.vehiculo; }],
    ['masa_incluye_conductor', function (r) { return r.vehiculo.masaIncluyeConductor; }],
    ['ocupantes', function (r) { return r.entrada.condiciones.ocupantes; }],
    ['masa_ocupante_kg', function (r) { return r.entrada.condiciones.masaOcupante; }],
    ['equipaje_kg', function (r) { return r.entrada.condiciones.equipaje; }],
    ['masa_total_kg', function (r) { return r.masa.total; }],
    ['masa_maxima_kg', function (r) { return r.masa.maxima; }],
    ['temperatura_C', function (r) { return r.entrada.condiciones.temperatura; }],
    ['climatizacion', function (r) { return r.entrada.condiciones.climatizacion === 'off' ? 'desactivada' : 'automática'; }],
    ['modelo_termico', function (r) { return r.entrada.parametros.modeloTermico; }],
    ['potencia_auxiliar_kW', function (r) { return r.auxiliar.total; }],
    ['densidad_variable', function (r) { return r.entrada.parametros.densidadVariable; }],
    ['densidad_aire_kg_m3', function (r) { return r.densidadAire; }],
    ['cx', function (r) { return r.vehiculo.cx; }],
    ['area_frontal_m2', function (r) { return r.vehiculo.area; }],
    ['crr', function (r) { return r.entrada.parametros.crr; }],
    ['eta_traccion', function (r) { return r.entrada.parametros.etaT; }],
    ['eta_regenerativo', function (r) { return r.entrada.parametros.etaR; }],
    ['p_reg_max_kW', function (r) { return r.entrada.parametros.pRegMax; }],
    ['p_aux_base_kW', function (r) { return r.entrada.parametros.pAuxBase; }],
    ['k_calefaccion_kW_C', function (r) { return r.entrada.parametros.kCalef; }],
    ['k_refrigeracion_kW_C', function (r) { return r.entrada.parametros.kRefrig; }],
    ['aceleracion_m_s2', function (r) { return r.entrada.dinamica.aceleracion; }],
    ['deceleracion_m_s2', function (r) { return r.entrada.dinamica.deceleracion; }],
    ['paso_max_s', function (r) { return r.entrada.parametros.pasoMax; }],
    ['soc_inicial_pct', function (r) { return r.socInicial; }],
    ['soc_final_pct', function (r) { return r.socFinal; }],
    ['distancia_solicitada_km', function (r) { return r.distanciaSolicitadaKm; }],
    ['distancia_real_km', function (r) { return r.distanciaRealKm; }],
    ['duracion_s', function (r) { return r.duracionS; }],
    ['desnivel_positivo_m', function (r) { return r.desnivelPositivo; }],
    ['desnivel_negativo_m', function (r) { return r.desnivelNegativo; }],
    ['desnivel_neto_m', function (r) { return r.desnivelNeto; }],
    ['energia_traccion_kWh', function (r) { return r.energiaTraccion; }],
    ['energia_auxiliar_kWh', function (r) { return r.energiaAuxiliar; }],
    ['energia_regenerada_kWh', function (r) { return r.energiaRegenerada; }],
    ['energia_neta_kWh', function (r) { return r.energiaNeta; }],
    ['consumo_neto_kWh_100km', function (r) { return r.consumoNeto; }],
    ['autonomia_km', function (r) { return r.autonomia; }],
    ['estado', function (r) { return r.estadoTexto + (r.inviable ? ' (no viable)' : ''); }],
    ['advertencias', function (r) { return r.avisos.join(' | '); }]
  ];

  /** CSV resumen de una lista de ejecuciones [{ id, fecha, resultado }]. */
  function csvResumen(ejecuciones, formato) {
    const cab = COLUMNAS_RESUMEN.map(function (c) { return c[0]; });
    const filas = ejecuciones.map(function (x) { return COLUMNAS_RESUMEN.map(function (c) { return c[1](x.resultado, x); }); });
    return tabla(cab, filas, formato);
  }

  /** CSV de detalle por paso de una ejecución. */
  function csvDetalle(ejecucion, formato) {
    const r = ejecucion.resultado, d = r.detalle;
    const cab = ['id', 'version_modelo', 'huella_configuracion', 'tiempo_s', 'distancia_km', 'velocidad_kmh', 'pendiente_pct', 'altitud_m', 'soc_pct',
      'energia_traccion_kWh', 'energia_auxiliar_kWh', 'energia_regenerada_kWh', 'potencia_bateria_kW'];
    const filas = [];
    if (d) {
      for (let i = 0; i < d.t.length; i++) {
        filas.push([ejecucion.id, r.versionModelo, r.huella, d.t[i], d.x[i] / 1000, d.v[i] * 3.6, d.pendiente[i], d.h[i], d.soc[i], d.eTr[i], d.eAux[i], d.eReg[i], d.pBat[i]]);
      }
    }
    return tabla(cab, filas, formato);
  }

  /** JSON completo para reproducir una simulación (entrada + parámetros + tramos + resumen). */
  function jsonEjecucion(ejecucion) {
    const r = ejecucion.resultado;
    const resumenR = {};
    Object.keys(r).forEach(function (k) { if (k !== 'detalle' && k !== 'entrada') resumenR[k] = r[k]; });
    return JSON.stringify({
      aplicacion: 'EV Range Lab',
      versionModelo: r.versionModelo,
      especificacion: datos.VERSION_ESPECIFICACION,
      huellaConfiguracion: r.huella,
      id: ejecucion.id,
      fecha: ejecucion.fecha || null,
      nota: 'Para reproducir la simulación, importe «entrada» en EV Range Lab (versión del modelo indicada).',
      entrada: r.entrada,
      resumen: resumenR
    }, null, 2);
  }

  /** Tabla genérica (experimentos y sensibilidad). */
  function csvTabla(cabecera, filas, formato) { return tabla(cabecera, filas, formato); }

  /** Lee un CSV de perfil velocidad-tiempo. Acepta «;» o «,» y coma o punto decimal. */
  function leerPerfilCSV(texto) {
    const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== '#'; });
    if (!lineas.length) return { puntos: [], avisos: ['Archivo vacío.'] };
    const sep = lineas[0].indexOf(';') >= 0 ? ';' : (lineas[0].indexOf('\t') >= 0 ? '\t' : ',');
    const puntos = [], avisos = [];
    lineas.forEach(function (l, i) {
      const c = l.split(sep).map(function (x) { return x.trim().replace(',', '.'); });
      const t = Number(c[0]), v = Number(c[1]), pend = c.length > 2 && c[2] !== '' ? Number(c[2]) : 0;
      if (!isFinite(t) || !isFinite(v)) { if (i > 0) avisos.push('Fila ' + (i + 1) + ' ignorada (no numérica).'); return; }
      puntos.push([t, v, isFinite(pend) ? pend : 0]);
    });
    return { puntos: puntos, avisos: avisos, separador: sep };
  }

  return { FORMATOS: FORMATOS, csvResumen: csvResumen, csvDetalle: csvDetalle, jsonEjecucion: jsonEjecucion, csvTabla: csvTabla, leerPerfilCSV: leerPerfilCSV, celda: celda };
});
