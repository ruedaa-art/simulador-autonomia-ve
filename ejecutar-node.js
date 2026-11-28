#!/usr/bin/env node
/* Ejecuta las pruebas del motor en Node: node tests/ejecutar-node.js */
'use strict';
const pruebas = require('./pruebas.js');
const res = pruebas.ejecutarTodas();
let fallos = 0;
let grupo = '';
res.forEach(function (r) {
  if (r.grupo !== grupo) { grupo = r.grupo; console.log('\n== ' + grupo + ' =='); }
  console.log((r.ok ? '  ✔ ' : '  ✘ ') + r.nombre + ' (' + r.ms + ' ms)');
  r.detalle.forEach(function (d) { console.log('      ' + d); });
  if (!r.ok) fallos++;
});
console.log('\n' + (res.length - fallos) + ' / ' + res.length + ' pruebas superadas.');
process.exit(fallos ? 1 : 0);
