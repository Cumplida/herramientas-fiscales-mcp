// listas-69b-mx — cruza una lista de RFC contra las listas de los artículos 69-B y 69 del CFF que publica el SAT.
// Sin dependencias; corre en Node 18 o posterior y en el navegador. Licencia MIT.
// https://github.com/Cumplida/listas-69b-mx

/** RFC de persona moral (12) o física (13), sin letras ni dígitos pegados antes o después. */
const PATRON_RFC = /(?<![A-ZÑ&0-9])[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}(?![A-ZÑ&0-9])/g;

/** RFC genéricos del SAT: no son un contribuyente y no se cruzan. */
export const RFC_GENERICOS = Object.freeze(['XAXX010101000', 'XEXX010101000']);

export const SITUACIONES_69B = Object.freeze(['Definitivo', 'Presunto', 'Desvirtuado', 'Sentencia Favorable']);

/**
 * Convierte un texto a la forma en que el SAT escribe un RFC: mayúsculas, sin espacios, guiones ni puntos.
 * @param {string} texto
 */
export function normalizarRfc(texto) {
  return String(texto ?? '').toUpperCase().replace(/[\s.\-_/]+/g, '');
}

/**
 * Saca los RFC de un texto cualquiera (una columna pegada, un CSV, el contenido de una hoja), en el orden en que
 * aparecen y sin repetir.
 * @param {string} texto
 * @returns {{ rfcs: string[], repetidos: number, genericos: string[] }}
 */
export function extraerRfcs(texto) {
  const plano = String(texto ?? '').toUpperCase();
  const vistos = new Set();
  const rfcs = [];
  const genericos = new Set();
  let repetidos = 0;
  for (const linea of plano.split(/\r?\n/)) {
    // Une «ABC-123456-XY1» y «ABC 123456 XY1» (así los escriben algunos sistemas) antes de buscar.
    const compacta = linea.replace(/([A-ZÑ&]{3,4})[ \-]?([0-9]{6})[ \-]?([A-Z0-9]{3})/g, '$1$2$3');
    for (const m of compacta.matchAll(PATRON_RFC)) {
      const rfc = m[0];
      if (RFC_GENERICOS.includes(rfc)) { genericos.add(rfc); continue; }
      if (vistos.has(rfc)) { repetidos++; continue; }
      vistos.add(rfc);
      rfcs.push(rfc);
    }
  }
  return { rfcs, repetidos, genericos: [...genericos] };
}

/**
 * Quita acentos y signos para comparar nombres: «Asesores en Avalúos, S.A. de C.V.» → «ASESORES EN AVALUOS SA DE CV».
 * @param {string} texto
 */
export function normalizarNombre(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[.,;:'"()]/g, '')
    .replace(/[^A-Z0-9Ñ&]+/g, ' ')
    .trim();
}

function registrosDe69b(datos) {
  if (Array.isArray(datos.registros) && datos.registros.length && typeof datos.registros[0] === 'object' && !Array.isArray(datos.registros[0])) {
    return datos.registros.map((r) => ({ lista: '69-B', ...r }));
  }
  const cols = datos.columnas;
  return datos.filas.map((f) => {
    const r = { lista: '69-B' };
    cols.forEach((c, i) => { r[c] = f[i]; });
    return r;
  });
}

function registrosDe69(datos) {
  return datos.filas.map(([rfc, nombre, k, fecha]) => {
    const s = datos.supuestos[k];
    return { lista: '69', rfc, nombre, situacion: s.nombre, supuesto: s.clave, fraccion: s.fraccion, fecha_de_publicacion: fecha };
  });
}

/**
 * Arma el índice con los archivos de datos: `docs/datos/69-b.json` y, si se quiere, `docs/datos/69.json` (o el
 * `datos/69-b.json` completo). Cada registro conserva todos los campos que publica el SAT.
 * @param {...object} conjuntos
 */
export function crearIndice(...conjuntos) {
  const porRfc = new Map();
  const registros = [];
  const fuentes = [];
  for (const datos of conjuntos) {
    if (!datos) continue;
    const es69 = Array.isArray(datos.supuestos);
    const lista = es69 ? registrosDe69(datos) : registrosDe69b(datos);
    fuentes.push(es69
      ? { lista: '69', fechaDeclarada: datos.fecha_declarada_por_el_sat ?? null, supuestos: datos.supuestos.map((s) => ({ ...s })) }
      : { lista: '69-B', fechaDeCorte: datos.fecha_de_corte ?? null, fuente: datos.fuente ?? null });
    for (const r of lista) {
      registros.push(r);
      if (!porRfc.has(r.rfc)) porRfc.set(r.rfc, []);
      porRfc.get(r.rfc).push(r);
    }
  }
  return { porRfc, registros, fuentes };
}

/**
 * Cruza una lista de RFC contra el índice. Acepta un arreglo de RFC o un texto del que se sacan.
 * @param {string[]|string} entrada
 * @param {ReturnType<typeof crearIndice>} indice
 */
export function cruzar(entrada, indice) {
  const ext = typeof entrada === 'string' ? extraerRfcs(entrada) : extraerRfcs(entrada.join('\n'));
  const coincidencias = [];
  const sinCoincidencia = [];
  const porSituacion = {};
  for (const rfc of ext.rfcs) {
    const regs = indice.porRfc.get(rfc);
    if (!regs) { sinCoincidencia.push(rfc); continue; }
    coincidencias.push({ rfc, nombre: regs[0].nombre, registros: regs });
    for (const s of new Set(regs.map((r) => `${r.lista} · ${r.situacion}`))) porSituacion[s] = (porSituacion[s] ?? 0) + 1;
  }
  return {
    revisados: ext.rfcs.length,
    repetidos: ext.repetidos,
    genericos: ext.genericos,
    coincidencias,
    sinCoincidencia,
    porSituacion,
  };
}

/**
 * Busca un RFC exacto o un nombre (todas las palabras, sin importar acentos ni mayúsculas).
 * @param {string} consulta
 * @param {ReturnType<typeof crearIndice>} indice
 * @param {{ limite?: number }} [opciones]
 */
export function buscar(consulta, indice, opciones = {}) {
  const limite = opciones.limite ?? 50;
  const rfc = normalizarRfc(consulta);
  if (/^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/.test(rfc)) return (indice.porRfc.get(rfc) ?? []).slice(0, limite);
  const palabras = normalizarNombre(consulta).split(' ').filter((p) => p.length > 0);
  if (!palabras.length || palabras.join('').length < 3) return [];
  const salida = [];
  for (const r of indice.registros) {
    if (r.rfc === 'XXXXXXXXXXXX') continue;
    if (!r._nombre) Object.defineProperty(r, '_nombre', { value: ` ${normalizarNombre(r.nombre)} `, enumerable: false });
    if (palabras.every((p) => r._nombre.includes(p))) {
      salida.push(r);
      if (salida.length >= limite) break;
    }
  }
  return salida;
}
