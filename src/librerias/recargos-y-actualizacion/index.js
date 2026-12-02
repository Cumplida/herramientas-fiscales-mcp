// recargos-y-actualizacion — actualización (CFF 17-A) y recargos (CFF 21) de contribuciones, sin dependencias.
// Licencia MIT. https://github.com/Cumplida/recargos-y-actualizacion
import DATOS from './datos.js';

export { DATOS };

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ---------- fechas y meses ----------

function leerFecha(fecha, nombre) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new Error(`La ${nombre} debe ir como AAAA-MM-DD (por ejemplo 2026-02-17); se recibió «${fecha}».`);
  }
  const [a, m, d] = fecha.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) {
    throw new Error(`La ${nombre} «${fecha}» no existe en el calendario.`);
  }
  return { a, m, d };
}

const iso = ({ a, m, d }) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const mesTexto = (a, m) => `${a}-${String(m).padStart(2, '0')}`;
const nombreMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

function mesAnterior(mes) {
  let a = Number(mes.slice(0, 4));
  let m = Number(mes.slice(5, 7)) - 1;
  if (m === 0) { m = 12; a -= 1; }
  return mesTexto(a, m);
}

/** Suma meses a una fecha; si el día no existe en el mes destino, el último día de ese mes. */
function sumarMeses({ a, m, d }, n) {
  const total = a * 12 + (m - 1) + n;
  const aa = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(aa, mm, 0)).getUTCDate();
  return { a: aa, m: mm, d: Math.min(d, ultimo) };
}

function siguienteDia({ a, m, d }) {
  const f = new Date(Date.UTC(a, m - 1, d + 1));
  return { a: f.getUTCFullYear(), m: f.getUTCMonth() + 1, d: f.getUTCDate() };
}

// ---------- números exactos ----------

/** «147.026» → 147026n (milésimos). Acepta número o texto con hasta 3 decimales. */
function aMilesimos(valor, que) {
  const s = typeof valor === 'number' ? valor.toFixed(3) : String(valor).trim();
  if (!/^\d+(\.\d{1,3})?$/.test(s)) throw new Error(`${que} debe ser un número con hasta tres decimales; se recibió «${valor}».`);
  const [ent, dec = ''] = s.split('.');
  return BigInt(ent) * 1000n + BigInt((dec + '000').slice(0, 3));
}

/** Pesos (número o texto) → centavos (BigInt). */
function aCentavos(monto) {
  const s = typeof monto === 'number' ? monto.toFixed(2) : String(monto).trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`El monto debe ser un número positivo con hasta dos decimales; se recibió «${monto}».`);
  const [ent, dec = ''] = s.split('.');
  return BigInt(ent) * 100n + BigInt((dec + '00').slice(0, 2));
}

const aPesos = (c) => Number(c) / 100;
/** a·b/divisor redondeado a la unidad más cercana (mitades hacia arriba); todo positivo. */
const multiplicarRedondear = (a, b, divisor) => (a * b * 2n + divisor) / (2n * divisor);

/** Ajuste del artículo 20 del CFF: de 1 a 50 centavos, a la unidad anterior; de 51 a 99, a la siguiente. */
export function ajustarAPesos(monto) {
  const c = aCentavos(monto);
  const pesos = c / 100n;
  return Number(c % 100n >= 51n ? pesos + 1n : pesos);
}

// ---------- datos ----------

function tablaInpc(extra = {}) {
  const t = new Map(DATOS.inpc.registros.map((r) => [r.mes, { mes: r.mes, valor: r.valor, fuente: `DOF del ${r.dof}`, url: r.url }]));
  for (const [mes, valor] of Object.entries(extra)) {
    if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error(`El mes del INPC debe ir como AAAA-MM; se recibió «${mes}».`);
    t.set(mes, { mes, valor: String(valor), fuente: 'Proporcionado por quien hace el cálculo', url: null });
  }
  return t;
}

/**
 * El INPC de un mes (AAAA-MM), o null si no está en los datos.
 * @param {string} mes
 * @param {Record<string, string|number>} [extra] valores adicionales o que sustituyen a los de los datos
 */
export function inpc(mes, extra) {
  return tablaInpc(extra).get(mes) || null;
}

/**
 * Tasa mensual de recargos por mora de un año: la de prórroga de la Ley de Ingresos incrementada en 50 %,
 * a centésimos (CFF, artículo 21, primer párrafo).
 * @param {number} anio
 * @param {Record<string, string|number>} [tasasDeProrroga] tasas de prórroga adicionales por año
 * @returns {{anio:number, tasaDeProrroga:string, tasaDeMora:string, fuente:string, url:string|null}|null}
 */
export function tasaDeRecargos(anio, tasasDeProrroga = {}) {
  let prorroga;
  let fuente;
  let url = null;
  if (Object.prototype.hasOwnProperty.call(tasasDeProrroga, String(anio))) {
    prorroga = String(tasasDeProrroga[String(anio)]);
    fuente = 'Proporcionada por quien hace el cálculo';
  } else {
    const r = DATOS.tasas.registros.find((x) => x.anio === anio);
    if (!r) return null;
    prorroga = r.tasa_de_prorroga;
    fuente = `${r.disposicion} (DOF del ${r.dof})`;
    url = r.url;
  }
  const p = aMilesimos(prorroga, 'La tasa de prórroga'); // milésimos de punto porcentual
  // + 50 %, a centésimos: la milésima de 5 o más sube.
  const milesimas = p * 3n / 2n; // con dos decimales es exacto; con tres, la diezmilésima no altera el redondeo
  const centesimas = (milesimas + 5n) / 10n;
  const mora = `${centesimas / 100n}.${String(centesimas % 100n).padStart(2, '0')}`;
  return { anio, tasaDeProrroga: prorroga, tasaDeMora: mora, fuente, url };
}

// ---------- actualización ----------

/**
 * Factor de actualización del artículo 17-A del CFF: INPC reciente entre INPC antiguo, calculado hasta el
 * diezmilésimo (último párrafo); si resulta menor a 1, es 1 (quinto párrafo).
 * @param {string|number} inpcReciente
 * @param {string|number} inpcAntiguo
 * @param {{redondeo?: 'truncar'|'redondear'}} [opciones] por omisión, se trunca en el cuarto decimal
 */
export function factorDeActualizacion(inpcReciente, inpcAntiguo, opciones = {}) {
  const r = aMilesimos(inpcReciente, 'El INPC reciente');
  const a = aMilesimos(inpcAntiguo, 'El INPC antiguo');
  if (a === 0n) throw new Error('El INPC antiguo no puede ser cero.');
  const redondeo = opciones.redondeo || 'truncar';
  if (redondeo !== 'truncar' && redondeo !== 'redondear') throw new Error('El redondeo debe ser «truncar» o «redondear».');
  const diezmilesimos = redondeo === 'truncar' ? (r * 10000n) / a : (r * 20000n + a) / (2n * a);
  const ajustado = diezmilesimos < 10000n;
  const f = ajustado ? 10000n : diezmilesimos;
  return {
    factor: `${f / 10000n}.${String(f % 10000n).padStart(4, '0')}`,
    cociente: Number(r) / Number(a),
    menorQueUno: ajustado,
  };
}

function lineaInpc(t, mes, avisos, papel) {
  const directo = t.get(mes);
  if (directo) return { ...directo, solicitado: mes };
  if (papel === 'antiguo') {
    throw new Error(`No hay INPC de ${nombreMes(mes)} en los datos (van de ${nombreMes(DATOS.inpc.registros[0].mes)} a ${nombreMes(DATOS.inpc.ultimo_mes)}). Proporciónelo en la opción «inpc» con su fuente; no se estima.`);
  }
  // Artículo 17-A, segundo párrafo: si no se ha publicado el del mes anterior al más reciente, el último publicado.
  const anteriores = [...t.keys()].filter((m) => m < mes).sort();
  if (!anteriores.length) throw new Error(`No hay ningún INPC anterior a ${nombreMes(mes)} en los datos.`);
  const ultimo = anteriores[anteriores.length - 1];
  avisos.push(`El INPC de ${nombreMes(mes)} no está en los datos de esta versión (el último es el de ${nombreMes(ultimo)}, consultado el ${DATOS.inpc.fecha_de_consulta}). Si el INEGI todavía no lo publica, el artículo 17-A, segundo párrafo, manda usar el último publicado, que es el que se usó. Si ya se publicó, páselo en la opción «inpc» y el resultado cambiará.`);
  return { ...t.get(ultimo), solicitado: mes };
}

/**
 * Actualiza un monto desde el mes en que debió pagarse hasta el mes en que se paga (CFF 17-A y 21).
 * @param {import('./index').Entrada} entrada
 */
export function actualizar(entrada) {
  const { monto, fechaLimite, fechaDePago, inpc: extra, redondeo } = entrada || {};
  const centavos = aCentavos(monto);
  const lim = leerFecha(fechaLimite, 'fecha límite de pago');
  const pago = leerFecha(fechaDePago, 'fecha de pago');
  const avisos = [];
  const mesAntiguo = mesTexto(lim.a, lim.m);
  const mesReciente = mesTexto(pago.a, pago.m);
  if (iso(pago) <= iso(lim) || mesReciente === mesAntiguo) {
    if (iso(pago) <= iso(lim)) avisos.push('El pago se hace a más tardar en la fecha límite: no hay actualización ni recargos.');
    else avisos.push('El pago se hace en el mismo mes en que vencía: no hay actualización, porque no se actualiza por fracciones de mes (CFF, artículo 17-A, primer párrafo).');
    return { monto: aPesos(centavos), mesMasAntiguo: mesAntiguo, mesMasReciente: mesReciente, inpcAntiguo: null, inpcReciente: null, factor: '1.0000', menorQueUno: false, montoActualizado: aPesos(centavos), actualizacion: 0, avisos };
  }
  const t = tablaInpc(extra);
  const antiguo = lineaInpc(t, mesAnterior(mesAntiguo), avisos, 'antiguo');
  const reciente = lineaInpc(t, mesAnterior(mesReciente), avisos, 'reciente');
  const f = factorDeActualizacion(reciente.valor, antiguo.valor, { redondeo });
  if (f.menorQueUno) avisos.push(`El cociente de los INPC (${f.cociente.toFixed(6)}) es menor a 1: el factor es 1 (CFF, artículo 17-A, quinto párrafo).`);
  const fd = BigInt(f.factor.replace('.', ''));
  const actualizado = multiplicarRedondear(centavos, fd, 10000n);
  return {
    monto: aPesos(centavos),
    mesMasAntiguo: mesAntiguo,
    mesMasReciente: mesReciente,
    inpcAntiguo: antiguo,
    inpcReciente: reciente,
    factor: f.factor,
    menorQueUno: f.menorQueUno,
    montoActualizado: aPesos(actualizado),
    actualizacion: aPesos(actualizado - centavos),
    avisos,
  };
}

// ---------- recargos ----------

/**
 * Meses (o fracción) transcurridos desde la fecha límite hasta el pago, con el periodo de cada uno.
 * El mes k va del día siguiente a (fecha límite + k − 1 meses) a (fecha límite + k meses).
 */
function mesesDeMora(lim, pago) {
  const meses = [];
  const p = iso(pago);
  for (let k = 1; k <= 12 * 200; k++) {
    const inicio = siguienteDia(sumarMeses(lim, k - 1));
    if (iso(inicio) > p) break;
    meses.push({ numero: k, desde: iso(inicio), hasta: iso(sumarMeses(lim, k)) });
  }
  return meses;
}

/**
 * Recargos del artículo 21 del CFF sobre un monto ya actualizado.
 * @param {{montoActualizado: number|string, fechaLimite: string, fechaDePago: string, tasasDeProrroga?: Record<string, string|number>, topeDeCincoAnios?: boolean}} entrada
 */
export function recargos(entrada) {
  const { montoActualizado, fechaLimite, fechaDePago, tasasDeProrroga, topeDeCincoAnios = true } = entrada || {};
  const centavos = aCentavos(montoActualizado);
  const lim = leerFecha(fechaLimite, 'fecha límite de pago');
  const pago = leerFecha(fechaDePago, 'fecha de pago');
  const avisos = [];
  let meses = iso(pago) <= iso(lim) ? [] : mesesDeMora(lim, pago);
  const transcurridos = meses.length;
  if (topeDeCincoAnios && meses.length > 60) {
    meses = meses.slice(0, 60);
    avisos.push(`Transcurrieron ${transcurridos} meses o fracción; los recargos se causan hasta por cinco años (CFF, artículo 21, segundo párrafo): se cuentan los primeros 60 meses desde el vencimiento.`);
  }
  if (!topeDeCincoAnios && transcurridos > 60) {
    avisos.push('Se calcularon recargos por más de cinco años: sólo procede en los casos del artículo 67 del CFF (segundo párrafo del artículo 21).');
  }
  const faltan = new Set();
  const detalle = meses.map((mes) => {
    const anio = Number(mes.desde.slice(0, 4));
    const t = tasaDeRecargos(anio, tasasDeProrroga);
    if (!t) faltan.add(anio);
    return { ...mes, anio, tasa: t ? t.tasaDeMora : null };
  });
  if (faltan.size) {
    const lista = [...faltan].sort().join(', ');
    const hay = DATOS.tasas.registros.map((r) => r.anio);
    throw new Error(`No hay tasa de recargos para ${lista} en los datos (hay de ${hay[0]} a ${hay[hay.length - 1]}). Pásela en «tasasDeProrroga» con la de la Ley de Ingresos de ese año; no se estima.`);
  }
  let suma = 0n; // centésimos de punto porcentual
  for (const d of detalle) suma += BigInt(d.tasa.replace('.', ''));
  const tasaTotal = `${suma / 100n}.${String(suma % 100n).padStart(2, '0')}`;
  const importe = multiplicarRedondear(centavos, suma, 10000n);
  const porAnio = {};
  for (const d of detalle) {
    porAnio[d.anio] = porAnio[d.anio] || { anio: d.anio, meses: 0, tasaMensual: d.tasa, fuente: tasaDeRecargos(d.anio, tasasDeProrroga).fuente };
    porAnio[d.anio].meses += 1;
  }
  return {
    montoActualizado: aPesos(centavos),
    mesesTranscurridos: transcurridos,
    mesesConRecargos: detalle.length,
    tasaTotal,
    recargos: aPesos(importe),
    porAnio: Object.values(porAnio),
    detalle,
    avisos,
  };
}

// ---------- todo junto ----------

/**
 * Actualización y recargos de una contribución pagada tarde, con el importe a pagar ajustado a pesos (CFF 20).
 * @param {import('./index').Entrada} entrada
 */
export function calcular(entrada) {
  const e = entrada || {};
  const act = actualizar(e);
  const rec = recargos({ montoActualizado: act.montoActualizado, fechaLimite: e.fechaLimite, fechaDePago: e.fechaDePago, tasasDeProrroga: e.tasasDeProrroga, topeDeCincoAnios: e.topeDeCincoAnios });
  const contribucion = ajustarAPesos(act.monto);
  const actualizacion = ajustarAPesos(act.actualizacion);
  const recargo = ajustarAPesos(rec.recargos);
  return {
    contribucion: act.monto,
    actualizacion: act.actualizacion,
    recargos: rec.recargos,
    total: aPesos(aCentavos(act.montoActualizado) + aCentavos(rec.recargos)),
    aPagar: { contribucion, actualizacion, recargos: recargo, total: contribucion + actualizacion + recargo },
    factor: act.factor,
    inpcAntiguo: act.inpcAntiguo,
    inpcReciente: act.inpcReciente,
    tasaTotal: rec.tasaTotal,
    mesesConRecargos: rec.mesesConRecargos,
    porAnio: rec.porAnio,
    detalle: rec.detalle,
    avisos: [...new Set([...act.avisos, ...rec.avisos])],
    fundamento: 'CFF, artículos 17-A (actualización), 21 (recargos) y 20 (ajuste a pesos); tasas de la Ley de Ingresos de cada año',
  };
}

/** Qué datos trae esta versión. */
export function coberturaDeDatos() {
  const r = DATOS.inpc.registros;
  const t = DATOS.tasas.registros;
  return {
    inpc: { desde: r[0].mes, hasta: DATOS.inpc.ultimo_mes, fechaDeConsulta: DATOS.inpc.fecha_de_consulta },
    tasas: { desde: t[0].anio, hasta: t[t.length - 1].anio, fechaDeConsulta: DATOS.tasas.fecha_de_consulta },
  };
}
