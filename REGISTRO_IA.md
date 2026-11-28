# Registro del uso de inteligencia artificial

Herramienta: Claude (Anthropic), usada como asistente de programación. La fundamentación teórica, la selección de datos y la memoria se elaboran por separado (con ChatGPT, según el plan del trabajo).

Este registro debe completarse con las revisiones propias del autor/a. Las entradas siguientes describen lo que hizo la IA; la comprobación de fórmulas y datos corresponde al autor/a.

| Fecha | Versión | Petición | Qué hizo la IA | Revisión del autor/a |
|---|---|---|---|---|
| 28/11/2026 | — | Revisar las especificaciones v1.0 | Recalculó las pruebas de aceptación (coinciden); señaló el sesgo térmico, el diseño del experimento de desnivel, rangos, CSV y datos pendientes | |
| 28/11/2026 | 1.1.0 | Desarrollar la aplicación con las modificaciones 1–15 | Motor de cálculo, experimentos, exportación, interfaz, PWA, 28 pruebas numéricas. Extrajo de las hojas ODS de Green NCAP el consumo desde la batería, el rendimiento red→batería medido (también del Tesla) y la capacidad neta medida del Hyundai (68,73 kWh) | |
| 28/11/2026 | 1.1.0 | Interfaz más sencilla y visual | Pantalla principal con ilustración del coche, indicadores grandes, deslizadores y dos gráficos simples; opciones avanzadas plegadas | |

## Decisiones tomadas por la IA que conviene revisar

- Modelo térmico empírico: el término se obtiene del consumo **desde la batería** de los ensayos WLTC+ a 23 °C y −7 °C, se supone que el ciclo WLTC+ dura 1800 s y recorre 23,266 km (WLTC clase 3b) y se interpola linealmente; por encima de 24 °C se usa la refrigeración del modelo físico.
- Desnivel neto: 45 km llanos + 10 km de subida + 45 km llanos, con la pendiente calculada para ganar exactamente 300 o 600 m.
- Tramos: el vehículo frena **antes** de llegar a un tramo más lento o a una parada, y acelera **dentro** del tramo más rápido.
- Autonomía: además de desnivel neto cero y consumo positivo, se exige terminar a la misma velocidad que se empieza (excepto en el ciclo urbano, que es repetible por construcción).
- Compensación de la regeneración = 1 − (consumo extra con regeneración) / (consumo extra sin regeneración), respecto al llano.
- Comparación de factores: amplitud = variación máxima − variación mínima del consumo en el intervalo de cada factor.
