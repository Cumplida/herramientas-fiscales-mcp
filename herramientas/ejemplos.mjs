#!/usr/bin/env node
// Genera ejemplos/respuestas/<herramienta>.json con la llamada y la respuesta real de cada herramienta, por stdio y con
// el cliente oficial de MCP. consultar_69b usa los datos de ejemplo de listas-69b-mx (RFC inventados), sin red.
//
//   node herramientas/ejemplos.mjs

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const xml = readFileSync(join(RAIZ, 'pruebas/casos/cfdi-lector/ejemplos/ingreso-40-honorarios.xml'), 'utf8');

const LLAMADAS = [
  ['validar_rfc', { rfc: 'ZZZ991231AB3' }],
  ['validar_curp', { curp: 'ZAZZ800101HNEZZZ01', hoy: '2026-12-01' }],
  ['es_dia_habil', { fecha: '2026-04-02' }],
  ['contar_plazo', { tipo: 'desde_notificacion', desde: '2026-03-26', dias: 30 }],
  ['calcular_recargos_y_actualizacion', { monto: 10000, fecha_limite: '2026-02-17', fecha_de_pago: '2026-11-20' }],
  ['leer_cfdi', { xml }],
  ['consultar_69b', { rfcs: ['EJE010101AB1', 'PRUE800101AB2', 'SIN123456ZZ9'] }],
  ['calcular_isr_sueldo', { ingreso: 15000, periodo: 'mensual', anio: 2026, mes: 11 }],
  ['calcular_aguinaldo', { salario_diario: 400, dias_trabajados: 365, sueldo_mensual: 12000, anio: 2026, mes: 12 }],
  ['calcular_finiquito', { fecha_de_ingreso: '2020-03-16', fecha_de_baja: '2026-11-30', salario_diario: 500, dias_de_salario_pendientes: 15 }],
  ['tarifa_o_indicador', { indicador: 'uma', fecha: '2026-06-01' }],
];

const temporal = mkdtempSync(join(tmpdir(), 'herramientas-fiscales-'));
const l = JSON.parse(readFileSync(join(RAIZ, 'pruebas/casos/listas-69b-mx.json'), 'utf8'));
writeFileSync(join(temporal, '69-b.json'), JSON.stringify({ ...l.datos_69b, fuente: { descargado_el: '2026-12-01' } }));

const cliente = new Client({ name: 'ejemplos', version: '0.0.0' });
await cliente.connect(new StdioClientTransport({
  command: process.execPath,
  args: [join(RAIZ, 'src/servidor.js')],
  env: { PATH: process.env.PATH ?? '', HERRAMIENTAS_FISCALES_69B_URL: pathToFileURL(join(temporal, '69-b.json')).href },
}));
const dir = join(RAIZ, 'ejemplos/respuestas');
mkdirSync(dir, { recursive: true });
for (const [name, args] of LLAMADAS) {
  const r = await cliente.callTool({ name, arguments: args });
  if (r.isError) throw new Error(`${name}: ${r.content[0].text}`);
  const s = r.structuredContent;
  if (name === 'leer_cfdi') args.xml = '<?xml version="1.0" encoding="UTF-8"?><cfdi:Comprobante … (ejemplos/ingreso-40-honorarios.xml de cfdi-lector)';
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ herramienta: name, argumentos: args, respuesta: s }, null, 2) + '\n');
  console.log(`escrito ejemplos/respuestas/${name}.json`);
}
await cliente.close();
rmSync(temporal, { recursive: true, force: true });
