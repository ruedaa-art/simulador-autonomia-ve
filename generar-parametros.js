// Genera docs/PARAMETROS.md a partir de js/datos.js:  node docs/generar-parametros.js
const D = require('../js/datos.js'), M = require('../js/motor.js'), fs = require('fs'), path = require('path');
const num = v => String(v).replace('.', ',');
let o = '# Parámetros y datos del modelo (v' + D.VERSION_MODELO + ')\n\nGenerado a partir de `js/datos.js`. Tipos: publicado, medido, estimado, calculado, supuesto, provisional, referencia, calibrado.\n\n## Vehículos\n\n| Dato | ' + D.ORDEN_VEHICULOS.map(i => D.VEHICULOS[i].nombre).join(' | ') + ' |\n|---|---|---|---|\n';
const campos = [['Masa sin conductor', 'masa'], ['Potencia máxima', 'potencia'], ['Capacidad declarada', 'capacidadDeclarada'], ['Capacidad útil (modelo)', 'capacidadUtil'], ['Capacidad neta medida (GN)', 'capacidadMedidaGN'], ['Autonomía declarada', 'autonomiaDeclarada'], ['Consumo declarado', 'consumoDeclarado'], ['Cx', 'cx'], ['Anchura', 'anchura'], ['Altura', 'altura'], ['Masa máxima', 'masaMaxima']];
for (const [n, c] of campos) o += '| ' + n + ' | ' + D.ORDEN_VEHICULOS.map(i => { const d = D.VEHICULOS[i][c]; return num(d.v) + ' ' + (d.u === '—' ? '' : d.u) + ' (' + d.tipo + ', ' + D.FUENTES[d.fuente].ref + ')' + (d.nota ? ' — ' + d.nota : ''); }).join(' | ') + ' |\n';
o += '\n## Parámetros comunes\n\n| Parámetro | Valor | Unidad | Intervalo de sensibilidad | Tipo | Fuente | Nota |\n|---|---|---|---|---|---|---|\n';
for (const k in D.PARAMETROS) { const d = D.PARAMETROS[k]; o += '| ' + d.nombre + ' | ' + (d.opciones ? d.opciones[d.v] : num(d.v)) + ' | ' + d.u + ' | ' + (d.rango ? d.rango.map(num).join(' – ') : '—') + ' | ' + d.tipo + ' | ' + D.FUENTES[d.fuente].ref + ' | ' + (d.nota || '') + ' |\n'; }
o += '\n## Calibración del modelo térmico empírico\n\nΔP = (c(−7 °C) − c(23 °C)) · 23,266 km / 100 / 0,5 h, con el consumo medido desde la batería en el ciclo WLTC+ de Green NCAP.\n\n| Vehículo | c 23 °C | c −7 °C | ΔP a −7 °C (kW) | k equivalente (kW/°C) |\n|---|---|---|---|---|\n';
for (const i of D.ORDEN_VEHICULOS) { const c = M.calibracionEmpirica(i, D.parametrosPorDefecto()), e = D.VEHICULOS[i].greenNCAP.ensayos; o += '| ' + D.VEHICULOS[i].nombre + ' | ' + num(e.wltcFrio.bateria) + ' | ' + num(e.frio7.bateria) + ' | ' + num(c.deltaP.toFixed(2)) + ' | ' + num(c.kEquivalente.toFixed(4)) + ' |\n'; }
o += '\nEstos ensayos se usan para calibrar: no sirven como validación independiente cuando el modelo empírico está activo.\n\n## Fuentes\n\n';
for (const k in D.FUENTES) { const f = D.FUENTES[k]; if (f.ref !== '—') o += '- ' + f.ref + ' ' + f.texto + (f.url ? ' ' + f.url : '') + '\n'; }
fs.writeFileSync(path.join(__dirname, 'PARAMETROS.md'), o);
console.log('docs/PARAMETROS.md generado');
