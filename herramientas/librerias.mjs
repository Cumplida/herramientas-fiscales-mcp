#!/usr/bin/env node
// Copias en versión fija de las librerías abiertas de Cumplida que usa este servidor.
//
//   node herramientas/librerias.mjs --integridad        sin red: las copias son las que dice src/librerias/versiones.json
//   node herramientas/librerias.mjs --revisar           con red: las copias son iguales a la rama main de cada repositorio
//   node herramientas/librerias.mjs --actualizar        con red: copia la rama main de cada repositorio y fija su commit
//
// Sale con 1 si algo no cuadra. Sólo usa la biblioteca estándar de Node.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSIONES = join(RAIZ, 'src/librerias/versiones.json');
const DUENO = 'Cumplida';

// Qué se copia de cada repositorio y a dónde. Los casos y los CFDI de ejemplo alimentan las pruebas.
const ejemplosCfdi = [
  'egreso-40.xml', 'ingreso-33.xml', 'ingreso-40-honorarios.xml', 'ingreso-40-hospedaje.xml', 'ingreso-40.xml',
  'nomina-40.xml', 'pago-33.xml', 'pago-40.xml', 'traslado-40.xml', 'raros/complemento-desconocido.xml',
  'raros/doctype-con-entidades.xml', 'raros/espacio-de-nombres-3-en-4.xml', 'raros/latin1.xml', 'raros/mal-formado.xml',
  'raros/montos-con-comas.xml', 'raros/retenciones.xml', 'raros/sin-prefijo-con-bom.xml', 'raros/sin-timbre.xml',
  'raros/total-no-cuadra.xml', 'raros/utf8-mal-declarado.xml', 'raros/vacio.xml',
];
export const FUENTES = [
  { repo: 'rfc-mx', version: 'js/package.json', archivos: { 'js/src/index.js': 'src/librerias/rfc-mx/index.js', 'casos.json': 'pruebas/casos/rfc-mx.json' } },
  {
    repo: 'dias-habiles-fiscales', version: 'js/package.json',
    archivos: { 'js/src/index.js': 'src/librerias/dias-habiles-fiscales/index.js', 'js/src/datos.js': 'src/librerias/dias-habiles-fiscales/datos.js', 'casos.json': 'pruebas/casos/dias-habiles-fiscales.json' },
  },
  {
    repo: 'recargos-y-actualizacion', version: 'js/package.json',
    archivos: { 'js/src/index.js': 'src/librerias/recargos-y-actualizacion/index.js', 'js/src/datos.js': 'src/librerias/recargos-y-actualizacion/datos.js', 'casos.json': 'pruebas/casos/recargos-y-actualizacion.json' },
  },
  {
    repo: 'cfdi-lector', version: 'js/package.json',
    archivos: {
      'js/src/index.js': 'src/librerias/cfdi-lector/index.js', 'casos.json': 'pruebas/casos/cfdi-lector.json',
      ...Object.fromEntries(ejemplosCfdi.map((a) => [`ejemplos/${a}`, `pruebas/casos/cfdi-lector/ejemplos/${a}`])),
    },
  },
  { repo: 'listas-69b-mx', version: 'js/package.json', archivos: { 'js/src/index.js': 'src/librerias/listas-69b-mx/index.js', 'casos.json': 'pruebas/casos/listas-69b-mx.json' } },
  {
    repo: 'calculadoras-de-nomina-mx', version: 'js/package.json',
    archivos: { 'js/src/index.js': 'src/librerias/calculadoras-de-nomina-mx/index.js', 'js/src/datos.js': 'src/librerias/calculadoras-de-nomina-mx/datos.js', 'casos.json': 'pruebas/casos/calculadoras-de-nomina-mx.json' },
  },
  {
    repo: 'datos-fiscales-mx', version: 'CITATION.cff',
    archivos: Object.fromEntries(['uma', 'salarios-minimos', 'inpc-mensual', 'tasas-de-recargos', 'tarifas-isr']
      .map((n) => [`datos/${n}.json`, `src/librerias/datos-fiscales-mx/${n}.json`])),
  },
];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

async function traer(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'herramientas-fiscales-mcp' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function commitDeMain(repo) {
  const r = await fetch(`https://api.github.com/repos/${DUENO}/${repo}/commits/main`, {
    headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'herramientas-fiscales-mcp' },
  });
  if (!r.ok) throw new Error(`${repo}: no se pudo leer el commit de main (HTTP ${r.status})`);
  return (await r.text()).trim();
}

const crudo = (repo, ref, ruta) => `https://raw.githubusercontent.com/${DUENO}/${repo}/${ref}/${ruta}`;

function leerVersion(fuente, texto) {
  if (fuente.version.endsWith('package.json')) return JSON.parse(texto).version;
  const m = /^version:\s*"?([^"\n]+)"?/m.exec(texto);
  return m ? m[1] : null;
}

async function actualizar() {
  const salida = { _nota: 'La escribe herramientas/librerias.mjs --actualizar. No se edita a mano.', fecha: new Date().toISOString().slice(0, 10), librerias: [] };
  for (const f of FUENTES) {
    const commit = await commitDeMain(f.repo);
    const version = leerVersion(f, (await traer(crudo(f.repo, commit, f.version))).toString('utf8'));
    const archivos = {};
    for (const [origen, destino] of Object.entries(f.archivos)) {
      const buf = await traer(crudo(f.repo, commit, origen));
      await mkdir(dirname(join(RAIZ, destino)), { recursive: true });
      await writeFile(join(RAIZ, destino), buf);
      archivos[destino] = { origen, sha256: sha256(buf) };
    }
    salida.librerias.push({ repo: f.repo, url: `https://github.com/${DUENO}/${f.repo}`, version, commit, archivos });
    console.log(`copiada  ${f.repo} ${version} (${commit.slice(0, 7)}), ${Object.keys(archivos).length} archivos`);
  }
  await writeFile(VERSIONES, JSON.stringify(salida, null, 2) + '\n');
}

async function integridad() {
  const v = JSON.parse(await readFile(VERSIONES, 'utf8'));
  const malos = [];
  for (const lib of v.librerias) {
    for (const [destino, { sha256: esperado }] of Object.entries(lib.archivos)) {
      let real = null;
      try { real = sha256(await readFile(join(RAIZ, destino))); } catch { /* falta */ }
      if (real !== esperado) malos.push(`${destino} (${lib.repo}) ${real ? 'cambió a mano' : 'falta'}`);
    }
  }
  return malos;
}

async function revisar() {
  const v = JSON.parse(await readFile(VERSIONES, 'utf8'));
  const atrasadas = [];
  for (const lib of v.librerias) {
    const commit = await commitDeMain(lib.repo);
    if (commit === lib.commit) { console.log(`al día   ${lib.repo} ${lib.version} (${commit.slice(0, 7)})`); continue; }
    const distintos = [];
    for (const [destino, { origen, sha256: esperado }] of Object.entries(lib.archivos)) {
      if (sha256(await traer(crudo(lib.repo, commit, origen))) !== esperado) distintos.push(origen);
    }
    if (distintos.length) atrasadas.push(`${lib.repo}: main (${commit.slice(0, 7)}) cambió ${distintos.join(', ')}`);
    else console.log(`al día   ${lib.repo} ${lib.version} (main avanzó a ${commit.slice(0, 7)} sin tocar lo copiado)`);
  }
  return atrasadas;
}

const modo = process.argv[2];
try {
  if (modo === '--actualizar') {
    await actualizar();
  } else if (modo === '--integridad') {
    const malos = await integridad();
    if (malos.length) { console.error('Copias que no son las fijadas:\n  ' + malos.join('\n  ')); process.exit(1); }
    console.log('Copias íntegras.');
  } else if (modo === '--revisar') {
    const malos = await integridad();
    const atrasadas = await revisar();
    if (malos.length || atrasadas.length) {
      console.error([...malos, ...atrasadas].join('\n') + '\nCorra: node herramientas/librerias.mjs --actualizar');
      process.exit(1);
    }
    console.log('Todas las copias están al día.');
  } else {
    console.log('Uso: node herramientas/librerias.mjs --integridad | --revisar | --actualizar');
    process.exit(2);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
