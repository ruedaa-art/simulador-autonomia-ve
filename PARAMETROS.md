# Parámetros y datos del modelo (v1.1.0)

Generado a partir de `js/datos.js`. Tipos: publicado, medido, estimado, calculado, supuesto, provisional, referencia, calibrado.

## Vehículos

| Dato | Tesla Model 3 RWD | BYD Dolphin Design | Hyundai Kona Electric |
|---|---|---|---|
| Masa sin conductor | 1763 kg (publicado, [1]) — Green NCAP: «Actual vehicle mass = CoC 13.2 − 75 kg». Es la masa sin conductor. | 1658 kg (publicado, [2]) — Green NCAP: «Actual vehicle mass = CoC 13.2 − 75 kg». Es la masa sin conductor. | 1785 kg (publicado, [3]) — Green NCAP: «Actual vehicle mass = CoC 13.2 − 75 kg». Es la masa sin conductor. |
| Potencia máxima | 208 kW (publicado, [1]) — Potencia máxima del sistema (pico, no continua). | 150 kW (publicado, [2]) — Potencia máxima del sistema (pico, no continua). | 160 kW (publicado, [3]) — Potencia máxima del sistema (pico, no continua). |
| Capacidad declarada | 60 kWh (publicado, [1]) | 60,5 kWh (publicado, [2]) | 65,4 kWh (publicado, [3]) |
| Capacidad útil (modelo) | 60 kWh (medido, [1]) — Ficha p. 4: «Green NCAP confirmed a usable battery capacity of 60 kWh» (hoja de resultados: 60,14 kWh). | 58,3 kWh (medido, [2]) — Ficha p. 4: «usable battery energy of 58.3 kWh» (hoja: 58,27 kWh). | 65,4 kWh (provisional, [3]) — Valor declarado usado como provisional por decisión del estudio. La hoja de resultados de Green NCAP registra 68,73 kWh netos medidos. |
| Capacidad neta medida (GN) | 60,14 kWh (medido, [1]) — Hoja de resultados, «Measured Netto Battery Capacity». | 58,27 kWh (medido, [2]) — Hoja de resultados, «Measured Netto Battery Capacity». | 68,73 kWh (medido, [3]) — Hoja de resultados, «Measured Netto Battery Capacity»: 68,726 kWh. |
| Autonomía declarada | 513 km (publicado, [1]) — WLTP combinado. | 427 km (publicado, [2]) — WLTP combinado. | 511 km (publicado, [3]) — WLTP combinado. |
| Consumo declarado | 13,2 kWh/100 km (publicado, [1]) — WLTP, medido desde la red. | 15,9 kWh/100 km (publicado, [2]) — WLTP, medido desde la red. | 14,8 kWh/100 km (publicado, [3]) — WLTP, medido desde la red. |
| Cx | 0,22  (publicado, [4]) — Valor del fabricante recogido por km77. | 0,3  (publicado, [5]) — Valor recogido por km77. | 0,27  (publicado, [6]) — Valor del fabricante. |
| Anchura | 1,85 m (publicado, [4]) — Anchura sin retrovisores según la ficha (comprobar en la fuente). | 1,77 m (publicado, [5]) — Anchura sin retrovisores según la ficha (comprobar en la fuente). | 1,825 m (publicado, [6]) — Anchura sin retrovisores según la ficha (comprobar en la fuente). |
| Altura | 1,441 m (publicado, [4]) | 1,57 m (publicado, [5]) | 1,575 m (publicado, [6]) |
| Masa máxima | 2200 kg (referencia, [7]) — Versión equivalente; comprobar ficha o placa de la unidad. | 2068 kg (publicado, [8]) — Masa máxima autorizada del folleto técnico. | 2220 kg (referencia, [9]) — Ficha del Reino Unido (versión equivalente de 65 kWh); comprobar la unidad. |

## Parámetros comunes

| Parámetro | Valor | Unidad | Intervalo de sensibilidad | Tipo | Fuente | Nota |
|---|---|---|---|---|---|---|
| Aceleración de la gravedad | 9,81 | m/s² | — | supuesto | — |  |
| Densidad del aire (constante) | 1,225 | kg/m³ | — | supuesto | — | Atmósfera estándar a 15 °C y nivel del mar. |
| Densidad del aire según la temperatura | false |  | — | supuesto | — | ρ = p / (R·T), gas ideal. Desactivado por defecto para conservar las pruebas de aceptación. |
| Presión atmosférica | 101325 | Pa | — | supuesto | — |  |
| Constante específica del aire seco | 287,05 | J/(kg·K) | — | supuesto | — |  |
| Factor de área frontal (A = f · anchura · altura) | 0,85 | — | — | estimado | [10] |  |
| Coeficiente de rodadura Crr | 0,01 | — | 0,007 – 0,014 | estimado | [11] | Valor de referencia estimado dentro del intervalo 0,007–0,014 de las National Academies. |
| Rendimiento de tracción ηt (batería → ruedas) | 0,9 | — | 0,85 – 0,95 | supuesto | [12] | Constante; no es un mapa de eficiencia del motor. |
| Rendimiento regenerativo ηr (ruedas → batería) | 0,6 | — | 0 – 0,9 | supuesto | — |  |
| Potencia eléctrica máxima recuperada | 60 | kW | 30 – 80 | supuesto | — | Límite común hipotético; no es una especificación real. |
| Consumo auxiliar base (electrónica y servicios) | 0,5 | kW | — | supuesto | — |  |
| Coeficiente de calefacción (modelo físico) | 0,12 | kW/°C | 0,08 – 0,16 | provisional | — | Provisional y ajustable. Si se calibra, los datos usados dejan de servir como validación. |
| Coeficiente de refrigeración | 0,1 | kW/°C | 0,06 – 0,14 | provisional | — | Provisional y ajustable. |
| Límite inferior de la banda de confort | 18 | °C | — | supuesto | — |  |
| Límite superior de la banda de confort | 24 | °C | — | supuesto | — |  |
| Modelo térmico | Físico simplificado (climatización) |  | — | supuesto | — |  |
| Masa convencional del conductor (CoC) | 75 | kg | — | publicado | [1] |  |
| Paso de tiempo máximo | 1 | s | — | supuesto | — |  |
| Distancia del ciclo WLTC clase 3b | 23,266 | km | — | publicado | [15] | Supuesto: el WLTC+ de Green NCAP mantiene la distancia y duración del WLTC clase 3b. Comprobar en el protocolo [14]. |
| Duración del ciclo WLTC clase 3b | 1800 | s | — | publicado | [15] |  |
| Temperatura del ensayo de referencia (WLTC+ frío) | 23 | °C | — | medido | [14] |  |
| Temperatura del ensayo de frío (Cold Ambient Test) | -7 | °C | — | medido | [14] |  |

## Calibración del modelo térmico empírico

ΔP = (c(−7 °C) − c(23 °C)) · 23,266 km / 100 / 0,5 h, con el consumo medido desde la batería en el ciclo WLTC+ de Green NCAP.

| Vehículo | c 23 °C | c −7 °C | ΔP a −7 °C (kW) | k equivalente (kW/°C) |
|---|---|---|---|---|
| Tesla Model 3 RWD | 13,529 | 23,936 | 4,84 | 0,1614 |
| BYD Dolphin Design | 14,53 | 21,77 | 3,37 | 0,1123 |
| Hyundai Kona Electric | 13,487 | 22,321 | 4,11 | 0,1370 |

Estos ensayos se usan para calibrar: no sirven como validación independiente cuando el modelo empírico está activo.

## Fuentes

- [1] Green NCAP (2024). Tesla Model 3 RWD. Ficha de ensayo (pp. 3–5) y hoja de resultados 24-TES-0211. https://www.greenncap.com/wp-content/uploads/datasheets/2024/tesla-model-3-2024-0211.pdf
- [2] Green NCAP (2024). BYD Dolphin Design. Ficha de ensayo (pp. 3–5) y hoja de resultados 23-BYD-0175. https://www.greenncap.com/wp-content/uploads/datasheets/2024/byd-dolphin-2024-0175.pdf
- [3] Green NCAP (2024). Hyundai Kona Electric. Ficha de ensayo (pp. 3–5) y hoja de resultados 24-HYU-0184. https://www.greenncap.com/wp-content/uploads/datasheets/2024/hyundai-kona-2024-0184.pdf
- [4] km77. Tesla Model 3 Tracción trasera (2023–2025): dimensiones y Cx. https://www.km77.com/coches/tesla/model-3/2024/estandar/estandar/model-3-traccion-trasera/datos?nam=1
- [5] km77. BYD Dolphin Design (2023–2025): dimensiones y Cx. https://www.km77.com/coches/byd/dolphin/2024/estandar/estandar/dolphin-design/datos
- [6] Hyundai Motor. All-new Kona Electric: especificaciones y aerodinámica. https://www.hyundai.news/eu/articles/press-releases/all-new-kona-upscaled-multiplayer-accelerates-hyundais-electrification-vision.html
- [7] EV Database. Tesla Model 3 RWD Highland (2023–2025): masa máxima de referencia. https://ev-database.org/car/1991/Tesla-Model-3-RWD
- [8] BYD (julio 2024). Dolphin brochure: tabla de pesos y capacidades. https://www.byd.com/content/dam/byd-site/eu/pdfs/dolphin/Dolphin-0724-BPS-EN-V7-web.pdf
- [9] Hyundai UK (junio 2024). KONA Electric Technical Specifications: masa máxima 65 kWh. https://www.hyundai.news/newsroom/dam/uk/press-kits/hyundai-uk-kona-electric-tech-spec-pricing-model-year-2024-0624.pdf
- [10] A new model for accurately estimating energy consumption of road vehicles (2026). Transportation Research Interdisciplinary Perspectives, 38, 102123. Aproximación geométrica del área frontal. https://doi.org/10.1016/j.trip.2026.102123
- [11] National Research Council (2006). Tires and Passenger Vehicle Fuel Economy. Transportation Research Board Special Report 286. The National Academies Press. Intervalo de Crr 0,007–0,014. https://doi.org/10.17226/11620
- [12] Miri, I., Fotouhi, A. y Ewin, N. (2021). Electric vehicle energy consumption modelling and estimation—A case study. International Journal of Energy Research, 45(1), 501–520. Fundamento físico; los rendimientos adoptados no son valores del artículo. https://doi.org/10.1002/er.5700
- [13] Zerofy. Tesla Model 3 RWD Highland: recopilación de ensayo de autonomía a velocidad constante (fuente secundaria). https://www.zerofy.net/vehicles/Tesla_Model_3_RWD_Highland.html
- [14] Green NCAP. Laboratory tests y procedimientos de ensayo (edición vigente en 2024). https://www.greenncap.com/test-procedures/
- [15] UNECE. Global Technical Regulation n.º 15 (WLTP), anexo 1: ciclo WLTC clase 3b (1800 s, 23,266 km). https://unece.org/transport/standards/transport/vehicle-regulations-wp29/global-technical-regulations-gtrs
