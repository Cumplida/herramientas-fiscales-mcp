// Prueba de punta a punta: arranca el servidor por stdio con el cliente oficial de MCP, lista las herramientas y llama
// cada una con los casos de los casos.json de cada librería (copiados en pruebas/casos/ por herramientas/librerias.mjs).
// La herramienta consultar_69b se prueba con un listado hecho con los datos de ejemplo de listas-69b-mx, sin red.
//
//   node --test

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const casos = (n) => JSON.parse(readFileSync(join(RAIZ, 'pruebas/casos', `${n}.json`), 'utf8'));
const DATOS = (n) => JSON.parse(readFileSync(join(RAIZ, 'src/librerias/datos-fiscales-mx', `${n}.json`), 'utf8'));

const ESPERADAS = ['validar_rfc', 'validar_curp', 'contar_plazo', 'es_dia_habil', 'calcular_recargos_y_actualizacion', 'leer_cfdi',
  'consultar_69b', 'calcular_isr_sueldo', 'calcular_aguinaldo', 'calcular_finiquito', 'tarifa_o_indicador'];

let cliente;
let temporal;

before(async () => {
  // Listado del 69-B y del 69 con los datos de ejemplo de listas-69b-mx: la prueba no usa la red.
  temporal = mkdtempSync(join(tmpdir(), 'herramientas-fiscales-'));
  const l = casos('listas-69b-mx');
  writeFileSync(join(temporal, '69-b.json'), JSON.stringify({ ...l.datos_69b, fuente: { descargado_el: '2026-12-01' } }));
  writeFileSync(join(temporal, '69.json'), JSON.stringify(l.datos_69));
  const transporte = new StdioClientTransport({
    command: process.execPath,
    args: [join(RAIZ, 'src/servidor.js')],
    env: {
      PATH: process.env.PATH ?? '',
      HERRAMIENTAS_FISCALES_69B_URL: pathToFileURL(join(temporal, '69-b.json')).href,
      HERRAMIENTAS_FISCALES_69_URL: pathToFileURL(join(temporal, '69.json')).href,
    },
    stderr: 'pipe',
  });
  cliente = new Client({ name: 'prueba-herramientas-fiscales', version: '0.0.0' });
  await cliente.connect(transporte);
});

after(async () => {
  await cliente?.close();
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

async function llamar(name, args) {
  return cliente.callTool({ name, arguments: args });
}

async function bien(name, args) {
  const r = await llamar(name, args);
  assert.ok(!r.isError, `${name} devolvió error: ${r.content?.[0]?.text}`);
  const s = r.structuredContent;
  for (const parte of ['resultado', 'procedimiento', 'fundamento', 'avisos', 'no_hace', 'fuente', 'ley_vigente']) assert.ok(parte in s, `${name}: falta «${parte}»`);
  assert.ok(s.procedimiento.length > 0, `${name}: procedimiento vacío`);
  assert.ok(s.fundamento.length > 0, `${name}: sin fundamento`);
  assert.ok(s.no_hace.length > 0, `${name}: sin «no_hace»`);
  assert.match(s.ley_vigente, /mcp\.cumplida\.com\/mcp/);
  assert.deepEqual(JSON.parse(r.content[0].text), s, `${name}: el texto y la salida estructurada difieren`);
  return s.resultado;
}

async function falla(name, args) {
  const r = await llamar(name, args);
  assert.equal(r.isError, true, `${name} debió fallar con ${JSON.stringify(args)}`);
  return r.content.map((c) => c.text).join('\n');
}

const camel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
function cerca(real, esperado, ruta) {
  if (typeof esperado === 'number' && typeof real === 'number') {
    assert.ok(Math.abs(real - esperado) < 0.006, `${ruta}: ${real} ≠ ${esperado}`);
  } else if (esperado && typeof esperado === 'object' && !Array.isArray(esperado)) {
    for (const [k, v] of Object.entries(esperado)) cerca(real?.[camel(k)], v, `${ruta}.${k}`);
  } else {
    assert.deepEqual(real, esperado, ruta);
  }
}
const ruta = (obj, r) => r.split('.').reduce((o, k) => (o == null ? o : k === 'length' ? o.length : o[k]), obj);

describe('el servidor', () => {
  test('lista las once herramientas con esquema estricto, salida estructurada y anotaciones', async () => {
    const { tools } = await cliente.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [...ESPERADAS].sort());
    for (const t of tools) {
      assert.equal(t.inputSchema.additionalProperties, false, `${t.name}: el esquema de entrada debe ser estricto`);
      assert.ok(t.outputSchema, `${t.name}: sin esquema de salida`);
      assert.ok(t.description.length > 120, `${t.name}: descripción corta`);
      assert.equal(t.annotations.readOnlyHint, true);
      assert.equal(t.annotations.openWorldHint, t.name === 'consultar_69b', `${t.name}: sólo consultar_69b usa la red`);
    }
    const info = cliente.getServerVersion();
    assert.equal(info.name, 'herramientas-fiscales-mcp');
    assert.match(cliente.getInstructions(), /mcp\.cumplida\.com\/mcp/);
  });

  test('rechaza argumentos de más', async () => {
    await falla('validar_rfc', { rfc: 'XAXX010101000', otro: 1 });
  });
});

describe('validar_rfc y validar_curp (rfc-mx)', () => {
  const c = casos('rfc-mx');
  for (const k of c.rfc) {
    test(`RFC: ${k.nombre}`, async () => {
      const r = await bien('validar_rfc', { rfc: k.entrada });
      assert.equal(r.valido, k.valido);
      if ('tipo' in k) assert.equal(r.tipo, k.tipo);
      assert.deepEqual(r.errores.map((e) => e.codigo), k.errores);
      if (k.digito_esperado) assert.equal(r.digitoEsperado, k.digito_esperado);
    });
  }
  for (const k of c.curp) {
    test(`CURP: ${k.nombre}`, async () => {
      const r = await bien('validar_curp', { curp: k.entrada, hoy: c.hoy });
      assert.equal(r.valido, k.valido);
      assert.deepEqual(r.errores.map((e) => e.codigo), k.errores);
      if (k.fecha_de_nacimiento) assert.equal(r.fechaDeNacimiento, k.fecha_de_nacimiento);
      if (k.sexo) assert.equal(r.sexo, k.sexo);
      if (k.entidad) assert.equal(r.entidad, k.entidad);
    });
  }
});

describe('es_dia_habil y contar_plazo (dias-habiles-fiscales)', () => {
  const c = casos('dias-habiles-fiscales');
  for (const k of c.es_dia_habil) {
    test(`día: ${k.nombre}`, async () => {
      const r = await bien('es_dia_habil', { fecha: k.fecha, ...(k.modo ? { modo: k.modo } : {}) });
      assert.equal(r.habil, k.habil);
      if (k.motivos) assert.deepEqual(r.motivos.map((m) => m.tipo), k.motivos);
    });
  }
  for (const k of c.sumar) {
    test(`días hábiles: ${k.nombre}`, async () => {
      const r = await bien('contar_plazo', { tipo: 'dias_habiles', desde: k.desde, dias: k.dias, ...(k.modo ? { modo: k.modo } : {}) });
      assert.equal(r.vence, k.vence);
    });
  }
  for (const k of c.notificacion) {
    test(`notificación: ${k.nombre}`, async () => {
      const r = await bien('contar_plazo', { tipo: 'desde_notificacion', desde: k.fecha, dias: k.dias });
      assert.equal(r.surteEfectos, k.surte_efectos);
      assert.equal(r.vence, k.vence);
    });
  }
  for (const k of c.vencimiento_en_fecha) {
    test(`fecha límite: ${k.nombre}`, async () => {
      const r = await bien('contar_plazo', { tipo: 'fecha_limite', desde: k.fecha, ...(k.modo ? { modo: k.modo } : {}), pago_en_banco: Boolean(k.pago_en_banco) });
      assert.equal(r.vence, k.vence);
      if ('prorrogado' in k) assert.equal(r.prorrogado, k.prorrogado);
      if (k.fundamento) assert.equal(r.fundamento, k.fundamento);
    });
  }
  for (const k of c.por_meses) {
    test(`por meses: ${k.nombre}`, async () => {
      const r = await bien('contar_plazo', { tipo: 'meses', desde: k.desde, meses: k.meses });
      assert.equal(r.vence, k.vence);
      if (k.aviso_contiene) assert.ok(r.avisos.some((a) => a.includes(k.aviso_contiene)));
    });
  }
  for (const k of c.contar) {
    test(`contar entre fechas: ${k.nombre}`, async () => {
      const r = await bien('contar_plazo', { tipo: 'contar_entre', desde: k.desde, hasta: k.hasta });
      assert.equal(r.dias, k.dias);
    });
  }
  test('una fecha que no existe se rechaza con el mensaje de la librería', async () => {
    assert.match(await falla('es_dia_habil', { fecha: '2026-02-30' }), /no existe/);
  });
  test('falta el número de días', async () => {
    assert.match(await falla('contar_plazo', { tipo: 'dias_habiles', desde: '2026-03-02' }), /falta «dias»/);
  });
});

describe('calcular_recargos_y_actualizacion (recargos-y-actualizacion)', () => {
  const c = casos('recargos-y-actualizacion');
  for (const k of c.calcular) {
    test(k.nombre, async () => {
      const r = await bien('calcular_recargos_y_actualizacion', k.entrada);
      assert.equal(r.factor, k.factor);
      if (k.inpc_antiguo) assert.equal(r.inpcAntiguo.mes, k.inpc_antiguo);
      if (k.inpc_reciente) assert.equal(r.inpcReciente.mes, k.inpc_reciente);
      if ('actualizacion' in k) cerca(r.actualizacion, k.actualizacion, 'actualizacion');
      if ('recargos' in k) cerca(r.recargos, k.recargos, 'recargos');
      if (k.por_anio) assert.deepEqual(r.porAnio.map((p) => [p.anio, p.meses, p.tasaMensual]), k.por_anio);
      assert.equal(r.tasaTotal, k.tasa_total);
      assert.equal(r.mesesConRecargos, k.meses_con_recargos);
      if (k.a_pagar) cerca(r.aPagar, k.a_pagar, 'a_pagar');
      if (k.aviso_contiene) assert.ok(r.avisos.some((a) => a.includes(k.aviso_contiene)), `sin aviso «${k.aviso_contiene}»`);
    });
  }
  for (const k of c.errores) {
    test(`error: ${k.nombre}`, async () => {
      assert.ok((await falla('calcular_recargos_y_actualizacion', k.entrada)).includes(k.contiene));
    });
  }
});

describe('leer_cfdi (cfdi-lector)', () => {
  // El servidor recibe el XML como texto: la codificación ya la decidió quien lo pega. Los dos casos que prueban
  // cómo se adivina la codificación a partir de los bytes del archivo no aplican aquí.
  const deBytes = new Set(['ejemplos/raros/latin1.xml', 'ejemplos/raros/utf8-mal-declarado.xml']);
  for (const k of casos('cfdi-lector').casos) {
    if (deBytes.has(k.archivo)) continue;
    test(k.nombre, async () => {
      const xml = k.texto ?? readFileSync(join(RAIZ, 'pruebas/casos/cfdi-lector', k.archivo), 'utf8');
      if (!xml) { await falla('leer_cfdi', { xml }); return; }
      const r = await bien('leer_cfdi', { xml });
      for (const [p, v] of Object.entries(k.espera ?? {})) cerca(ruta(r, p), v, p);
      const codigos = r.avisos.map((a) => a.codigo);
      if (k.sinAvisos) assert.deepEqual(codigos, []);
      for (const a of k.avisos ?? []) assert.ok(codigos.includes(a), `falta el aviso ${a}; llegaron ${codigos.join(', ')}`);
    });
  }
  test('describe las claves del catálogo', async () => {
    const r = await bien('leer_cfdi', { xml: readFileSync(join(RAIZ, 'pruebas/casos/cfdi-lector/ejemplos/ingreso-40.xml'), 'utf8') });
    assert.match(r.descripciones.usoCFDI, /^G03 /);
    assert.match(r.descripciones.metodoPago, /^PUE /);
  });
});

describe('consultar_69b (listas-69b-mx, con un listado local)', () => {
  for (const k of casos('listas-69b-mx').cruzar) {
    test(k.nombre, async () => {
      const r = await bien('consultar_69b', { rfcs: k.entrada.split(/\s+/).filter(Boolean), incluir_69: k.con_69 });
      assert.equal(r.revisados, k.revisados);
      assert.equal(r.repetidos, k.repetidos);
      assert.deepEqual(r.sin_coincidencia, k.sin_coincidencia);
      assert.deepEqual(r.coincidencias.map((x) => ({ rfc: x.rfc, situaciones: [...new Set(x.registros.map((g) => `${g.lista} · ${g.situacion}`))] })), k.coincidencias);
      assert.deepEqual(r.por_situacion, k.por_situacion);
    });
  }
  test('cuenta los treinta días hábiles del octavo párrafo para un definitivo', async () => {
    const r = await bien('consultar_69b', { rfcs: ['EJE010101AB1'] });
    const def = r.coincidencias[0].registros.find((g) => g.situacion === 'Definitivo');
    assert.equal(def.plazo_octavo_parrafo.publicacion_dof, '2025-09-22');
    assert.equal(def.plazo_octavo_parrafo.dias_habiles, 30);
    assert.match(def.plazo_octavo_parrafo.vence, /^2025-11-\d\d$/);
    assert.equal(def.plazo_octavo_parrafo.vencido, true);
  });
});

describe('nómina (calculadoras-de-nomina-mx)', () => {
  const c = casos('calculadoras-de-nomina-mx');
  const plano = (e) => {
    const { renglon, ...resto } = e;
    return { resto, renglon };
  };
  for (const k of c.isr_sueldo) {
    test(`ISR: ${k.nombre}`, async () => {
      const r = await bien('calcular_isr_sueldo', k.entrada);
      const { resto, renglon } = plano(k.esperado);
      if (renglon !== undefined) assert.equal(r.tarifa?.renglon ?? null, renglon);
      cerca(r, resto, 'isr');
    });
  }
  for (const k of c.aguinaldo) {
    test(`aguinaldo: ${k.nombre}`, async () => cerca(await bien('calcular_aguinaldo', k.entrada), k.esperado, 'aguinaldo'));
  }
  for (const k of c.finiquito) {
    test(`finiquito: ${k.nombre}`, async () => {
      const r = await bien('calcular_finiquito', k.entrada);
      const { conceptos, ...resto } = k.esperado;
      cerca(r, resto, 'finiquito');
      for (const [clave, [m, ex]] of Object.entries(conceptos ?? {})) {
        const x = r.conceptos.find((y) => y.clave === clave);
        assert.ok(x, `falta el concepto ${clave}`);
        cerca(x.monto, m, `${clave}.monto`);
        cerca(x.exento ?? 0, ex, `${clave}.exento`);
      }
    });
  }
  const herramienta = { isr_sueldo: 'calcular_isr_sueldo', aguinaldo: 'calcular_aguinaldo', finiquito: 'calcular_finiquito' };
  for (const k of [...c.por_publicarse, ...c.errores].filter((x) => herramienta[x.funcion])) {
    if (k.esperado) {
      // Calcula lo que ya tiene dato publicado y deja en null lo que está por publicarse.
      test(`por publicarse: ${k.nombre}`, async () => {
        const r = await bien(herramienta[k.funcion], k.entrada);
        cerca(r, k.esperado, k.funcion);
        assert.ok(r.avisos.length > 0, 'debe avisar lo que falta');
      });
      continue;
    }
    test(`no calcula: ${k.nombre}`, async () => {
      const texto = await falla(herramienta[k.funcion], k.entrada);
      // Lo que el esquema ya rechaza (un año sin datos, un periodo que no existe, un monto que no es número) no llega a la librería.
      assert.ok(texto.includes(k.error_contiene) || /invalid|inválid|validation|expected/i.test(texto), texto);
    });
  }
});

describe('tarifa_o_indicador (datos-fiscales-mx)', () => {
  test('UMA vigente el 1 de junio de 2026', async () => {
    const r = await bien('tarifa_o_indicador', { indicador: 'uma', fecha: '2026-06-01' });
    const esperado = DATOS('uma').registros.find((x) => x.anio === 2026);
    assert.equal(r.registros[0].diario_mxn, esperado.diario_mxn);
    assert.match(r.registros[0].url, /^https:\/\/dof\.gob\.mx\//);
  });
  test('UMA de enero de 2026 (rige la de 2025 hasta el 31 de enero)', async () => {
    const r = await bien('tarifa_o_indicador', { indicador: 'uma', fecha: '2026-01-15' });
    assert.equal(r.registros[0].anio, 2025);
  });
  test('UMA 2027: todavía no se publica y lo dice', async () => {
    const r = await llamar('tarifa_o_indicador', { indicador: 'uma', fecha: '2027-03-01' });
    assert.equal(r.structuredContent.resultado.encontrado, false);
    assert.ok(r.structuredContent.avisos.some((a) => a.includes('UMA 2027')));
  });
  test('INPC de octubre de 2026', async () => {
    const r = await bien('tarifa_o_indicador', { indicador: 'inpc', mes: '2026-10' });
    assert.equal(r.registros[0].valor, DATOS('inpc-mensual').registros.find((x) => x.mes === '2026-10').valor);
  });
  test('salario mínimo de la frontera en 2026', async () => {
    const r = await bien('tarifa_o_indicador', { indicador: 'salario_minimo', fecha: '2026-07-01', zona: 'frontera' });
    assert.equal(r.registros.length, 1);
    assert.match(r.registros[0].zona, /Frontera/);
  });
  test('tasa de recargos de 2026', async () => {
    const r = await bien('tarifa_o_indicador', { indicador: 'tasa_de_recargos', anio: 2026 });
    assert.equal(r.registros[0].tasa_mensual_mora_pct, '2.07');
  });
  test('tarifa quincenal del ISR de 2026', async () => {
    const r = await bien('tarifa_o_indicador', { indicador: 'tarifa_isr', anio: 2026, periodo: 'quincenal' });
    assert.equal(r.registros.length, DATOS('tarifas-isr').registros.filter((x) => x.ejercicio === 2026 && x.tarifa === 'quincenal').length);
    assert.equal(r.registros[0].renglon, 1);
  });
});
