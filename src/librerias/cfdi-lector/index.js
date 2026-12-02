// cfdi-lector: lee un CFDI (versiones 4.0 y 3.3) y lo entrega como datos.
// Sin dependencias. Corre en el navegador (con DOMParser) y en Node 18 o posterior (con un lector XML propio).
// No valida el sello ni consulta al SAT: lee lo que el XML dice.
// La versión de Python (python/src/cfdi_lector/__init__.py) da exactamente el mismo resultado: casos.json lo prueba.

export const VERSION = '0.1.0';

const NS = {
  cfd4: 'http://www.sat.gob.mx/cfd/4',
  cfd3: 'http://www.sat.gob.mx/cfd/3',
};

// ---------------------------------------------------------------------------------------------------------------
// Catálogos del SAT (Anexo 20, catCFDI.xsd): sólo los que sirven para describir un comprobante.
// ---------------------------------------------------------------------------------------------------------------

export const catalogos = {
  tipoDeComprobante: { I: 'Ingreso', E: 'Egreso', T: 'Traslado', N: 'Nómina', P: 'Pago' },
  impuesto: { '001': 'ISR', '002': 'IVA', '003': 'IEPS' },
  metodoPago: { PUE: 'Pago en una sola exhibición', PPD: 'Pago en parcialidades o diferido' },
  formaPago: {
    '01': 'Efectivo', '02': 'Cheque nominativo', '03': 'Transferencia electrónica de fondos', '04': 'Tarjeta de crédito',
    '05': 'Monedero electrónico', '06': 'Dinero electrónico', '08': 'Vales de despensa', '12': 'Dación en pago',
    '13': 'Pago por subrogación', '14': 'Pago por consignación', '15': 'Condonación', '17': 'Compensación',
    '23': 'Novación', '24': 'Confusión', '25': 'Remisión de deuda', '26': 'Prescripción o caducidad',
    '27': 'A satisfacción del acreedor', '28': 'Tarjeta de débito', '29': 'Tarjeta de servicios',
    '30': 'Aplicación de anticipos', '31': 'Intermediario pagos', '99': 'Por definir',
  },
  usoCFDI: {
    G01: 'Adquisición de mercancías', G02: 'Devoluciones, descuentos o bonificaciones', G03: 'Gastos en general',
    I01: 'Construcciones', I02: 'Mobiliario y equipo de oficina por inversiones', I03: 'Equipo de transporte',
    I04: 'Equipo de cómputo y accesorios', I05: 'Dados, troqueles, moldes, matrices y herramental',
    I06: 'Comunicaciones telefónicas', I07: 'Comunicaciones satelitales', I08: 'Otra maquinaria y equipo',
    D01: 'Honorarios médicos, dentales y gastos hospitalarios', D02: 'Gastos médicos por incapacidad o discapacidad',
    D03: 'Gastos funerales', D04: 'Donativos',
    D05: 'Intereses reales efectivamente pagados por créditos hipotecarios (casa habitación)',
    D06: 'Aportaciones voluntarias al SAR', D07: 'Primas por seguros de gastos médicos',
    D08: 'Gastos de transportación escolar obligatoria',
    D09: 'Depósitos en cuentas para el ahorro, primas que tengan como base planes de pensiones',
    D10: 'Pagos por servicios educativos (colegiaturas)', P01: 'Por definir', S01: 'Sin efectos fiscales',
    CP01: 'Pagos', CN01: 'Nómina',
  },
  tipoRelacion: {
    '01': 'Nota de crédito de los documentos relacionados', '02': 'Nota de débito de los documentos relacionados',
    '03': 'Devolución de mercancía sobre facturas o traslados previos', '04': 'Sustitución de los CFDI previos',
    '05': 'Traslados de mercancías facturados previamente', '06': 'Factura generada por los traslados previos',
    '07': 'CFDI por aplicación de anticipo', '08': 'Factura generada por pagos en parcialidades',
    '09': 'Factura generada por pagos diferidos',
  },
  regimenFiscal: {
    '601': 'General de Ley Personas Morales', '603': 'Personas Morales con Fines no Lucrativos',
    '605': 'Sueldos y Salarios e Ingresos Asimilados a Salarios', '606': 'Arrendamiento',
    '607': 'Régimen de Enajenación o Adquisición de Bienes', '608': 'Demás ingresos', '609': 'Consolidación',
    '610': 'Residentes en el Extranjero sin Establecimiento Permanente en México',
    '611': 'Ingresos por Dividendos (socios y accionistas)',
    '612': 'Personas Físicas con Actividades Empresariales y Profesionales', '614': 'Ingresos por intereses',
    '615': 'Régimen de los ingresos por obtención de premios', '616': 'Sin obligaciones fiscales',
    '620': 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos', '621': 'Incorporación Fiscal',
    '622': 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', '623': 'Opcional para Grupos de Sociedades',
    '624': 'Coordinados',
    '625': 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',
    '626': 'Régimen Simplificado de Confianza', '628': 'Hidrocarburos',
    '629': 'De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales',
    '630': 'Enajenación de acciones en bolsa de valores',
  },
  objetoImp: {
    '01': 'No objeto de impuesto', '02': 'Sí objeto de impuesto',
    '03': 'Sí objeto del impuesto y no obligado al desglose', '04': 'Sí objeto del impuesto y no causa impuesto',
    '05': 'Sí objeto del impuesto, IVA crédito PODEBI', '06': 'Sí objeto del IVA, no traslado IVA',
    '07': 'No traslado del IVA, sí desglose IEPS', '08': 'No traslado del IVA, no desglose IEPS',
  },
};

/** Devuelve «clave descripción» (o sólo la clave si no está en el catálogo). */
export function describir(catalogo, clave) {
  if (clave === null || clave === undefined || clave === '') return '';
  const nombre = (catalogos[catalogo] || {})[clave];
  return nombre ? `${clave} ${nombre}` : String(clave);
}

// ---------------------------------------------------------------------------------------------------------------
// De bytes a texto
// ---------------------------------------------------------------------------------------------------------------

function decodificar(entrada, avisos) {
  if (typeof entrada === 'string') return entrada.charCodeAt(0) === 0xfeff ? entrada.slice(1) : entrada;
  let bytes;
  if (entrada instanceof ArrayBuffer) bytes = new Uint8Array(entrada);
  else if (ArrayBuffer.isView(entrada)) bytes = new Uint8Array(entrada.buffer, entrada.byteOffset, entrada.byteLength);
  else {
    aviso(avisos, 'ENTRADA_INVALIDA', 'La entrada no es texto ni bytes; se esperaba el contenido del XML.', '');
    return '';
  }
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return utf8(bytes.subarray(3), avisos);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  let cabeza = '';
  for (let i = 0; i < Math.min(bytes.length, 200); i++) cabeza += String.fromCharCode(bytes[i]);
  const m = /encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(cabeza);
  const declarada = m ? m[1].toLowerCase() : 'utf-8';
  if (['iso-8859-1', 'latin1', 'latin-1', 'windows-1252', 'cp1252', 'iso8859-1'].includes(declarada)) {
    return new TextDecoder('windows-1252').decode(bytes);
  }
  if (declarada !== 'utf-8' && declarada !== 'utf8') {
    aviso(avisos, 'CODIFICACION', `El XML declara la codificación «${declarada}»; se leyó como UTF-8.`, '');
  }
  return utf8(bytes, avisos);
}

function utf8(bytes, avisos) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    aviso(avisos, 'CODIFICACION', 'El archivo dice ser UTF-8 pero trae caracteres de otra codificación; se leyó como Windows-1252 (los acentos pueden verse distintos).', '');
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Lector XML. Nodo: { nombre, prefijo, ns, atributos: {nombreLocal: valor}, hijos: [], texto }
// ---------------------------------------------------------------------------------------------------------------

const ENTIDADES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decodificarEntidades(s, avisos) {
  if (s.indexOf('&') === -1) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (todo, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (cp > 0 && cp <= 0x10ffff) return String.fromCodePoint(cp);
      return todo;
    }
    if (Object.prototype.hasOwnProperty.call(ENTIDADES, e)) return ENTIDADES[e];
    aviso(avisos, 'ENTIDAD_DESCONOCIDA', `La entidad «&${e};» no es de XML; se dejó tal cual.`, '');
    return todo;
  });
}

const ESPACIO = /\s/;

/** Lector XML mínimo y tolerante: nunca lanza; si algo no cuadra, lo anota en avisos y sigue. */
function parsearPropio(texto, avisos) {
  const documento = { nombre: '#documento', prefijo: '', ns: null, atributos: {}, decl: {}, hijos: [], texto: '' };
  const pila = [documento];
  const n = texto.length;
  let i = 0;
  let malFormado = false;
  const marcarMal = (mensaje) => {
    if (!malFormado) aviso(avisos, 'XML_MAL_FORMADO', mensaje, '');
    malFormado = true;
  };
  const agregarTexto = (t) => {
    const cima = pila[pila.length - 1];
    if (cima !== documento) cima.texto += t;
  };
  while (i < n) {
    const lt = texto.indexOf('<', i);
    if (lt === -1) {
      agregarTexto(decodificarEntidades(texto.slice(i), avisos));
      break;
    }
    if (lt > i) agregarTexto(decodificarEntidades(texto.slice(i, lt), avisos));
    if (texto.startsWith('<!--', lt)) {
      const f = texto.indexOf('-->', lt + 4);
      i = f === -1 ? n : f + 3;
      continue;
    }
    if (texto.startsWith('<![CDATA[', lt)) {
      const f = texto.indexOf(']]>', lt + 9);
      agregarTexto(texto.slice(lt + 9, f === -1 ? n : f));
      i = f === -1 ? n : f + 3;
      continue;
    }
    if (texto.startsWith('<?', lt)) {
      const f = texto.indexOf('?>', lt + 2);
      i = f === -1 ? n : f + 2;
      continue;
    }
    if (texto.startsWith('<!', lt)) {
      let j = lt + 2;
      let prof = 0;
      while (j < n) {
        const c = texto[j];
        if (c === '[') prof++;
        else if (c === ']') prof--;
        else if (c === '>' && prof <= 0) break;
        j++;
      }
      aviso(avisos, 'DOCTYPE_IGNORADO', 'El XML trae una declaración <!DOCTYPE>; se ignoró (un CFDI no la lleva y sus entidades no se expanden).', '');
      i = j + 1;
      continue;
    }
    if (texto[lt + 1] === '/') {
      const f = texto.indexOf('>', lt);
      const nombre = texto.slice(lt + 2, f === -1 ? n : f).trim();
      i = f === -1 ? n : f + 1;
      let k = pila.length - 1;
      while (k > 0 && pila[k].qname !== nombre) k--;
      if (k === 0) {
        marcarMal(`Hay una etiqueta de cierre </${nombre}> sin su apertura.`);
        continue;
      }
      if (k !== pila.length - 1) marcarMal(`La etiqueta <${pila[pila.length - 1].qname}> no se cerró antes de </${nombre}>.`);
      pila.length = k;
      continue;
    }
    // Etiqueta de apertura
    let j = lt + 1;
    while (j < n && !ESPACIO.test(texto[j]) && texto[j] !== '>' && texto[j] !== '/') j++;
    const qname = texto.slice(lt + 1, j);
    if (!qname) {
      agregarTexto('<');
      i = lt + 1;
      marcarMal('Hay un «<» suelto que no abre ninguna etiqueta.');
      continue;
    }
    const crudos = [];
    let cerrada = false;
    let terminada = false;
    while (j < n) {
      while (j < n && ESPACIO.test(texto[j])) j++;
      if (texto[j] === '>') { j++; terminada = true; break; }
      if (texto[j] === '/' && texto[j + 1] === '>') { j += 2; cerrada = true; terminada = true; break; }
      if (texto[j] === '/') { j++; continue; }
      const a0 = j;
      while (j < n && !ESPACIO.test(texto[j]) && texto[j] !== '=' && texto[j] !== '>' && !(texto[j] === '/' && texto[j + 1] === '>')) j++;
      const nombreAttr = texto.slice(a0, j);
      while (j < n && ESPACIO.test(texto[j])) j++;
      if (texto[j] !== '=') {
        if (nombreAttr) {
          marcarMal(`El atributo «${nombreAttr}» de <${qname}> no tiene valor.`);
          crudos.push([nombreAttr, '']);
        }
        continue;
      }
      j++;
      while (j < n && ESPACIO.test(texto[j])) j++;
      const comilla = texto[j];
      let valor;
      if (comilla === '"' || comilla === "'") {
        const f = texto.indexOf(comilla, j + 1);
        if (f === -1) {
          marcarMal(`El valor del atributo «${nombreAttr}» de <${qname}> no cierra sus comillas.`);
          valor = texto.slice(j + 1);
          j = n;
        } else {
          valor = texto.slice(j + 1, f);
          j = f + 1;
        }
      } else {
        const v0 = j;
        while (j < n && !ESPACIO.test(texto[j]) && texto[j] !== '>') j++;
        valor = texto.slice(v0, j);
        marcarMal(`El valor del atributo «${nombreAttr}» de <${qname}> no va entre comillas.`);
      }
      crudos.push([nombreAttr, decodificarEntidades(valor.replace(/[\t\n\r]/g, ' '), avisos)]);
    }
    if (!terminada) marcarMal(`La etiqueta <${qname}> no termina con «>».`);
    const dp = qname.indexOf(':');
    const nodo = {
      nombre: dp === -1 ? qname : qname.slice(dp + 1),
      prefijo: dp === -1 ? '' : qname.slice(0, dp),
      qname,
      ns: null,
      atributos: {},
      decl: {},
      hijos: [],
      texto: '',
    };
    for (const [k, v] of crudos) {
      if (k === 'xmlns') nodo.decl[''] = v;
      else if (k.startsWith('xmlns:')) nodo.decl[k.slice(6)] = v;
      else {
        const p = k.indexOf(':');
        const local = p === -1 ? k : k.slice(p + 1);
        if (!Object.prototype.hasOwnProperty.call(nodo.atributos, local)) nodo.atributos[local] = v;
      }
    }
    pila[pila.length - 1].hijos.push(nodo);
    if (!cerrada) pila.push(nodo);
    i = j;
  }
  if (pila.length > 1) marcarMal(`El documento termina sin cerrar <${pila[pila.length - 1].qname}>.`);
  // Espacios de nombres, sin recursión (un XML muy anidado no desborda la pila).
  const cola = [[documento, {}]];
  while (cola.length) {
    const [nodo, mapa] = cola.pop();
    let propio = mapa;
    if (Object.keys(nodo.decl).length) propio = Object.assign({}, mapa, nodo.decl);
    if (nodo !== documento) nodo.ns = Object.prototype.hasOwnProperty.call(propio, nodo.prefijo) ? propio[nodo.prefijo] : null;
    for (const h of nodo.hijos) cola.push([h, propio]);
  }
  return documento;
}

function parsearNavegador(texto, avisos) {
  let doc;
  try {
    doc = new globalThis.DOMParser().parseFromString(texto, 'application/xml');
  } catch {
    return null;
  }
  if (!doc || !doc.documentElement || doc.getElementsByTagName('parsererror').length) return null;
  const convertir = (el) => {
    const nodo = {
      nombre: el.localName,
      prefijo: el.prefix || '',
      qname: el.nodeName,
      ns: el.namespaceURI,
      atributos: {},
      decl: {},
      hijos: [],
      texto: '',
    };
    for (const a of Array.from(el.attributes)) {
      if (a.name === 'xmlns' || a.name.startsWith('xmlns:')) continue;
      if (!Object.prototype.hasOwnProperty.call(nodo.atributos, a.localName)) nodo.atributos[a.localName] = a.value;
    }
    return nodo;
  };
  const raiz = convertir(doc.documentElement);
  const pila = [[doc.documentElement, raiz]];
  while (pila.length) {
    const [el, nodo] = pila.pop();
    for (const c of Array.from(el.childNodes)) {
      if (c.nodeType === 1) {
        const h = convertir(c);
        nodo.hijos.push(h);
        pila.push([c, h]);
      } else if (c.nodeType === 3 || c.nodeType === 4) {
        nodo.texto += c.nodeValue;
      }
    }
  }
  void avisos;
  return { nombre: '#documento', prefijo: '', ns: null, atributos: {}, decl: {}, hijos: [raiz], texto: '' };
}

function parsear(texto, avisos, lector) {
  const usarNavegador = lector !== 'propio' && typeof globalThis.DOMParser === 'function' && !/<!DOCTYPE|<!ENTITY/i.test(texto);
  if (usarNavegador) {
    const doc = parsearNavegador(texto, avisos);
    if (doc) return doc;
  }
  return parsearPropio(texto, avisos);
}

// ---------------------------------------------------------------------------------------------------------------
// Utilidades sobre el árbol
// ---------------------------------------------------------------------------------------------------------------

function aviso(avisos, codigo, mensaje, ruta) {
  avisos.push({ codigo, mensaje, ruta: ruta || '' });
}

function hijos(nodo, nombre) {
  if (!nodo) return [];
  const exactos = nodo.hijos.filter((h) => h.nombre === nombre);
  if (exactos.length) return exactos;
  const bajo = nombre.toLowerCase();
  return nodo.hijos.filter((h) => h.nombre.toLowerCase() === bajo);
}

function hijo(nodo, nombre) {
  return hijos(nodo, nombre)[0] || null;
}

function attr(nodo, nombre) {
  if (!nodo) return null;
  let v = Object.prototype.hasOwnProperty.call(nodo.atributos, nombre) ? nodo.atributos[nombre] : undefined;
  if (v === undefined) {
    const bajo = nombre.toLowerCase();
    for (const k of Object.keys(nodo.atributos)) {
      if (k.toLowerCase() === bajo) { v = nodo.atributos[k]; break; }
    }
  }
  if (v === undefined) return null;
  return v.trim();
}

const NUMERO = /^-?\d+(\.\d+)?$/;
const NUMERO_PUNTO = /^-?\d*\.\d+$/;

/** Convierte el texto de un monto a número y a millonésimas exactas (BigInt). */
function monto(nodo, nombre, ruta, avisos) {
  const s = attr(nodo, nombre);
  if (s === null || s === '') return { n: null, m: null };
  let limpio = s;
  if (!NUMERO.test(limpio)) {
    const sinFormato = s.replace(/[\s,$]/g, '');
    if (NUMERO.test(sinFormato) || NUMERO_PUNTO.test(sinFormato)) {
      limpio = NUMERO_PUNTO.test(sinFormato) && !NUMERO.test(sinFormato) ? sinFormato.replace(/^(-?)\./, '$10.') : sinFormato;
      aviso(avisos, 'MONTO_CON_FORMATO', `«${s}» trae signos o separadores que el estándar no admite; se leyó como ${limpio}.`, `${ruta}/@${nombre}`);
    } else {
      aviso(avisos, 'MONTO_INVALIDO', `«${s}» no es un número; se dejó vacío.`, `${ruta}/@${nombre}`);
      return { n: null, m: null };
    }
  }
  return { n: Number(limpio), m: aMillonesimas(limpio) };
}

function aMillonesimas(s) {
  const neg = s[0] === '-';
  const t = neg ? s.slice(1) : s;
  const punto = t.indexOf('.');
  const entero = punto === -1 ? t : t.slice(0, punto);
  const dec = punto === -1 ? '' : t.slice(punto + 1);
  let v = BigInt(entero || '0') * 1000000n + BigInt((dec + '000000').slice(0, 6));
  if (dec.length > 6 && dec[6] >= '5') v += 1n;
  return neg ? -v : v;
}

function deMillonesimas(m) {
  return Number(m) / 1e6;
}

function n(nodo, nombre, ruta, avisos) {
  return monto(nodo, nombre, ruta, avisos).n;
}

function entero(nodo, nombre, ruta, avisos) {
  const s = attr(nodo, nombre);
  if (s === null || s === '') return null;
  if (!/^-?\d+$/.test(s)) {
    aviso(avisos, 'MONTO_INVALIDO', `«${s}» no es un número entero; se dejó vacío.`, `${ruta}/@${nombre}`);
    return null;
  }
  return Number(s);
}

/** Tasa como texto de porcentaje sin ceros de sobra: 0.160000 -> «16», 0.106667 -> «10.6667». */
function tasaComoPorcentaje(m) {
  if (m === null) return '';
  const neg = m < 0n;
  const a = neg ? -m : m;
  const ent = a / 10000n;
  let dec = (a % 10000n).toString().padStart(4, '0').replace(/0+$/, '');
  return (neg ? '-' : '') + ent.toString() + (dec ? '.' + dec : '');
}

// ---------------------------------------------------------------------------------------------------------------
// Lectura del comprobante
// ---------------------------------------------------------------------------------------------------------------

function impuestosDe(nodoImpuestos, ruta, avisos, sufijo) {
  // sufijo: '' (comprobante y concepto), 'DR' (documento relacionado), 'P' (pago)
  const traslados = [];
  const retenciones = [];
  if (!nodoImpuestos) return { traslados, retenciones };
  hijos(hijo(nodoImpuestos, 'Traslados' + sufijo), 'Traslado' + sufijo).forEach((t, k) => {
    const r = `${ruta}/Traslados${sufijo}/Traslado${sufijo}[${k + 1}]`;
    const base = monto(t, 'Base' + sufijo, r, avisos);
    const tasa = monto(t, 'TasaOCuota' + sufijo, r, avisos);
    const imp = monto(t, 'Importe' + sufijo, r, avisos);
    traslados.push({
      base: base.n,
      impuesto: attr(t, 'Impuesto' + sufijo),
      tipoFactor: attr(t, 'TipoFactor' + sufijo),
      tasaOCuota: tasa.n,
      importe: imp.n,
      _m: { base: base.m, tasa: tasa.m, importe: imp.m },
    });
  });
  hijos(hijo(nodoImpuestos, 'Retenciones' + sufijo), 'Retencion' + sufijo).forEach((t, k) => {
    const r = `${ruta}/Retenciones${sufijo}/Retencion${sufijo}[${k + 1}]`;
    const base = monto(t, 'Base' + sufijo, r, avisos);
    const tasa = monto(t, 'TasaOCuota' + sufijo, r, avisos);
    const imp = monto(t, 'Importe' + sufijo, r, avisos);
    retenciones.push({
      base: base.n,
      impuesto: attr(t, 'Impuesto' + sufijo),
      tipoFactor: attr(t, 'TipoFactor' + sufijo),
      tasaOCuota: tasa.n,
      importe: imp.n,
      _m: { base: base.m, tasa: tasa.m, importe: imp.m },
    });
  });
  return { traslados, retenciones };
}

function limpiarInternos(lista) {
  for (const x of lista) delete x._m;
  return lista;
}

const IMPUESTO_POR_NOMBRE = { ISR: '001', IVA: '002', IEPS: '003' };

function claveImpuesto(v) {
  if (v === null) return null;
  return IMPUESTO_POR_NOMBRE[v.toUpperCase()] || v;
}

const UUID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const TIPOS_VIEJOS = { ingreso: 'I', egreso: 'E', traslado: 'T' };

function vacio() {
  return {
    ok: false,
    version: null,
    tipoDeComprobante: null,
    serie: null,
    folio: null,
    fecha: null,
    formaPago: null,
    metodoPago: null,
    condicionesDePago: null,
    moneda: null,
    tipoCambio: null,
    exportacion: null,
    lugarExpedicion: null,
    noCertificado: null,
    subTotal: null,
    descuento: null,
    total: null,
    informacionGlobal: null,
    emisor: null,
    receptor: null,
    relacionados: [],
    conceptos: [],
    impuestos: null,
    timbre: null,
    pagos: null,
    nomina: null,
    impuestosLocales: null,
    complementos: [],
    addenda: false,
    resumen: null,
    avisos: [],
  };
}

/**
 * Lee un CFDI y devuelve sus datos. Nunca lanza: lo que no pudo leer lo anota en `avisos`.
 * @param {string|ArrayBuffer|Uint8Array} entrada  el contenido del XML (texto o bytes)
 * @param {{lector?: 'propio'|'navegador'}} [opciones]
 */
export function leerCfdi(entrada, opciones = {}) {
  const r = vacio();
  const avisos = r.avisos;
  try {
    leer(entrada, opciones, r, avisos);
  } catch (e) {
    aviso(avisos, 'ERROR_INTERNO', `No se pudo terminar de leer el XML (${e && e.message ? e.message : e}); se devuelve lo leído hasta ahí.`, '');
  }
  // Quita los campos internos (BigInt) aunque la lectura se haya cortado: el resultado siempre se puede pasar a JSON.
  for (const k of r.conceptos) {
    limpiarInternos(k.traslados || []);
    limpiarInternos(k.retenciones || []);
  }
  if (r.nomina) delete r.nomina._isr;
  if (r.impuestosLocales) {
    delete r.impuestosLocales._tras;
    delete r.impuestosLocales._ret;
  }
  return r;
}

function leer(entrada, opciones, r, avisos) {
  const texto = decodificar(entrada, avisos);
  if (!texto.trim()) {
    aviso(avisos, 'VACIO', 'El archivo está vacío.', '');
    return;
  }
  const doc = parsear(texto, avisos, opciones.lector);
  const c = doc.hijos[0];
  if (!c) {
    aviso(avisos, 'NO_ES_XML', 'No se encontró ningún elemento XML en el archivo.', '');
    return;
  }
  if (c.nombre !== 'Comprobante') {
    const que = c.nombre === 'Retenciones'
      ? 'es un CFDI de retenciones e información de pagos, que tiene otra estructura'
      : 'no es un CFDI de ingreso, egreso, traslado, nómina o pago';
    aviso(avisos, 'NO_ES_CFDI', `La raíz del documento es <${c.qname}>, no <Comprobante>: ${que}.`, '');
    return;
  }
  r.ok = true;
  const R = 'Comprobante';
  r.version = attr(c, 'Version');
  if (r.version !== '4.0' && r.version !== '3.3') {
    aviso(avisos, 'VERSION_NO_SOPORTADA', `La versión del CFDI es «${r.version ?? 'sin versión'}»; esta biblioteca lee 4.0 y 3.3. Se leyó lo que coincide con esa estructura.`, `${R}/@Version`);
  }
  const nsEsperado = r.version === '3.3' ? NS.cfd3 : r.version === '4.0' ? NS.cfd4 : null;
  if (nsEsperado && c.ns !== nsEsperado) {
    aviso(avisos, 'ESPACIO_DE_NOMBRES', `El espacio de nombres del comprobante es «${c.ns ?? 'ninguno'}» y para la versión ${r.version} debería ser «${nsEsperado}».`, R);
  }

  let tipo = attr(c, 'TipoDeComprobante');
  if (tipo && TIPOS_VIEJOS[tipo.toLowerCase()]) tipo = TIPOS_VIEJOS[tipo.toLowerCase()];
  r.tipoDeComprobante = tipo;
  if (!tipo) aviso(avisos, 'FALTA_DATO', 'El comprobante no dice su tipo (TipoDeComprobante).', `${R}/@TipoDeComprobante`);
  else if (!catalogos.tipoDeComprobante[tipo]) aviso(avisos, 'CLAVE_DESCONOCIDA', `El tipo de comprobante «${tipo}» no está en el catálogo (I, E, T, N, P).`, `${R}/@TipoDeComprobante`);

  r.serie = attr(c, 'Serie');
  r.folio = attr(c, 'Folio');
  r.fecha = attr(c, 'Fecha');
  if (!r.fecha) aviso(avisos, 'FALTA_DATO', 'El comprobante no trae fecha.', `${R}/@Fecha`);
  else if (!FECHA.test(r.fecha)) aviso(avisos, 'FECHA_INVALIDA', `La fecha «${r.fecha}» no tiene la forma AAAA-MM-DDThh:mm:ss.`, `${R}/@Fecha`);
  r.formaPago = attr(c, 'FormaPago');
  r.metodoPago = attr(c, 'MetodoPago');
  r.condicionesDePago = attr(c, 'CondicionesDePago');
  r.moneda = attr(c, 'Moneda');
  r.tipoCambio = n(c, 'TipoCambio', R, avisos);
  r.exportacion = attr(c, 'Exportacion');
  r.lugarExpedicion = attr(c, 'LugarExpedicion');
  r.noCertificado = attr(c, 'NoCertificado');
  const subTotal = monto(c, 'SubTotal', R, avisos);
  const descuento = monto(c, 'Descuento', R, avisos);
  const total = monto(c, 'Total', R, avisos);
  r.subTotal = subTotal.n;
  r.descuento = descuento.n;
  r.total = total.n;
  if (r.subTotal === null) aviso(avisos, 'FALTA_DATO', 'El comprobante no trae subtotal legible.', `${R}/@SubTotal`);
  if (r.total === null) aviso(avisos, 'FALTA_DATO', 'El comprobante no trae total legible.', `${R}/@Total`);

  const ig = hijo(c, 'InformacionGlobal');
  if (ig) r.informacionGlobal = { periodicidad: attr(ig, 'Periodicidad'), meses: attr(ig, 'Meses'), anio: attr(ig, 'Año') };

  const em = hijo(c, 'Emisor');
  if (em) {
    r.emisor = {
      rfc: (attr(em, 'Rfc') || '').toUpperCase() || null,
      nombre: attr(em, 'Nombre'),
      regimenFiscal: attr(em, 'RegimenFiscal') ?? attr(hijo(em, 'RegimenFiscal'), 'Regimen'),
      facAtrAdquirente: attr(em, 'FacAtrAdquirente'),
    };
  } else aviso(avisos, 'FALTA_DATO', 'El comprobante no trae emisor.', `${R}/Emisor`);
  const re = hijo(c, 'Receptor');
  if (re) {
    r.receptor = {
      rfc: (attr(re, 'Rfc') || '').toUpperCase() || null,
      nombre: attr(re, 'Nombre'),
      usoCFDI: attr(re, 'UsoCFDI'),
      regimenFiscalReceptor: attr(re, 'RegimenFiscalReceptor'),
      domicilioFiscalReceptor: attr(re, 'DomicilioFiscalReceptor'),
      residenciaFiscal: attr(re, 'ResidenciaFiscal'),
      numRegIdTrib: attr(re, 'NumRegIdTrib'),
    };
  } else aviso(avisos, 'FALTA_DATO', 'El comprobante no trae receptor.', `${R}/Receptor`);

  for (const cr of hijos(c, 'CfdiRelacionados')) {
    const tr = attr(cr, 'TipoRelacion');
    for (const u of hijos(cr, 'CfdiRelacionado')) r.relacionados.push({ tipoRelacion: tr, uuid: (attr(u, 'UUID') || '').toUpperCase() || null });
  }

  // Conceptos
  const conceptosInternos = [];
  hijos(hijo(c, 'Conceptos'), 'Concepto').forEach((k, idx) => {
    const ruta = `${R}/Conceptos/Concepto[${idx + 1}]`;
    const imp = impuestosDe(hijo(k, 'Impuestos'), `${ruta}/Impuestos`, avisos, '');
    const terceros = hijo(k, 'ACuentaTerceros');
    const predial = hijos(k, 'CuentaPredial').map((p) => attr(p, 'Numero')).filter((x) => x !== null);
    conceptosInternos.push(imp);
    r.conceptos.push({
      claveProdServ: attr(k, 'ClaveProdServ'),
      noIdentificacion: attr(k, 'NoIdentificacion'),
      cantidad: n(k, 'Cantidad', ruta, avisos),
      claveUnidad: attr(k, 'ClaveUnidad'),
      unidad: attr(k, 'Unidad'),
      descripcion: attr(k, 'Descripcion'),
      valorUnitario: n(k, 'ValorUnitario', ruta, avisos),
      importe: n(k, 'Importe', ruta, avisos),
      descuento: n(k, 'Descuento', ruta, avisos),
      objetoImp: attr(k, 'ObjetoImp'),
      traslados: imp.traslados.map((t) => ({ ...t, impuesto: claveImpuesto(t.impuesto) })),
      retenciones: imp.retenciones.map((t) => ({ ...t, impuesto: claveImpuesto(t.impuesto) })),
      cuentaPredial: predial,
      informacionAduanera: hijos(k, 'InformacionAduanera').map((a) => attr(a, 'NumeroPedimento')).filter((x) => x !== null),
      aCuentaTerceros: terceros
        ? {
            rfc: attr(terceros, 'RfcACuentaTerceros'),
            nombre: attr(terceros, 'NombreACuentaTerceros'),
            regimenFiscal: attr(terceros, 'RegimenFiscalACuentaTerceros'),
            domicilioFiscal: attr(terceros, 'DomicilioFiscalACuentaTerceros'),
          }
        : null,
    });
  });
  if (!r.conceptos.length) aviso(avisos, 'FALTA_DATO', 'El comprobante no trae conceptos.', `${R}/Conceptos`);

  // Impuestos del comprobante
  const nodoImp = hijo(c, 'Impuestos');
  let impC = null;
  if (nodoImp) {
    impC = impuestosDe(nodoImp, `${R}/Impuestos`, avisos, '');
    const tt = monto(nodoImp, 'TotalImpuestosTrasladados', `${R}/Impuestos`, avisos);
    const tr = monto(nodoImp, 'TotalImpuestosRetenidos', `${R}/Impuestos`, avisos);
    impC.totalTrasladados = tt;
    impC.totalRetenidos = tr;
  }

  // Complementos
  let tfd = null;
  let pagos = null;
  const nominas = [];
  let locales = null;
  for (const comp of hijos(c, 'Complemento')) {
    for (const h of comp.hijos) {
      r.complementos.push(h.nombre);
      if (h.nombre === 'TimbreFiscalDigital' && !tfd) tfd = h;
      else if (h.nombre === 'Pagos' && !pagos) pagos = h;
      else if (h.nombre === 'Nomina') nominas.push(h);
      else if (h.nombre === 'ImpuestosLocales' && !locales) locales = h;
    }
  }
  r.addenda = hijos(c, 'Addenda').length > 0;

  if (tfd) {
    const uuid = (attr(tfd, 'UUID') || '').toUpperCase();
    r.timbre = {
      version: attr(tfd, 'Version'),
      uuid: uuid || null,
      fechaTimbrado: attr(tfd, 'FechaTimbrado'),
      rfcProvCertif: attr(tfd, 'RfcProvCertif'),
      noCertificadoSAT: attr(tfd, 'NoCertificadoSAT'),
    };
    if (!uuid) aviso(avisos, 'FALTA_DATO', 'El timbre fiscal digital no trae UUID.', `${R}/Complemento/TimbreFiscalDigital/@UUID`);
    else if (!UUID.test(uuid)) aviso(avisos, 'UUID_INVALIDO', `El UUID «${uuid}» no tiene la forma de un folio fiscal (8-4-4-4-12 caracteres hexadecimales).`, `${R}/Complemento/TimbreFiscalDigital/@UUID`);
  } else {
    aviso(avisos, 'SIN_TIMBRE', 'El XML no trae el timbre fiscal digital: no tiene folio fiscal (UUID). Puede ser un borrador o un comprobante sin timbrar.', `${R}/Complemento`);
  }

  if (pagos) r.pagos = leerPagos(pagos, `${R}/Complemento/Pagos`, avisos);
  if (nominas.length) {
    r.nomina = leerNomina(nominas[0], `${R}/Complemento/Nomina`, avisos);
    if (nominas.length > 1) aviso(avisos, 'VARIAS_NOMINAS', `El comprobante trae ${nominas.length} complementos de nómina; se leyó el primero.`, `${R}/Complemento`);
  }
  if (locales) r.impuestosLocales = leerLocales(locales, `${R}/Complemento/ImpuestosLocales`, avisos);

  // Resumen de impuestos en millonésimas exactas
  const ivaPorTasa = {};
  let iva = 0n;
  let ivaExentoBase = 0n;
  let hayExento = false;
  let ieps = 0n;
  let isrRet = 0n;
  let ivaRet = 0n;
  let iepsRet = 0n;
  let totTras = 0n;
  let totRet = 0n;
  const fuenteTras = impC ? impC.traslados : conceptosInternos.flatMap((x) => x.traslados);
  const fuenteRet = impC ? impC.retenciones : conceptosInternos.flatMap((x) => x.retenciones);
  if (!impC && (fuenteTras.length || fuenteRet.length)) {
    aviso(avisos, 'IMPUESTOS_SIN_RESUMEN', 'El comprobante no trae el nodo Impuestos con los totales; el resumen se sumó de los conceptos.', `${R}/Impuestos`);
  }
  for (const t of fuenteTras) {
    const clave = claveImpuesto(t.impuesto);
    const importe = t._m.importe ?? 0n;
    if (clave === '002') {
      if ((t.tipoFactor || '').toLowerCase() === 'exento') {
        hayExento = true;
        ivaExentoBase += t._m.base ?? 0n;
        continue;
      }
      const tasa = tasaComoPorcentaje(t._m.tasa);
      if (!ivaPorTasa[tasa]) ivaPorTasa[tasa] = { base: 0n, importe: 0n };
      ivaPorTasa[tasa].base += t._m.base ?? 0n;
      ivaPorTasa[tasa].importe += importe;
      iva += importe;
    } else if (clave === '003') ieps += importe;
    totTras += importe;
  }
  for (const t of fuenteRet) {
    const clave = claveImpuesto(t.impuesto);
    const importe = t._m.importe ?? 0n;
    if (clave === '001') isrRet += importe;
    else if (clave === '002') ivaRet += importe;
    else if (clave === '003') iepsRet += importe;
    totRet += importe;
  }
  if (impC) {
    if (impC.totalTrasladados.m !== null) totTras = impC.totalTrasladados.m;
    if (impC.totalRetenidos.m !== null) totRet = impC.totalRetenidos.m;
  }
  let isrNomina = 0n;
  if (r.nomina) isrNomina = r.nomina._isr;
  const locTras = r.impuestosLocales ? r.impuestosLocales._tras : 0n;
  const locRet = r.impuestosLocales ? r.impuestosLocales._ret : 0n;

  const porTasa = {};
  for (const k of Object.keys(ivaPorTasa)) porTasa[k] = { base: deMillonesimas(ivaPorTasa[k].base), importe: deMillonesimas(ivaPorTasa[k].importe) };
  r.resumen = {
    ivaTrasladado: deMillonesimas(iva),
    ivaPorTasa: porTasa,
    ivaExentoBase: hayExento ? deMillonesimas(ivaExentoBase) : null,
    iepsTrasladado: deMillonesimas(ieps),
    isrRetenido: deMillonesimas(isrRet + isrNomina),
    ivaRetenido: deMillonesimas(ivaRet),
    iepsRetenido: deMillonesimas(iepsRet),
    impuestosLocalesTrasladados: deMillonesimas(locTras),
    impuestosLocalesRetenidos: deMillonesimas(locRet),
    totalTrasladados: deMillonesimas(totTras),
    totalRetenidos: deMillonesimas(totRet),
  };

  // ¿Cuadra el total?
  if (subTotal.m !== null && total.m !== null) {
    const esperado = subTotal.m - (descuento.m ?? 0n) + totTras - totRet + locTras - locRet;
    const diferencia = esperado > total.m ? esperado - total.m : total.m - esperado;
    const tolerancia = 10000n + 5000n * BigInt(r.conceptos.length);
    if (diferencia > tolerancia) {
      aviso(avisos, 'TOTAL_NO_CUADRA', `El total dice ${total.n} y la suma de subtotal, descuento e impuestos da ${deMillonesimas(esperado)}.`, `${R}/@Total`);
    }
  }

  if (impC) {
    r.impuestos = {
      totalTrasladados: impC.totalTrasladados.n,
      totalRetenidos: impC.totalRetenidos.n,
      traslados: limpiarInternos(impC.traslados).map((t) => ({ base: t.base, impuesto: claveImpuesto(t.impuesto), tipoFactor: t.tipoFactor, tasaOCuota: t.tasaOCuota, importe: t.importe })),
      retenciones: limpiarInternos(impC.retenciones).map((t) => ({ impuesto: claveImpuesto(t.impuesto), importe: t.importe })),
    };
  }
  for (const k of r.conceptos) {
    limpiarInternos(k.traslados);
    limpiarInternos(k.retenciones);
  }
  if (r.nomina) delete r.nomina._isr;
  if (r.impuestosLocales) {
    delete r.impuestosLocales._tras;
    delete r.impuestosLocales._ret;
  }
}

function leerPagos(p, R, avisos) {
  const version = attr(p, 'Version');
  const tot = hijo(p, 'Totales');
  const res = {
    version,
    totales: null,
    montoTotal: null,
    pagos: [],
  };
  if (tot) {
    const campos = ['TotalRetencionesIVA', 'TotalRetencionesISR', 'TotalRetencionesIEPS', 'TotalTrasladosBaseIVA16', 'TotalTrasladosImpuestoIVA16',
      'TotalTrasladosBaseIVA8', 'TotalTrasladosImpuestoIVA8', 'TotalTrasladosBaseIVA0', 'TotalTrasladosImpuestoIVA0', 'TotalTrasladosBaseIVAExento', 'MontoTotalPagos'];
    res.totales = {};
    for (const k of campos) res.totales[k[0].toLowerCase() + k.slice(1)] = n(tot, k, `${R}/Totales`, avisos);
  }
  let sumaMxn = 0n;
  let sumable = true;
  hijos(p, 'Pago').forEach((pg, i) => {
    const ruta = `${R}/Pago[${i + 1}]`;
    const m = monto(pg, 'Monto', ruta, avisos);
    const monedaP = attr(pg, 'MonedaP');
    const tc = monto(pg, 'TipoCambioP', ruta, avisos);
    if (m.m === null) sumable = false;
    else if (!monedaP || monedaP === 'MXN') sumaMxn += m.m;
    else if (tc.m !== null) sumaMxn += (m.m * tc.m) / 1000000n;
    else sumable = false;
    const impP = impuestosDe(hijo(pg, 'ImpuestosP') || hijo(pg, 'Impuestos'), `${ruta}/ImpuestosP`, avisos, hijo(pg, 'ImpuestosP') ? 'P' : '');
    const pago = {
      fechaPago: attr(pg, 'FechaPago'),
      formaDePagoP: attr(pg, 'FormaDePagoP'),
      monedaP,
      tipoCambioP: tc.n,
      monto: m.n,
      numOperacion: attr(pg, 'NumOperacion'),
      rfcEmisorCtaOrd: attr(pg, 'RfcEmisorCtaOrd'),
      rfcEmisorCtaBen: attr(pg, 'RfcEmisorCtaBen'),
      traslados: limpiarInternos(impP.traslados).map((t) => ({ base: t.base, impuesto: claveImpuesto(t.impuesto), tipoFactor: t.tipoFactor, tasaOCuota: t.tasaOCuota, importe: t.importe })),
      retenciones: limpiarInternos(impP.retenciones).map((t) => ({ impuesto: claveImpuesto(t.impuesto), importe: t.importe })),
      documentos: [],
    };
    hijos(pg, 'DoctoRelacionado').forEach((d, j) => {
      const rd = `${ruta}/DoctoRelacionado[${j + 1}]`;
      const ant = monto(d, 'ImpSaldoAnt', rd, avisos);
      const pag = monto(d, 'ImpPagado', rd, avisos);
      const ins = monto(d, 'ImpSaldoInsoluto', rd, avisos);
      if (ant.m !== null && pag.m !== null && ins.m !== null) {
        const dif = ant.m - pag.m - ins.m;
        if (dif > 10000n || dif < -10000n) {
          aviso(avisos, 'SALDO_NO_CUADRA', `En el documento ${j + 1} del pago ${i + 1}, saldo anterior ${ant.n} menos pagado ${pag.n} no da el saldo insoluto ${ins.n}.`, rd);
        }
      }
      const impDR = impuestosDe(hijo(d, 'ImpuestosDR'), `${rd}/ImpuestosDR`, avisos, 'DR');
      pago.documentos.push({
        idDocumento: (attr(d, 'IdDocumento') || '').toUpperCase() || null,
        serie: attr(d, 'Serie'),
        folio: attr(d, 'Folio'),
        monedaDR: attr(d, 'MonedaDR'),
        equivalenciaDR: n(d, 'EquivalenciaDR', rd, avisos),
        tipoCambioDR: n(d, 'TipoCambioDR', rd, avisos),
        metodoDePagoDR: attr(d, 'MetodoDePagoDR'),
        numParcialidad: entero(d, 'NumParcialidad', rd, avisos),
        impSaldoAnt: ant.n,
        impPagado: pag.n,
        impSaldoInsoluto: ins.n,
        objetoImpDR: attr(d, 'ObjetoImpDR'),
        traslados: limpiarInternos(impDR.traslados).map((t) => ({ base: t.base, impuesto: claveImpuesto(t.impuesto), tipoFactor: t.tipoFactor, tasaOCuota: t.tasaOCuota, importe: t.importe })),
        retenciones: limpiarInternos(impDR.retenciones).map((t) => ({ base: t.base, impuesto: claveImpuesto(t.impuesto), tipoFactor: t.tipoFactor, tasaOCuota: t.tasaOCuota, importe: t.importe })),
      });
    });
    res.pagos.push(pago);
  });
  if (!res.pagos.length) aviso(avisos, 'FALTA_DATO', 'El complemento de pagos no trae ningún pago.', R);
  if (res.totales && res.totales.montoTotalPagos !== null) res.montoTotal = res.totales.montoTotalPagos;
  else if (sumable && res.pagos.length) res.montoTotal = deMillonesimas(sumaMxn);
  return res;
}

function leerNomina(nm, R, avisos) {
  const em = hijo(nm, 'Emisor');
  const re = hijo(nm, 'Receptor');
  const per = hijo(nm, 'Percepciones');
  const ded = hijo(nm, 'Deducciones');
  let isr = 0n;
  let hayIsr = false;
  const deducciones = hijos(ded, 'Deduccion').map((d, i) => {
    const ruta = `${R}/Deducciones/Deduccion[${i + 1}]`;
    const imp = monto(d, 'Importe', ruta, avisos);
    const tipo = attr(d, 'TipoDeduccion');
    if (tipo === '002' && imp.m !== null) {
      isr += imp.m;
      hayIsr = true;
    }
    return { tipoDeduccion: tipo, clave: attr(d, 'Clave'), concepto: attr(d, 'Concepto'), importe: imp.n };
  });
  const totalImpRet = ded ? monto(ded, 'TotalImpuestosRetenidos', `${R}/Deducciones`, avisos) : { n: null, m: null };
  if (!hayIsr && totalImpRet.m !== null) isr = totalImpRet.m;
  let subsidio = 0n;
  const otrosPagos = hijos(hijo(nm, 'OtrosPagos'), 'OtroPago').map((o, i) => {
    const ruta = `${R}/OtrosPagos/OtroPago[${i + 1}]`;
    const sub = hijo(o, 'SubsidioAlEmpleo');
    const sc = sub ? monto(sub, 'SubsidioCausado', `${ruta}/SubsidioAlEmpleo`, avisos) : { n: null, m: null };
    if (sc.m !== null) subsidio += sc.m;
    return { tipoOtroPago: attr(o, 'TipoOtroPago'), clave: attr(o, 'Clave'), concepto: attr(o, 'Concepto'), importe: n(o, 'Importe', ruta, avisos), subsidioCausado: sc.n };
  });
  return {
    version: attr(nm, 'Version'),
    tipoNomina: attr(nm, 'TipoNomina'),
    fechaPago: attr(nm, 'FechaPago'),
    fechaInicialPago: attr(nm, 'FechaInicialPago'),
    fechaFinalPago: attr(nm, 'FechaFinalPago'),
    numDiasPagados: n(nm, 'NumDiasPagados', R, avisos),
    totalPercepciones: n(nm, 'TotalPercepciones', R, avisos),
    totalDeducciones: n(nm, 'TotalDeducciones', R, avisos),
    totalOtrosPagos: n(nm, 'TotalOtrosPagos', R, avisos),
    emisor: em ? { curp: attr(em, 'Curp'), registroPatronal: attr(em, 'RegistroPatronal'), rfcPatronOrigen: attr(em, 'RfcPatronOrigen') } : null,
    receptor: re
      ? {
          curp: attr(re, 'Curp'),
          numSeguridadSocial: attr(re, 'NumSeguridadSocial'),
          fechaInicioRelLaboral: attr(re, 'FechaInicioRelLaboral'),
          antiguedad: attr(re, 'Antigüedad'),
          tipoContrato: attr(re, 'TipoContrato'),
          sindicalizado: attr(re, 'Sindicalizado'),
          tipoJornada: attr(re, 'TipoJornada'),
          tipoRegimen: attr(re, 'TipoRegimen'),
          numEmpleado: attr(re, 'NumEmpleado'),
          departamento: attr(re, 'Departamento'),
          puesto: attr(re, 'Puesto'),
          riesgoPuesto: attr(re, 'RiesgoPuesto'),
          periodicidadPago: attr(re, 'PeriodicidadPago'),
          banco: attr(re, 'Banco'),
          cuentaBancaria: attr(re, 'CuentaBancaria'),
          salarioBaseCotApor: n(re, 'SalarioBaseCotApor', `${R}/Receptor`, avisos),
          salarioDiarioIntegrado: n(re, 'SalarioDiarioIntegrado', `${R}/Receptor`, avisos),
          claveEntFed: attr(re, 'ClaveEntFed'),
        }
      : null,
    percepciones: per
      ? {
          totalSueldos: n(per, 'TotalSueldos', `${R}/Percepciones`, avisos),
          totalSeparacionIndemnizacion: n(per, 'TotalSeparacionIndemnizacion', `${R}/Percepciones`, avisos),
          totalJubilacionPensionRetiro: n(per, 'TotalJubilacionPensionRetiro', `${R}/Percepciones`, avisos),
          totalGravado: n(per, 'TotalGravado', `${R}/Percepciones`, avisos),
          totalExento: n(per, 'TotalExento', `${R}/Percepciones`, avisos),
          lista: hijos(per, 'Percepcion').map((p, i) => {
            const ruta = `${R}/Percepciones/Percepcion[${i + 1}]`;
            return { tipoPercepcion: attr(p, 'TipoPercepcion'), clave: attr(p, 'Clave'), concepto: attr(p, 'Concepto'), importeGravado: n(p, 'ImporteGravado', ruta, avisos), importeExento: n(p, 'ImporteExento', ruta, avisos) };
          }),
        }
      : null,
    deducciones: ded
      ? {
          totalOtrasDeducciones: n(ded, 'TotalOtrasDeducciones', `${R}/Deducciones`, avisos),
          totalImpuestosRetenidos: totalImpRet.n,
          lista: deducciones,
        }
      : null,
    otrosPagos,
    incapacidades: hijos(hijo(nm, 'Incapacidades'), 'Incapacidad').map((x, i) => ({
      diasIncapacidad: entero(x, 'DiasIncapacidad', `${R}/Incapacidades/Incapacidad[${i + 1}]`, avisos),
      tipoIncapacidad: attr(x, 'TipoIncapacidad'),
      importeMonetario: n(x, 'ImporteMonetario', `${R}/Incapacidades/Incapacidad[${i + 1}]`, avisos),
    })),
    isrRetenido: deMillonesimas(isr),
    subsidioCausado: deMillonesimas(subsidio),
    _isr: isr,
  };
}

function leerLocales(l, R, avisos) {
  let tras = 0n;
  let ret = 0n;
  const retenciones = hijos(l, 'RetencionesLocales').map((x, i) => {
    const ruta = `${R}/RetencionesLocales[${i + 1}]`;
    const imp = monto(x, 'Importe', ruta, avisos);
    if (imp.m !== null) ret += imp.m;
    return { impuesto: attr(x, 'ImpLocRetenido'), tasa: n(x, 'TasadeRetencion', ruta, avisos), importe: imp.n };
  });
  const traslados = hijos(l, 'TrasladosLocales').map((x, i) => {
    const ruta = `${R}/TrasladosLocales[${i + 1}]`;
    const imp = monto(x, 'Importe', ruta, avisos);
    if (imp.m !== null) tras += imp.m;
    return { impuesto: attr(x, 'ImpLocTrasladado'), tasa: n(x, 'TasadeTraslado', ruta, avisos), importe: imp.n };
  });
  const totRet = monto(l, 'TotaldeRetenciones', R, avisos);
  const totTras = monto(l, 'TotaldeTraslados', R, avisos);
  return {
    version: attr(l, 'version'),
    totalRetenciones: totRet.n,
    totalTraslados: totTras.n,
    retenciones,
    traslados,
    _tras: retenciones.length || traslados.length ? tras : totTras.m ?? 0n,
    _ret: retenciones.length || traslados.length ? ret : totRet.m ?? 0n,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Una fila por comprobante (la usan la línea de comandos y quien quiera una tabla)
// ---------------------------------------------------------------------------------------------------------------

export const COLUMNAS = [
  'archivo', 'version', 'tipo', 'fecha', 'serie', 'folio', 'uuid', 'emisor_rfc', 'emisor_nombre', 'receptor_rfc',
  'receptor_nombre', 'uso_cfdi', 'metodo_pago', 'forma_pago', 'moneda', 'tipo_cambio', 'subtotal', 'descuento',
  'iva_trasladado', 'ieps_trasladado', 'isr_retenido', 'iva_retenido', 'locales_trasladados', 'locales_retenidos',
  'total', 'avisos',
];

/** Formato de número igual en JavaScript y en Python (1160 y no 1160.0). */
export function formatoNumero(x) {
  if (x === null || x === undefined) return '';
  return String(x);
}

/** Convierte el resultado de leerCfdi en una fila con las columnas de COLUMNAS (todo como texto). */
export function aFila(r, archivo = '') {
  const e = r.emisor || {};
  const rc = r.receptor || {};
  const s = r.resumen || {};
  const f = formatoNumero;
  return [
    archivo, r.version || '', r.tipoDeComprobante || '', r.fecha || '', r.serie || '', r.folio || '',
    (r.timbre && r.timbre.uuid) || '', e.rfc || '', e.nombre || '', rc.rfc || '', rc.nombre || '', rc.usoCFDI || '',
    r.metodoPago || '', r.formaPago || '', r.moneda || '', f(r.tipoCambio), f(r.subTotal), f(r.descuento),
    f(s.ivaTrasladado), f(s.iepsTrasladado), f(s.isrRetenido), f(s.ivaRetenido), f(s.impuestosLocalesTrasladados),
    f(s.impuestosLocalesRetenidos), f(r.total), r.avisos.map((a) => a.codigo).join('|'),
  ];
}

/** Escapa un valor para CSV (RFC 4180). */
export function csv(valores) {
  return valores.map((v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',');
}
