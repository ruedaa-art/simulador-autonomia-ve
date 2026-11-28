/*
 * EV Range Lab — app.js
 * ------------------------------------------------------------------
 * Interfaz de usuario. Lee la configuración de los controles, llama al
 * motor (EVRL.motor.simular) y muestra resultados, gráficos y tablas.
 * No contiene fórmulas físicas: todas están en motor.js.
 */
(function () {
  'use strict';
  const D = EVRL.datos, M = EVRL.motor, X = EVRL.experimentos, E = EVRL.exportar, G = EVRL.graficos;
  const nf = G.nf;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const CLAVES = { config: 'evrl.config.v1', resultados: 'evrl.resultados.v1', contador: 'evrl.contador.v1', formato: 'evrl.formatoCSV' };

  // ================================================================
  // Almacenamiento local (puede fallar en algunos contextos: se protege)
  // ================================================================
  const almacen = {
    leer: function (k, def) { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
    escribir: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  // ================================================================
  // Estado de la aplicación
  // ================================================================
  function uiInicial() { return { ruta: 'llano', velocidad: 90, distancia: 100, pendMontana: 6, desnivelPuerto: 600, comparar: false }; }
  function estadoInicial() {
    return { entrada: M.entradaReferencia('tesla'), ajustes: { tesla: {}, byd: {}, hyundai: {} }, ui: uiInicial() };
  }
  let estado = (function () {
    const g = almacen.leer(CLAVES.config, null);
    if (!g || !g.entrada || !g.entrada.parametros) return estadoInicial();
    const base = estadoInicial();
    // Mezcla prudente con los valores por defecto (por si cambian versiones)
    base.entrada = Object.assign(base.entrada, g.entrada);
    base.entrada.parametros = Object.assign(D.parametrosPorDefecto(), g.entrada.parametros);
    base.entrada.trayecto = Object.assign(M.entradaReferencia().trayecto, g.entrada.trayecto);
    base.ajustes = Object.assign(base.ajustes, g.ajustes || {});
    base.ui = Object.assign(uiInicial(), g.ui || {});
    return base;
  })();
  let ultimo = null;
  let ejeSOC = 'distancia';
  let formatoCSV = almacen.leer(CLAVES.formato, 'es');

  /** Entrada del motor para un vehículo concreto (aplica sus ajustes propios). */
  function construirEntrada(idVeh) {
    const e = M.copiaProfunda(estado.entrada);
    e.vehiculo = idVeh || e.vehiculo;
    e.ajustesVehiculo = M.copiaProfunda(estado.ajustes[e.vehiculo] || {});
    return e;
  }
  function guardarConfig() { almacen.escribir(CLAVES.config, estado); }

  // ================================================================
  // Utilidades de interfaz
  // ================================================================
  function h(tag, attrs, hijos) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'texto') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    (hijos || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  let tToast;
  function aviso(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('visible'); clearTimeout(tToast); tToast = setTimeout(function () { t.classList.remove('visible'); }, 2600); }
  function tipoBadge(tipo) { return '<span class="tipo tipo-' + tipo + '">' + tipo + '</span>'; }
  function fuenteRef(clave) { const f = D.FUENTES[clave]; return f ? f.ref : ''; }
  function duracionTxt(s) {
    s = Math.round(s); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return (hh ? hh + ' h ' : '') + (hh || mm ? mm + ' min ' : '') + (hh ? '' : ss + ' s');
  }
  function descargarTexto(texto, nombre, tipo) { G.descargar(new Blob([texto], { type: tipo || 'text/csv;charset=utf-8' }), nombre); }
  function nombreArchivo(base) { const d = new Date(); return 'evrl_' + base + '_' + d.toISOString().slice(0, 10); }
  function vNombre(id) { return D.VEHICULOS[id].nombre; }
  function vColor(id) { return D.VEHICULOS[id].color; }

  /**
   * Control numérico: deslizador + campo numérico sincronizados.
   * El campo admite cualquier valor dentro del rango; fuera del rango se ajusta y se AVISA.
   */
  function control(cont, o) {
    const id = 'c-' + o.id;
    const div = h('div', { class: 'control' });
    const num = h('input', { type: 'number', id: id, min: o.min, max: o.max, step: 'any', inputmode: 'decimal', 'aria-label': o.nombre + (o.u ? ' (' + o.u + ')' : '') });
    const rng = h('input', { type: 'range', min: o.min, max: o.max, step: o.paso, 'aria-label': o.nombre, tabindex: -1 });
    const msg = h('div', { class: 'aviso-control oculto' });
    div.appendChild(h('div', { class: 'control-cab' }, [h('label', { for: id, texto: o.nombre }), h('div', { class: 'entrada-num' }, [num, h('span', { class: 'unidad', texto: o.u || '' })])]));
    div.appendChild(rng);
    if (o.ayuda) div.appendChild(h('div', { class: 'ayuda', html: o.ayuda }));
    div.appendChild(msg);
    cont.appendChild(div);
    function fijar(v) { num.value = redondearVista(v, o.paso); rng.value = v; }
    function emitir(v, desdeCampo) {
      msg.classList.add('oculto');
      if (!isFinite(v)) { fijar(o.obtener()); return; }
      if (o.entero) v = Math.round(v);
      if (v < o.min || v > o.max) {
        const aj = Math.min(o.max, Math.max(o.min, v));
        msg.textContent = 'Valor fuera del rango (' + nf(o.min, decs(o.paso)) + ' – ' + nf(o.max, decs(o.paso)) + ' ' + (o.u || '') + '); se ha ajustado a ' + nf(aj, decs(o.paso)) + '.';
        msg.classList.remove('oculto');
        v = aj;
      }
      if (!desdeCampo) num.value = redondearVista(v, o.paso); else rng.value = v;
      o.asignar(v);
    }
    rng.addEventListener('input', function () { emitir(Number(rng.value), false); });
    num.addEventListener('change', function () { emitir(Number(String(num.value).replace(',', '.')), true); fijar(o.obtener()); });
    num.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') num.blur(); });
    fijar(o.obtener());
    return { fijar: fijar, nodo: div };
  }
  function decs(paso) { return paso >= 1 ? 0 : Math.min(4, Math.round(-Math.log10(paso) + 0.49)); }
  function redondearVista(v, paso) { const d = Math.max(decs(paso), 0); return Number(Number(v).toFixed(Math.max(d, 4))).toString(); }

  function segmentado(cont, opciones, valorActual, alCambiar) {
    const g = h('div', { class: 'segmentado', role: 'group' });
    Object.keys(opciones).forEach(function (k) {
      g.appendChild(h('button', { type: 'button', 'aria-pressed': String(k === valorActual), texto: opciones[k], onclick: function () {
        g.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        this.setAttribute('aria-pressed', 'true'); alCambiar(k);
      } }));
    });
    cont.appendChild(g);
    return g;
  }

  // ================================================================
  // PANEL DE CONTROLES
  // ================================================================
  const C = D.CONTROLES;
  /** Cambio desde los controles avanzados: actualizar también la vista sencilla. */
  function cambiado(origen) { guardarConfig(); programar(); if (origen !== 'simple') simpleSucio = true; else avanzadoSucio = true; }
  let simpleSucio = true, avanzadoSucio = false;

  function renderVehiculos() {
    const cont = $('#selector-vehiculo'); cont.innerHTML = '';
    D.ORDEN_VEHICULOS.forEach(function (id) {
      const v = D.VEHICULOS[id];
      cont.appendChild(h('button', { type: 'button', class: 'vehiculo-btn', 'aria-pressed': String(estado.entrada.vehiculo === id), onclick: function () {
        estado.entrada.vehiculo = id; renderVehiculos(); renderAvanzado(); cambiado();
      } }, [h('span', { class: 'franja', style: 'background:' + v.color }), h('b', { texto: v.nombreCorto }), h('span', { texto: v.nombre.replace(v.nombreCorto + ' ', '') })]));
    });
    renderFicha();
  }

  function filaDato(nombre, dato, extra) {
    return '<tr><td>' + nombre + '</td><td class="n">' + (typeof dato.v === 'number' ? nf(dato.v, dato.v % 1 ? (dato.v < 10 ? (dato.v < 1 ? 4 : 3) : 1) : 0) : esc(dato.v)) + ' ' + esc(dato.u === '—' ? '' : dato.u) +
      '</td><td>' + tipoBadge(dato.tipo) + '</td><td class="pequeno">' + fuenteRef(dato.fuente) + (dato.nota ? ' · ' + esc(dato.nota) : '') + (extra || '') + '</td></tr>';
  }
  function renderFicha() {
    const v = D.VEHICULOS[estado.entrada.vehiculo];
    const area = D.PARAMETROS.factorArea.v * v.anchura.v * v.altura.v;
    $('#ficha-vehiculo').innerHTML = '<p class="pequeno">' + esc(v.version) + ' · ' + esc(v.carroceria) + ' · neumáticos ' + esc(v.neumaticos) + ' · ' + esc(v.calefaccion) + '</p>' +
      '<div class="tabla-env"><table class="tabla"><thead><tr><th>Dato</th><th class="n">Valor</th><th>Tipo</th><th>Fuente / nota</th></tr></thead><tbody>' +
      filaDato('Masa (sin conductor)', v.masa) + filaDato('Potencia máxima', v.potencia) + filaDato('Capacidad declarada', v.capacidadDeclarada) +
      filaDato('Capacidad útil (modelo)', v.capacidadUtil) + filaDato('Capacidad neta medida', v.capacidadMedidaGN) + filaDato('Autonomía declarada', v.autonomiaDeclarada) +
      filaDato('Consumo declarado', v.consumoDeclarado) + filaDato('Cx', v.cx) + filaDato('Anchura', v.anchura) + filaDato('Altura', v.altura) +
      filaDato('Área frontal', { v: area, u: 'm²', tipo: 'estimado', fuente: 'AREA', nota: '0,85 · anchura · altura' }) +
      filaDato('Masa máxima', v.masaMaxima) + filaDato('Rendimiento red → batería', v.greenNCAP.rendimientoRed) +
      '</tbody></table></div>';
  }

  function renderTrayecto() {
    const tr = estado.entrada.trayecto;
    document.querySelectorAll('#modo-trayecto button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.modo === tr.modo));
      b.onclick = function () { tr.modo = b.dataset.modo; renderTrayecto(); cambiado(); };
    });
    ['simple', 'tramos', 'ciclo', 'perfil'].forEach(function (m) { $('#trayecto-' + m).classList.toggle('oculto', m !== tr.modo); });
    // Simple
    const s = $('#trayecto-simple'); s.innerHTML = '';
    s.appendChild(h('p', { class: 'pequeno', texto: 'Un tramo a velocidad y pendiente constantes; empieza ya a esa velocidad (sin arranque ni parada).' }));
    control(s, Object.assign({ id: 'vel' }, C.velocidad, { obtener: function () { return tr.simple.velocidad; }, asignar: function (v) { tr.simple.velocidad = v; cambiado(); } }));
    control(s, Object.assign({ id: 'pend' }, C.pendiente, { obtener: function () { return tr.simple.pendiente; }, asignar: function (v) { tr.simple.pendiente = v; cambiado(); }, ayuda: 'Pendiente = 100 · tan θ. Un desnivel neto ≠ 0 impide calcular la autonomía.' }));
    control(s, Object.assign({ id: 'dist' }, C.distancia, { obtener: function () { return tr.simple.distancia; }, asignar: function (v) { tr.simple.distancia = v; cambiado(); } }));
    renderTramos();
    // Ciclo urbano
    const c = $('#trayecto-ciclo'); c.innerHTML = '';
    c.appendChild(h('p', { class: 'pequeno', html: 'Preajuste <b>sintético</b> (no es un ciclo oficial): 0 → v con la aceleración elegida, crucero, v → 0 con la deceleración elegida y parada, repetido hasta la distancia. El último ciclo puede quedar parcial.' }));
    control(c, { id: 'cv', nombre: 'Velocidad de crucero', u: 'km/h', min: 10, max: 130, paso: 1, obtener: function () { return tr.ciclo.velocidad; }, asignar: function (v) { tr.ciclo.velocidad = v; cambiado(); } });
    control(c, { id: 'cc', nombre: 'Tiempo a velocidad constante', u: 's', min: 0, max: 600, paso: 1, obtener: function () { return tr.ciclo.crucero; }, asignar: function (v) { tr.ciclo.crucero = v; cambiado(); } });
    control(c, { id: 'cp', nombre: 'Tiempo detenido', u: 's', min: 0, max: 300, paso: 1, obtener: function () { return tr.ciclo.parada; }, asignar: function (v) { tr.ciclo.parada = v; cambiado(); } });
    control(c, Object.assign({ id: 'cd' }, C.distancia, { obtener: function () { return tr.ciclo.distancia; }, asignar: function (v) { tr.ciclo.distancia = v; cambiado(); } }));
    renderPerfil();
  }

  function renderTramos() {
    const tr = estado.entrada.trayecto, cfg = tr.tramos;
    const t = $('#trayecto-tramos'); t.innerHTML = '';
    const sel = h('select', { class: 'sel', 'aria-label': 'Cargar preajuste' }, [h('option', { value: '', texto: 'Cargar preajuste…' })]);
    ['llano', 'autopista', 'montana', 'subida300', 'subida600'].forEach(function (k) { sel.appendChild(h('option', { value: k, texto: D.PREAJUSTES[k].nombre })); });
    sel.onchange = function () { if (!sel.value) return; cfg.lista = D.tramosDePreajuste(sel.value); cfg.inicio = 'velocidad'; cfg.final = 'velocidad'; aviso('Preajuste «' + D.PREAJUSTES[sel.value].nombre + '» cargado (sintético y editable).'); renderTramos(); cambiado(); };
    t.appendChild(h('div', { class: 'botonera', style: 'margin:10px 0 6px' }, [sel]));
    const tabla = h('table', { class: 'tabla' });
    tabla.innerHTML = '<thead><tr><th>Tipo</th><th class="n" title="Longitud del tramo (km) o duración de la parada (s)">km / s</th><th class="n">Pend. %</th><th class="n">km/h</th><th></th></tr></thead>';
    const tb = h('tbody'); tabla.appendChild(tb);
    let totalKm = 0, desnivel = 0;
    cfg.lista.forEach(function (fila, i) {
      const tr2 = h('tr');
      const tipo = h('select', {}, [h('option', { value: 'tramo', texto: 'Tramo' }), h('option', { value: 'parada', texto: 'Parada' })]);
      tipo.value = fila.tipo || 'tramo';
      tipo.onchange = function () { cfg.lista[i] = tipo.value === 'parada' ? { tipo: 'parada', duracion: 30 } : { tipo: 'tramo', longitud: 1, pendiente: 0, velocidad: 50 }; renderTramos(); cambiado(); };
      tr2.appendChild(h('td', {}, [tipo]));
      function celdaNum(clave, min, max, paso) {
        const inp = h('input', { type: 'number', min: min, max: max, step: 'any', value: Number(Number(fila[clave]).toFixed(4)) });
        inp.onchange = function () {
          let v = Number(String(inp.value).replace(',', '.'));
          if (!isFinite(v)) v = fila[clave];
          if (v < min || v > max) { aviso('Valor fuera de rango (' + min + ' – ' + max + '); se ha ajustado.'); v = Math.min(max, Math.max(min, v)); }
          fila[clave] = v; renderTramos(); cambiado();
        };
        return h('td', { class: 'n' }, [inp]);
      }
      if (fila.tipo === 'parada') {
        tr2.appendChild(celdaNum('duracion', 0, 3600)); tr2.appendChild(h('td', { class: 'n', texto: '—' })); tr2.appendChild(h('td', { class: 'n', texto: '0' }));
      } else {
        tr2.appendChild(celdaNum('longitud', 0.01, 600)); tr2.appendChild(celdaNum('pendiente', -15, 15)); tr2.appendChild(celdaNum('velocidad', 10, 130));
        totalKm += Number(fila.longitud);
        desnivel += Number(fila.longitud) * 1000 * Math.sin(Math.atan(Number(fila.pendiente) / 100));
      }
      tr2.appendChild(h('td', { class: 'n' }, [
        h('button', { class: 'btn mini peligro', type: 'button', title: 'Eliminar', 'aria-label': 'Eliminar fila', texto: '✕', onclick: function () { cfg.lista.splice(i, 1); renderTramos(); cambiado(); } })
      ]));
      tb.appendChild(tr2);
    });
    t.appendChild(h('div', { class: 'tabla-env' }, [tabla]));
    t.appendChild(h('p', { class: 'pequeno', html: 'Distancia total: <b>' + nf(totalKm, 2) + ' km</b> · desnivel neto: <b>' + nf(desnivel, 1) + ' m</b>' }));
    t.appendChild(h('div', { class: 'botonera' }, [
      h('button', { class: 'btn', type: 'button', texto: '+ Tramo', onclick: function () { cfg.lista.push({ tipo: 'tramo', longitud: 10, pendiente: 0, velocidad: 90 }); renderTramos(); cambiado(); } }),
      h('button', { class: 'btn', type: 'button', texto: '+ Parada', onclick: function () { cfg.lista.push({ tipo: 'parada', duracion: 30 }); renderTramos(); cambiado(); } })
    ]));
    const fi = h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:6px' });
    const sIni = h('select', {}, [h('option', { value: 'velocidad', texto: 'Ya en marcha' }), h('option', { value: 'parado', texto: 'Desde parado' })]);
    sIni.value = cfg.inicio || 'velocidad'; sIni.onchange = function () { cfg.inicio = sIni.value; cambiado(); };
    const sFin = h('select', {}, [h('option', { value: 'velocidad', texto: 'Mantener la velocidad' }), h('option', { value: 'parar', texto: 'Detenerse' })]);
    sFin.value = cfg.final || 'velocidad'; sFin.onchange = function () { cfg.final = sFin.value; cambiado(); };
    fi.appendChild(h('label', { class: 'campo' }, ['Inicio', sIni])); fi.appendChild(h('label', { class: 'campo' }, ['Final', sFin]));
    t.appendChild(fi);
    t.appendChild(h('p', { class: 'pequeno', texto: 'La longitud se mide sobre la carretera. Los cambios de velocidad usan la aceleración y deceleración elegidas; antes de un tramo más lento o de una parada, el vehículo frena con antelación.' }));
  }

  function renderPerfil() {
    const tr = estado.entrada.trayecto;
    const p = $('#trayecto-perfil'); p.innerHTML = '';
    p.appendChild(h('p', { class: 'pequeno', html: 'Importe un perfil velocidad–tiempo en CSV: columnas <code>tiempo_s ; velocidad_kmh ; pendiente_%</code> (la pendiente es opcional). Se admiten «;» o «,» y coma o punto decimal. Las velocidades pueden superar 130 km/h para reproducir ciclos de ensayo publicados.' }));
    const f = h('input', { type: 'file', accept: '.csv,.txt,text/csv', 'aria-label': 'Archivo CSV del perfil' });
    f.onchange = function () {
      const arch = f.files[0]; if (!arch) return;
      const lector = new FileReader();
      lector.onload = function () {
        const r = E.leerPerfilCSV(String(lector.result));
        if (r.puntos.length < 2) { aviso('No se han encontrado datos válidos en el archivo.'); return; }
        tr.perfil = { nombre: arch.name, puntos: r.puntos };
        aviso('Perfil «' + arch.name + '» cargado: ' + r.puntos.length + ' puntos.');
        renderPerfil(); cambiado();
      };
      lector.readAsText(arch);
    };
    p.appendChild(f);
    const pts = tr.perfil.puntos || [];
    if (pts.length) {
      const dur = pts[pts.length - 1][0] - pts[0][0];
      const vmax = Math.max.apply(null, pts.map(function (x) { return x[1]; }));
      p.appendChild(h('p', { class: 'pequeno', html: 'Cargado: <b>' + esc(tr.perfil.nombre || 'perfil') + '</b> · ' + pts.length + ' puntos · ' + duracionTxt(dur) + ' · v<sub>máx</sub> ' + nf(vmax, 1) + ' km/h' }));
    } else p.appendChild(h('p', { class: 'pequeno', texto: 'No hay ningún perfil cargado.' }));
    p.appendChild(h('div', { class: 'botonera' }, [h('button', { class: 'btn mini', type: 'button', texto: 'Descargar plantilla CSV', onclick: function () {
      descargarTexto('﻿tiempo_s;velocidad_kmh;pendiente_pct\r\n0;0;0\r\n10;36;0\r\n70;36;0\r\n80;0;0\r\n100;0;0\r\n', 'plantilla_perfil.csv');
    } })]));
  }

  function renderCondiciones() {
    const c = estado.entrada.condiciones, p = estado.entrada.parametros;
    const k = $('#controles-condiciones'); k.innerHTML = '';
    control(k, Object.assign({ id: 'temp' }, C.temperatura, { obtener: function () { return c.temperatura; }, asignar: function (v) { c.temperatura = v; cambiado(); } }));
    const fila = h('div', { class: 'fila-opciones' });
    segmentado(fila, { auto: 'Climatización automática', off: 'Desactivada' }, c.climatizacion, function (v) { c.climatizacion = v; cambiado(); });
    k.appendChild(fila);
    const selT = h('select', {}, Object.keys(D.PARAMETROS.modeloTermico.opciones).map(function (o) { return h('option', { value: o, texto: D.PARAMETROS.modeloTermico.opciones[o] }); }));
    selT.value = p.modeloTermico;
    selT.onchange = function () { p.modeloTermico = selT.value; cambiado(); };
    k.appendChild(h('label', { class: 'campo' }, ['Modelo térmico', selT]));
    control(k, Object.assign({ id: 'ocup', entero: true }, C.ocupantes, { obtener: function () { return c.ocupantes; }, asignar: function (v) { c.ocupantes = v; cambiado(); } }));
    control(k, Object.assign({ id: 'equip' }, C.equipaje, { obtener: function () { return c.equipaje; }, asignar: function (v) { c.equipaje = v; cambiado(); } }));
    control(k, Object.assign({ id: 'soc' }, C.socInicial, { obtener: function () { return c.socInicial; }, asignar: function (v) { c.socInicial = v; cambiado(); } }));
    control(k, Object.assign({ id: 'etar' }, C.etaR, { obtener: function () { return Math.round(p.etaR * 1000) / 10; }, asignar: function (v) { p.etaR = v / 100; cambiado(); }, ayuda: 'Fracción de la energía mecánica de frenado que vuelve a la batería (supuesto del estudio).' }));
  }

  function renderDinamica() {
    const d = estado.entrada.dinamica;
    const k = $('#controles-dinamica'); k.innerHTML = '';
    k.appendChild(h('p', { class: 'pequeno', texto: 'Se usan en los modos por tramos y urbano (cambios de velocidad y paradas).' }));
    control(k, Object.assign({ id: 'acel' }, C.aceleracion, { obtener: function () { return d.aceleracion; }, asignar: function (v) { d.aceleracion = v; cambiado(); } }));
    control(k, Object.assign({ id: 'decel' }, C.deceleracion, { obtener: function () { return d.deceleracion; }, asignar: function (v) { d.deceleracion = v; cambiado(); } }));
  }

  function renderAvanzado() {
    const p = estado.entrada.parametros, c = estado.entrada.condiciones, P = D.PARAMETROS;
    const idV = estado.entrada.vehiculo, v = D.VEHICULOS[idV];
    const aj = estado.ajustes[idV] = estado.ajustes[idV] || {};
    const k = $('#controles-avanzados'); k.innerHTML = '';
    k.appendChild(h('p', { class: 'seccion-titulo', style: 'margin-top:12px', texto: 'Ocupantes y masa' }));
    control(k, Object.assign({ id: 'mocup' }, C.masaOcupante, { obtener: function () { return c.masaOcupante; }, asignar: function (x) { c.masaOcupante = x; cambiado(); } }));
    const chk = h('input', { type: 'checkbox' }); chk.checked = aj.masaIncluyeConductor != null ? !!aj.masaIncluyeConductor : v.masaIncluyeConductor;
    chk.onchange = function () { aj.masaIncluyeConductor = chk.checked; cambiado(); };
    k.appendChild(h('label', { class: 'interruptor' }, [chk, h('span', { html: 'La masa publicada del <b>' + esc(v.nombreCorto) + '</b> ya incluye al conductor (resta 75 kg). <small>Green NCAP: masa = CoC − 75 kg, es decir, sin conductor.</small>' })]));

    k.appendChild(h('p', { class: 'seccion-titulo', style: 'margin-top:14px', texto: 'Datos del vehículo seleccionado (' + v.nombreCorto + ')' }));
    control(k, { id: 'cap', nombre: 'Capacidad útil', u: 'kWh', min: 30, max: 90, paso: 0.01, obtener: function () { return aj.capacidadUtil != null ? aj.capacidadUtil : v.capacidadUtil.v; }, asignar: function (x) { aj.capacidadUtil = x; cambiado(); },
      ayuda: 'Modelo: ' + nf(v.capacidadUtil.v, 2) + ' kWh (' + v.capacidadUtil.tipo + ') · medida Green NCAP: ' + nf(v.capacidadMedidaGN.v, 2) + ' kWh.' });
    k.appendChild(h('div', { class: 'botonera' }, [
      h('button', { class: 'btn mini', type: 'button', texto: 'Usar valor del modelo', onclick: function () { delete aj.capacidadUtil; renderAvanzado(); cambiado(); } }),
      h('button', { class: 'btn mini', type: 'button', texto: 'Usar capacidad medida (GN)', onclick: function () { aj.capacidadUtil = v.capacidadMedidaGN.v; renderAvanzado(); cambiado(); } })
    ]));
    control(k, { id: 'cx', nombre: 'Coeficiente aerodinámico Cx', u: '', min: 0.15, max: 0.45, paso: 0.001, obtener: function () { return aj.cx != null ? aj.cx : v.cx.v; }, asignar: function (x) { aj.cx = x; cambiado(); }, ayuda: 'Publicado: ' + nf(v.cx.v, 2) + ' ' + fuenteRef(v.cx.fuente) });

    k.appendChild(h('p', { class: 'seccion-titulo', style: 'margin-top:14px', texto: 'Parámetros comunes del modelo' }));
    const chkR = h('input', { type: 'checkbox' }); chkR.checked = !!p.densidadVariable;
    chkR.onchange = function () { p.densidadVariable = chkR.checked; cambiado(); };
    k.appendChild(h('label', { class: 'interruptor' }, [chkR, h('span', { html: 'Densidad del aire según la temperatura: ρ = p / (R·T) <small>(desactivado: ρ = 1,225 kg/m³ constante)</small>' })]));
    ['crr', 'etaT', 'pRegMax', 'pAuxBase', 'kCalef', 'kRefrig', 'tConfortMin', 'tConfortMax', 'factorArea', 'rho', 'g', 'pasoMax'].forEach(function (clave) {
      const d = P[clave];
      control(k, { id: 'p-' + clave, nombre: d.nombre, u: d.u, min: d.min, max: d.max, paso: d.paso,
        obtener: function () { return p[clave]; }, asignar: function (x) { p[clave] = x; cambiado(); },
        ayuda: tipoBadge(d.tipo) + ' ' + fuenteRef(d.fuente) + (d.rango ? ' · intervalo de sensibilidad ' + nf(d.rango[0], decs(d.paso)) + '–' + nf(d.rango[1], decs(d.paso)) : '') + (d.nota ? ' · ' + esc(d.nota) : '') });
    });
    k.appendChild(h('div', { class: 'botonera', style: 'margin-top:8px' }, [
      h('button', { class: 'btn', type: 'button', texto: 'Restablecer parámetros', onclick: function () {
        const termico = p.modeloTermico, etaR = p.etaR;
        estado.entrada.parametros = Object.assign(D.parametrosPorDefecto(), { modeloTermico: termico, etaR: etaR });
        estado.ajustes = { tesla: {}, byd: {}, hyundai: {} };
        c.masaOcupante = 75; renderTodo(); cambiado(); aviso('Parámetros del modelo restablecidos.');
      } }),
      h('button', { class: 'btn peligro', type: 'button', texto: 'Restablecer toda la configuración', onclick: function () {
        estado = estadoInicial(); renderTodo(); cambiado(); aviso('Configuración de referencia restablecida.');
      } })
    ]));
  }

  // ================================================================
  // SIMULACIÓN Y RESULTADOS
  // ================================================================
  let tProg;
  function programar() { clearTimeout(tProg); tProg = setTimeout(ejecutarSimulacion, 90); }
  function ejecutarSimulacion() {
    try { ultimo = M.simular(construirEntrada(), { detalle: true }); }
    catch (e) { $('#avisos').innerHTML = '<div class="aviso error">Error de cálculo: ' + esc(e.message) + '</div>'; return; }
    renderResultados(ultimo);
    renderSimple(ultimo);
    $('#lab-huella').textContent = 'huella de parámetros ' + M.huella(estado.entrada.parametros);
  }

  function renderResultados(r) {
    // Avisos
    const av = [];
    if (r.estado === 'agotada' || r.estado === 'sin_energia') av.push(['error', r.estadoTexto + '.']);
    r.avisos.forEach(function (a) { av.push([a.indexOf('no viable') >= 0 || a.indexOf('supera') >= 0 || a.indexOf('extrapola') >= 0 ? 'advertencia' : (a.indexOf('agot') >= 0 ? 'error' : 'info'), a]); });
    const T = r.entrada.condiciones.temperatura, p = r.entrada.parametros;
    if (p.modeloTermico === 'empirico' || T < p.tConfortMin || T > p.tConfortMax) av.push(['info', D.ADVERTENCIA_TERMICA]);
    if (r.vehiculo.id === 'hyundai' && !estado.ajustes.hyundai.capacidadUtil) av.push(['info', 'Hyundai: capacidad útil provisional de 65,4 kWh (declarada). Green NCAP midió 68,73 kWh netos; puede seleccionarse en «Parámetros avanzados».']);
    $('#avisos').innerHTML = av.map(function (a) { return '<div class="aviso ' + a[0] + '">' + esc(a[1]) + '</div>'; }).join('');

    // Indicadores principales
    const kp = [];
    kp.push(kpi('Consumo neto', nf(r.consumoNeto, 2), 'kWh/100 km', 'Energía neta / distancia real', true));
    if (r.autonomia !== null) kp.push(kpi('Autonomía estimada', nf(r.autonomia, 0), 'km', 'A plena carga (' + nf(r.vehiculo.capacidadUtil, 1) + ' kWh) si se repite el perfil', true));
    else kp.push('<div class="kpi na destacado"><div class="kpi-et">Autonomía estimada</div><div class="kpi-valor">No aplicable</div><div class="kpi-pie">' + esc(r.motivoAutonomia) + '</div></div>');
    kp.push(kpi('SOC final', nf(r.socFinal, 1), '%', 'Inicial ' + nf(r.socInicial, 0) + ' %'));
    kp.push(kpi('Distancia recorrida', nf(r.distanciaRealKm, 1), 'km', 'Solicitada ' + nf(r.distanciaSolicitadaKm, 1) + ' km'));
    kp.push(kpi('Duración', duracionTxt(r.duracionS), '', 'Velocidad media ' + nf(r.velocidadMediaKmh, 1) + ' km/h'));
    kp.push(kpi('Energía neta', nf(r.energiaNeta, 2), 'kWh', 'Extraída de la batería'));
    $('#kpis').innerHTML = kp.join('');

    // Desglose
    const tot = r.energiaTraccion + r.energiaAuxiliar;
    const pct = function (x) { return tot > 0 ? 100 * x / tot : 0; };
    $('#desglose').innerHTML =
      '<div class="barra-energia" role="img" aria-label="Reparto de la energía consumida">' +
        '<div style="width:' + pct(r.energiaTraccion) + '%;background:#4b4fc9" title="Tracción"></div>' +
        '<div style="width:' + pct(r.energiaAuxiliar) + '%;background:#9aa1ad" title="Auxiliares"></div></div>' +
      '<p class="pequeno"><span class="punto-color" style="background:#4b4fc9"></span>Tracción ' + nf(pct(r.energiaTraccion), 1) + ' % · <span class="punto-color" style="background:#9aa1ad"></span>Auxiliares y climatización ' + nf(pct(r.energiaAuxiliar), 1) + ' % · la regeneración devuelve ' + nf(pct(r.energiaRegenerada), 1) + ' % de lo consumido.</p>' +
      '<div class="desglose">' +
        dl('Energía de tracción', nf(r.energiaTraccion, 3) + ' kWh') + dl('Energía auxiliar', nf(r.energiaAuxiliar, 3) + ' kWh') +
        dl('Energía recuperada', nf(r.energiaRegenerada, 3) + ' kWh') + dl('Frenado mecánico disponible', nf(r.energiaFrenadoMecanica, 3) + ' kWh') +
        dl('No recuperada por límite de potencia', nf(r.energiaRegLimitadaPotencia, 3) + ' kWh') + dl('No recuperada por batería llena', nf(r.energiaRegLimitadaBateria, 3) + ' kWh') +
        dl('Masa total', nf(r.masa.total, 0) + ' kg' + (r.masa.excede ? ' ⚠' : '')) + dl('Masa máxima (' + (r.vehiculo.masaMaximaTipo === 'referencia' ? 'ref.' : 'ficha') + ')', nf(r.masa.maxima, 0) + ' kg') +
        dl('Potencia auxiliar', nf(r.auxiliar.total, 2) + ' kW (clima ' + nf(r.auxiliar.clima, 2) + ')') + dl('Densidad del aire', nf(r.densidadAire, 3) + ' kg/m³') +
        dl('Área frontal · Cx', nf(r.vehiculo.area, 3) + ' m² · ' + nf(r.vehiculo.cx, 3)) + dl('Capacidad útil', nf(r.vehiculo.capacidadUtil, 2) + ' kWh') +
        dl('Desnivel + / −', nf(r.desnivelPositivo, 0) + ' / ' + nf(r.desnivelNegativo, 0) + ' m') + dl('Desnivel neto', nf(r.desnivelNeto, 1) + ' m') +
        dl('Potencia mecánica máx.', nf(r.potenciaMecanicaMaxKW, 1) + ' / ' + r.vehiculo.potenciaKW + ' kW') + dl('Potencia regenerativa máx.', nf(r.potenciaRegMaxKW, 1) + ' kW') +
        dl('Versión del modelo', r.versionModelo) + dl('Huella de la configuración', '<span class="mono">' + r.huella + '</span>') +
      '</div>' +
      '<p class="pequeno" style="margin-top:8px">Los valores mostrados son <span class="tipo tipo-simulado">simulado</span> resultados del modelo, no mediciones. Formato CSV: ' + selectorFormatoHTML('fmt-sim') + '</p>';
    enlazarSelectorFormato('fmt-sim');
    if ($('#mas-detalles').open) renderGraficosSim(r);
  }
  function kpi(et, val, u, pie, dest) { return '<div class="kpi' + (dest ? ' destacado' : '') + '"><div class="kpi-et">' + et + '</div><div class="kpi-valor">' + val + (u ? ' <small>' + u + '</small>' : '') + '</div><div class="kpi-pie">' + esc(pie || '') + '</div></div>'; }
  function dl(a, b) { return '<div><span>' + a + '</span><span>' + b + '</span></div>'; }
  function selectorFormatoHTML(id) {
    return '<select class="sel" id="' + id + '" style="padding:2px 6px;font-size:.8rem">' + Object.keys(E.FORMATOS).map(function (k) { return '<option value="' + k + '"' + (k === formatoCSV ? ' selected' : '') + '>' + E.FORMATOS[k].nombre + '</option>'; }).join('') + '</select>';
  }
  function enlazarSelectorFormato(id) { const s = document.getElementById(id); if (s) s.onchange = function () { formatoCSV = s.value; almacen.escribir(CLAVES.formato, formatoCSV); aviso('Formato CSV: ' + E.FORMATOS[formatoCSV].nombre); }; }

  /** Tarjeta de gráfico con botones de exportación. */
  function tarjetaGrafico(cont, nombre, dibujar, extras) {
    const card = h('div', { class: 'grafico' });
    const herr = h('div', { class: 'grafico-herr' });
    const lienzo = h('div', { class: 'grafico-lienzo' });
    (extras || []).forEach(function (x) { herr.appendChild(x); });
    herr.appendChild(h('button', { class: 'btn mini', type: 'button', texto: 'PNG', title: 'Exportar PNG de alta resolución', onclick: function () { G.exportarPNG(lienzo.querySelector('svg'), nombreArchivo(nombre), 3); } }));
    herr.appendChild(h('button', { class: 'btn mini', type: 'button', texto: 'SVG', title: 'Exportar SVG vectorial', onclick: function () { G.exportarSVG(lienzo.querySelector('svg'), nombreArchivo(nombre)); } }));
    card.appendChild(herr); card.appendChild(lienzo); cont.appendChild(card);
    dibujar(lienzo);
    // Redibujar al cambiar el ancho (el texto del gráfico mantiene su tamaño real)
    if (typeof ResizeObserver !== 'undefined') {
      let ancho = lienzo.clientWidth, t;
      new ResizeObserver(function () {
        const w = lienzo.clientWidth;
        if (w && Math.abs(w - ancho) > 24) { ancho = w; clearTimeout(t); t = setTimeout(function () { dibujar(lienzo); }, 120); }
      }).observe(lienzo);
    }
    return card;
  }

  function serieDetalle(d, fx, fy) { const out = new Array(d.t.length); for (let i = 0; i < d.t.length; i++) out[i] = [fx(i), fy(i)]; return out; }

  function renderGraficosSim(r) {
    const cont = $('#graficos-sim'); cont.innerHTML = '';
    const d = r.detalle; if (!d || d.t.length < 2) return;
    const color = vColor(r.vehiculo.id), nombre = vNombre(r.vehiculo.id);
    const enMin = r.duracionS > 600;
    const ft = function (i) { return enMin ? d.t[i] / 60 : d.t[i]; };
    const etT = enMin ? 'Tiempo (min)' : 'Tiempo (s)';
    const sub = nombre + ' · ' + nf(r.entrada.condiciones.temperatura, 1) + ' °C · ' + nf(r.masa.total, 0) + ' kg · ηr ' + nf(r.entrada.parametros.etaR * 100, 0) + ' % · resultado simulado';
    const togg = h('div', { class: 'segmentado' });
    ['distancia', 'tiempo'].forEach(function (k) {
      togg.appendChild(h('button', { type: 'button', class: 'mini', 'aria-pressed': String(ejeSOC === k), texto: k === 'distancia' ? 'Distancia' : 'Tiempo', style: 'padding:3px 8px;font-size:.78rem', onclick: function () { ejeSOC = k; renderGraficosSim(r); } }));
    });
    tarjetaGrafico(cont, 'soc', function (l) {
      G.lineas(l, { titulo: 'Estado de carga de la batería (SOC)', subtitulo: sub, ejeX: ejeSOC === 'distancia' ? 'Distancia (km)' : etT, ejeY: 'SOC (%)', unidadY: '%', decTooltip: 2,
        series: [{ nombre: nombre, color: color, puntos: serieDetalle(d, ejeSOC === 'distancia' ? function (i) { return d.x[i] / 1000; } : ft, function (i) { return d.soc[i]; }) }] });
    }, [togg]);
    tarjetaGrafico(cont, 'elevacion', function (l) {
      G.lineas(l, { titulo: 'Perfil de elevación del trayecto', subtitulo: 'Altitud relativa al punto de salida · desnivel neto ' + nf(r.desnivelNeto, 1) + ' m', ejeX: 'Distancia (km)', ejeY: 'Altitud relativa (m)', unidadY: 'm', cero: true,
        series: [{ nombre: 'Altitud', color: '#5f6672', area: true, puntos: serieDetalle(d, function (i) { return d.x[i] / 1000; }, function (i) { return d.h[i]; }) }] });
    });
    tarjetaGrafico(cont, 'velocidad', function (l) {
      G.lineas(l, { titulo: 'Velocidad', subtitulo: 'Perfil de velocidad simulado (aceleraciones, deceleraciones y paradas)', ejeX: etT, ejeY: 'Velocidad (km/h)', unidadY: 'km/h', cero: true,
        series: [{ nombre: nombre, color: color, puntos: serieDetalle(d, ft, function (i) { return d.v[i] * 3.6; }) }] });
    });
    tarjetaGrafico(cont, 'potencia', function (l) {
      G.lineas(l, { titulo: 'Potencia de la batería', subtitulo: 'Positiva: descarga (tracción + auxiliares) · negativa: recarga por regeneración', ejeX: etT, ejeY: 'Potencia (kW)', unidadY: 'kW', cero: true,
        series: [{ nombre: nombre, color: color, puntos: serieDetalle(d, ft, function (i) { return d.pBat[i]; }) }] });
    });
  }

  // ---- Comparación de los tres vehículos ----
  function compararVehiculos() {
    const rs = D.ORDEN_VEHICULOS.map(function (id) { return M.simular(construirEntrada(id), { detalle: true }); });
    const c = $('#comparacion'); c.classList.remove('oculto'); c.innerHTML = '';
    c.appendChild(h('div', { class: 'tarjeta-cab' }, [h('h3', { texto: 'Comparación de los tres vehículos con la misma configuración' }), h('div', { class: 'botonera' }, [
      h('button', { class: 'btn', type: 'button', texto: 'Guardar los tres', onclick: function () { rs.forEach(function (r) { guardarResultado(r, true); }); aviso('Tres resultados guardados.'); } }),
      h('button', { class: 'btn', type: 'button', texto: 'CSV', onclick: function () { descargarTexto(E.csvResumen(rs.map(function (r, i) { return { id: 'COMP-' + (i + 1), fecha: new Date().toISOString(), resultado: r }; }), formatoCSV), nombreArchivo('comparacion') + '.csv'); } }),
      h('button', { class: 'btn', type: 'button', texto: 'Cerrar', onclick: function () { c.classList.add('oculto'); } })
    ])]));
    let html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Vehículo</th><th class="n">Consumo (kWh/100 km)</th><th class="n">Autonomía (km)</th><th class="n">SOC final (%)</th><th class="n">Energía neta (kWh)</th><th class="n">Recuperada (kWh)</th><th class="n">Masa total (kg)</th><th>Estado</th></tr></thead><tbody>';
    rs.forEach(function (r) {
      html += '<tr><td><span class="punto-color" style="background:' + vColor(r.vehiculo.id) + '"></span>' + vNombre(r.vehiculo.id) + '</td><td class="n">' + nf(r.consumoNeto, 2) + '</td><td class="n">' + (r.autonomia === null ? 'no aplicable' : nf(r.autonomia, 0)) +
        '</td><td class="n">' + nf(r.socFinal, 1) + '</td><td class="n">' + nf(r.energiaNeta, 2) + '</td><td class="n">' + nf(r.energiaRegenerada, 2) + '</td><td class="n">' + nf(r.masa.total, 0) + (r.masa.excede ? ' ⚠' : '') + '</td><td>' + r.estadoTexto + (r.inviable ? ' · no viable' : '') + '</td></tr>';
    });
    c.appendChild(h('div', { html: html + '</tbody></table></div>' }));
    const g = h('div', { class: 'graficos', style: 'margin-top:12px' }); c.appendChild(g);
    tarjetaGrafico(g, 'comparacion_soc', function (l) {
      G.lineas(l, { titulo: 'SOC frente a distancia · comparación de vehículos', subtitulo: 'Misma configuración de trayecto y condiciones · resultados simulados', ejeX: 'Distancia (km)', ejeY: 'SOC (%)', unidadY: '%',
        series: rs.map(function (r) { const d = r.detalle; return { nombre: vNombre(r.vehiculo.id), color: vColor(r.vehiculo.id), puntos: serieDetalle(d, function (i) { return d.x[i] / 1000; }, function (i) { return d.soc[i]; }) }; }) });
    });
    c.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ================================================================
  // RESULTADOS GUARDADOS (se guarda la ENTRADA; el resultado se recalcula: es determinista)
  // ================================================================
  function listaGuardados() { return almacen.leer(CLAVES.resultados, []); }
  function nuevoId() { const n = almacen.leer(CLAVES.contador, 0) + 1; almacen.escribir(CLAVES.contador, n); return 'SIM-' + ('000' + n).slice(-4); }
  function guardarResultado(r, silencioso) {
    const lista = listaGuardados();
    const reg = { id: nuevoId(), fecha: new Date().toISOString(), versionModelo: r.versionModelo, huella: r.huella, entrada: r.entrada,
      resumen: { vehiculo: r.vehiculo.id, modo: r.entrada.trayecto.modo, temperatura: r.entrada.condiciones.temperatura, ocupantes: r.entrada.condiciones.ocupantes, equipaje: r.entrada.condiciones.equipaje,
        consumo: r.consumoNeto, autonomia: r.autonomia, socFinal: r.socFinal, distancia: r.distanciaRealKm, estado: r.estadoTexto, regenerada: r.energiaRegenerada } };
    lista.push(reg);
    if (!almacen.escribir(CLAVES.resultados, lista)) { aviso('No se ha podido guardar (almacenamiento del navegador no disponible).'); return; }
    if (!silencioso) aviso('Resultado ' + reg.id + ' guardado en este navegador.');
    renderGuardados();
  }
  function recalcular(reg) { return M.simular(reg.entrada, { detalle: true }); }

  function renderGuardados() {
    const cont = $('#resultados'); cont.innerHTML = '';
    const lista = listaGuardados();
    const card = h('div', { class: 'tarjeta' });
    card.appendChild(h('div', { class: 'tarjeta-cab' }, [h('h2', { texto: 'Resultados guardados (' + lista.length + ')' }), h('div', { class: 'botonera' }, [
      h('span', { class: 'pequeno', html: 'Formato CSV: ' + selectorFormatoHTML('fmt-res') }),
      h('button', { class: 'btn primario', type: 'button', texto: 'Comparar seleccionados', onclick: compararGuardados }),
      h('button', { class: 'btn', type: 'button', texto: 'CSV resumen', onclick: function () { exportarGuardados('resumen'); } }),
      h('button', { class: 'btn', type: 'button', texto: 'CSV detalle', onclick: function () { exportarGuardados('detalle'); } }),
      h('button', { class: 'btn', type: 'button', texto: 'JSON', onclick: function () { exportarGuardados('json'); } }),
      h('label', { class: 'btn', texto: 'Importar JSON' }, [h('input', { type: 'file', accept: '.json,application/json', class: 'oculto', onchange: importarJSON })]),
      h('button', { class: 'btn peligro', type: 'button', texto: 'Borrar todo', onclick: function () { if (confirmarBorrado()) { almacen.escribir(CLAVES.resultados, []); renderGuardados(); } } })
    ])]));
    card.appendChild(h('p', { class: 'pequeno', texto: 'Se guardan en este navegador la configuración completa y un resumen. Al exportar o comparar, el resultado se vuelve a calcular a partir de la configuración guardada (el modelo es determinista). Si la versión del modelo ha cambiado, se indica.' }));
    if (!lista.length) { card.appendChild(h('div', { class: 'vacio', texto: 'Todavía no hay resultados guardados. Use «Guardar resultado» en el simulador.' })); cont.appendChild(card); enlazarSelectorFormato('fmt-res'); return; }
    let html = '<div class="tabla-env"><table class="tabla" id="tabla-guardados"><thead><tr><th><input type="checkbox" id="sel-todos" aria-label="Seleccionar todos"></th><th>Id</th><th>Fecha</th><th>Vehículo</th><th>Trayecto</th><th class="n">T (°C)</th><th class="n">Ocup.</th><th class="n">Equipaje</th><th class="n">Consumo</th><th class="n">Autonomía</th><th class="n">SOC final</th><th>Estado</th><th>Versión</th><th></th></tr></thead><tbody>';
    lista.slice().reverse().forEach(function (g) {
      const s = g.resumen;
      html += '<tr><td><input type="checkbox" class="sel-g" value="' + g.id + '" aria-label="Seleccionar ' + g.id + '"></td><td class="mono">' + g.id + '</td><td>' + new Date(g.fecha).toLocaleString('es-ES') + '</td><td><span class="punto-color" style="background:' + vColor(s.vehiculo) + '"></span>' + D.VEHICULOS[s.vehiculo].nombreCorto +
        '</td><td>' + s.modo + '</td><td class="n">' + nf(s.temperatura, 1) + '</td><td class="n">' + s.ocupantes + '</td><td class="n">' + nf(s.equipaje, 0) + ' kg</td><td class="n">' + nf(s.consumo, 2) + '</td><td class="n">' + (s.autonomia === null ? '—' : nf(s.autonomia, 0)) +
        '</td><td class="n">' + nf(s.socFinal, 1) + ' %</td><td>' + esc(s.estado) + '</td><td class="mono">' + g.versionModelo + (g.versionModelo !== D.VERSION_MODELO ? ' ⚠' : '') + '</td><td class="n"><button class="btn mini" data-cargar="' + g.id + '" type="button">Cargar</button> <button class="btn mini peligro" data-borrar="' + g.id + '" type="button" aria-label="Eliminar ' + g.id + '">✕</button></td></tr>';
    });
    card.appendChild(h('div', { html: html + '</tbody></table></div>' }));
    cont.appendChild(card);
    cont.appendChild(h('div', { id: 'comparacion-guardados' }));
    enlazarSelectorFormato('fmt-res');
    $('#sel-todos').onchange = function () { const v = this.checked; document.querySelectorAll('.sel-g').forEach(function (c) { c.checked = v; }); };
    card.querySelectorAll('[data-borrar]').forEach(function (b) { b.onclick = function () { almacen.escribir(CLAVES.resultados, listaGuardados().filter(function (g) { return g.id !== b.dataset.borrar; })); renderGuardados(); }; });
    card.querySelectorAll('[data-cargar]').forEach(function (b) { b.onclick = function () {
      const g = listaGuardados().find(function (x) { return x.id === b.dataset.cargar; });
      estado.entrada = M.copiaProfunda(g.entrada); estado.ajustes[g.entrada.vehiculo] = M.copiaProfunda(g.entrada.ajustesVehiculo || {});
      delete estado.entrada.ajustesVehiculo;
      renderTodo(); cambiado(); mostrarVista('simulador'); aviso('Configuración de ' + g.id + ' cargada en el simulador.');
    }; });
  }
  function confirmarBorrado() { return window.confirm('¿Borrar todos los resultados guardados en este navegador?'); }
  function seleccionados() {
    const ids = Array.prototype.map.call(document.querySelectorAll('.sel-g:checked'), function (c) { return c.value; });
    const lista = listaGuardados();
    const sel = ids.length ? lista.filter(function (g) { return ids.indexOf(g.id) >= 0; }) : lista;
    return sel;
  }
  function exportarGuardados(tipo) {
    const sel = seleccionados(); if (!sel.length) return;
    const ejec = sel.map(function (g) { return { id: g.id, fecha: g.fecha, resultado: recalcular(g) }; });
    if (tipo === 'resumen') descargarTexto(E.csvResumen(ejec, formatoCSV), nombreArchivo('resumen') + '.csv');
    else if (tipo === 'detalle') {
      let txt = '';
      ejec.forEach(function (x, i) { const t = E.csvDetalle(x, formatoCSV); txt += i ? t.replace(/^﻿[^\n]*\n/, '') : t; });
      descargarTexto(txt, nombreArchivo('detalle') + '.csv');
    } else descargarTexto('[\n' + ejec.map(function (x) { return E.jsonEjecucion(x); }).join(',\n') + '\n]', nombreArchivo('simulaciones') + '.json', 'application/json');
  }
  function importarJSON(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const lector = new FileReader();
    lector.onload = function () {
      try {
        let d = JSON.parse(String(lector.result)); if (!Array.isArray(d)) d = [d];
        let n = 0;
        d.forEach(function (o) { if (o && o.entrada && o.entrada.parametros) { guardarResultado(M.simular(o.entrada, { detalle: false }), true); n++; } });
        aviso(n + ' simulaciones importadas y recalculadas con el modelo v' + D.VERSION_MODELO + '.');
      } catch (e) { aviso('El archivo no es un JSON de EV Range Lab válido.'); }
    };
    lector.readAsText(f);
  }
  function compararGuardados() {
    const sel = seleccionados().slice(0, 12);
    const cont = $('#comparacion-guardados'); cont.innerHTML = '';
    if (!sel.length) return;
    const rs = sel.map(function (g) { return { g: g, r: recalcular(g) }; });
    const paleta = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#8a63d2', '#5f6672'];
    const card = h('div', { class: 'tarjeta' }); cont.appendChild(card);
    card.appendChild(h('h3', { texto: 'Comparación de ejecuciones guardadas' }));
    if (rs.length > 8) card.appendChild(h('p', { class: 'pequeno', texto: 'Se muestran las 8 primeras en el gráfico (para que cada serie conserve un color distinguible); la tabla las incluye todas.' }));
    const g = h('div', { class: 'graficos' }); card.appendChild(g);
    tarjetaGrafico(g, 'comparacion_guardados', function (l) {
      G.lineas(l, { titulo: 'SOC frente a distancia', subtitulo: 'Ejecuciones guardadas · resultados simulados', ejeX: 'Distancia (km)', ejeY: 'SOC (%)', unidadY: '%',
        series: rs.slice(0, 8).map(function (o, i) { const d = o.r.detalle; return { nombre: o.g.id + ' ' + D.VEHICULOS[o.r.vehiculo.id].nombreCorto, color: paleta[i], puntos: serieDetalle(d, function (k) { return d.x[k] / 1000; }, function (k) { return d.soc[k]; }) }; }) });
    });
    let html = '<div class="tabla-env" style="margin-top:10px"><table class="tabla"><thead><tr><th>Id</th><th>Vehículo</th><th>Configuración</th><th class="n">Consumo</th><th class="n">Autonomía</th><th class="n">SOC final</th><th class="n">Recuperada</th><th>Huella</th></tr></thead><tbody>';
    rs.forEach(function (o) {
      const r = o.r, c = r.entrada.condiciones;
      html += '<tr><td class="mono">' + o.g.id + '</td><td>' + vNombre(r.vehiculo.id) + '</td><td class="pequeno">' + r.entrada.trayecto.modo + ' · ' + nf(c.temperatura, 1) + ' °C · ' + c.ocupantes + ' ocup. · ' + nf(c.equipaje, 0) + ' kg · ηr ' + nf(r.entrada.parametros.etaR * 100, 0) + ' % · ' + r.entrada.parametros.modeloTermico +
        '</td><td class="n">' + nf(r.consumoNeto, 2) + '</td><td class="n">' + (r.autonomia === null ? '—' : nf(r.autonomia, 0)) + '</td><td class="n">' + nf(r.socFinal, 1) + '</td><td class="n">' + nf(r.energiaRegenerada, 2) + '</td><td class="mono">' + r.huella + '</td></tr>';
    });
    card.appendChild(h('div', { html: html + '</tbody></table></div>' }));
  }

  // ================================================================
  // LABORATORIO
  // ================================================================
  function renderLaboratorio() {
    const cont = $('#lista-experimentos'); cont.innerHTML = '';
    Object.keys(X.EXPERIMENTOS).forEach(function (k) {
      const ex = X.EXPERIMENTOS[k];
      cont.appendChild(h('div', { class: 'exp-card', 'data-exp': k }, [
        h('div', { class: 'grupo', texto: ex.grupo }), h('h3', { texto: ex.nombre }), h('p', { texto: ex.descripcion }),
        h('div', { class: 'valores', texto: 'Valores: ' + ex.valores.map(function (v) { return ex.etiquetas ? ex.etiquetas[v] : v; }).join(' · ') + (ex.unidad && !ex.etiquetas ? ' ' + ex.unidad : '') }),
        h('div', {}, [h('button', { class: 'btn mini primario', type: 'button', texto: 'Ejecutar', onclick: function () { ejecutarExperimento(k); } })])
      ]));
    });
  }
  function conEspera(cont, fn) {
    cont.innerHTML = '<div class="tarjeta vacio">Calculando…</div>';
    setTimeout(function () { try { fn(); } catch (e) { cont.innerHTML = '<div class="aviso error">' + esc(e.message) + '</div>'; } }, 30);
  }
  function ejecutarExperimento(clave) {
    document.querySelectorAll('.exp-card').forEach(function (c) { c.setAttribute('aria-current', String(c.dataset.exp === clave)); });
    const cont = $('#resultado-experimento');
    conEspera(cont, function () {
      const p = estado.entrada.parametros;
      const res = X.ejecutar(clave, D.ORDEN_VEHICULOS, p);
      const ex = res.experimento;
      cont.innerHTML = '';
      const card = h('div', { class: 'tarjeta' }); cont.appendChild(card);
      const etVal = function (v) { return ex.etiquetas ? ex.etiquetas[v] : nf(v, Number(v) % 1 ? 1 : 0) + (ex.unidad ? ' ' + ex.unidad : ''); };
      const cab = ['vehiculo', 'valor', 'unidad', 'consumo_kWh_100km', 'variacion_pct', 'energia_neta_kWh', 'diferencia_kWh', 'soc_final_pct', 'energia_regenerada_kWh', 'autonomia_km', 'desnivel_neto_m', 'estado', 'huella_configuracion', 'version_modelo'];
      const filasCSV = res.filas.map(function (f) { return [vNombre(f.vehiculo), f.valor, ex.unidad, f.r.consumo, f.variacion, f.r.energiaNeta, f.diferenciaKWh, f.r.socFinal, f.r.regenerada, f.r.autonomia, f.r.desnivelNeto, f.r.estado + (f.r.inviable ? ' no viable' : ''), f.r.huella, D.VERSION_MODELO]; });
      card.appendChild(h('div', { class: 'tarjeta-cab' }, [h('h2', { texto: ex.nombre }), h('div', { class: 'botonera' }, [
        h('button', { class: 'btn', type: 'button', texto: 'CSV', onclick: function () { descargarTexto(E.csvTabla(cab, filasCSV, formatoCSV), nombreArchivo('exp_' + clave) + '.csv'); } })
      ])]));
      card.appendChild(h('p', { class: 'pequeno', texto: ex.descripcion + ' Variación (%) = 100 · (consumo − consumo de referencia) / consumo de referencia; la referencia es el valor ' + etVal(ex.valorReferencia) + ' de cada vehículo.' }));
      if (clave.indexOf('temperatura') === 0) card.appendChild(h('div', { class: 'aviso info', texto: D.ADVERTENCIA_TERMICA }));
      // Tabla
      let html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Valor</th>';
      D.ORDEN_VEHICULOS.forEach(function (id) { html += '<th class="n"><span class="punto-color" style="background:' + vColor(id) + '"></span>' + D.VEHICULOS[id].nombreCorto + '<br>kWh/100 km</th><th class="n">Variación</th><th class="n">SOC final</th>'; });
      html += '</tr></thead><tbody>';
      ex.valores.forEach(function (v) {
        html += '<tr><td>' + etVal(v) + (v === ex.valorReferencia ? ' <small>(ref.)</small>' : '') + '</td>';
        D.ORDEN_VEHICULOS.forEach(function (id) {
          const f = res.filas.find(function (x) { return x.vehiculo === id && x.valor === v; });
          html += '<td class="n">' + nf(f.r.consumo, 2) + (f.r.inviable ? ' ⚠' : '') + '</td><td class="n">' + (f.variacion === null ? '—' : (f.variacion > 0 ? '+' : '') + nf(f.variacion, 1) + ' %') + '</td><td class="n">' + nf(f.r.socFinal, 1) + ' %</td>';
        });
        html += '</tr>';
      });
      card.appendChild(h('div', { html: html + '</tbody></table></div>' }));
      // Gráficos
      const g = h('div', { class: 'graficos', style: 'margin-top:12px' }); card.appendChild(g);
      const cat = ex.etiquetas ? ex.valores.map(function (v) { return ex.etiquetas[v]; }) : null;
      const xDe = function (v, i) { return cat ? i : Number(v); };
      const etX = ex.nombre + (ex.unidad ? ' (' + ex.unidad + ')' : '');
      tarjetaGrafico(g, 'exp_' + clave + '_variacion', function (l) {
        G.lineas(l, { titulo: 'Variación del consumo respecto a la referencia', subtitulo: ex.nombre + ' · resultados simulados', ejeX: etX, ejeY: 'Variación del consumo (%)', unidadY: '%', cero: true, xCategorias: cat, decTooltip: 1,
          series: D.ORDEN_VEHICULOS.map(function (id) { return { nombre: vNombre(id), color: vColor(id), marcadores: true, puntos: ex.valores.map(function (v, i) { const f = res.filas.find(function (x) { return x.vehiculo === id && x.valor === v; }); return [xDe(v, i), f.variacion]; }) }; }) });
      });
      tarjetaGrafico(g, 'exp_' + clave + '_consumo', function (l) {
        G.lineas(l, { titulo: 'Consumo neto', subtitulo: ex.nombre + ' · resultados simulados', ejeX: etX, ejeY: 'Consumo neto (kWh/100 km)', unidadY: 'kWh/100 km', xCategorias: cat, cero: true,
          series: D.ORDEN_VEHICULOS.map(function (id) { return { nombre: vNombre(id), color: vColor(id), marcadores: true, puntos: ex.valores.map(function (v, i) { const f = res.filas.find(function (x) { return x.vehiculo === id && x.valor === v; }); return [xDe(v, i), f.r.consumo]; }), huecos: ex.valores.map(function (v, i) { const f = res.filas.find(function (x) { return x.vehiculo === id && x.valor === v; }); return (f.r.estado !== 'completado' || f.r.inviable) ? i : -1; }).filter(function (i) { return i >= 0; }) }; }) });
      });
      if (res.compensacion) renderCompensacion(card, res.compensacion);
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  function renderCompensacion(card, filas) {
    card.appendChild(h('h3', { texto: '¿Cuánto compensa la frenada regenerativa?', style: 'margin-top:16px' }));
    card.appendChild(h('p', { class: 'pequeno', html: 'Montaña de ida y vuelta (desnivel neto cero) frente al llano de 100 km, con el ηr actual. <b>Compensación = 1 − (extra con regeneración) / (extra sin regeneración)</b>: la parte del consumo adicional del desnivel que la regeneración devuelve.' }));
    let html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Vehículo</th><th class="n">Pendiente</th><th class="n">Llano (kWh)</th><th class="n">Sin regeneración (kWh)</th><th class="n">Con regeneración (kWh)</th><th class="n">Recuperada (kWh)</th><th class="n">Compensación</th></tr></thead><tbody>';
    filas.forEach(function (f) {
      html += '<tr><td><span class="punto-color" style="background:' + vColor(f.vehiculo) + '"></span>' + vNombre(f.vehiculo) + '</td><td class="n">±' + f.pendiente + ' %</td><td class="n">' + nf(f.llano, 2) + '</td><td class="n">' + nf(f.sinReg, 2) + '</td><td class="n">' + nf(f.conReg, 2) + '</td><td class="n">' + nf(f.regenerada, 2) + '</td><td class="n"><b>' + (f.compensacion === null ? '—' : nf(f.compensacion, 1) + ' %') + '</b></td></tr>';
    });
    card.appendChild(h('div', { html: html + '</tbody></table></div>' }));
  }

  function nombreFactor(c) { return X.EXPERIMENTOS[c].nombre; }
  function compararFactoresUI() {
    const cont = $('#resultado-experimento');
    document.querySelectorAll('.exp-card').forEach(function (c) { c.setAttribute('aria-current', 'false'); });
    conEspera(cont, function () {
      const fac = X.compararFactores(D.ORDEN_VEHICULOS, estado.entrada.parametros);
      cont.innerHTML = '';
      const card = h('div', { class: 'tarjeta' }); cont.appendChild(card);
      const claves = fac.tesla.map(function (f) { return f.clave; });
      // Orden de las categorías: amplitud media de los tres vehículos
      const media = function (k) { return D.ORDEN_VEHICULOS.reduce(function (s, id) { return s + fac[id].find(function (f) { return f.clave === k; }).amplitud; }, 0) / 3; };
      claves.sort(function (a, b) { return media(b) - media(a); });
      const cab = ['vehiculo', 'factor', 'intervalo', 'variacion_min_pct', 'variacion_max_pct', 'amplitud_pct', 'amplitud_kWh', 'puesto', 'version_modelo', 'huella_parametros'];
      const filasCSV = [];
      D.ORDEN_VEHICULOS.forEach(function (id) { fac[id].forEach(function (f, i) { filasCSV.push([vNombre(id), f.nombre, f.intervalo, f.min, f.max, f.amplitud, f.amplitudKWh, i + 1, D.VERSION_MODELO, M.huella(estado.entrada.parametros)]); }); });
      card.appendChild(h('div', { class: 'tarjeta-cab' }, [h('h2', { texto: 'Comparación de factores' }), h('button', { class: 'btn', type: 'button', texto: 'CSV', onclick: function () { descargarTexto(E.csvTabla(cab, filasCSV, formatoCSV), nombreArchivo('factores') + '.csv'); } })]));
      card.appendChild(h('p', { class: 'pequeno', html: 'Amplitud = variación máxima − variación mínima del consumo dentro del intervalo de análisis de cada factor. <b>El orden solo es válido para estos intervalos</b>; no debe generalizarse fuera de ellos. La pendiente constante en un tramo aislado no se incluye porque es una medida local, no un recorrido de 100 km.' }));
      card.appendChild(h('div', { class: 'aviso info', texto: 'La temperatura aparece con dos modelos. El modelo físico solo incluye la climatización y tiende a subestimar el efecto del frío; el empírico está calibrado con los ensayos de Green NCAP a 23 °C y −7 °C de cada vehículo. Conviene presentar ambos en la memoria.' }));
      const g = h('div', { style: 'margin-top:10px' }); card.appendChild(g);
      tarjetaGrafico(g, 'factores_amplitud', function (l) {
        G.barrasH(l, { titulo: 'Amplitud del cambio de consumo por factor', subtitulo: 'Intervalos de análisis del estudio · resultados simulados · modelo v' + D.VERSION_MODELO, ejeX: 'Amplitud de la variación del consumo (puntos porcentuales)', unidad: '%', dec: 1,
          categorias: claves.map(function (k) { const f = fac.tesla.find(function (x) { return x.clave === k; }); return nombreFactor(k) + '\n' + f.intervalo; }),
          series: D.ORDEN_VEHICULOS.map(function (id) { return { nombre: vNombre(id), color: vColor(id), valores: claves.map(function (k) { return fac[id].find(function (f) { return f.clave === k; }).amplitud; }) }; }) });
      });
      let html = '<div class="tabla-env" style="margin-top:10px"><table class="tabla"><thead><tr><th>Factor</th><th>Intervalo</th>';
      D.ORDEN_VEHICULOS.forEach(function (id) { html += '<th class="n"><span class="punto-color" style="background:' + vColor(id) + '"></span>' + D.VEHICULOS[id].nombreCorto + ' (mín / máx)</th><th class="n">Amplitud</th><th class="n">Puesto</th>'; });
      html += '</tr></thead><tbody>';
      claves.forEach(function (k) {
        const f0 = fac.tesla.find(function (x) { return x.clave === k; });
        html += '<tr><td>' + nombreFactor(k) + '</td><td class="pequeno">' + esc(f0.intervalo) + '</td>';
        D.ORDEN_VEHICULOS.forEach(function (id) {
          const i = fac[id].findIndex(function (x) { return x.clave === k; }), f = fac[id][i];
          html += '<td class="n">' + nf(f.min, 1) + ' / ' + nf(f.max, 1) + ' %</td><td class="n"><b>' + nf(f.amplitud, 1) + '</b> <small>(' + nf(f.amplitudKWh, 2) + ' kWh)</small></td><td class="n">' + (i + 1) + '.º</td>';
        });
        html += '</tr>';
      });
      card.appendChild(h('div', { html: html + '</tbody></table></div>' }));
    });
  }

  function incertidumbreUI() {
    const cont = $('#resultado-experimento');
    document.querySelectorAll('.exp-card').forEach(function (c) { c.setAttribute('aria-current', 'false'); });
    conEspera(cont, function () {
      const res = X.analisisIncertidumbre(D.ORDEN_VEHICULOS, estado.entrada.parametros);
      cont.innerHTML = '';
      const card = h('div', { class: 'tarjeta' }); cont.appendChild(card);
      const cab = ['vehiculo', 'variante', 'orden_factores', 'cambia_orden', 'version_modelo'];
      const filasCSV = [];
      card.appendChild(h('div', { class: 'tarjeta-cab' }, [h('h2', { texto: 'Análisis de incertidumbre' }), h('button', { class: 'btn', type: 'button', texto: 'CSV', onclick: function () { descargarTexto(E.csvTabla(cab, filasCSV, formatoCSV), nombreArchivo('incertidumbre') + '.csv'); } })]));
      card.appendChild(h('p', { class: 'pequeno', texto: 'Se repite la comparación de factores cambiando un parámetro cada vez dentro de su intervalo de sensibilidad (Crr, ηt, coeficientes térmicos y densidad del aire). Si el orden de los factores cambia, debe indicarse como limitación en la memoria.' }));
      let algunCambio = false;
      D.ORDEN_VEHICULOS.forEach(function (id) {
        let html = '<h3 style="margin:14px 0 6px"><span class="punto-color" style="background:' + vColor(id) + '"></span>' + vNombre(id) + '</h3><div class="tabla-env"><table class="tabla"><thead><tr><th>Variante</th><th>Orden de los factores (amplitud, %)</th><th>¿Cambia el orden?</th></tr></thead><tbody>';
        res[id].forEach(function (v) {
          if (v.cambiaOrden) algunCambio = true;
          const txt = v.factores.map(function (f, i) { return (i + 1) + '. ' + f.nombre + ' (' + nf(f.amplitud, 1) + ')'; }).join(' · ');
          filasCSV.push([vNombre(id), v.variante.nombre, v.factores.map(function (f) { return f.nombre; }).join(' > '), v.cambiaOrden]);
          filasCSV[filasCSV.length - 1].push(D.VERSION_MODELO);
          html += '<tr><td>' + esc(v.variante.nombre) + '</td><td class="pequeno">' + esc(txt) + '</td><td>' + (v.cambiaOrden ? '<b style="color:var(--aviso)">Sí</b>' : 'No') + '</td></tr>';
        });
        card.appendChild(h('div', { html: html + '</tbody></table></div>' }));
      });
      card.insertBefore(h('div', { class: 'aviso ' + (algunCambio ? 'advertencia' : 'ok'), texto: algunCambio ? 'En alguna variante cambia el orden de los factores: es una limitación que debe indicarse.' : 'El orden de los factores no cambia en ninguna de las variantes analizadas.' }), card.children[2]);
    });
  }

  // ================================================================
  // SENSIBILIDAD
  // ================================================================
  const VARS_SENS = {
    velocidad:    { nombre: 'Velocidad', ruta: 'trayecto.simple.velocidad', u: 'km/h', min: 10, max: 130, paso: 5, soloSimple: true },
    pendiente:    { nombre: 'Pendiente', ruta: 'trayecto.simple.pendiente', u: '%', min: -6, max: 6, paso: 1, soloSimple: true },
    distancia:    { nombre: 'Distancia', ruta: 'trayecto.simple.distancia', u: 'km', min: 10, max: 600, paso: 10, soloSimple: true },
    temperatura:  { nombre: 'Temperatura exterior', ruta: 'condiciones.temperatura', u: '°C', min: -15, max: 45, paso: 2.5 },
    ocupantes:    { nombre: 'Ocupantes', ruta: 'condiciones.ocupantes', u: '', min: 1, max: 5, paso: 1 },
    masaOcupante: { nombre: 'Masa por ocupante', ruta: 'condiciones.masaOcupante', u: 'kg', min: 40, max: 120, paso: 10 },
    equipaje:     { nombre: 'Equipaje', ruta: 'condiciones.equipaje', u: 'kg', min: 0, max: 200, paso: 25 },
    socInicial:   { nombre: 'SOC inicial', ruta: 'condiciones.socInicial', u: '%', min: 10, max: 100, paso: 10 },
    etaR:         { nombre: 'Rendimiento regenerativo', ruta: 'parametros.etaR', u: '%', min: 0, max: 90, paso: 10, escala: 0.01 },
    aceleracion:  { nombre: 'Aceleración', ruta: 'dinamica.aceleracion', u: 'm/s²', min: 0.5, max: 2, paso: 0.25 },
    deceleracion: { nombre: 'Deceleración', ruta: 'dinamica.deceleracion', u: 'm/s²', min: 0.5, max: 2, paso: 0.25 },
    crr:          { nombre: 'Coeficiente de rodadura Crr', ruta: 'parametros.crr', u: '', min: 0.007, max: 0.014, paso: 0.0005 },
    etaT:         { nombre: 'Rendimiento de tracción ηt', ruta: 'parametros.etaT', u: '', min: 0.85, max: 0.95, paso: 0.01 },
    pRegMax:      { nombre: 'Potencia máx. recuperada', ruta: 'parametros.pRegMax', u: 'kW', min: 30, max: 80, paso: 5 },
    pAuxBase:     { nombre: 'Consumo auxiliar base', ruta: 'parametros.pAuxBase', u: 'kW', min: 0, max: 2, paso: 0.1 },
    kCalef:       { nombre: 'Coeficiente de calefacción', ruta: 'parametros.kCalef', u: 'kW/°C', min: 0.08, max: 0.16, paso: 0.01 },
    kRefrig:      { nombre: 'Coeficiente de refrigeración', ruta: 'parametros.kRefrig', u: 'kW/°C', min: 0.06, max: 0.14, paso: 0.01 },
    factorArea:   { nombre: 'Factor de área frontal', ruta: 'parametros.factorArea', u: '', min: 0.75, max: 0.95, paso: 0.02 }
  };
  const METRICAS = {
    consumoNeto: { nombre: 'Consumo neto', u: 'kWh/100 km', dec: 2 },
    autonomia: { nombre: 'Autonomía estimada', u: 'km', dec: 0 },
    socFinal: { nombre: 'SOC final', u: '%', dec: 1 },
    energiaNeta: { nombre: 'Energía neta', u: 'kWh', dec: 2 },
    energiaRegenerada: { nombre: 'Energía recuperada', u: 'kWh', dec: 2 },
    distanciaRealKm: { nombre: 'Distancia recorrida', u: 'km', dec: 1 }
  };
  const sens = { variable: 'velocidad', min: 10, max: 130, paso: 5, metrica: 'consumoNeto', vehiculos: D.ORDEN_VEHICULOS.slice() };

  function renderSensControles() {
    const k = $('#sens-controles'); k.innerHTML = '';
    const sv = h('select', {}, Object.keys(VARS_SENS).map(function (c) { return h('option', { value: c, texto: VARS_SENS[c].nombre + (VARS_SENS[c].u ? ' (' + VARS_SENS[c].u + ')' : '') }); }));
    sv.value = sens.variable;
    sv.onchange = function () { const v = VARS_SENS[sv.value]; sens.variable = sv.value; sens.min = v.min; sens.max = v.max; sens.paso = v.paso; renderSensControles(); };
    k.appendChild(h('label', { class: 'campo' }, ['Variable', sv]));
    const sm = h('select', {}, Object.keys(METRICAS).map(function (c) { return h('option', { value: c, texto: METRICAS[c].nombre + ' (' + METRICAS[c].u + ')' }); }));
    sm.value = sens.metrica; sm.onchange = function () { sens.metrica = sm.value; };
    k.appendChild(h('label', { class: 'campo' }, ['Resultado', sm]));
    ['min', 'max', 'paso'].forEach(function (c) {
      const i = h('input', { type: 'text', inputmode: 'decimal', value: String(sens[c]).replace('.', ',') });
      i.onchange = function () { const v = Number(i.value.replace(',', '.')); if (isFinite(v)) sens[c] = v; };
      k.appendChild(h('label', { class: 'campo' }, [{ min: 'Desde', max: 'Hasta', paso: 'Paso' }[c] + (VARS_SENS[sens.variable].u ? ' (' + VARS_SENS[sens.variable].u + ')' : ''), i]));
    });
    const vs = h('div', { class: 'campo' }, ['Vehículos']);
    D.ORDEN_VEHICULOS.forEach(function (id) {
      const c = h('input', { type: 'checkbox' }); c.checked = sens.vehiculos.indexOf(id) >= 0;
      c.onchange = function () { sens.vehiculos = D.ORDEN_VEHICULOS.filter(function (x) { return x === id ? c.checked : sens.vehiculos.indexOf(x) >= 0; }); };
      vs.appendChild(h('label', { class: 'interruptor', style: 'margin:2px 0' }, [c, h('span', { html: '<span class="punto-color" style="background:' + vColor(id) + '"></span>' + vNombre(id) })]));
    });
    k.appendChild(vs);
  }

  /** Barrido de una variable: ejecuta el motor en cada punto. */
  function barrido(base, clave, valores, vehiculos) {
    const v = VARS_SENS[clave];
    const out = {};
    vehiculos.forEach(function (id) {
      out[id] = valores.map(function (x) {
        const e = M.copiaProfunda(base); e.vehiculo = id; e.ajustesVehiculo = M.copiaProfunda(estado.ajustes[id] || {});
        if (v.soloSimple) e.trayecto.modo = 'simple';
        M.asignarRuta(e, v.ruta, x * (v.escala || 1));
        const r = M.simular(e, { detalle: false });
        return { x: x, r: r };
      });
    });
    return out;
  }
  function valoresRango(min, max, paso) {
    const n = Math.floor((max - min) / paso + 1e-9);
    const out = [];
    for (let i = 0; i <= Math.min(n, 400); i++) out.push(Number((min + i * paso).toFixed(10)));
    if (out[out.length - 1] < max - 1e-9 && out.length <= 400) out.push(max);
    return out;
  }
  function dibujarSens(lienzo, clave, metrica, res, sub) {
    const v = VARS_SENS[clave], m = METRICAS[metrica];
    G.lineas(lienzo, { titulo: m.nombre + ' frente a ' + v.nombre.toLowerCase(), subtitulo: sub, ejeX: v.nombre + (v.u ? ' (' + v.u + ')' : ''), ejeY: m.nombre + ' (' + m.u + ')', unidadY: m.u, decTooltip: m.dec, xExacto: true,
      series: Object.keys(res).map(function (id) {
        return { nombre: vNombre(id), color: vColor(id), marcadores: res[id].length <= 40,
          puntos: res[id].map(function (p) { const y = p.r[metrica]; return [p.x, y === null ? NaN : y]; }),
          huecos: res[id].map(function (p, i) { return (p.r.estado !== 'completado' || p.r.inviable) ? i : -1; }).filter(function (i) { return i >= 0; }) };
      }) });
  }
  function ejecutarSens() {
    const cont = $('#sens-resultado');
    const v = VARS_SENS[sens.variable];
    if (!(sens.paso > 0) || !(sens.max > sens.min)) { cont.innerHTML = '<div class="aviso error">Revise el rango: «hasta» debe ser mayor que «desde» y el paso, positivo.</div>'; return; }
    if (!sens.vehiculos.length) { cont.innerHTML = '<div class="aviso error">Seleccione al menos un vehículo.</div>'; return; }
    conEspera(cont, function () {
      const valores = valoresRango(sens.min, sens.max, sens.paso);
      const base = construirEntrada();
      const res = barrido(base, sens.variable, valores, sens.vehiculos);
      cont.innerHTML = '';
      const card = h('div', { class: 'tarjeta' }); cont.appendChild(card);
      const notas = [];
      if (v.soloSimple && estado.entrada.trayecto.modo !== 'simple') notas.push('Esta variable solo existe en el modo simple: se ha usado el modo simple con la configuración simple actual.');
      if (valores.length > 400) notas.push('Se han limitado los puntos a 400.');
      let incompletos = 0; Object.keys(res).forEach(function (id) { res[id].forEach(function (p) { if (p.r.estado !== 'completado' || p.r.inviable) incompletos++; }); });
      if (incompletos) notas.push(incompletos + ' simulaciones incompletas o no viables (marcadores huecos).');
      if (sens.metrica === 'autonomia') notas.push('La autonomía solo se calcula en perfiles repetibles con desnivel neto cero: los demás puntos no aparecen.');
      const m = METRICAS[sens.metrica];
      const cab = ['vehiculo', 'variable', 'valor', 'unidad', 'resultado', 'unidad_resultado', 'valor_resultado', 'estado', 'huella_configuracion', 'version_modelo'];
      const filas = [];
      Object.keys(res).forEach(function (id) { res[id].forEach(function (p) { filas.push([vNombre(id), v.nombre, p.x, v.u, m.nombre, m.u, p.r[sens.metrica], p.r.estadoTexto + (p.r.inviable ? ' no viable' : ''), p.r.huella, D.VERSION_MODELO]); }); });
      card.appendChild(h('div', { class: 'tarjeta-cab' }, [h('h3', { texto: 'Curva de sensibilidad: ' + v.nombre }), h('button', { class: 'btn', type: 'button', texto: 'CSV', onclick: function () { descargarTexto(E.csvTabla(cab, filas, formatoCSV), nombreArchivo('sensibilidad_' + sens.variable) + '.csv'); } })]));
      notas.forEach(function (n) { card.appendChild(h('div', { class: 'aviso info', texto: n })); });
      const g = h('div', {}); card.appendChild(g);
      tarjetaGrafico(g, 'sensibilidad_' + sens.variable, function (l) { dibujarSens(l, sens.variable, sens.metrica, res, 'Resto de la configuración fijo (configuración actual del simulador) · ' + valores.length + ' simulaciones por vehículo · resultados simulados'); });
    });
  }
  function ejecutarSensAuto() {
    const cont = $('#sens-resultado');
    conEspera(cont, function () {
      cont.innerHTML = '';
      const card = h('div', { class: 'tarjeta' }); cont.appendChild(card);
      card.appendChild(h('h3', { texto: 'Curvas automáticas de comportamiento' }));
      card.appendChild(h('p', { class: 'pequeno', html: 'Cada curva parte de la <b>condición de referencia</b> (100 km llanos a 90 km/h, 23 °C, un ocupante, SOC 100 %, ηr 60 %) con los parámetros actuales del modelo y cambia una sola variable. La pendiente se estudia en un tramo de 10 km, y las aceleraciones, en el ciclo urbano.' }));
      const g = h('div', { class: 'graficos' }); card.appendChild(g);
      ['velocidad', 'pendiente', 'temperatura', 'ocupantes', 'equipaje', 'etaR', 'aceleracion', 'crr', 'etaT', 'kCalef', 'pAuxBase', 'factorArea'].forEach(function (clave) {
        const v = VARS_SENS[clave];
        const base = X.referencia('tesla', estado.entrada.parametros);
        if (clave === 'pendiente') base.trayecto.simple.distancia = 10;
        if (clave === 'aceleracion') { base.trayecto.modo = 'ciclo'; }
        if (clave === 'etaR') { base.trayecto.modo = 'tramos'; base.trayecto.tramos.lista = X.montana(6); }
        const vals = valoresRango(v.min, v.max, v.paso);
        const vv = Object.assign({}, v); if (clave === 'aceleracion' || clave === 'etaR') vv.soloSimple = false;
        const res = {};
        D.ORDEN_VEHICULOS.forEach(function (id) {
          res[id] = vals.map(function (x) {
            const e = M.copiaProfunda(base); e.vehiculo = id; e.ajustesVehiculo = M.copiaProfunda(estado.ajustes[id] || {});
            M.asignarRuta(e, v.ruta, x * (v.escala || 1));
            return { x: x, r: M.simular(e, { detalle: false }) };
          });
        });
        const sub = clave === 'etaR' ? 'Perfil de montaña ±6 % · resultados simulados' : (clave === 'aceleracion' ? 'Ciclo urbano de 100 km · resultados simulados' : (clave === 'pendiente' ? 'Tramo de 10 km · resultados simulados' : 'Condición de referencia · resultados simulados'));
        tarjetaGrafico(g, 'curva_' + clave, function (l) { dibujarSens(l, clave, 'consumoNeto', res, sub); });
      });
    });
  }

  // ================================================================
  // CONTRASTE CON ENSAYOS
  // ================================================================
  const valid = { perfil: null, ensayo: 'wltcFrio', termico: 'fisico' };
  function renderValidacion() {
    const cont = $('#validacion'); cont.innerHTML = '';
    const p = estado.entrada.parametros;
    // 1. Datos Green NCAP
    const c1 = h('div', { class: 'tarjeta' }); cont.appendChild(c1);
    c1.appendChild(h('h2', { texto: 'Ensayos de Green NCAP (2024)' }));
    c1.appendChild(h('p', { class: 'pequeno', html: 'Datos ' + tipoBadge('medido') + ' de las fichas y hojas de resultados [1–3]. Green NCAP publica el consumo <b>desde la red</b> (incluye pérdidas de recarga); la hoja de resultados también da el consumo <b>desde la batería</b>, que es el que calcula el simulador. BAB130 es un ciclo de autopista dinámico, no una circulación a 130 km/h constantes.' }));
    let html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Ensayo (kWh/100 km)</th>';
    D.ORDEN_VEHICULOS.forEach(function (id) { html += '<th class="n"><span class="punto-color" style="background:' + vColor(id) + '"></span>' + D.VEHICULOS[id].nombreCorto + ' · red</th><th class="n">batería</th>'; });
    html += '</tr></thead><tbody>';
    Object.keys(D.ENSAYOS_GN).forEach(function (k) {
      html += '<tr><td>' + D.ENSAYOS_GN[k].nombre + '</td>';
      D.ORDEN_VEHICULOS.forEach(function (id) { const e = D.VEHICULOS[id].greenNCAP.ensayos[k]; html += '<td class="n">' + nf(e.red, 1) + '</td><td class="n">' + nf(e.bateria, 2) + '</td>'; });
      html += '</tr>';
    });
    html += '<tr><td>Capacidad neta medida (kWh)</td>' + D.ORDEN_VEHICULOS.map(function (id) { return '<td class="n" colspan="2">' + nf(D.VEHICULOS[id].capacidadMedidaGN.v, 2) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td>Rendimiento red → batería ηred</td>' + D.ORDEN_VEHICULOS.map(function (id) { return '<td class="n" colspan="2">' + nf(D.VEHICULOS[id].greenNCAP.rendimientoRed.v, 3) + '</td>'; }).join('') + '</tr>';
    html += '<tr><td>Media publicada (red) · autonomía media (km)</td>' + D.ORDEN_VEHICULOS.map(function (id) { const m = D.VEHICULOS[id].greenNCAP.media; return '<td class="n" colspan="2">' + nf(m.red, 1) + ' · ' + nf(m.autonomia, 0) + ' km</td>'; }).join('') + '</tr>';
    c1.appendChild(h('div', { html: html + '</tbody></table></div>' }));
    c1.appendChild(h('p', { class: 'pequeno', texto: 'Conversión entre ambos consumos: c_red = c_batería / ηred. Este factor no se aplica al balance de SOC del simulador.' }));

    // 2. Calibración empírica
    const c2 = h('div', { class: 'tarjeta' }); cont.appendChild(c2);
    c2.appendChild(h('h2', { texto: 'Escenario térmico empírico: calibración' }));
    c2.appendChild(h('p', { class: 'pequeno', html: 'Se comparan dos ensayos del <b>mismo ciclo</b> (WLTC+) a 23 °C y a −7 °C. La diferencia de consumo desde la batería se convierte en una potencia adicional equivalente: <span class="mono">ΔP = Δc · d<sub>WLTC</sub> / 100 / t<sub>WLTC</sub></span>, con d = 23,266 km y t = 1800 s [15]. Entre 23 °C y −7 °C se interpola linealmente; por encima de 24 °C se mantiene la refrigeración del modelo físico. ' + tipoBadge('calibrado') }));
    html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Vehículo</th><th class="n">c batería 23 °C</th><th class="n">c batería −7 °C</th><th class="n">Δc (kWh/100 km)</th><th class="n">Energía extra por ciclo (kWh)</th><th class="n">ΔP a −7 °C (kW)</th><th class="n">k equivalente (kW/°C)</th><th class="n">Modelo físico a −7 °C (kW)</th></tr></thead><tbody>';
    D.ORDEN_VEHICULOS.forEach(function (id) {
      const cal = M.calibracionEmpirica(id, p), en = D.VEHICULOS[id].greenNCAP.ensayos;
      const fis = M.potenciaAuxiliar(-7, { climatizacion: 'auto' }, Object.assign({}, p, { modeloTermico: 'fisico' }), id).clima;
      html += '<tr><td><span class="punto-color" style="background:' + vColor(id) + '"></span>' + vNombre(id) + '</td><td class="n">' + nf(en.wltcFrio.bateria, 2) + '</td><td class="n">' + nf(en.frio7.bateria, 2) + '</td><td class="n">' + nf(cal.incrementoConsumo, 2) + '</td><td class="n">' + nf(cal.energiaCiclo, 3) + '</td><td class="n"><b>' + nf(cal.deltaP, 2) + '</b></td><td class="n">' + nf(cal.kEquivalente, 4) + '</td><td class="n">' + nf(fis, 2) + '</td></tr>';
    });
    c2.appendChild(h('div', { html: html + '</tbody></table></div>' }));
    c2.appendChild(h('div', { class: 'aviso advertencia', texto: 'Los ensayos WLTC+ a 23 °C y −7 °C se han usado para calibrar el modelo empírico. Cuando ese modelo está activo, NO pueden usarse como validación independiente (modificación 9). El incremento incluye calefacción, efecto del frío en la batería y en la transmisión: es un efecto global, no solo climatización.' }));

    // 3. Contraste a velocidad constante (Zerofy)
    const c3 = h('div', { class: 'tarjeta' }); cont.appendChild(c3);
    c3.appendChild(h('h2', { texto: 'Contraste a velocidad constante · Tesla Model 3 RWD' }));
    c3.appendChild(h('p', { class: 'pequeno', html: 'Recopilación de Zerofy de una prueba independiente a 19 °C [13] (fuente secundaria). La unidad probada tenía 56,9 kWh útiles, distinta de la de Green NCAP: se compara el <b>consumo desde la batería</b>, no la autonomía. Masa, viento y climatización de la prueba no están confirmados. Simulación: modo simple, llano, 100 km, 19 °C, un ocupante, parámetros actuales, modelo térmico físico.' }));
    html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Velocidad</th><th class="n">Observado (kWh/100 km)</th><th class="n">Simulado (kWh/100 km)</th><th class="n">Error firmado</th></tr></thead><tbody>';
    [[90, 11.4], [120, 15.4]].forEach(function (o) {
      const e = X.referencia('tesla', p); e.parametros.modeloTermico = 'fisico'; e.condiciones.temperatura = 19; e.trayecto.simple.velocidad = o[0]; e.ajustesVehiculo = M.copiaProfunda(estado.ajustes.tesla || {});
      const r = M.simular(e, { detalle: false });
      const err = M.variacion(r.consumoNeto, o[1]);
      html += '<tr><td>' + o[0] + ' km/h</td><td class="n">' + nf(o[1], 1) + '</td><td class="n">' + nf(r.consumoNeto, 2) + '</td><td class="n">' + (err > 0 ? '+' : '') + nf(err, 1) + ' %</td></tr>';
    });
    c3.appendChild(h('div', { html: html + '</tbody></table></div>' }));
    c3.appendChild(h('p', { class: 'pequeno', texto: 'Error firmado = 100 · (simulado − observado) / observado. Si se ajusta algún parámetro con el dato de 90 km/h, el de 120 km/h debe reservarse para el contraste, no para reajustar. Este contraste no valida los otros vehículos ni los demás factores.' }));

    // 4. Ciclo importado
    const c4 = h('div', { class: 'tarjeta' }); cont.appendChild(c4);
    c4.appendChild(h('h2', { texto: 'Contraste con un ciclo de ensayo importado' }));
    c4.appendChild(h('p', { class: 'pequeno', html: 'Para una comparación cuantitativa hace falta el perfil velocidad–tiempo del ciclo (p. ej. WLTC clase 3b, publicado en el anexo 1 del GTR n.º 15 [15]) y reproducir sus condiciones. Importe el CSV (<code>tiempo_s ; velocidad_kmh</code>) y elija el ensayo. Se simula con un ocupante de 75 kg (la masa de ensayo de Green NCAP no está publicada en las fichas) y la temperatura del ensayo. Si no se dispone del ciclo exacto, Green NCAP solo debe mostrarse como contexto.' }));
    const f = h('input', { type: 'file', accept: '.csv,.txt,text/csv', 'aria-label': 'CSV del ciclo de ensayo' });
    f.onchange = function () {
      const a = f.files[0]; if (!a) return;
      const lr = new FileReader();
      lr.onload = function () { const r = E.leerPerfilCSV(String(lr.result)); if (r.puntos.length < 2) { aviso('No se han encontrado datos válidos.'); return; } valid.perfil = { nombre: a.name, puntos: r.puntos }; renderValidacion(); };
      lr.readAsText(a);
    };
    const sE = h('select', {}, ['wltcFrio', 'wltcCaliente', 'frio7', 'bab130'].map(function (k) { return h('option', { value: k, texto: D.ENSAYOS_GN[k].nombre }); }));
    sE.value = valid.ensayo; sE.onchange = function () { valid.ensayo = sE.value; renderValidacion(); };
    const sT = h('select', {}, Object.keys(D.PARAMETROS.modeloTermico.opciones).map(function (k) { return h('option', { value: k, texto: D.PARAMETROS.modeloTermico.opciones[k] }); }));
    sT.value = valid.termico; sT.onchange = function () { valid.termico = sT.value; renderValidacion(); };
    const fila = h('div', { class: 'rejilla-3' }, [h('label', { class: 'campo' }, ['Perfil del ciclo (CSV)', f]), h('label', { class: 'campo' }, ['Ensayo de Green NCAP', sE]), h('label', { class: 'campo' }, ['Modelo térmico', sT])]);
    c4.appendChild(fila);
    if (estado.entrada.trayecto.perfil.puntos.length >= 2 && !valid.perfil) {
      c4.appendChild(h('div', { class: 'botonera' }, [h('button', { class: 'btn mini', type: 'button', texto: 'Usar el perfil cargado en el simulador (' + (estado.entrada.trayecto.perfil.nombre || 'perfil') + ')', onclick: function () { valid.perfil = M.copiaProfunda(estado.entrada.trayecto.perfil); renderValidacion(); } })]));
    }
    if (valid.perfil) {
      const ens = D.ENSAYOS_GN[valid.ensayo];
      const calibracion = valid.termico === 'empirico' && (valid.ensayo === 'wltcFrio' || valid.ensayo === 'frio7');
      const rs = D.ORDEN_VEHICULOS.map(function (id) {
        const e = X.referencia(id, p); e.parametros.modeloTermico = valid.termico; e.condiciones.temperatura = ens.temperatura;
        e.trayecto.modo = 'perfil'; e.trayecto.perfil = valid.perfil; e.ajustesVehiculo = M.copiaProfunda(estado.ajustes[id] || {});
        return M.simular(e, { detalle: false });
      });
      const r0 = rs[0];
      c4.appendChild(h('p', { class: 'pequeno', html: 'Perfil <b>' + esc(valid.perfil.nombre) + '</b>: ' + nf(r0.distanciaRealKm, 3) + ' km en ' + duracionTxt(r0.duracionS) + ' (media ' + nf(r0.velocidadMediaKmh, 1) + ' km/h).' }));
      if (calibracion) c4.appendChild(h('div', { class: 'aviso advertencia', texto: 'Con el modelo empírico, este ensayo forma parte de los datos de calibración: la comparación NO es una validación independiente.' }));
      html = '<div class="tabla-env"><table class="tabla"><thead><tr><th>Vehículo</th><th class="n">Simulado batería</th><th class="n">Medido batería</th><th class="n">Error firmado</th><th class="n">Simulado → red (c/ηred)</th><th class="n">Medido red</th></tr></thead><tbody>';
      rs.forEach(function (r) {
        const id = r.vehiculo.id, m = D.VEHICULOS[id].greenNCAP.ensayos[valid.ensayo], eta = D.VEHICULOS[id].greenNCAP.rendimientoRed.v;
        const err = M.variacion(r.consumoNeto, m.bateria);
        html += '<tr><td><span class="punto-color" style="background:' + vColor(id) + '"></span>' + vNombre(id) + '</td><td class="n">' + nf(r.consumoNeto, 2) + '</td><td class="n">' + nf(m.bateria, 2) + '</td><td class="n"><b>' + (err > 0 ? '+' : '') + nf(err, 1) + ' %</b></td><td class="n">' + nf(r.consumoNeto / eta, 2) + '</td><td class="n">' + nf(m.red, 2) + '</td></tr>';
      });
      c4.appendChild(h('div', { html: html + '</tbody></table></div>' }));
      if (valid.ensayo === 'bab130') c4.appendChild(h('div', { class: 'aviso info', texto: 'Compruebe que el perfil importado es realmente el ciclo BAB130 de Green NCAP; no confundirlo con una velocidad constante de 130 km/h.' }));
    }
  }

  // ================================================================
  // MODELO Y FUENTES
  // ================================================================
  function renderModelo() {
    const P = D.PARAMETROS;
    let html = '<div class="tarjeta"><h2>Modelo físico y matemático</h2>' +
      '<p>El simulador calcula, paso a paso (como máximo cada segundo), la energía que necesita el vehículo para avanzar y la que entra o sale de la batería. Es un modelo <b>simplificado</b>, basado en principios de física de Bachillerato: fuerzas, trabajo, energía cinética y potencial, potencia y rendimiento. No reproduce la gestión energética real de cada fabricante.</p>' +
      '<div class="leyenda-tipos"><b>Tipos de dato:</b> ' + ['publicado', 'medido', 'estimado', 'calculado', 'supuesto', 'provisional', 'referencia', 'calibrado', 'simulado'].map(tipoBadge).join(' ') + '</div>' +
      '<h3>1. Fuerzas en cada paso</h3>' +
      '<p>Con la velocidad media del paso v = (v₀ + v₁)/2 (m/s), la distancia d = v · Δt y el ángulo de la pendiente θ = arctan(pendiente/100):</p>' +
      '<div class="formula">F<sub>a</sub> = ½ · ρ · C<sub>x</sub> · A · v² &nbsp;&nbsp;&nbsp; F<sub>r</sub> = C<sub>rr</sub> · m · g · cos θ &nbsp;&nbsp;&nbsp; Δh = d · sen θ</div>' +
      '<p>F<sub>a</sub> es la resistencia aerodinámica (crece con el cuadrado de la velocidad) y F<sub>r</sub> la resistencia a la rodadura de los neumáticos. El área frontal se estima como A = 0,85 · anchura · altura [10].</p>' +
      '<h3>2. Trabajo mecánico del paso</h3>' +
      '<div class="formula">W = (F<sub>a</sub> + F<sub>r</sub>) · d + m · g · Δh + ½ · m · (v₁² − v₀²)</div>' +
      '<p>Suma el trabajo contra las resistencias, el cambio de energía potencial gravitatoria y el de energía cinética. Si W &gt; 0 el motor debe aportar energía; si W &lt; 0 sobra energía y hay que frenar para no superar la velocidad objetivo. En una bajada no se recupera toda la energía potencial: parte se gasta en vencer las resistencias.</p>' +
      '<h3>3. Balance eléctrico (kWh)</h3>' +
      '<div class="formula">E<sub>tracción</sub> = máx(W, 0) / (3 600 000 · η<sub>t</sub>) &nbsp;&nbsp; E<sub>freno</sub> = máx(−W, 0) / 3 600 000</div>' +
      '<div class="formula">E<sub>reg</sub> = mín(η<sub>r</sub> · E<sub>freno</sub>, P<sub>reg,máx</sub> · Δt / 3600, hueco de la batería) &nbsp;&nbsp; E<sub>aux</sub> = P<sub>aux</sub> · Δt / 3600</div>' +
      '<div class="formula">E<sub>nueva</sub> = E<sub>anterior</sub> − E<sub>tracción</sub> − E<sub>aux</sub> + E<sub>reg</sub> &nbsp;&nbsp;&nbsp; SOC = 100 · E / C<sub>útil</sub></div>' +
      '<p>El SOC nunca supera el 100 % (la energía de frenado que no cabe se disipa en los frenos de fricción) y, si llega a 0, la simulación termina en el punto exacto de agotamiento.</p>' +
      '<h3>4. Auxiliares y temperatura</h3>' +
      '<p><b>Modelo físico simplificado</b> (banda de confort 18–24 °C, calefacción y refrigeración nunca a la vez):</p>' +
      '<div class="formula">P<sub>aux</sub> = 0,50 + 0,12 · máx(0, 18 − T) + 0,10 · máx(0, T − 24) &nbsp; [kW]</div>' +
      '<p><b>Modelo empírico Green NCAP</b> (por vehículo): sustituye el término de calefacción —no se suma, para no contarla dos veces— por la potencia equivalente que se deduce de los ensayos a 23 °C y −7 °C (ver «Contraste con ensayos»):</p>' +
      '<div class="formula">P<sub>aux</sub> = 0,50 + ΔP<sub>vehículo</sub> · (23 − T)/30 &nbsp;(T &lt; 23 °C) &nbsp;&nbsp; + 0,10 · máx(0, T − 24)</div>' +
      '<div class="aviso info">' + esc(D.ADVERTENCIA_TERMICA) + '</div>' +
      '<p><b>Densidad del aire</b> (opcional): ρ = p / (R · T), con p = 101 325 Pa, R = 287,05 J/(kg·K) y T en kelvin. A 15 °C da 1,225 kg/m³.</p>' +
      '<h3>5. Indicadores</h3>' +
      '<div class="formula">Consumo neto = 100 · (E<sub>inicial</sub> − E<sub>final</sub>) / distancia &nbsp;&nbsp;&nbsp; Autonomía = 100 · C<sub>útil</sub> / consumo neto</div>' +
      '<p>La autonomía solo se calcula si el perfil es <b>repetible</b>: desnivel neto cero, misma velocidad al principio y al final, recorrido completado y consumo positivo. En los demás casos se muestran la distancia recorrida, el consumo y el SOC restante. Variación (%) = 100 · (consumo − consumo de referencia) / consumo de referencia.</p>' +
      '<h3>6. Masa total</h3>' +
      '<div class="formula">m = m<sub>publicada</sub> + n<sub>ocupantes</sub> · m<sub>ocupante</sub> + m<sub>equipaje</sub> − 75 kg (solo si la masa publicada incluye al conductor)</div>' +
      '<p>Green NCAP indica que su masa es la del certificado de conformidad menos 75 kg, es decir, <b>sin conductor</b> (los tres vehículos). Si la masa total supera la masa máxima, se avisa pero no se recorta.</p>' +
      '<h3>7. Viabilidad</h3><p>Si en algún paso la potencia mecánica W/Δt supera la potencia máxima publicada, el escenario se marca como no viable. Es un filtro aproximado: la potencia publicada es de pico, no la que el motor puede mantener de forma continua.</p>' +
      '</div>';

    // Vehículos
    html += '<div class="tarjeta"><h2>Datos de los vehículos</h2><div class="tabla-env"><table class="tabla"><thead><tr><th>Dato</th>' + D.ORDEN_VEHICULOS.map(function (id) { return '<th>' + D.VEHICULOS[id].nombre + '</th>'; }).join('') + '</tr></thead><tbody>';
    [['Versión', 'version'], ['Masa sin conductor', 'masa'], ['Potencia máxima', 'potencia'], ['Capacidad declarada', 'capacidadDeclarada'], ['Capacidad útil (modelo)', 'capacidadUtil'], ['Capacidad neta medida', 'capacidadMedidaGN'],
      ['Autonomía declarada', 'autonomiaDeclarada'], ['Consumo declarado', 'consumoDeclarado'], ['Cx', 'cx'], ['Anchura', 'anchura'], ['Altura', 'altura'], ['Masa máxima', 'masaMaxima']].forEach(function (f) {
      html += '<tr><td>' + f[0] + '</td>' + D.ORDEN_VEHICULOS.map(function (id) {
        const d = D.VEHICULOS[id][f[1]];
        if (typeof d === 'string') return '<td class="pequeno">' + esc(d) + '</td>';
        return '<td><span class="num">' + nf(d.v, d.v % 1 ? (d.v < 1 ? 3 : 2) : 0) + ' ' + (d.u === '—' ? '' : d.u) + '</span> ' + tipoBadge(d.tipo) + ' <small>' + fuenteRef(d.fuente) + '</small>' + (d.nota ? '<br><small>' + esc(d.nota) + '</small>' : '') + '</td>';
      }).join('') + '</tr>';
    });
    html += '</tbody></table></div></div>';

    // Parámetros
    html += '<div class="tarjeta"><h2>Parámetros del modelo</h2><p class="pequeno">Iguales para los tres vehículos. Pueden consultarse y modificarse en «Parámetros avanzados» (con opción de restablecer).</p><div class="tabla-env"><table class="tabla"><thead><tr><th>Parámetro</th><th class="n">Valor inicial</th><th>Unidad</th><th>Intervalo de sensibilidad</th><th>Tipo</th><th>Fuente / justificación</th></tr></thead><tbody>';
    Object.keys(P).forEach(function (k) {
      const d = P[k];
      const val = typeof d.v === 'number' ? nf(d.v, d.v % 1 ? Math.min(4, String(d.v).split('.')[1].length) : 0) : (typeof d.v === 'boolean' ? (d.v ? 'sí' : 'no') : (d.opciones ? d.opciones[d.v] : d.v));
      html += '<tr><td>' + esc(d.nombre) + '</td><td class="n">' + val + '</td><td>' + esc(d.u) + '</td><td>' + (d.rango ? nf(d.rango[0], 3) + ' – ' + nf(d.rango[1], 3) : '—') + '</td><td>' + tipoBadge(d.tipo) + '</td><td class="pequeno">' + fuenteRef(d.fuente) + ' ' + esc(D.FUENTES[d.fuente] ? (d.fuente === 'ESTUDIO' || d.fuente === 'FISICA' ? D.FUENTES[d.fuente].texto : '') : '') + (d.nota ? ' ' + esc(d.nota) : '') + '</td></tr>';
    });
    html += '</tbody></table></div></div>';

    // Limitaciones
    html += '<div class="tarjeta"><h2>Limitaciones del modelo</h2><ul>' +
      '<li><b>Rendimiento del motor simplificado:</b> η<sub>t</sub> y η<sub>r</sub> son constantes. En la realidad dependen de la velocidad, el par y la temperatura (mapa de eficiencia); a baja velocidad el rendimiento real suele ser menor.</li>' +
      '<li><b>Sin inercia rotacional:</b> no se incluye la energía de giro de ruedas, ejes y rotor; al acelerar, la masa efectiva real es unos pocos por ciento mayor.</li>' +
      '<li><b>Limitaciones térmicas:</b> el modelo físico solo representa la climatización; no modela la química de la batería, su calentamiento, el preacondicionamiento, la degradación ni la reducción de la regeneración en frío. El modelo empírico solo procede de dos ensayos en un ciclo WLTC por vehículo y se interpola linealmente.</li>' +
      '<li><b>Potencia máxima frente a potencia continua:</b> la potencia publicada es de pico; el filtro de viabilidad no garantiza que una pendiente o una velocidad puedan mantenerse.</li>' +
      '<li>Capacidad útil y rendimiento de tracción constantes con la temperatura; densidad del aire constante salvo que se active la opción.</li>' +
      '<li>Sin viento, con carretera seca y C<sub>rr</sub> constante (no depende de la velocidad ni de la presión de los neumáticos).</li>' +
      '<li>Potencia máxima de regeneración común e hipotética (60 kW); en los experimentos previstos casi nunca llega a actuar.</li>' +
      '<li>Los preajustes (urbano, autopista, montaña) son <b>sintéticos</b>, no ciclos oficiales.</li>' +
      '<li>Hyundai: capacidad útil provisional (65,4 kWh declarados); Green NCAP midió 68,73 kWh netos.</li>' +
      '<li>Masas máximas de Tesla y Hyundai: versiones equivalentes, no certificadas para la unidad ensayada.</li>' +
      '</ul></div>';

    // Fuentes
    html += '<div class="tarjeta"><h2>Fuentes</h2><ol style="padding-left:20px">';
    Object.keys(D.FUENTES).forEach(function (k) {
      const f = D.FUENTES[k]; if (f.ref === '—') return;
      html += '<li value="' + f.ref.replace(/\D/g, '') + '">' + esc(f.texto) + (f.url ? ' <a href="' + f.url + '" target="_blank" rel="noopener">' + esc(f.url) + '</a>' : '') + '</li>';
    });
    html += '</ol></div>';
    html += '<div class="tarjeta"><h2>Reproducibilidad y uso de inteligencia artificial</h2><p>Versión del modelo: <b class="mono">' + D.VERSION_MODELO + '</b> · ' + esc(D.VERSION_ESPECIFICACION) + '. Cada exportación incluye la versión del modelo, la huella de la configuración y todos los parámetros. El cálculo es determinista: con las mismas entradas se obtienen los mismos resultados.</p><p>El código de esta aplicación se ha desarrollado con ayuda de inteligencia artificial (Claude, de Anthropic) a partir de especificaciones redactadas en el marco del Trabajo de Investigación. Las fórmulas, los datos introducidos y el funcionamiento del programa deben revisarse y quedan documentados en la memoria y en el archivo <code>docs/REGISTRO_IA.md</code>.</p></div>';
    $('#modelo').innerHTML = html;
  }

  // ================================================================
  // PRUEBAS
  // ================================================================
  function ejecutarPruebas() {
    const cont = $('#resultado-pruebas');
    cont.innerHTML = '<div class="vacio">Ejecutando…</div>';
    setTimeout(function () {
      const res = EVRL.pruebas.ejecutarTodas();
      const ok = res.filter(function (r) { return r.ok; }).length;
      let html = '<div class="aviso ' + (ok === res.length ? 'ok' : 'error') + '">' + ok + ' de ' + res.length + ' pruebas superadas · modelo v' + D.VERSION_MODELO + '</div>';
      let grupo = '';
      res.forEach(function (r) {
        if (r.grupo !== grupo) { grupo = r.grupo; html += '<h3 style="margin:14px 0 4px">' + (grupo === 'Aceptación' ? 'Pruebas de aceptación de la especificación' : 'Pruebas adicionales') + '</h3>'; }
        html += '<div class="prueba"><b class="' + (r.ok ? 'ok' : 'ko') + '">' + (r.ok ? '✔' : '✘') + '</b> ' + esc(r.nombre) + ' <small>(' + r.ms + ' ms)</small><ul>' + r.detalle.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ul></div>';
      });
      cont.innerHTML = html;
    }, 30);
  }

  // ================================================================
  // VISTA SENCILLA (pantalla principal)
  // ================================================================
  const RUTAS = {
    llano:     { nombre: 'Llano', vel: 90 },
    autopista: { nombre: 'Autopista', vel: 120 },
    montana:   { nombre: 'Montaña', vel: 90 },
    puerto:    { nombre: 'Puerto (subida)', vel: 90 },
    ciudad:    { nombre: 'Ciudad', vel: 50 }
  };
  /** Traduce la elección sencilla (tipo de trayecto, velocidad, distancia…) a la entrada del motor. */
  function trayectoDesdeUI(ui) {
    const tr = M.copiaProfunda(estado.entrada.trayecto);
    const D = ui.distancia, v = ui.velocidad;
    if (ui.ruta === 'llano' || ui.ruta === 'autopista') {
      tr.modo = 'simple'; tr.simple = { velocidad: v, pendiente: 0, distancia: D };
    } else if (ui.ruta === 'montana') {
      tr.modo = 'tramos';
      tr.tramos = { inicio: 'velocidad', final: 'velocidad', lista: [
        { tipo: 'tramo', longitud: 0.4 * D, pendiente: 0, velocidad: v }, { tipo: 'tramo', longitud: 0.1 * D, pendiente: ui.pendMontana, velocidad: v },
        { tipo: 'tramo', longitud: 0.1 * D, pendiente: -ui.pendMontana, velocidad: v }, { tipo: 'tramo', longitud: 0.4 * D, pendiente: 0, velocidad: v }] };
    } else if (ui.ruta === 'puerto') {
      tr.modo = 'tramos';
      tr.tramos = { inicio: 'velocidad', final: 'velocidad', lista: [
        { tipo: 'tramo', longitud: 0.45 * D, pendiente: 0, velocidad: v }, { tipo: 'tramo', longitud: 0.1 * D, pendiente: D_.pendienteParaDesnivel(0.1 * D, ui.desnivelPuerto), velocidad: v },
        { tipo: 'tramo', longitud: 0.45 * D, pendiente: 0, velocidad: v }] };
    } else if (ui.ruta === 'ciudad') {
      tr.modo = 'ciclo'; tr.ciclo = { velocidad: v, crucero: 45, parada: 20, distancia: D };
    }
    return tr;
  }
  const D_ = D;
  function rutaPersonalizada() {
    return JSON.stringify(trayectoDesdeUI(estado.ui)) !== JSON.stringify(estado.entrada.trayecto);
  }
  function aplicarUI() { estado.entrada.trayecto = trayectoDesdeUI(estado.ui); cambiado('simple'); }

  /** Control deslizante grande con valor editable. */
  function controlSimple(cont, o) {
    const id = 's-' + o.id;
    const div = h('div', { class: 'ctl-s' });
    const num = h('input', { type: 'text', inputmode: 'decimal', id: id, 'aria-label': o.nombre });
    const rng = h('input', { type: 'range', min: o.min, max: o.max, step: o.paso, 'aria-label': o.nombre, tabindex: -1 });
    const nota = h('div', { class: 'ctl-nota oculto' });
    div.appendChild(h('div', { class: 'ctl-s-cab' }, [h('label', { for: id, texto: o.nombre }), h('div', { class: 'ctl-s-val' }, [num, h('span', { texto: o.u || '' })])]));
    div.appendChild(rng); div.appendChild(nota);
    cont.appendChild(div);
    const dec = o.dec || 0;
    function pintar(v) {
      num.value = nf(v, dec).replace(/\s/g, '');
      rng.value = v;
      rng.style.setProperty('--pct', (100 * (v - o.min) / (o.max - o.min)) + '%');
      rng.style.setProperty('--relleno', o.color || '#4b4fc9');
    }
    function fijar(v, desdeTexto) {
      nota.classList.add('oculto');
      if (!isFinite(v)) { pintar(o.obtener()); return; }
      if (o.entero) v = Math.round(v);
      if (v < o.min || v > o.max) {
        const aj = Math.min(o.max, Math.max(o.min, v));
        nota.textContent = 'Fuera de rango (' + nf(o.min, dec) + '–' + nf(o.max, dec) + ' ' + (o.u || '') + '): se ha ajustado a ' + nf(aj, dec) + '.';
        nota.classList.remove('oculto'); v = aj;
      }
      o.asignar(v); pintar(v);
    }
    rng.addEventListener('input', function () { fijar(Number(rng.value)); });
    num.addEventListener('change', function () { fijar(Number(num.value.replace(/\./g, '').replace(',', '.')), true); });
    num.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') num.blur(); });
    num.addEventListener('focus', function () { num.select(); });
    pintar(o.obtener());
    return div;
  }

  function renderSimpleControles() {
    const ui = estado.ui, c = estado.entrada.condiciones, p = estado.entrada.parametros;
    const color = vColor(estado.entrada.vehiculo);
    // Selector de coche
    const sc = $('#sel-coche'); sc.innerHTML = '';
    D.ORDEN_VEHICULOS.forEach(function (id) {
      sc.appendChild(h('button', { type: 'button', 'aria-pressed': String(estado.entrada.vehiculo === id), onclick: function () {
        estado.entrada.vehiculo = id; renderSimpleControles(); renderCoche(); avanzadoSucio = true; cambiado('simple');
      } }, [h('span', { class: 'punto-color', style: 'background:' + vColor(id) }), D.VEHICULOS[id].nombreCorto]));
    });
    // Tipo de trayecto
    const personal = rutaPersonalizada();
    const ch = $('#chips-ruta'); ch.innerHTML = '';
    Object.keys(RUTAS).forEach(function (k) {
      ch.appendChild(h('button', { type: 'button', 'aria-pressed': String(!personal && ui.ruta === k), texto: RUTAS[k].nombre, onclick: function () {
        ui.ruta = k; ui.velocidad = RUTAS[k].vel; aplicarUI(); renderSimpleControles();
      } }));
    });
    if (personal) ch.appendChild(h('button', { type: 'button', 'aria-pressed': 'true', texto: 'Personalizado', title: 'Trayecto definido en las opciones avanzadas' }));
    // Deslizadores
    const k = $('#controles-simples'); k.innerHTML = '';
    if (personal) {
      k.appendChild(h('p', { class: 'pequeno', html: 'El trayecto se ha definido en <b>Más detalles y opciones avanzadas</b>. Elija un tipo de trayecto para volver a la configuración sencilla.' }));
    } else {
      controlSimple(k, { id: 'vel', nombre: ui.ruta === 'ciudad' ? 'Velocidad máxima en ciudad' : 'Velocidad', u: 'km/h', min: 10, max: 130, paso: 1, color: color,
        obtener: function () { return ui.velocidad; }, asignar: function (v) { ui.velocidad = v; aplicarUI(); } });
      controlSimple(k, { id: 'dist', nombre: 'Distancia del trayecto', u: 'km', min: 10, max: 600, paso: 1, color: color,
        obtener: function () { return ui.distancia; }, asignar: function (v) { ui.distancia = v; if (ui.ruta === 'puerto') ui.desnivelPuerto = Math.min(ui.desnivelPuerto, maxDesnivel()); aplicarUI(); if (ui.ruta === 'puerto') renderSimpleControles(); } });
      if (ui.ruta === 'montana') controlSimple(k, { id: 'pm', nombre: 'Pendiente de la subida y la bajada', u: '%', min: 1, max: 15, paso: 0.5, dec: 1, color: color,
        obtener: function () { return ui.pendMontana; }, asignar: function (v) { ui.pendMontana = v; aplicarUI(); } });
      if (ui.ruta === 'puerto') controlSimple(k, { id: 'dp', nombre: 'Desnivel de la subida', u: 'm', min: 50, max: Math.floor(maxDesnivel()), paso: 10, color: color,
        obtener: function () { return ui.desnivelPuerto; }, asignar: function (v) { ui.desnivelPuerto = v; aplicarUI(); } });
    }
    controlSimple(k, { id: 'temp', nombre: 'Temperatura exterior', u: '°C', min: -15, max: 45, paso: 1, color: color,
      obtener: function () { return c.temperatura; }, asignar: function (v) { c.temperatura = v; cambiado('simple'); } });
    controlSimple(k, { id: 'ocup', nombre: 'Personas a bordo', u: '', min: 1, max: 5, paso: 1, entero: true, color: color,
      obtener: function () { return c.ocupantes; }, asignar: function (v) { c.ocupantes = v; cambiado('simple'); } });
    controlSimple(k, { id: 'equip', nombre: 'Equipaje', u: 'kg', min: 0, max: 200, paso: 5, color: color,
      obtener: function () { return c.equipaje; }, asignar: function (v) { c.equipaje = v; cambiado('simple'); } });
    controlSimple(k, { id: 'soc', nombre: 'Carga inicial de la batería', u: '%', min: 5, max: 100, paso: 1, color: color,
      obtener: function () { return c.socInicial; }, asignar: function (v) { c.socInicial = v; cambiado('simple'); } });
    // Interruptores
    const it = $('#interruptores'); it.innerHTML = '';
    const reg = h('input', { type: 'checkbox', role: 'switch' }); reg.checked = p.etaR > 0;
    reg.onchange = function () { p.etaR = reg.checked ? (estado.ui.etaRGuardado || D.PARAMETROS.etaR.v) : 0; if (!reg.checked) estado.ui.etaRGuardado = undefined; cambiado('simple'); };
    if (p.etaR > 0) estado.ui.etaRGuardado = p.etaR;
    it.appendChild(h('label', { class: 'conmutador' }, [h('span', { html: 'Frenada regenerativa' + (p.etaR > 0 ? ' <small>(' + nf(p.etaR * 100, 0) + ' %)</small>' : '') }), reg]));
    const cli = h('input', { type: 'checkbox', role: 'switch' }); cli.checked = c.climatizacion !== 'off';
    cli.onchange = function () { c.climatizacion = cli.checked ? 'auto' : 'off'; cambiado('simple'); };
    it.appendChild(h('label', { class: 'conmutador' }, [h('span', { texto: 'Climatización' }), cli]));
    $('#chk-comparar').checked = !!ui.comparar;
    simpleSucio = false;
  }
  function maxDesnivel() { return 0.1 * estado.ui.distancia * 1000 * Math.sin(Math.atan(0.15)); }

  /** Dibujo del coche (o foto con licencia en img/<id>.jpg, si existe). */
  function renderCoche() {
    const id = estado.entrada.vehiculo, v = D.VEHICULOS[id];
    const esc_ = $('#escenario');
    esc_.innerHTML = EVRL.coche.svg(id, v.color);
    if (!v.foto) return;
    const img = new Image();
    img.alt = v.nombre;
    img.onload = function () { if (estado.entrada.vehiculo === id) { esc_.innerHTML = ''; esc_.appendChild(img); if (v.creditoFoto) esc_.appendChild(h('span', { class: 'credito-foto', texto: v.creditoFoto })); } };
    img.src = v.foto;
  }

  function renderSimple(r) {
    if (simpleSucio) { renderSimpleControles(); renderCoche(); }
    const id = r.vehiculo.id, v = D.VEHICULOS[id], color = v.color;
    // Animación según la velocidad media
    const vm = Math.max(1, r.velocidadMediaKmh || estado.ui.velocidad);
    const e = $('#escenario');
    e.style.setProperty('--giro', (36 / vm).toFixed(3) + 's');
    e.style.setProperty('--carretera', (54 / vm).toFixed(3) + 's');
    e.style.setProperty('--lineas', Math.min(1, vm / 110).toFixed(2));
    e.classList.toggle('parado', r.estado === 'sin_energia');
    $('#hero-nombre').innerHTML = '<b>' + esc(v.nombre) + '</b><div>Batería útil ' + nf(r.vehiculo.capacidadUtil, 1) + ' kWh · ' + nf(r.masa.total, 0) + ' kg a bordo · trayecto de ' + nf(r.distanciaSolicitadaKm, 0) + ' km</div>';
    // Indicadores grandes
    const soc = r.socFinal;
    const clase = soc > 50 ? 'verde' : (soc > 20 ? 'ambar' : 'rojo');
    const colBat = soc > 50 ? '#1fae6a' : (soc > 20 ? '#f2a600' : '#e0473f');
    let html = '<div><div class="kg-et">Carga final</div><div class="kg-val ' + clase + '">' + nf(soc, 1) + ' <small>%</small></div><div class="bateria"><div style="width:' + Math.max(0, Math.min(100, soc)) + '%;background:' + colBat + '"></div></div></div>';
    html += '<div><div class="kg-et">Consumo medio</div><div class="kg-val">' + nf(r.consumoNeto, 1) + '</div><div class="kg-pie">kWh/100 km</div></div>';
    if (r.autonomia !== null) html += '<div><div class="kg-et">Autonomía con batería llena</div><div class="kg-val">' + nf(r.autonomia, 0) + ' <small>km</small></div><div class="kg-pie">si se repite este trayecto</div></div>';
    else html += '<div><div class="kg-et">Autonomía con batería llena</div><div class="kg-val" style="color:var(--tinta-3)">—</div><div class="kg-pie">' + esc(motivoCorto(r)) + '</div></div>';
    html += '<div><div class="kg-et">Energía recuperada</div><div class="kg-val" style="color:#0d8a4f">' + nf(r.energiaRegenerada, 1) + ' <small>kWh</small></div><div class="kg-pie">con la frenada regenerativa</div></div>';
    $('#kpis-grandes').innerHTML = html;

    // Gráficos sencillos
    const d = r.detalle;
    const dist = r.distanciaSolicitadaKm;
    const elev = serieDetalle(d, function (i) { return d.x[i] / 1000; }, function (i) { return d.h[i]; });
    const hmax = Math.max.apply(null, d.h), hmin = Math.min.apply(null, d.h);
    G.simple($('#g-elev'), { titulo: 'Perfil de elevación', sufijoX: ' km', alto: 200, xMax: dist, yMin: Math.min(0, hmin), yMax: hmax - hmin < 1 ? 100 : undefined,
      fmtY: function (y) { return nf(y, 0) + ' m'; }, fmtX: function (x) { return nf(x, 0) + ' km'; },
      series: [{ nombre: 'Altitud', color: '#2f9e6e', area: true, puntos: elev }] });
    const series = [], marcas = [];
    const vehs = estado.ui.comparar ? D.ORDEN_VEHICULOS : [id];
    vehs.forEach(function (vid) {
      const rr = vid === id ? r : M.simular(construirEntrada(vid), { detalle: true });
      const dd = rr.detalle;
      series.push({ nombre: D.VEHICULOS[vid].nombreCorto, color: vColor(vid), area: vehs.length === 1, puntos: serieDetalle(dd, function (i) { return dd.x[i] / 1000; }, function (i) { return dd.soc[i]; }) });
      if (vehs.length === 1) {
        ($('#g-soc').clientWidth < 480 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).forEach(function (f) {
          const xk = f * rr.distanciaRealKm, k = indiceCercano(dd.x, xk * 1000);
          marcas.push({ x: dd.x[k] / 1000, y: dd.soc[k], texto: nf(dd.soc[k], 1) + ' %', color: vColor(vid) });
        });
      } else {
        const k = dd.x.length - 1;
        marcas.push({ x: dd.x[k] / 1000, y: dd.soc[k], texto: '', color: vColor(vid) });
      }
    });
    G.simple($('#g-soc'), { titulo: 'Evolución de la carga', xMax: dist, yMin: 0, yMax: 100, fmtY: function (y) { return nf(y, 0) + ' %'; }, fmtX: function (x) { return nf(x, 0) + ' km'; }, series: series, marcas: marcas, alto: estado.ui.comparar ? 290 : undefined });

    // Notas breves
    const notas = [];
    if (r.estado === 'agotada') notas.push(['alerta', 'La batería se agota a los ' + nf(r.distanciaRealKm, 1) + ' km: no se completa el trayecto.']);
    if (r.masa.excede) notas.push(['alerta', 'Con ' + nf(r.masa.total, 0) + ' kg se supera la masa máxima (' + nf(r.masa.maxima, 0) + ' kg).']);
    if (r.inviable) notas.push(['alerta', 'El trayecto pide más potencia de la que tiene el motor.']);
    const T = r.entrada.condiciones.temperatura;
    if (T < r.entrada.parametros.tConfortMin || T > r.entrada.parametros.tConfortMax) notas.push(['', r.entrada.parametros.modeloTermico === 'empirico' ? 'Efecto de la temperatura calculado con los ensayos de Green NCAP (modelo empírico).' : 'La temperatura solo se tiene en cuenta como consumo de la climatización (modelo simplificado): el efecto real del frío suele ser mayor.']);
    notas.push(['', 'Resultados de un modelo físico simplificado con datos de ensayos publicados. No son mediciones reales del vehículo.']);
    $('#notas-simples').innerHTML = notas.map(function (n) { return '<div class="nota-simple ' + n[0] + '">' + esc(n[1]) + '</div>'; }).join('');
    if (avanzadoSucio && $('#mas-detalles').open) { renderTodo(); avanzadoSucio = false; }
  }
  function indiceCercano(arr, x) { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m; else hi = m; } return Math.abs(arr[lo] - x) <= Math.abs(arr[hi] - x) ? lo : hi; }
  function motivoCorto(r) {
    if (r.estado === 'agotada') return 'la batería se agota antes del final';
    if (Math.abs(r.desnivelNeto) > 0.5) return 'no aplicable: el trayecto sube o baja en total';
    return 'no aplicable en este trayecto';
  }

  // ================================================================
  // NAVEGACIÓN E INICIO
  // ================================================================
  function mostrarVista(v) {
    document.querySelectorAll('.pestanas button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.vista === v)); });
    document.querySelectorAll('.vista').forEach(function (s) { s.classList.toggle('activa', s.id === 'vista-' + v); });
    if (v === 'resultados') renderGuardados();
    if (v === 'validacion') renderValidacion();
    if (v === 'modelo' && !$('#modelo').innerHTML) renderModelo();
    if (v === 'pruebas' && !$('#resultado-pruebas').innerHTML) ejecutarPruebas();
    try { history.replaceState(null, '', '#' + v); } catch (e) { /* sin historial */ }
    window.scrollTo({ top: 0 });
  }
  function renderTodo() { renderVehiculos(); renderTrayecto(); renderCondiciones(); renderDinamica(); renderAvanzado(); }

  function iniciar() {
    $('#etiqueta-version').textContent = 'Modelo v' + D.VERSION_MODELO;
    document.querySelectorAll('.pestanas button').forEach(function (b) { b.addEventListener('click', function () { mostrarVista(b.dataset.vista); }); });
    $('#btn-guardar').onclick = function () { if (ultimo) guardarResultado(ultimo); };
    $('#btn-comparar').onclick = compararVehiculos;
    $('#btn-csv-resumen').onclick = function () { if (ultimo) descargarTexto(E.csvResumen([{ id: 'ACTUAL', fecha: new Date().toISOString(), resultado: ultimo }], formatoCSV), nombreArchivo('resumen') + '.csv'); };
    $('#btn-csv-detalle').onclick = function () { if (ultimo) descargarTexto(E.csvDetalle({ id: 'ACTUAL', resultado: ultimo }, formatoCSV), nombreArchivo('detalle') + '.csv'); };
    $('#btn-json').onclick = function () { if (ultimo) descargarTexto(E.jsonEjecucion({ id: 'ACTUAL', fecha: new Date().toISOString(), resultado: ultimo }), nombreArchivo('simulacion') + '.json', 'application/json'); };
    $('#btn-factores').onclick = compararFactoresUI;
    $('#btn-incertidumbre').onclick = incertidumbreUI;
    $('#btn-sens').onclick = ejecutarSens;
    $('#btn-sens-auto').onclick = ejecutarSensAuto;
    $('#btn-pruebas').onclick = ejecutarPruebas;
    $('#btn-guardar-simple').onclick = function () { if (ultimo) guardarResultado(ultimo); };
    $('#btn-restablecer-simple').onclick = function () { const v = estado.entrada.vehiculo; estado = estadoInicial(); estado.entrada.vehiculo = v; simpleSucio = true; avanzadoSucio = true; cambiado('simple'); aviso('Valores de referencia restablecidos.'); };
    $('#chk-comparar').onchange = function () { estado.ui.comparar = this.checked; guardarConfig(); if (ultimo) renderSimple(ultimo); };
    $('#mas-detalles').addEventListener('toggle', function () { if (this.open && avanzadoSucio) { renderTodo(); avanzadoSucio = false; } if (this.open && ultimo) renderGraficosSim(ultimo); });
    document.querySelectorAll('[data-png]').forEach(function (b) { b.onclick = function () { const svg = document.querySelector('#' + b.dataset.png + ' svg'); if (svg) G.exportarPNG(svg, nombreArchivo(b.dataset.nombre), 3); }; });
    renderTodo(); renderLaboratorio(); renderSensControles();
    ejecutarSimulacion();
    const ini = (location.hash || '').replace('#', '');
    if (ini && document.getElementById('vista-' + ini)) mostrarVista(ini);
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sin modo sin conexión */ });
    }
  }
  iniciar();
})();
