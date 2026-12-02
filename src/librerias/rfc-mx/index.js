// rfc-mx — validación de RFC y CURP de México, sin dependencias.
// Licencia MIT. https://github.com/Cumplida/rfc-mx

/** Diccionario del dígito verificador del RFC (módulo 11): el valor es la posición. */
const DICCIONARIO_RFC = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ';

/** Diccionario del dígito verificador de la CURP (módulo 10): el valor es la posición. */
const DICCIONARIO_CURP = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

/** RFC genéricos que el SAT admite en lugar del RFC del receptor. */
export const RFC_GENERICOS = Object.freeze({
  XAXX010101000: {
    tipo: 'generico_nacional',
    descripcion: 'RFC genérico nacional: operaciones con el público en general (receptor sin RFC).',
  },
  XEXX010101000: {
    tipo: 'generico_extranjero',
    descripcion: 'RFC genérico extranjero: residentes en el extranjero sin RFC mexicano.',
  },
});

/**
 * Combinaciones que el SAT no asigna como las cuatro letras iniciales de una persona física
 * (las sustituye cambiando la última letra por «X»).
 */
const PALABRAS_INCONVENIENTES_RFC = new Set(
  ('BUEI BUEY CACA CACO CAGA CAGO CAKA CAKO COGE COJA COJE COJI COJO CULO FETO GUEY JOTO ' +
    'KACA KACO KAGA KAGO KOGE KOJO KAKA KULO MAME MAMO MEAR MEAS MEON MION MOCO MULA PEDA ' +
    'PEDO PENE PUTA PUTO QULO RATA RUIN').split(' '),
);

/**
 * Combinaciones que RENAPO no asigna como las cuatro letras iniciales de una CURP
 * (las sustituye cambiando la segunda letra por «X»).
 */
const PALABRAS_INCONVENIENTES_CURP = new Set(
  ('BACA BAKA BUEI BUEY CACA CACO CAGA CAGO CAKA CAKO COGE COGI COJA COJE COJI COJO COLA ' +
    'CULO FALO FETO GETA GUEI GUEY JETA JOTO KACA KACO KAGA KAGO KAKA KAKO KOGE KOGI KOJA ' +
    'KOJE KOJI KOJO KOLA KULO LILO LOCA LOCO LOKA LOKO MAME MAMO MEAR MEAS MEON MIAR MION ' +
    'MOCO MOKO MULA MULO NACA NACO PEDA PEDO PENE PIPI PITO POPO PUTA PUTO QULO RATA ROBA ' +
    'ROBE ROBO RUIN SENO TETA VACA VAGA VAGO VAKA VUEI VUEY WUEI WUEY').split(' '),
);

/** Claves de entidad federativa de la CURP. */
export const ENTIDADES_CURP = Object.freeze({
  AS: 'Aguascalientes', BC: 'Baja California', BS: 'Baja California Sur', CC: 'Campeche',
  CL: 'Coahuila', CM: 'Colima', CS: 'Chiapas', CH: 'Chihuahua', DF: 'Ciudad de México',
  DG: 'Durango', GT: 'Guanajuato', GR: 'Guerrero', HG: 'Hidalgo', JC: 'Jalisco',
  MC: 'Estado de México', MN: 'Michoacán', MS: 'Morelos', NT: 'Nayarit', NL: 'Nuevo León',
  OC: 'Oaxaca', PL: 'Puebla', QT: 'Querétaro', QR: 'Quintana Roo', SP: 'San Luis Potosí',
  SL: 'Sinaloa', SR: 'Sonora', TC: 'Tabasco', TS: 'Tamaulipas', TL: 'Tlaxcala',
  VZ: 'Veracruz', YN: 'Yucatán', ZS: 'Zacatecas', NE: 'Nacido en el extranjero',
});

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * Quita espacios, guiones y puntos, y pasa a mayúsculas.
 * @param {unknown} texto
 * @returns {string}
 */
export function normalizar(texto) {
  if (texto === null || texto === undefined) return '';
  return String(texto).toUpperCase().replace(/[\s\-.]/g, '');
}

function esBisiesto(anio) {
  return (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
}

function diasDelMes(anio, mes) {
  return [31, esBisiesto(anio) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
}

/**
 * Revisa una fecha AAMMDD. Si `siglo` es null, la acepta si existe en 1900 o en 2000.
 * @returns {string|null} el motivo, o null si la fecha existe.
 */
function motivoDeFecha(aammdd, siglos) {
  const aa = Number(aammdd.slice(0, 2));
  const mm = Number(aammdd.slice(2, 4));
  const dd = Number(aammdd.slice(4, 6));
  if (mm < 1 || mm > 12) return `El mes «${aammdd.slice(2, 4)}» no existe (debe ir de 01 a 12).`;
  if (dd < 1) return `El día «${aammdd.slice(4, 6)}» no existe.`;
  const cabe = siglos.some((s) => dd <= diasDelMes(s + aa, mm));
  if (!cabe) {
    if (mm === 2 && dd === 29) {
      return `El 29 de febrero del año «${aammdd.slice(0, 2)}» no existe: ese año no fue bisiesto.`;
    }
    return `El ${dd} de ${MESES[mm - 1]} no existe.`;
  }
  return null;
}

function valorEn(diccionario, caracter) {
  const v = diccionario.indexOf(caracter);
  if (v < 0) throw new Error(`Carácter fuera del diccionario: ${caracter}`);
  return v;
}

/**
 * Dígito verificador del RFC con el algoritmo de módulo 11.
 * @param {string} base los 11 (persona moral) o 12 (persona física) primeros caracteres.
 * @returns {string} «0»–«9» o «A».
 */
export function digitoVerificadorRfc(base) {
  const b = normalizar(base);
  if (b.length !== 11 && b.length !== 12) {
    throw new Error('La base del RFC debe tener 11 (moral) o 12 (física) caracteres.');
  }
  const doce = b.length === 11 ? ' ' + b : b;
  let suma = 0;
  for (let i = 0; i < 12; i++) suma += valorEn(DICCIONARIO_RFC, doce[i]) * (13 - i);
  const residuo = suma % 11;
  if (residuo === 0) return '0';
  const d = 11 - residuo;
  return d === 10 ? 'A' : String(d);
}

/**
 * Dígito verificador de la CURP (módulo 10).
 * @param {string} base los 17 primeros caracteres.
 * @returns {string} «0»–«9».
 */
export function digitoVerificadorCurp(base) {
  const b = normalizar(base);
  if (b.length !== 17) throw new Error('La base de la CURP debe tener 17 caracteres.');
  let suma = 0;
  for (let i = 0; i < 17; i++) suma += valorEn(DICCIONARIO_CURP, b[i]) * (18 - i);
  return String((10 - (suma % 10)) % 10);
}

function error(codigo, mensaje) {
  return { codigo, mensaje };
}

function posicionesInvalidas(texto, patron) {
  const malas = [];
  for (let i = 0; i < texto.length; i++) if (!patron.test(texto[i])) malas.push(`«${texto[i]}» (posición ${i + 1})`);
  return malas;
}

/**
 * Valida un RFC de persona física (13 caracteres) o moral (12), o uno de los genéricos.
 * @param {string} texto
 * @returns {import('./index').ResultadoRfc}
 */
export function validarRfc(texto) {
  const original = texto === null || texto === undefined ? '' : String(texto);
  const rfc = normalizar(original);
  const r = {
    entrada: original,
    rfc,
    valido: false,
    tipo: null,
    errores: [],
    advertencias: [],
    fecha: null,
    digitoEsperado: null,
  };
  if (rfc !== original.trim() && rfc.length > 0) {
    r.advertencias.push('Se quitaron espacios, guiones o puntos, o se pasaron letras a mayúsculas.');
  }
  if (rfc.length === 0) {
    r.errores.push(error('VACIO', 'No se escribió ningún RFC.'));
    return r;
  }
  const malas = posicionesInvalidas(rfc, /[A-Z0-9Ñ&]/);
  if (malas.length) {
    r.errores.push(error('CARACTERES', `Tiene caracteres que un RFC no usa: ${malas.join(', ')}. Sólo van letras, números, Ñ y &.`));
    return r;
  }
  if (rfc.length !== 12 && rfc.length !== 13) {
    r.errores.push(error('LONGITUD', `Tiene ${rfc.length} caracteres. El de una persona moral tiene 12 y el de una persona física, 13.`));
    return r;
  }
  if (RFC_GENERICOS[rfc]) {
    r.valido = true;
    r.tipo = RFC_GENERICOS[rfc].tipo;
    r.advertencias.push(RFC_GENERICOS[rfc].descripcion);
    r.fecha = { anio: '01', mes: '01', dia: '01' };
    r.digitoEsperado = '0';
    return r;
  }
  const fisica = rfc.length === 13;
  const nLetras = fisica ? 4 : 3;
  const letras = rfc.slice(0, nLetras);
  const fecha = rfc.slice(nLetras, nLetras + 6);
  const homoclave = rfc.slice(nLetras + 6);
  r.tipo = fisica ? 'fisica' : 'moral';

  const malasLetras = posicionesInvalidas(letras, /[A-ZÑ&]/);
  if (malasLetras.length) {
    r.errores.push(error('ESTRUCTURA', `Las primeras ${nLetras} posiciones deben ser letras (las iniciales del ${fisica ? 'nombre' : 'nombre o razón social'}); hay ${malasLetras.join(', ')}.`));
  }
  if (!/^[0-9]{6}$/.test(fecha)) {
    r.errores.push(error('ESTRUCTURA', `Las posiciones ${nLetras + 1} a ${nLetras + 6} deben ser seis números con la fecha (AAMMDD); dice «${fecha}».`));
  } else {
    const motivo = motivoDeFecha(fecha, [1900, 2000]);
    if (motivo) r.errores.push(error('FECHA', `La fecha ${fisica ? 'de nacimiento' : 'de constitución'} no es válida. ${motivo}`));
    r.fecha = { anio: fecha.slice(0, 2), mes: fecha.slice(2, 4), dia: fecha.slice(4, 6) };
  }
  if (!/^[A-Z0-9]{2}[0-9A]$/.test(homoclave)) {
    const malasHc = posicionesInvalidas(homoclave.slice(0, 2), /[A-Z0-9]/);
    if (malasHc.length) {
      r.errores.push(error('HOMOCLAVE', `La homoclave (las dos posiciones antes de la última) sólo lleva letras sin Ñ ni & y números; hay ${malasHc.join(', ')}.`));
    }
    if (!/[0-9A]/.test(homoclave[2])) {
      r.errores.push(error('DIGITO_VERIFICADOR', `El último carácter es el dígito verificador y sólo puede ser un número o «A»; dice «${homoclave[2]}».`));
    }
  }
  if (r.errores.length === 0) {
    const esperado = digitoVerificadorRfc(rfc.slice(0, -1));
    r.digitoEsperado = esperado;
    if (esperado !== rfc[rfc.length - 1]) {
      r.errores.push(error('DIGITO_VERIFICADOR', `El dígito verificador no coincide: con los primeros ${rfc.length - 1} caracteres debería ser «${esperado}» y dice «${rfc[rfc.length - 1]}». Casi siempre es un error de captura en alguna posición.`));
    }
  }
  if (/[0O]/.test(homoclave.slice(0, 2))) {
    r.advertencias.push('La homoclave tiene un «0» o una «O», que la tabla de homoclaves del SAT no usa. Revise que no se haya confundido una con otra.');
  }
  if (fisica && PALABRAS_INCONVENIENTES_RFC.has(letras)) {
    r.advertencias.push(`Las letras «${letras}» forman una palabra que el SAT no asigna (cambia la última letra por X). Revise la captura.`);
  }
  r.valido = r.errores.length === 0;
  return r;
}

/**
 * Valida una CURP (18 caracteres).
 * @param {string} texto
 * @param {{hoy?: string}} [opciones] `hoy` (AAAA-MM-DD) para revisar fechas futuras; por omisión, la fecha del sistema.
 * @returns {import('./index').ResultadoCurp}
 */
export function validarCurp(texto, opciones = {}) {
  const original = texto === null || texto === undefined ? '' : String(texto);
  const curp = normalizar(original);
  const r = {
    entrada: original,
    curp,
    valido: false,
    errores: [],
    advertencias: [],
    fechaDeNacimiento: null,
    sexo: null,
    entidad: null,
    digitoEsperado: null,
  };
  if (curp !== original.trim() && curp.length > 0) {
    r.advertencias.push('Se quitaron espacios, guiones o puntos, o se pasaron letras a mayúsculas.');
  }
  if (curp.length === 0) {
    r.errores.push(error('VACIO', 'No se escribió ninguna CURP.'));
    return r;
  }
  const malas = posicionesInvalidas(curp, /[A-Z0-9]/);
  if (malas.length) {
    r.errores.push(error('CARACTERES', `Tiene caracteres que una CURP no usa: ${malas.join(', ')}. Sólo van letras sin Ñ (se escribe X) y números.`));
    return r;
  }
  if (curp.length !== 18) {
    r.errores.push(error('LONGITUD', `Tiene ${curp.length} caracteres; una CURP tiene 18.`));
    return r;
  }
  const est = (cond, msg) => { if (!cond) r.errores.push(error('ESTRUCTURA', msg)); };
  est(/[A-Z]/.test(curp[0]), `La posición 1 debe ser una letra (inicial del primer apellido); dice «${curp[0]}».`);
  est(/[AEIOUX]/.test(curp[1]), `La posición 2 debe ser una vocal o X (primera vocal interna del primer apellido); dice «${curp[1]}».`);
  est(/[A-Z]{2}/.test(curp.slice(2, 4)), `Las posiciones 3 y 4 deben ser letras; dicen «${curp.slice(2, 4)}».`);
  const fecha = curp.slice(4, 10);
  const fechaEsNumero = /^[0-9]{6}$/.test(fecha);
  est(fechaEsNumero, `Las posiciones 5 a 10 deben ser seis números con la fecha de nacimiento (AAMMDD); dicen «${fecha}».`);
  const sexo = curp[10];
  est(/[HMX]/.test(sexo), `La posición 11 es el sexo: H (hombre), M (mujer) o X; dice «${sexo}».`);
  const entidad = curp.slice(11, 13);
  est(Object.prototype.hasOwnProperty.call(ENTIDADES_CURP, entidad), `Las posiciones 12 y 13 deben ser la clave de una entidad federativa (por ejemplo DF, JC, NL) o NE si nació en el extranjero; dicen «${entidad}».`);
  est(/^[B-DF-HJ-NP-TV-Z]{3}$/.test(curp.slice(13, 16)), `Las posiciones 14 a 16 deben ser consonantes (las internas de apellidos y nombre); dicen «${curp.slice(13, 16)}».`);
  const diferenciador = curp[16];
  est(/[0-9A-Z]/.test(diferenciador), `La posición 17 debe ser un número o una letra; dice «${diferenciador}».`);
  est(/[0-9]/.test(curp[17]), `La posición 18 es el dígito verificador y debe ser un número; dice «${curp[17]}».`);

  if (fechaEsNumero) {
    const siglo = /[0-9]/.test(diferenciador) ? 1900 : 2000;
    const motivo = motivoDeFecha(fecha, [siglo]);
    if (motivo) {
      r.errores.push(error('FECHA', `La fecha de nacimiento no es válida. ${motivo}`));
    } else {
      const iso = `${siglo + Number(fecha.slice(0, 2))}-${fecha.slice(2, 4)}-${fecha.slice(4, 6)}`;
      const hoy = opciones.hoy || new Date().toISOString().slice(0, 10);
      if (iso > hoy) {
        r.errores.push(error('FECHA', `La fecha de nacimiento (${iso}) es posterior a hoy. La posición 17 indica el siglo: un número para nacidos antes de 2000 y una letra para nacidos desde 2000.`));
      } else {
        r.fechaDeNacimiento = iso;
      }
    }
  }
  if (sexo === 'H' || sexo === 'M') r.sexo = sexo;
  if (sexo === 'X') {
    r.sexo = 'X';
    r.advertencias.push('El sexo «X» es poco común en la CURP; verifique contra el documento.');
  }
  if (ENTIDADES_CURP[entidad]) r.entidad = ENTIDADES_CURP[entidad];

  if (r.errores.length === 0) {
    const esperado = digitoVerificadorCurp(curp.slice(0, 17));
    r.digitoEsperado = esperado;
    if (esperado !== curp[17]) {
      r.errores.push(error('DIGITO_VERIFICADOR', `El dígito verificador no coincide: con los primeros 17 caracteres debería ser «${esperado}» y dice «${curp[17]}». Casi siempre es un error de captura en alguna posición.`));
    }
  }
  if (PALABRAS_INCONVENIENTES_CURP.has(curp.slice(0, 4))) {
    r.advertencias.push(`Las letras «${curp.slice(0, 4)}» forman una palabra que RENAPO no asigna (cambia la segunda letra por X). Revise la captura.`);
  }
  r.valido = r.errores.length === 0;
  return r;
}

/**
 * Decide si el texto parece CURP (18 caracteres) o RFC, y lo valida.
 * @param {string} texto
 * @param {{hoy?: string}} [opciones]
 */
export function validar(texto, opciones = {}) {
  const n = normalizar(texto);
  if (n.length === 18) return { clase: 'curp', ...validarCurp(texto, opciones) };
  return { clase: 'rfc', ...validarRfc(texto) };
}

/**
 * Valida una lista (por ejemplo, una columna pegada de una hoja de cálculo).
 * Ignora renglones vacíos.
 * @param {string|string[]} lista texto con un RFC o CURP por renglón, o un arreglo.
 * @param {{hoy?: string}} [opciones]
 */
export function validarLista(lista, opciones = {}) {
  const renglones = Array.isArray(lista) ? lista : String(lista).split(/\r?\n|[,;\t]/);
  return renglones.map((x) => String(x).trim()).filter((x) => x.length > 0).map((x) => validar(x, opciones));
}
