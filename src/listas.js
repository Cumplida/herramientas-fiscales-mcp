// Descarga del listado público de listas-69b-mx y cruce de RFC. Es lo único del servidor que usa la red.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { crearIndice, cruzar } from './librerias/listas-69b-mx/index.js';

const BASE = 'https://raw.githubusercontent.com/Cumplida/listas-69b-mx/main/docs/datos';
// Para pruebas o para un espejo propio: HERRAMIENTAS_FISCALES_69B_URL y HERRAMIENTAS_FISCALES_69_URL (https: o file:).
export const URL_69B = process.env.HERRAMIENTAS_FISCALES_69B_URL || `${BASE}/69-b.json`;
export const URL_69 = process.env.HERRAMIENTAS_FISCALES_69_URL || `${BASE}/69.json`;
const VIGENCIA_MS = 6 * 60 * 60 * 1000;
const ESPERA_MS = 120_000;

const memoria = new Map();

// Una ruta local no se repite en la respuesta: sólo se dice que el listado vino de un archivo propio.
const mostrar = (url, variable) => (url.startsWith('file:') ? `archivo local indicado en ${variable}` : url);

async function descargar(url) {
  const guardado = memoria.get(url);
  if (guardado && Date.now() - guardado.cuando < VIGENCIA_MS) return guardado.datos;
  let texto;
  if (url.startsWith('file:')) {
    texto = await readFile(fileURLToPath(url), 'utf8');
  } else {
    const r = await fetch(url, { headers: { 'User-Agent': 'herramientas-fiscales-mcp' }, signal: AbortSignal.timeout(ESPERA_MS) });
    if (!r.ok) throw new Error(`No se pudo descargar ${url} (HTTP ${r.status}). Revise su conexión o inténtelo más tarde.`);
    texto = await r.text();
  }
  const datos = JSON.parse(texto);
  memoria.set(url, { cuando: Date.now(), datos });
  return datos;
}

function plazoOctavoParrafo(r, hoy, sumarDiasHabiles) {
  if (r.lista !== '69-B' || r.situacion !== 'Definitivo') return null;
  const dof = r.definitivo_publicacion_dof;
  if (!dof) return { sin_fecha: true, fechas_sin_interpretar: r.fechas_sin_interpretar ?? null };
  const res = sumarDiasHabiles(dof, 30, { modo: 'tramite' });
  return { publicacion_dof: dof, dias_habiles: 30, vence: res.vence, vencido: res.vence < hoy, avisos: res.avisos };
}

/**
 * @param {string[]} rfcs
 * @param {{ incluir69: boolean, hoy: string, sumarDiasHabiles: Function }} opciones
 */
export async function consultar69b(rfcs, { incluir69, hoy, sumarDiasHabiles }) {
  const d69b = await descargar(URL_69B);
  const d69 = incluir69 ? await descargar(URL_69) : null;
  const indice = crearIndice(d69b, d69);
  const r = cruzar(rfcs, indice);
  const coincidencias = r.coincidencias.map((c) => ({
    ...c,
    registros: c.registros.map((x) => {
      const plazo = plazoOctavoParrafo(x, hoy, sumarDiasHabiles);
      return plazo ? { ...x, plazo_octavo_parrafo: plazo } : { ...x };
    }),
  }));
  return {
    fecha_de_corte_69b: d69b.fecha_de_corte ?? null,
    fuente_69b: d69b.fuente ?? {},
    url_69b: mostrar(URL_69B, 'HERRAMIENTAS_FISCALES_69B_URL'),
    ...(d69 ? { fecha_declarada_69: d69.fecha_declarada_por_el_sat ?? null, url_69: mostrar(URL_69, 'HERRAMIENTAS_FISCALES_69_URL') } : {}),
    revisados: r.revisados,
    repetidos: r.repetidos,
    genericos: r.genericos,
    coincidencias,
    sin_coincidencia: r.sinCoincidencia,
    por_situacion: r.porSituacion,
    advertencia: d69b.advertencia ?? 'La situación de un contribuyente puede cambiar después de la fecha de corte del SAT.',
    consultado_el: hoy,
  };
}
