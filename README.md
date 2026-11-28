# EV Range Lab

Simulador energético de la autonomía de vehículos eléctricos, desarrollado para el Trabajo de Investigación de 2.º de Bachillerato «Autonomía de los vehículos eléctricos: análisis mediante un simulador energético».

Vehículos: Tesla Model 3 RWD, BYD Dolphin Design y Hyundai Kona Electric, en las versiones ensayadas por Green NCAP en 2024.

> Es una herramienta académica basada en un modelo físico simplificado. No es un planificador de autonomía garantizada.

## Cómo usarla

- **En línea:** abra la URL de GitHub Pages (o escanee el QR). En el móvil, «Añadir a pantalla de inicio» la instala como aplicación y funciona sin conexión.
- **En local:** abra `index.html` directamente en el navegador. El modo sin conexión (*service worker*) solo funciona si se sirve por `http(s)`.

## Estructura

| Archivo | Contenido |
|---|---|
| `index.html`, `css/estilos.css` | Interfaz |
| `js/datos.js` | Datos de los vehículos, parámetros del modelo y fuentes. Cada dato indica su tipo (publicado, medido, estimado, supuesto…) |
| `js/motor.js` | **Motor de cálculo** (fórmulas). Independiente de la interfaz |
| `js/experimentos.js` | Diseño experimental: experimentos de una variable, comparación de factores e incertidumbre |
| `js/exportar.js` | CSV (por defecto «;» y coma decimal) y JSON reproducible |
| `js/graficos.js`, `js/coche.js` | Gráficos SVG propios e ilustración del coche (sin dependencias externas) |
| `js/app.js` | Lógica de la interfaz |
| `tests/` | Pruebas numéricas (`node tests/ejecutar-node.js` o `tests/index.html`) |
| `docs/PARAMETROS.md` | Parámetros, valores y fuentes |
| `docs/REGISTRO_IA.md` | Registro del uso de IA |
| `sw.js`, `manifest.webmanifest`, `icons/` | Aplicación instalable y sin conexión |

## Pruebas

```
node tests/ejecutar-node.js
```

Incluye las pruebas de aceptación de la especificación (consumos de referencia 12,01 / 14,18 / 13,98 kWh/100 km, etc.) y pruebas adicionales (convergencia, energía potencial, límite de regeneración, agotamiento de la batería, modelo empírico, densidad del aire, CSV…).

## Publicar en GitHub Pages

1. Cree un repositorio público y suba todo el contenido de esta carpeta (se puede arrastrar desde la web de GitHub).
2. *Settings → Pages → Branch: main / root*.
3. La aplicación queda en `https://<usuario>.github.io/<repositorio>/`.

## Fotos de los coches (opcional)

Por defecto se muestra una ilustración esquemática de cada carrocería. Para usar una foto, cópiela en `img/` y rellene `foto` y `creditoFoto` del vehículo en `js/datos.js`. Use solo imágenes con licencia que lo permita (por ejemplo, del material de prensa del fabricante o de Wikimedia Commons) e indique el crédito.

## Reproducibilidad

- Versión del modelo: ver `VERSION_MODELO` en `js/datos.js`.
- Cada exportación incluye la versión del modelo, la huella de la configuración y todos los parámetros.
- El cálculo es determinista: con las mismas entradas se obtienen los mismos resultados.
