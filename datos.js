/*
 * EV Range Lab — datos.js
 * ------------------------------------------------------------------
 * Datos técnicos de los vehículos, parámetros del modelo y fuentes.
 *
 * Cada dato lleva un «tipo» que indica su naturaleza:
 *   publicado  → cifra de una ficha técnica o del fabricante
 *   medido     → medición de un ensayo independiente (Green NCAP)
 *   calculado  → obtenido con una operación a partir de otros datos
 *   estimado   → aproximación justificada (p. ej. área frontal)
 *   supuesto   → hipótesis de trabajo del estudio (ajustable)
 *   referencia → valor de una versión equivalente, no certificado
 *   provisional→ valor pendiente de confirmar
 *
 * Este archivo NO contiene cálculos del simulador: solo datos.
 * Funciona en el navegador (variable global EVRL.datos) y en Node.
 */
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = modulo;
  else { raiz.EVRL = raiz.EVRL || {}; raiz.EVRL.datos = modulo; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Versión del modelo físico-matemático (cambia si cambian fórmulas o valores por defecto). */
  const VERSION_MODELO = '1.1.0';
  /** Versión de la especificación técnica de partida. */
  const VERSION_ESPECIFICACION = 'Especificaciones v1.0 (28/11/2026) + modificaciones acordadas 1–15';

  // ----------------------------------------------------------------
  // FUENTES
  // ----------------------------------------------------------------
  const FUENTES = {
    GN_T: { ref: '[1]', texto: 'Green NCAP (2024). Tesla Model 3 RWD. Ficha de ensayo (pp. 3–5) y hoja de resultados 24-TES-0211.', url: 'https://www.greenncap.com/wp-content/uploads/datasheets/2024/tesla-model-3-2024-0211.pdf' },
    GN_B: { ref: '[2]', texto: 'Green NCAP (2024). BYD Dolphin Design. Ficha de ensayo (pp. 3–5) y hoja de resultados 23-BYD-0175.', url: 'https://www.greenncap.com/wp-content/uploads/datasheets/2024/byd-dolphin-2024-0175.pdf' },
    GN_H: { ref: '[3]', texto: 'Green NCAP (2024). Hyundai Kona Electric. Ficha de ensayo (pp. 3–5) y hoja de resultados 24-HYU-0184.', url: 'https://www.greenncap.com/wp-content/uploads/datasheets/2024/hyundai-kona-2024-0184.pdf' },
    KM77_T: { ref: '[4]', texto: 'km77. Tesla Model 3 Tracción trasera (2023–2025): dimensiones y Cx.', url: 'https://www.km77.com/coches/tesla/model-3/2024/estandar/estandar/model-3-traccion-trasera/datos?nam=1' },
    KM77_B: { ref: '[5]', texto: 'km77. BYD Dolphin Design (2023–2025): dimensiones y Cx.', url: 'https://www.km77.com/coches/byd/dolphin/2024/estandar/estandar/dolphin-design/datos' },
    HY_SPEC: { ref: '[6]', texto: 'Hyundai Motor. All-new Kona Electric: especificaciones y aerodinámica.', url: 'https://www.hyundai.news/eu/articles/press-releases/all-new-kona-upscaled-multiplayer-accelerates-hyundais-electrification-vision.html' },
    EVDB_T: { ref: '[7]', texto: 'EV Database. Tesla Model 3 RWD Highland (2023–2025): masa máxima de referencia.', url: 'https://ev-database.org/car/1991/Tesla-Model-3-RWD' },
    BYD_BRO: { ref: '[8]', texto: 'BYD (julio 2024). Dolphin brochure: tabla de pesos y capacidades.', url: 'https://www.byd.com/content/dam/byd-site/eu/pdfs/dolphin/Dolphin-0724-BPS-EN-V7-web.pdf' },
    HY_UK: { ref: '[9]', texto: 'Hyundai UK (junio 2024). KONA Electric Technical Specifications: masa máxima 65 kWh.', url: 'https://www.hyundai.news/newsroom/dam/uk/press-kits/hyundai-uk-kona-electric-tech-spec-pricing-model-year-2024-0624.pdf' },
    AREA: { ref: '[10]', texto: 'A new model for accurately estimating energy consumption of road vehicles (2026). Transportation Research Interdisciplinary Perspectives, 38, 102123. Aproximación geométrica del área frontal.', url: 'https://doi.org/10.1016/j.trip.2026.102123' },
    NAS: { ref: '[11]', texto: 'National Research Council (2006). Tires and Passenger Vehicle Fuel Economy. Transportation Research Board Special Report 286. The National Academies Press. Intervalo de Crr 0,007–0,014.', url: 'https://doi.org/10.17226/11620' },
    MIRI: { ref: '[12]', texto: 'Miri, I., Fotouhi, A. y Ewin, N. (2021). Electric vehicle energy consumption modelling and estimation—A case study. International Journal of Energy Research, 45(1), 501–520. Fundamento físico; los rendimientos adoptados no son valores del artículo.', url: 'https://doi.org/10.1002/er.5700' },
    ZEROFY: { ref: '[13]', texto: 'Zerofy. Tesla Model 3 RWD Highland: recopilación de ensayo de autonomía a velocidad constante (fuente secundaria).', url: 'https://www.zerofy.net/vehicles/Tesla_Model_3_RWD_Highland.html' },
    GN_PROT: { ref: '[14]', texto: 'Green NCAP. Laboratory tests y procedimientos de ensayo (edición vigente en 2024).', url: 'https://www.greenncap.com/test-procedures/' },
    GTR15: { ref: '[15]', texto: 'UNECE. Global Technical Regulation n.º 15 (WLTP), anexo 1: ciclo WLTC clase 3b (1800 s, 23,266 km).', url: 'https://unece.org/transport/standards/transport/vehicle-regulations-wp29/global-technical-regulations-gtrs' },
    ESTUDIO: { ref: '—', texto: 'Supuesto del estudio (parámetro de trabajo ajustable, documentado en la memoria).', url: '' },
    FISICA: { ref: '—', texto: 'Constante física o ley física elemental.', url: '' }
  };

  // ----------------------------------------------------------------
  // VEHÍCULOS
  // d(v, unidad, tipo, fuente, nota) crea un dato documentado.
  // ----------------------------------------------------------------
  function d(v, u, tipo, fuente, nota) { return { v: v, u: u, tipo: tipo, fuente: fuente, nota: nota || '' }; }

  const NOTA_MASA = 'Green NCAP: «Actual vehicle mass = CoC 13.2 − 75 kg». Es la masa sin conductor.';

  const VEHICULOS = {
    tesla: {
      id: 'tesla',
      nombre: 'Tesla Model 3 RWD',
      nombreCorto: 'Tesla',
      version: '2024, tracción trasera (ensayo Green NCAP 24-TES-0211)',
      carroceria: 'Berlina',
      color: '#257de0',
      masa: d(1763, 'kg', 'publicado', 'GN_T', NOTA_MASA),
      masaIncluyeConductor: false,
      potencia: d(208, 'kW', 'publicado', 'GN_T', 'Potencia máxima del sistema (pico, no continua).'),
      capacidadDeclarada: d(60.0, 'kWh', 'publicado', 'GN_T'),
      capacidadUtil: d(60.0, 'kWh', 'medido', 'GN_T', 'Ficha p. 4: «Green NCAP confirmed a usable battery capacity of 60 kWh» (hoja de resultados: 60,14 kWh).'),
      capacidadMedidaGN: d(60.14, 'kWh', 'medido', 'GN_T', 'Hoja de resultados, «Measured Netto Battery Capacity».'),
      autonomiaDeclarada: d(513, 'km', 'publicado', 'GN_T', 'WLTP combinado.'),
      consumoDeclarado: d(13.2, 'kWh/100 km', 'publicado', 'GN_T', 'WLTP, medido desde la red.'),
      cx: d(0.22, '—', 'publicado', 'KM77_T', 'Valor del fabricante recogido por km77.'),
      anchura: d(1.850, 'm', 'publicado', 'KM77_T', 'Anchura sin retrovisores según la ficha (comprobar en la fuente).'),
      altura: d(1.441, 'm', 'publicado', 'KM77_T'),
      masaMaxima: d(2200, 'kg', 'referencia', 'EVDB_T', 'Versión equivalente; comprobar ficha o placa de la unidad.'),
      neumaticos: '235/45 R18',
      calefaccion: 'Calor residual y bomba de calor',
      foto: '', creditoFoto: '',   // p. ej. 'img/tesla.jpg' y el crédito de la imagen (solo fotos con licencia)
      greenNCAP: {
        rendimientoRed: d(0.8903, '—', 'medido', 'GN_T', 'Rendimiento red → batería: 60,14 kWh / 67,55 kWh recargados.'),
        energiaRecargada: d(67.55, 'kWh', 'medido', 'GN_T'),
        ensayos: {
          wltcFrio:     { red: 15.196, bateria: 13.529, autonomia: 444.5 },
          wltcCaliente: { red: 14.757, bateria: 13.138, autonomia: 457.8 },
          bab130:       { red: 20.844, bateria: 18.558, autonomia: 324.1 },
          frio7:        { red: 26.885, bateria: 23.936, autonomia: 251.3 },
          carretera:    { red: 14.223, bateria: 12.663, autonomia: 474.9, nota: 'On-Road Drive a unos 20 °C, carretera seca.' },
          urbanoCorto:  { red: 12.352, bateria: 10.997, autonomia: 546.9 }
        },
        media: { red: 16.932, autonomia: 408.8 }
      }
    },
    byd: {
      id: 'byd',
      nombre: 'BYD Dolphin Design',
      nombreCorto: 'BYD',
      version: '2024, tracción delantera (ensayo Green NCAP 23-BYD-0175)',
      carroceria: 'Compacto',
      color: '#f47230',
      masa: d(1658, 'kg', 'publicado', 'GN_B', NOTA_MASA),
      masaIncluyeConductor: false,
      potencia: d(150, 'kW', 'publicado', 'GN_B', 'Potencia máxima del sistema (pico, no continua).'),
      capacidadDeclarada: d(60.5, 'kWh', 'publicado', 'GN_B'),
      capacidadUtil: d(58.3, 'kWh', 'medido', 'GN_B', 'Ficha p. 4: «usable battery energy of 58.3 kWh» (hoja: 58,27 kWh).'),
      capacidadMedidaGN: d(58.27, 'kWh', 'medido', 'GN_B', 'Hoja de resultados, «Measured Netto Battery Capacity».'),
      autonomiaDeclarada: d(427, 'km', 'publicado', 'GN_B', 'WLTP combinado.'),
      consumoDeclarado: d(15.9, 'kWh/100 km', 'publicado', 'GN_B', 'WLTP, medido desde la red.'),
      cx: d(0.30, '—', 'publicado', 'KM77_B', 'Valor recogido por km77.'),
      anchura: d(1.770, 'm', 'publicado', 'KM77_B', 'Anchura sin retrovisores según la ficha (comprobar en la fuente).'),
      altura: d(1.570, 'm', 'publicado', 'KM77_B'),
      masaMaxima: d(2068, 'kg', 'publicado', 'BYD_BRO', 'Masa máxima autorizada del folleto técnico.'),
      neumaticos: '205/50 R17',
      calefaccion: 'Calor residual, PTC y bomba de calor',
      foto: '', creditoFoto: '',
      greenNCAP: {
        rendimientoRed: d(0.8514, '—', 'medido', 'GN_B', '58,27 kWh útiles / 68,44 kWh recargados.'),
        energiaRecargada: d(68.44, 'kWh', 'medido', 'GN_B'),
        ensayos: {
          wltcFrio:     { red: 17.066, bateria: 14.53, autonomia: 401.0 },
          wltcCaliente: { red: 16.723, bateria: 14.238, autonomia: 409.3 },
          bab130:       { red: 24.139, bateria: 20.551, autonomia: 283.5 },
          frio7:        { red: 25.570, bateria: 21.77, autonomia: 267.7 },
          carretera:    { red: 20.179, bateria: 17.18, autonomia: 339.2, nota: 'On-Road Drive a unos 6 °C.' },
          urbanoCorto:  { red: 14.306, bateria: 12.18, autonomia: 478.4 }
        },
        media: { red: 19.310, autonomia: 364.6 }
      }
    },
    hyundai: {
      id: 'hyundai',
      nombre: 'Hyundai Kona Electric',
      nombreCorto: 'Hyundai',
      version: '2024, tracción delantera, 160 kW (ensayo Green NCAP 24-HYU-0184)',
      carroceria: 'SUV compacto',
      color: '#00b894',
      masa: d(1785, 'kg', 'publicado', 'GN_H', NOTA_MASA),
      masaIncluyeConductor: false,
      potencia: d(160, 'kW', 'publicado', 'GN_H', 'Potencia máxima del sistema (pico, no continua).'),
      capacidadDeclarada: d(65.4, 'kWh', 'publicado', 'GN_H'),
      capacidadUtil: d(65.4, 'kWh', 'provisional', 'GN_H', 'Valor declarado usado como provisional por decisión del estudio. La hoja de resultados de Green NCAP registra 68,73 kWh netos medidos.'),
      capacidadMedidaGN: d(68.73, 'kWh', 'medido', 'GN_H', 'Hoja de resultados, «Measured Netto Battery Capacity»: 68,726 kWh.'),
      autonomiaDeclarada: d(511, 'km', 'publicado', 'GN_H', 'WLTP combinado.'),
      consumoDeclarado: d(14.8, 'kWh/100 km', 'publicado', 'GN_H', 'WLTP, medido desde la red.'),
      cx: d(0.27, '—', 'publicado', 'HY_SPEC', 'Valor del fabricante.'),
      anchura: d(1.825, 'm', 'publicado', 'HY_SPEC', 'Anchura sin retrovisores según la ficha (comprobar en la fuente).'),
      altura: d(1.575, 'm', 'publicado', 'HY_SPEC'),
      masaMaxima: d(2220, 'kg', 'referencia', 'HY_UK', 'Ficha del Reino Unido (versión equivalente de 65 kWh); comprobar la unidad.'),
      neumaticos: '215/60 R17',
      calefaccion: 'Calor residual, PTC y bomba de calor',
      foto: '', creditoFoto: '',
      greenNCAP: {
        rendimientoRed: d(0.9206, '—', 'medido', 'GN_H', '68,73 kWh útiles / 74,66 kWh recargados.'),
        energiaRecargada: d(74.66, 'kWh', 'medido', 'GN_H'),
        ensayos: {
          wltcFrio:     { red: 14.650, bateria: 13.487, autonomia: 509.6 },
          wltcCaliente: { red: 14.283, bateria: 13.148, autonomia: 522.7 },
          bab130:       { red: 21.877, bateria: 20.139, autonomia: 341.3 },
          frio7:        { red: 24.247, bateria: 22.321, autonomia: 307.9 },
          carretera:    { red: 15.540, bateria: 14.306, autonomia: 480.4, nota: 'On-Road Drive a unos 20 °C, nublado.' },
          urbanoCorto:  { red: 10.380, bateria: 9.556, autonomia: 719.2 }
        },
        media: { red: 16.937, autonomia: 457.8 }
      }
    }
  };

  const ORDEN_VEHICULOS = ['tesla', 'byd', 'hyundai'];

  const ENSAYOS_GN = {
    wltcFrio:     { nombre: 'WLTC+ laboratorio, arranque en frío (23 °C)', temperatura: 23, perfil: 'WLTC' },
    wltcCaliente: { nombre: 'WLTC+ laboratorio, en caliente', temperatura: 23, perfil: 'WLTC' },
    bab130:       { nombre: 'BAB130 autopista (ciclo dinámico, no velocidad constante)', temperatura: 23, perfil: 'BAB130' },
    frio7:        { nombre: 'WLTC+ ambiente a −7 °C (Cold Ambient Test)', temperatura: -7, perfil: 'WLTC' },
    carretera:    { nombre: 'On-Road Drive (conducción real mixta)', temperatura: null, perfil: 'real' },
    urbanoCorto:  { nombre: 'Short urban trip (trayecto urbano corto real)', temperatura: null, perfil: 'real' }
  };

  // ----------------------------------------------------------------
  // PARÁMETROS DEL MODELO (iguales para los tres vehículos)
  // rango: intervalo de sensibilidad; min/max: límites del control.
  // ----------------------------------------------------------------
  const PARAMETROS = {
    g:              { v: 9.81,   u: 'm/s²',   tipo: 'supuesto', fuente: 'FISICA', nombre: 'Aceleración de la gravedad', min: 9.78, max: 9.83, paso: 0.01 },
    rho:            { v: 1.225,  u: 'kg/m³',  tipo: 'supuesto', fuente: 'FISICA', nombre: 'Densidad del aire (constante)', min: 1.0, max: 1.5, paso: 0.001, nota: 'Atmósfera estándar a 15 °C y nivel del mar.' },
    densidadVariable: { v: false, u: '',      tipo: 'supuesto', fuente: 'FISICA', nombre: 'Densidad del aire según la temperatura', nota: 'ρ = p / (R·T), gas ideal. Desactivado por defecto para conservar las pruebas de aceptación.' },
    presion:        { v: 101325, u: 'Pa',     tipo: 'supuesto', fuente: 'FISICA', nombre: 'Presión atmosférica', min: 80000, max: 105000, paso: 100 },
    rAire:          { v: 287.05, u: 'J/(kg·K)', tipo: 'supuesto', fuente: 'FISICA', nombre: 'Constante específica del aire seco', min: 287.05, max: 287.05, paso: 0.01 },
    factorArea:     { v: 0.85,   u: '—',      tipo: 'estimado', fuente: 'AREA',   nombre: 'Factor de área frontal (A = f · anchura · altura)', min: 0.75, max: 0.95, paso: 0.01 },
    crr:            { v: 0.010,  u: '—',      tipo: 'estimado', fuente: 'NAS',    nombre: 'Coeficiente de rodadura Crr', min: 0.005, max: 0.020, paso: 0.0005, rango: [0.007, 0.014], nota: 'Valor de referencia estimado dentro del intervalo 0,007–0,014 de las National Academies.' },
    etaT:           { v: 0.90,   u: '—',      tipo: 'supuesto', fuente: 'MIRI',   nombre: 'Rendimiento de tracción ηt (batería → ruedas)', min: 0.70, max: 0.99, paso: 0.01, rango: [0.85, 0.95], nota: 'Constante; no es un mapa de eficiencia del motor.' },
    etaR:           { v: 0.60,   u: '—',      tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Rendimiento regenerativo ηr (ruedas → batería)', min: 0, max: 0.90, paso: 0.01, rango: [0, 0.90] },
    pRegMax:        { v: 60,     u: 'kW',     tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Potencia eléctrica máxima recuperada', min: 10, max: 150, paso: 1, rango: [30, 80], nota: 'Límite común hipotético; no es una especificación real.' },
    pAuxBase:       { v: 0.50,   u: 'kW',     tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Consumo auxiliar base (electrónica y servicios)', min: 0, max: 2, paso: 0.01 },
    kCalef:         { v: 0.12,   u: 'kW/°C',  tipo: 'provisional', fuente: 'ESTUDIO', nombre: 'Coeficiente de calefacción (modelo físico)', min: 0, max: 0.30, paso: 0.005, rango: [0.08, 0.16], nota: 'Provisional y ajustable. Si se calibra, los datos usados dejan de servir como validación.' },
    kRefrig:        { v: 0.10,   u: 'kW/°C',  tipo: 'provisional', fuente: 'ESTUDIO', nombre: 'Coeficiente de refrigeración', min: 0, max: 0.30, paso: 0.005, rango: [0.06, 0.14], nota: 'Provisional y ajustable.' },
    tConfortMin:    { v: 18,     u: '°C',     tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Límite inferior de la banda de confort', min: 10, max: 22, paso: 0.5 },
    tConfortMax:    { v: 24,     u: '°C',     tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Límite superior de la banda de confort', min: 22, max: 30, paso: 0.5 },
    modeloTermico:  { v: 'fisico', u: '',     tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Modelo térmico', opciones: { fisico: 'Físico simplificado (climatización)', empirico: 'Empírico Green NCAP (por vehículo)' } },
    masaConductor:  { v: 75,     u: 'kg',     tipo: 'publicado', fuente: 'GN_T',  nombre: 'Masa convencional del conductor (CoC)', min: 75, max: 75, paso: 1 },
    pasoMax:        { v: 1.0,    u: 's',      tipo: 'supuesto', fuente: 'ESTUDIO', nombre: 'Paso de tiempo máximo', min: 0.05, max: 1, paso: 0.05 },
    // Ciclo WLTC, usado solo para convertir los datos de Green NCAP en potencia térmica equivalente
    wltcDistancia:  { v: 23.266, u: 'km',     tipo: 'publicado', fuente: 'GTR15', nombre: 'Distancia del ciclo WLTC clase 3b', min: 23.266, max: 23.266, paso: 0.001, nota: 'Supuesto: el WLTC+ de Green NCAP mantiene la distancia y duración del WLTC clase 3b. Comprobar en el protocolo [14].' },
    wltcDuracion:   { v: 1800,   u: 's',      tipo: 'publicado', fuente: 'GTR15', nombre: 'Duración del ciclo WLTC clase 3b', min: 1800, max: 1800, paso: 1 },
    tRefEmpirico:   { v: 23,     u: '°C',     tipo: 'medido',  fuente: 'GN_PROT', nombre: 'Temperatura del ensayo de referencia (WLTC+ frío)', min: 23, max: 23, paso: 1 },
    tCalEmpirico:   { v: -7,     u: '°C',     tipo: 'medido',  fuente: 'GN_PROT', nombre: 'Temperatura del ensayo de frío (Cold Ambient Test)', min: -7, max: -7, paso: 1 }
  };

  /** Devuelve un objeto plano { clave: valor } con los valores por defecto. */
  function parametrosPorDefecto() {
    const p = {};
    for (const k in PARAMETROS) p[k] = PARAMETROS[k].v;
    return p;
  }

  // ----------------------------------------------------------------
  // CONTROLES DE LA INTERFAZ (rango y resolución de la especificación §2)
  // ----------------------------------------------------------------
  const CONTROLES = {
    velocidad:    { nombre: 'Velocidad objetivo', u: 'km/h', min: 10, max: 130, paso: 1, ref: 90 },
    pendiente:    { nombre: 'Pendiente', u: '%', min: -15, max: 15, paso: 0.1, ref: 0 },
    temperatura:  { nombre: 'Temperatura exterior', u: '°C', min: -15, max: 45, paso: 0.1, ref: 23 },
    ocupantes:    { nombre: 'Ocupantes (conductor incluido)', u: '', min: 1, max: 5, paso: 1, ref: 1 },
    masaOcupante: { nombre: 'Masa por ocupante', u: 'kg', min: 40, max: 120, paso: 1, ref: 75 },
    equipaje:     { nombre: 'Equipaje', u: 'kg', min: 0, max: 200, paso: 1, ref: 0 },
    etaR:         { nombre: 'Rendimiento regenerativo', u: '%', min: 0, max: 90, paso: 1, ref: 60 },
    distancia:    { nombre: 'Distancia total', u: 'km', min: 1, max: 600, paso: 0.1, ref: 100 },
    socInicial:   { nombre: 'SOC inicial', u: '%', min: 0, max: 100, paso: 1, ref: 100 },
    aceleracion:  { nombre: 'Aceleración', u: 'm/s²', min: 0.5, max: 2, paso: 0.1, ref: 1 },
    deceleracion: { nombre: 'Deceleración', u: 'm/s²', min: 0.5, max: 2, paso: 0.1, ref: 1.5 }
  };

  // ----------------------------------------------------------------
  // PREAJUSTES DE TRAYECTO (sintéticos, NO son ciclos oficiales)
  // ----------------------------------------------------------------
  const PREAJUSTES = {
    llano: {
      nombre: 'Llano', descripcion: '100 km a 90 km/h sin pendiente.',
      modo: 'tramos', tramos: [{ tipo: 'tramo', longitud: 100, pendiente: 0, velocidad: 90 }]
    },
    autopista: {
      nombre: 'Autopista', descripcion: '100 km a 120 km/h sin pendiente.',
      modo: 'tramos', tramos: [{ tipo: 'tramo', longitud: 100, pendiente: 0, velocidad: 120 }]
    },
    montana: {
      nombre: 'Montaña (ida y vuelta)', descripcion: '40 km llano, 10 km al +6 %, 10 km al −6 %, 40 km llano, a 90 km/h. Desnivel neto cero.',
      modo: 'tramos', tramos: [
        { tipo: 'tramo', longitud: 40, pendiente: 0, velocidad: 90 },
        { tipo: 'tramo', longitud: 10, pendiente: 6, velocidad: 90 },
        { tipo: 'tramo', longitud: 10, pendiente: -6, velocidad: 90 },
        { tipo: 'tramo', longitud: 40, pendiente: 0, velocidad: 90 }
      ]
    },
    subida300: {
      nombre: 'Subida neta de 300 m', descripcion: '45 km llano, 10 km de subida (+300 m), 45 km llano, a 90 km/h.',
      modo: 'tramos', tramos: 'subida:300'
    },
    subida600: {
      nombre: 'Subida neta de 600 m', descripcion: '45 km llano, 10 km de subida (+600 m), 45 km llano, a 90 km/h.',
      modo: 'tramos', tramos: 'subida:600'
    },
    urbano: {
      nombre: 'Urbano', descripcion: 'Ciclos 0→50 km/h, 45 s a 50 km/h, 50→0 km/h y 20 s detenido, repetidos hasta 100 km.',
      modo: 'ciclo', ciclo: { velocidad: 50, crucero: 45, parada: 20, distancia: 100 }
    }
  };

  /** Pendiente (%) para que un tramo de longitud L (km) gane exactamente Δh metros. */
  function pendienteParaDesnivel(longitudKm, desnivelM) {
    const s = desnivelM / (longitudKm * 1000);          // sen θ
    return 100 * Math.tan(Math.asin(s));
  }

  /** Devuelve una copia de la lista de tramos de un preajuste. */
  function tramosDePreajuste(clave) {
    const p = PREAJUSTES[clave];
    if (!p || p.modo !== 'tramos') return null;
    if (typeof p.tramos === 'string' && p.tramos.indexOf('subida:') === 0) {
      const dh = Number(p.tramos.split(':')[1]);
      return [
        { tipo: 'tramo', longitud: 45, pendiente: 0, velocidad: 90 },
        { tipo: 'tramo', longitud: 10, pendiente: pendienteParaDesnivel(10, dh), velocidad: 90 },
        { tipo: 'tramo', longitud: 45, pendiente: 0, velocidad: 90 }
      ];
    }
    return p.tramos.map(function (t) { return Object.assign({}, t); });
  }

  const ADVERTENCIA_TERMICA =
    'El modelo térmico físico solo representa el consumo de la climatización (calefacción o refrigeración). ' +
    'No incluye el efecto del frío sobre la química de la batería, el calentamiento inicial, el preacondicionamiento ' +
    'ni la limitación de la regeneración en frío; por eso tiende a subestimar el impacto real de las bajas temperaturas. ' +
    'El modelo empírico usa los ensayos de Green NCAP a 23 °C y −7 °C de cada vehículo: incluye todos esos efectos, ' +
    'pero solo en un ciclo WLTC, con interpolación lineal entre dos puntos, y esos datos ya no pueden usarse como validación.';

  return {
    VERSION_MODELO: VERSION_MODELO,
    VERSION_ESPECIFICACION: VERSION_ESPECIFICACION,
    FUENTES: FUENTES,
    VEHICULOS: VEHICULOS,
    ORDEN_VEHICULOS: ORDEN_VEHICULOS,
    ENSAYOS_GN: ENSAYOS_GN,
    PARAMETROS: PARAMETROS,
    CONTROLES: CONTROLES,
    PREAJUSTES: PREAJUSTES,
    ADVERTENCIA_TERMICA: ADVERTENCIA_TERMICA,
    parametrosPorDefecto: parametrosPorDefecto,
    pendienteParaDesnivel: pendienteParaDesnivel,
    tramosDePreajuste: tramosDePreajuste
  };
});
