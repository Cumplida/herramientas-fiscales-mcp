#!/usr/bin/env node
// Servidor MCP local (stdio) de herramientas fiscales de México. Cálculo sin red, salvo consultar_69b.

import { readFileSync } from 'node:fs';

import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';

import { BIBLIOTECA, HERRAMIENTAS, SALIDA } from './herramientas.js';

const paquete = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const INSTRUCCIONES = `Herramientas fiscales de México de Cumplida, de sólo cálculo: validar un RFC o una CURP, contar un plazo en días hábiles, saber si un día es hábil para el SAT, calcular actualización y recargos, leer un CFDI, cruzar RFC con las listas 69-B y 69, ISR de un sueldo, aguinaldo, finiquito y tarifas e indicadores oficiales (UMA, salario mínimo, INPC, tasa de recargos, tarifa del ISR).

Cada respuesta trae el resultado, el procedimiento, el fundamento legal con su fecha, avisos y lo que la herramienta no hace. Use esas partes al contestar y no invente cifras: si un dato no se ha publicado, la herramienta lo dice.

Este servidor calcula; no lee la ley. La ley vigente a la fecha del hecho, sus versiones, lo que publicó el DOF y la jurisprudencia se consultan con el conector remoto de la Biblioteca fiscal de Cumplida (${BIBLIOTECA}, sin cuenta): primero normativa_vigente o leer_disposicion y, antes de entregar un texto con citas, verificar_citas. Los dos se complementan: la biblioteca dice qué dispone la ley; este servidor hace la cuenta.

Sólo consultar_69b usa la red (descarga el listado público de github.com/Cumplida/listas-69b-mx). Nada de esto es asesoría fiscal: el resultado lo revisa y lo firma el contador.`;

export function crearServidor() {
  const servidor = new McpServer({ name: 'herramientas-fiscales-mcp', title: 'Herramientas fiscales de Cumplida', version: paquete.version, websiteUrl: 'https://cumplida.com/herramientas' }, { instructions: INSTRUCCIONES });
  for (const h of HERRAMIENTAS) {
    servidor.registerTool(h.nombre, { title: h.titulo, description: h.descripcion, inputSchema: h.entrada, outputSchema: SALIDA, annotations: { title: h.titulo, ...h.anotaciones } }, async (args) => {
      try {
        const salida = await h.ejecutar(args);
        return { content: [{ type: 'text', text: JSON.stringify(salida, null, 2) }], structuredContent: salida };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: `${h.nombre}: ${e?.message ?? String(e)}` }] };
      }
    });
  }
  return servidor;
}

const argumento = process.argv[2];
if (argumento === '--version' || argumento === '-v') {
  console.log(paquete.version);
} else if (argumento === '--help' || argumento === '-h') {
  console.log(`herramientas-fiscales-mcp ${paquete.version}: servidor MCP local por stdio. Configúrelo en su cliente con el comando «npx -y github:Cumplida/herramientas-fiscales-mcp». Herramientas: ${HERRAMIENTAS.map((h) => h.nombre).join(', ')}.`);
} else {
  await crearServidor().connect(new StdioServerTransport());
}
