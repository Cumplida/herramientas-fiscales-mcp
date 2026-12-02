// dias-habiles-fiscales — plazos fiscales en días hábiles (artículo 12 del CFF), sin dependencias.
// Licencia MIT. https://github.com/Cumplida/dias-habiles-fiscales
import DATOS from './datos.js';

export { DATOS };

const FUNDAMENTO_FERIADOS = 'Código Fiscal de la Federación, artículo 12, primer párrafo';
const FUNDAMENTO_FINES = 'Código Fiscal de la Federación, artículo 12, primer párrafo (sábados y domingos)';
const DIA_MS = 86400000;
const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** Años en que hubo transmisión del Poder Ejecutivo el 1 de diciembre. Desde 2024 la transmisión es el 1 de octubre. */
const TRANSMISIONES_1_DIC = new Set([1982, 1988, 1994, 2000, 2006, 2012, 2018]);

function aDia(fecha, nombre = 'fecha') {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new Error(`La ${nombre} debe ir como AAAA-MM-DD (por ejemplo 2026-03-27); se recibió «${fecha}».`);
  }
  const [a, m, d] = fecha.split('-').map(Number);
  const ms = Date.UTC(a, m - 1, d);
  const f = new Date(ms);
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) {
    throw new Error(`La ${nombre} «${fecha}» no existe en el calendario.`);
  }
  return ms / DIA_MS;
}

function aTexto(dia) {
  return new Date(dia * DIA_MS).toISOString().slice(0, 10);
}

function diaDeLaSemana(dia) {
  return new Date(dia * DIA_MS).getUTCDay();
}

/** El n-ésimo lunes del mes (mes de 1 a 12). */
function enesimoLunes(anio, mes, n) {
  const primero = Date.UTC(anio, mes - 1, 1) / DIA_MS;
  const desfase = (8 - diaDeLaSemana(primero)) % 7; // días hasta el primer lunes
  return aTexto(primero + desfase + 7 * (n - 1));
}

const cacheFeriados = new Map();

/**
 * Los días que el artículo 12 del CFF manda no contar, para un año.
 * @param {number} anio
 * @returns {{fecha: string, descripcion: string}[]}
 */
export function feriadosDelArticulo12(anio) {
  if (cacheFeriados.has(anio)) return cacheFeriados.get(anio);
  const f = [
    { fecha: `${anio}-01-01`, descripcion: '1o. de enero' },
    { fecha: enesimoLunes(anio, 2, 1), descripcion: 'Primer lunes de febrero, en conmemoración del 5 de febrero' },
    { fecha: enesimoLunes(anio, 3, 3), descripcion: 'Tercer lunes de marzo, en conmemoración del 21 de marzo' },
    { fecha: `${anio}-05-01`, descripcion: '1o. de mayo' },
    { fecha: `${anio}-05-05`, descripcion: '5 de mayo' },
    { fecha: `${anio}-09-16`, descripcion: '16 de septiembre' },
    { fecha: enesimoLunes(anio, 11, 3), descripcion: 'Tercer lunes de noviembre, en conmemoración del 20 de noviembre' },
  ];
  if (TRANSMISIONES_1_DIC.has(anio)) {
    f.push({ fecha: `${anio}-12-01`, descripcion: '1o. de diciembre, por la transmisión del Poder Ejecutivo' });
  }
  f.push({ fecha: `${anio}-12-25`, descripcion: '25 de diciembre' });
  cacheFeriados.set(anio, f);
  return f;
}

function normalizarOpciones(opciones = {}) {
  const modo = opciones.modo || 'tramite';
  if (modo !== 'tramite' && modo !== 'declaracion') {
    throw new Error(`El modo debe ser «tramite» o «declaracion»; se recibió «${modo}».`);
  }
  const adicionales = (opciones.diasInhabilesAdicionales || []).map((x) => ({
    desde: aDia(x.desde, 'fecha «desde» del día adicional'),
    hasta: aDia(x.hasta || x.desde, 'fecha «hasta» del día adicional'),
    descripcion: x.descripcion || 'Día inhábil agregado por quien hace el cálculo',
  }));
  return { modo, adicionales };
}

const AVISO_VACACIONES_DECLARACION = 'Cae en vacaciones generales del SAT, pero para la presentación de declaraciones y el pago de contribuciones esos días son hábiles (CFF, artículo 12, segundo párrafo).';

/** Motivos por los que un día no se cuenta, y avisos sobre él. */
function evaluar(dia, op) {
  const fecha = aTexto(dia);
  const anio = Number(fecha.slice(0, 4));
  const motivos = [];
  const avisos = [];
  const dsem = diaDeLaSemana(dia);
  if (dsem === 6) motivos.push({ tipo: 'sabado', descripcion: 'Sábado', fundamento: FUNDAMENTO_FINES });
  if (dsem === 0) motivos.push({ tipo: 'domingo', descripcion: 'Domingo', fundamento: FUNDAMENTO_FINES });
  for (const f of feriadosDelArticulo12(anio)) {
    if (f.fecha === fecha) motivos.push({ tipo: 'feriado', descripcion: f.descripcion, fundamento: FUNDAMENTO_FERIADOS });
  }
  for (const r of DATOS.registros) {
    if (r.desde <= fecha && fecha <= r.hasta) {
      const motivo = {
        tipo: r.tipo === 'vacaciones' ? 'vacaciones_sat' : 'inhabil_sat',
        descripcion: r.descripcion,
        fundamento: `${r.fundamento} (DOF del ${r.dof})`,
        fuente: r.url,
      };
      if (r.tipo === 'vacaciones' && op.modo === 'declaracion') avisos.push(AVISO_VACACIONES_DECLARACION);
      else motivos.push(motivo);
    }
  }
  for (const x of op.adicionales) {
    if (x.desde <= dia && dia <= x.hasta) motivos.push({ tipo: 'adicional', descripcion: x.descripcion, fundamento: 'Indicado por quien hace el cálculo' });
  }
  if (!DATOS.anios_con_datos.includes(anio)) {
    avisos.push(`No hay datos de días inhábiles ni de vacaciones del SAT para ${anio} en esta versión (corte: ${DATOS.fecha_de_corte}); sólo se descontaron sábados, domingos y los días del artículo 12 del CFF.`);
  }
  if (DATOS.notas_por_anio[String(anio)]) avisos.push(DATOS.notas_por_anio[String(anio)]);
  for (const s of DATOS.sin_datos_publicados) {
    if (s.desde <= fecha && fecha <= s.hasta) avisos.push(s.nota);
  }
  return { fecha, motivos, avisos };
}

function unicos(lista) {
  return [...new Set(lista)];
}

/**
 * ¿Es día hábil para efectos fiscales? Si no, dice por qué.
 * @param {string} fecha AAAA-MM-DD
 * @param {import('./index').Opciones} [opciones]
 * @returns {import('./index').ResultadoDia}
 */
export function esDiaHabil(fecha, opciones) {
  const op = normalizarOpciones(opciones);
  const e = evaluar(aDia(fecha), op);
  return { fecha: e.fecha, diaDeLaSemana: NOMBRES_DIA[diaDeLaSemana(aDia(fecha))], habil: e.motivos.length === 0, motivos: e.motivos, avisos: unicos(e.avisos) };
}

function siguienteHabil(dia, op, saltados, avisos) {
  let d = dia;
  for (let guarda = 0; guarda < 3660; guarda++) {
    const e = evaluar(d, op);
    avisos.push(...e.avisos);
    if (e.motivos.length === 0) return d;
    saltados.push({ fecha: e.fecha, motivos: e.motivos });
    d += 1;
  }
  throw new Error('No se encontró un día hábil en diez años.');
}

/**
 * Suma N días hábiles. La fecha de inicio no se cuenta: el día 1 es el primer día hábil siguiente.
 * @param {string} desde AAAA-MM-DD
 * @param {number} dias entero de 0 en adelante
 * @param {import('./index').Opciones} [opciones]
 */
export function sumarDiasHabiles(desde, dias, opciones) {
  const op = normalizarOpciones(opciones);
  if (!Number.isInteger(dias) || dias < 0) throw new Error(`Los días deben ser un número entero de 0 en adelante; se recibió «${dias}».`);
  let d = aDia(desde, 'fecha de inicio');
  const saltados = [];
  const avisos = [];
  for (let i = 0; i < dias; i++) d = siguienteHabil(d + 1, op, saltados, avisos);
  return { desde, dias, vence: aTexto(d), diaDeLaSemana: NOMBRES_DIA[diaDeLaSemana(d)], inhabilesSaltados: saltados, avisos: unicos(avisos) };
}

/**
 * Cuenta los días hábiles después de `desde` y hasta `hasta`, inclusive.
 * @param {string} desde AAAA-MM-DD (no se cuenta)
 * @param {string} hasta AAAA-MM-DD (sí se cuenta)
 * @param {import('./index').Opciones} [opciones]
 */
export function contarDiasHabiles(desde, hasta, opciones) {
  const op = normalizarOpciones(opciones);
  const a = aDia(desde, 'fecha de inicio');
  const b = aDia(hasta, 'fecha final');
  if (b < a) throw new Error('La fecha final es anterior a la de inicio.');
  if (b - a > 3660 * 3) throw new Error('El periodo es mayor a treinta años.');
  let dias = 0;
  const inhabiles = [];
  const avisos = [];
  for (let d = a + 1; d <= b; d++) {
    const e = evaluar(d, op);
    avisos.push(...e.avisos);
    if (e.motivos.length === 0) dias++;
    else inhabiles.push({ fecha: e.fecha, motivos: e.motivos });
  }
  return { desde, hasta, dias, inhabiles, avisos: unicos(avisos) };
}

/**
 * Plazo que corre a partir de una notificación: la notificación surte efectos el día hábil siguiente
 * (CFF, artículo 135) y el plazo se cuenta desde el día hábil siguiente a ése.
 * @param {string} fechaDeNotificacion AAAA-MM-DD
 * @param {number} dias
 * @param {import('./index').Opciones} [opciones]
 */
export function plazoDesdeNotificacion(fechaDeNotificacion, dias, opciones) {
  const op = normalizarOpciones(opciones);
  const n = aDia(fechaDeNotificacion, 'fecha de notificación');
  const saltados = [];
  const avisos = [];
  const surte = siguienteHabil(n + 1, op, saltados, avisos);
  const plazo = sumarDiasHabiles(aTexto(surte), dias, opciones);
  return {
    notificacion: fechaDeNotificacion,
    surteEfectos: aTexto(surte),
    dias,
    vence: plazo.vence,
    diaDeLaSemana: plazo.diaDeLaSemana,
    inhabilesSaltados: [...saltados, ...plazo.inhabilesSaltados],
    avisos: unicos([...avisos, ...plazo.avisos]),
    fundamento: 'CFF, artículo 135 (surte efectos al día hábil siguiente) y artículo 12 (días que no se cuentan)',
  };
}

/**
 * Vencimiento de un plazo que termina en una fecha determinada (por ejemplo, «a más tardar el día 17»):
 * si ese día es inhábil, se prorroga al siguiente día hábil (CFF, artículo 12, quinto párrafo).
 * Con `pagoEnBanco`, también se prorroga cuando es viernes (mismo párrafo).
 * @param {string} fecha AAAA-MM-DD
 * @param {import('./index').Opciones & {pagoEnBanco?: boolean}} [opciones]
 */
export function vencimientoEnFecha(fecha, opciones = {}) {
  const op = normalizarOpciones(opciones);
  const d = aDia(fecha);
  const saltados = [];
  const avisos = [];
  let inicio = d;
  if (opciones.pagoEnBanco && diaDeLaSemana(d) === 5) {
    saltados.push({ fecha, motivos: [{ tipo: 'viernes_pago_en_banco', descripcion: 'Viernes, último día para pagar en una institución de crédito autorizada', fundamento: 'Código Fiscal de la Federación, artículo 12, quinto párrafo' }] });
    inicio = d + 1;
  }
  const v = siguienteHabil(inicio, op, saltados, avisos);
  return {
    fecha,
    vence: aTexto(v),
    diaDeLaSemana: NOMBRES_DIA[diaDeLaSemana(v)],
    prorrogado: v !== d,
    inhabilesSaltados: saltados,
    avisos: unicos(avisos),
    fundamento: 'CFF, artículo 12, quinto párrafo',
  };
}

/**
 * Vencimiento de un plazo fijado por meses (o por años: 12, 24… meses). Concluye el mismo día del mes posterior;
 * si ese día no existe en el mes, el primer día hábil del mes siguiente; si cae en inhábil, el siguiente hábil
 * (CFF, artículo 12, cuarto y quinto párrafos).
 * @param {string} desde AAAA-MM-DD
 * @param {number} meses entero positivo
 * @param {import('./index').Opciones} [opciones]
 */
export function vencimientoPorMeses(desde, meses, opciones = {}) {
  if (!Number.isInteger(meses) || meses < 1) throw new Error(`Los meses deben ser un entero positivo; se recibió «${meses}».`);
  aDia(desde, 'fecha de inicio');
  const [a, m, d] = desde.split('-').map(Number);
  const total = a * 12 + (m - 1) + meses;
  const anio = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  let base;
  let nota = null;
  if (d <= ultimo) {
    base = `${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  } else {
    const sig = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, '0')}-01`;
    base = sig;
    nota = `El día ${d} no existe en el mes en que concluiría; el término es el primer día hábil del mes siguiente (CFF, artículo 12, cuarto párrafo).`;
  }
  const r = vencimientoEnFecha(base, { ...opciones, pagoEnBanco: false });
  return { ...r, desde, meses, fecha: base, avisos: nota ? unicos([nota, ...r.avisos]) : r.avisos, fundamento: 'CFF, artículo 12, cuarto y quinto párrafos' };
}

/**
 * Los días de lunes a viernes que no se cuentan en un año, con su motivo.
 * @param {number} anio
 * @param {import('./index').Opciones} [opciones]
 */
export function diasInhabiles(anio, opciones) {
  if (!Number.isInteger(anio) || anio < 1900 || anio > 2200) throw new Error(`Año fuera de rango: «${anio}».`);
  const op = normalizarOpciones(opciones);
  const a = Date.UTC(anio, 0, 1) / DIA_MS;
  const b = Date.UTC(anio, 11, 31) / DIA_MS;
  const dias = [];
  const avisos = [];
  for (let d = a; d <= b; d++) {
    const dsem = diaDeLaSemana(d);
    if (dsem === 0 || dsem === 6) continue;
    const e = evaluar(d, op);
    avisos.push(...e.avisos);
    if (e.motivos.length) dias.push({ fecha: e.fecha, diaDeLaSemana: NOMBRES_DIA[dsem], motivos: e.motivos });
  }
  return { anio, dias, avisos: unicos(avisos) };
}

/** Qué años tienen datos del SAT y hasta qué fecha se revisaron. */
export function coberturaDeDatos() {
  return {
    aniosConDatos: [...DATOS.anios_con_datos],
    fechaDeCorte: DATOS.fecha_de_corte,
    sinDatosPublicados: DATOS.sin_datos_publicados.map((s) => ({ ...s })),
  };
}
