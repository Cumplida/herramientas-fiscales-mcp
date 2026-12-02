/**
 * Calculadoras de nómina de México: ISR de sueldos (LISR 96) con subsidio para el empleo, aguinaldo, prima vacacional,
 * PTU, finiquito y liquidación, y cuotas obrero-patronales del IMSS e INFONAVIT. Cada resultado trae su procedimiento
 * paso a paso y el fundamento de cada paso. Sin dependencias; la aritmética es exacta (fracciones con BigInt) y se
 * redondea a centavos como la versión de Python.
 *
 * Los datos vienen de datos-fiscales-mx (https://github.com/Cumplida/datos-fiscales-mx). Lo que no se ha publicado no se
 * supone: el resultado dice «por publicarse».
 *
 * Cálculo con los datos que usted escribe; no sustituye la revisión de su contador.
 *
 * Licencia MIT. https://github.com/Cumplida/calculadoras-de-nomina-mx
 */
import DATOS from './datos.js';

export const VERSION = '0.1.0';
export const AVISO = 'Cálculo con los datos que usted escribe; no sustituye la revisión de su contador.';
export const FUNDAMENTOS = DATOS.fundamentos.fundamentos;
const TARIFAS = DATOS['tarifas-isr'];
const SUBSIDIO = DATOS['subsidio-para-el-empleo'];
const UMA = DATOS.uma;
const SALARIOS_MINIMOS = DATOS['salarios-minimos'];
const CUOTAS = DATOS['cuotas-imss'];

export const PERIODOS = { diario: ['diaria', 1], semanal: ['semanal', 7], decenal: ['decenal', 10], quincenal: ['quincenal', 15], mensual: ['mensual', null] };
const ZONAS = { general: 'Zona del Salario Mínimo General (ZSMG)', frontera: 'Zona Libre de la Frontera Norte (ZLFN)' };
const METODOS = ['articulo-96', 'reglamento-174'];

export class PorPublicarse extends Error {
  constructor(m) { super(m); this.name = 'PorPublicarse'; }
}

// ---------------------------------------------------------------------------------------------- fracciones exactas
const B = BigInt;
const mcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a || 1n; };
class F {
  constructor(n, d = 1n) { if (d < 0n) { n = -n; d = -d; } const g = mcd(n, d); this.n = n / g; this.d = d / g; }
  static de(x) {
    if (x instanceof F) return x;
    if (typeof x === 'bigint') return new F(x);
    let s = String(x).replace(/,/g, '').trim();
    if (typeof x === 'number') { if (!Number.isFinite(x)) throw new Error('no finito'); s = String(x); if (/e/i.test(s)) s = x.toFixed(10); }
    const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || (m[2] === '' && (m[3] === undefined || m[3] === ''))) throw new Error('no es número');
    const dec = m[3] || '';
    return new F(B((m[1] || '') + (m[2] || '0') + dec), 10n ** B(dec.length));
  }
  mas(o) { o = F.de(o); return new F(this.n * o.d + o.n * this.d, this.d * o.d); }
  menos(o) { o = F.de(o); return new F(this.n * o.d - o.n * this.d, this.d * o.d); }
  por(o) { o = F.de(o); return new F(this.n * o.n, this.d * o.d); }
  entre(o) { o = F.de(o); return new F(this.n * o.d, this.d * o.n); }
  cmp(o) { o = F.de(o); const a = this.n * o.d, b = o.n * this.d; return a < b ? -1 : a > b ? 1 : 0; }
  /** Redondeo a `dec` decimales, la mitad hacia arriba (lejos de cero), como ROUND_HALF_UP. */
  red(dec = 2) {
    const e = 10n ** B(dec); const neg = this.n < 0n; const n = neg ? -this.n : this.n;
    let q = (n * e * 2n + this.d) / (2n * this.d);
    return new F(neg ? -q : q, e);
  }
  num() { return Number(this.n) / Number(this.d); }
  txt(dec = 2) { const r = this.red(dec); const e = 10n ** B(dec); const neg = r.n < 0n; const n = neg ? -r.n : r.n; const v = n * e / r.d; const ent = v / e; const fr = (v % e).toString().padStart(dec, '0'); return (neg ? '-' : '') + ent.toString() + (dec ? '.' + fr : ''); }
}
const CERO = new F(0n);
const r2 = (x) => F.de(x).red(2);
const n2 = (x) => Number(r2(x).txt(2));
const n4 = (x) => Number(F.de(x).txt(4));
const min = (a, b) => (a.cmp(b) <= 0 ? a : b);
const max = (a, b) => (a.cmp(b) >= 0 ? a : b);
const pesos = (x) => r2(x).num().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function num(x, nombre, minimo = 0) {
  let v;
  try { v = F.de(x); } catch { throw new RangeError(`${nombre}: escriba un número; se recibió ${JSON.stringify(x)}.`); }
  if (minimo !== null && v.cmp(minimo) < 0) throw new RangeError(`${nombre}: no puede ser menor que ${minimo}.`);
  if (v.cmp(1000000000) > 0) throw new RangeError(`${nombre}: el número es demasiado grande.`);
  return v;
}
const vacio = (x) => x === undefined || x === null || x === '';
function anioMes(anio, mes) {
  anio = Number(anio); mes = Number(mes);
  if (!Number.isInteger(anio) || !Number.isInteger(mes)) throw new RangeError('Año y mes deben ser números.');
  if (anio !== 2026 && anio !== 2027) throw new RangeError('Año: estas calculadoras traen 2026 y lo publicado para 2027.');
  if (mes < 1 || mes > 12) throw new RangeError('Mes: de 1 a 12.');
  return [anio, mes];
}
function paso(pasos, concepto, valor, fundamento, detalle) {
  const p = { concepto, valor };
  if (detalle) p.detalle = detalle;
  if (fundamento) p.fundamento = Array.isArray(fundamento) ? fundamento : [fundamento];
  pasos.push(p);
}
function fundamentos(claves) { return [...new Set(claves)].map((c) => ({ clave: c, ...FUNDAMENTOS[c] })); }
const pad = (n) => String(n).padStart(2, '0');
const iso = (a, m, d) => `${a}-${pad(m)}-${pad(d)}`;

// ---------------------------------------------------------------------------------------------- datos oficiales
export function umaVigente(anio, mes) {
  const dia = iso(anio, mes, 1);
  const r = UMA.registros.find((x) => x.vigente_desde <= dia && dia <= x.vigente_hasta);
  return r ? { anio: r.anio, diaria: F.de(r.diario_mxn), mensual: F.de(r.mensual_mxn), fuente: `UMA ${r.anio}, DOF del ${r.fecha_de_publicacion}`, url: r.url } : null;
}
export function salarioMinimo(anio, zona = 'general') {
  if (!ZONAS[zona]) throw new RangeError('Zona: «general» o «frontera».');
  const r = SALARIOS_MINIMOS.registros.find((x) => x.anio === Number(anio) && x.zona === ZONAS[zona]);
  return r ? F.de(r.diario_mxn) : null;
}
export function tarifa(anio, periodo = 'mensual') {
  if (!PERIODOS[periodo]) throw new RangeError('Periodo: diario, semanal, decenal, quincenal o mensual.');
  const f = TARIFAS.registros.filter((r) => r.ejercicio === Number(anio) && r.tarifa === PERIODOS[periodo][0]).sort((a, b) => a.renglon - b.renglon);
  return f.length ? f : null;
}
export function subsidioVigente(anio, mes) {
  const dia = iso(anio, mes, 1);
  return SUBSIDIO.registros.find((x) => x.vigente_desde <= dia && dia <= x.vigente_hasta) || null;
}
export function diasDeVacaciones(anios) {
  const n = Math.trunc(Number(anios));
  if (!(n >= 1)) return 0;
  return n <= 5 ? 10 + 2 * n : 22 + 2 * Math.floor((n - 6) / 5);
}
export function tablaDeVacaciones(hasta = 35) {
  const filas = [];
  for (let n = 1; n <= hasta;) {
    const d = diasDeVacaciones(n); let m = n;
    while (m + 1 <= hasta && diasDeVacaciones(m + 1) === d) m++;
    filas.push({ desde: n, hasta: m, dias: d }); n = m + 1;
  }
  return filas;
}

// ---------------------------------------------------------------------------------------------- ISR con tarifa
function isrTarifa(base, anio, periodo = 'mensual') {
  const filas = tarifa(anio, periodo);
  if (!filas) throw new PorPublicarse(`La tarifa del ISR de ${anio} (Anexo 8 de la RMF para ${anio}) todavía no se publica en el DOF.`);
  base = r2(base);
  if (base.cmp('0.01') < 0) return { base: 0, renglon: null, limiteInferior: 0, excedente: 0, tasa: 0, impuestoMarginal: 0, cuotaFija: 0, isr: 0, _isr: CERO };
  let fila = null;
  for (const r of filas) if (F.de(r.limite_inferior_mxn).cmp(base) <= 0) fila = r;
  const li = F.de(fila.limite_inferior_mxn), cf = F.de(fila.cuota_fija_mxn), tasa = F.de(fila.tasa_excedente_pct);
  const exc = base.menos(li);
  const marginal = r2(exc.por(tasa).entre(100));
  const isr = cf.mas(marginal);
  return { base: base.num(), renglon: fila.renglon, limiteInferior: li.num(), excedente: n2(exc), tasa: tasa.num(), impuestoMarginal: marginal.num(), cuotaFija: cf.num(), isr: n2(isr), _isr: isr };
}
export function isrConTarifa(base, anio, periodo = 'mensual') { const { _isr, ...r } = isrTarifa(num(base, 'Base'), anio, periodo); return r; }

function subsidio(base, anio, mes, periodo) {
  const reg = subsidioVigente(anio, mes);
  if (!reg) return null;
  const pct = F.de(reg.porcentaje_de_la_uma_mensual), umaM = F.de(reg.uma_mensual_mxn), tope = F.de(reg.ingreso_mensual_maximo_mxn);
  const exacto = umaM.por(pct).entre(100);
  const dias = PERIODOS[periodo][1];
  let mensualBase, monto;
  if (dias === null) { mensualBase = r2(base); monto = r2(exacto); } else {
    mensualBase = r2(F.de(base).entre(dias).por('30.4'));
    monto = min(r2(exacto.por(dias).entre('30.4')), r2(exacto));
  }
  const aplica = mensualBase.cmp(tope) <= 0;
  return { aplica, monto: aplica ? monto : CERO, porcentaje: reg.porcentaje_de_la_uma_mensual, umaMensual: umaM, tope, ingresoMensual: mensualBase, dias, mensual: r2(exacto), transitorio: reg.vigente_desde === '2026-01-01' && reg.vigente_hasta === '2026-01-31' };
}
function netoDelMes(base, anio, mes) {
  const t = isrTarifa(base, anio, 'mensual');
  const s = subsidio(base, anio, mes, 'mensual');
  return [t, s, max(CERO, t._isr.menos(s ? s.monto : CERO))];
}

// ---------------------------------------------------------------------------------------------- 1. ISR de un sueldo
export function isrSueldo({ ingreso, periodo = 'mensual', anio = 2026, mes = 12, soloSalarioMinimo = false } = {}) {
  [anio, mes] = anioMes(anio, mes);
  if (!PERIODOS[periodo]) throw new RangeError('Periodo: diario, semanal, decenal, quincenal o mensual.');
  const ing = num(ingreso, 'Ingreso del periodo');
  const pasos = [], avisos = [];
  const claves = ['lisr-96', 'anexo-8', ...(periodo !== 'mensual' ? ['rmf-3-12-2'] : [])];
  paso(pasos, 'Ingreso gravado del periodo', n2(ing), 'lisr-96', 'Sueldo y demás percepciones gravadas del periodo, sin las partes exentas.');
  if (soloSalarioMinimo) {
    paso(pasos, 'Retención', 0, 'lisr-96', 'No se retiene a quien en el mes únicamente percibe un salario mínimo general (artículo 96, primer párrafo).');
    return { ingreso: n2(ing), periodo, anio, mes, isrTarifa: 0, subsidio: 0, isrARetener: 0, subsidioNoEntregado: 0, tarifa: null, pasos, avisos, fundamento: fundamentos(claves), aviso: AVISO };
  }
  const t = isrTarifa(ing, anio, periodo);
  const nombre = { diario: 'diaria', semanal: 'de 7 días', decenal: 'de 10 días', quincenal: 'de 15 días', mensual: 'mensual' }[periodo];
  paso(pasos, `Renglón ${t.renglon} de la tarifa ${nombre} de ${anio}`, t.limiteInferior, 'anexo-8', 'Límite inferior del renglón en que cae el ingreso.');
  paso(pasos, 'Excedente sobre el límite inferior', t.excedente);
  paso(pasos, `Impuesto marginal (${t.tasa.toFixed(2)} % del excedente)`, t.impuestoMarginal, 'anexo-8');
  paso(pasos, 'Cuota fija del renglón', t.cuotaFija, 'anexo-8');
  paso(pasos, 'ISR según tarifa', t.isr, 'lisr-96', 'Impuesto marginal más cuota fija.');
  const s = subsidio(ing, anio, mes, periodo);
  if (!s) throw new PorPublicarse(`El subsidio para el empleo de ${anio} todavía no se publica en el DOF.`);
  const fs = ['subsidio', ...(s.transitorio ? ['subsidio-t2'] : [])];
  claves.push(...fs);
  if (s.dias) paso(pasos, 'Ingreso llevado a mes (para el tope del subsidio)', n2(s.ingresoMensual), null, `Ingreso entre ${s.dias} días por 30.4. El decreto mide el ingreso del mes de calendario; para un periodo menor a un mes, ésta es una estimación del mes.`);
  if (s.aplica) paso(pasos, 'Subsidio para el empleo', n2(s.monto), fs, `UMA mensual ${pesos(s.umaMensual)} por ${s.porcentaje} % = ${pesos(s.mensual)} al mes${s.dias ? `; entre 30.4 por ${s.dias} días` : ''}.`);
  else paso(pasos, 'Subsidio para el empleo', 0, 'subsidio', `El ingreso del mes (${pesos(s.ingresoMensual)}) excede de ${pesos(s.tope)}: no hay subsidio.`);
  const neto = t._isr.menos(s.monto);
  const retener = max(CERO, neto), noEntregado = max(CERO, CERO.menos(neto));
  paso(pasos, 'ISR a retener', n2(retener), ['lisr-96', 'subsidio'], 'ISR según tarifa menos subsidio' + (noEntregado.cmp(0) > 0 ? '; el subsidio que excede al impuesto no se entrega ni se aplica después.' : '.'));
  if (noEntregado.cmp(0) > 0) avisos.push(`El subsidio excede al impuesto en ${pesos(noEntregado)}: esa diferencia no se entrega a la persona ni se aplica contra impuestos posteriores (decreto, artículo Segundo, segundo párrafo).`);
  const { _isr, ...tt } = t;
  return { ingreso: n2(ing), periodo, anio, mes, tarifa: tt, isrTarifa: t.isr, subsidio: n2(s.monto), isrARetener: n2(retener), subsidioNoEntregado: n2(noEntregado), pasos, avisos, fundamento: fundamentos(claves), aviso: AVISO };
}

// ---------------------------------------------------------------------------------------------- ISR de un pago anual
function isrPagoExtraordinario(gravado, sueldoMensual, anio, mes, metodo, pasos, claves, nombre) {
  if (!METODOS.includes(metodo)) throw new RangeError('Método: «articulo-96» o «reglamento-174».');
  if (!tarifa(anio, 'mensual')) return null;
  gravado = r2(gravado); const sueldo = r2(sueldoMensual);
  if (metodo === 'articulo-96') {
    claves.push('lisr-96', 'anexo-8', 'subsidio');
    const [t1, s1, a1] = netoDelMes(sueldo.mas(gravado), anio, mes);
    const [t0, s0, a0] = netoDelMes(sueldo, anio, mes);
    paso(pasos, `Sueldo del mes más ${nombre} gravado`, n2(sueldo.mas(gravado)), 'lisr-96', 'El artículo 96 grava la totalidad de los ingresos del mes.');
    paso(pasos, 'ISR del mes con el pago (tarifa menos subsidio)', n2(a1), ['anexo-8', 'subsidio'], `Tarifa ${pesos(t1._isr)}, subsidio ${pesos(s1 ? s1.monto : 0)}.`);
    paso(pasos, 'ISR del mes sin el pago (tarifa menos subsidio)', n2(a0), ['anexo-8', 'subsidio'], `Tarifa ${pesos(t0._isr)}, subsidio ${pesos(s0 ? s0.monto : 0)}.`);
    const isr = a1.menos(a0);
    paso(pasos, `ISR que corresponde al ${nombre}`, n2(isr), 'lisr-96', 'Diferencia de los dos renglones anteriores.');
    return { metodo, isr: n2(isr), tasa: null };
  }
  claves.push('rlisr-174', 'lisr-96', 'anexo-8');
  if (gravado.cmp(0) <= 0) { paso(pasos, `ISR del ${nombre}`, 0, 'rlisr-174', 'No hay parte gravada.'); return { metodo, isr: 0, tasa: 0 }; }
  const f1 = r2(gravado.entre(365).por('30.4'));
  paso(pasos, 'I. Parte gravada entre 365 por 30.4', n2(f1), 'rlisr-174');
  const t2 = isrTarifa(f1.mas(sueldo), anio, 'mensual');
  paso(pasos, 'II. ISR de esa cantidad más el sueldo mensual (tarifa del artículo 96)', t2.isr, ['rlisr-174', 'anexo-8'], `Base ${pesos(f1.mas(sueldo))}.`);
  const t0 = isrTarifa(sueldo, anio, 'mensual');
  const f3 = t2._isr.menos(t0._isr);
  paso(pasos, 'III. Menos el ISR del sueldo mensual solo', n2(f3), 'rlisr-174', `ISR del sueldo: ${pesos(t0._isr)}.`);
  const tasa = f1.cmp(0) > 0 ? f3.entre(f1).por(100) : CERO;
  paso(pasos, 'V. Tasa: III entre I, por cien', n4(tasa), 'rlisr-174', 'En por ciento, a cuatro decimales en pantalla; la cuenta usa la tasa completa.');
  const isr = f1.cmp(0) > 0 ? r2(gravado.por(f3).entre(f1)) : CERO;
  paso(pasos, `IV. ISR del ${nombre}: parte gravada por la tasa`, n2(isr), 'rlisr-174');
  return { metodo, isr: n2(isr), tasa: n4(tasa) };
}
function exencion(monto, veces, anio, mes, pasos, claves, nombre) {
  const u = umaVigente(anio, mes);
  if (!u) return null;
  const tope = r2(u.diaria.por(veces));
  const exento = min(r2(monto), tope);
  claves.push('lisr-93-xiv', 'desindexacion', 'uma');
  const N = nombre[0].toUpperCase() + nombre.slice(1);
  paso(pasos, `Tope exento: ${veces} UMA de ${u.diaria.txt(2)}`, n2(tope), ['lisr-93-xiv', 'desindexacion', 'uma'], `${u.fuente}. La ley dice «salario mínimo»; el decreto de desindexación lo refiere a la UMA. El tope es por año de calendario y por concepto.`);
  paso(pasos, `${N} exento`, n2(exento), 'lisr-93-xiv');
  paso(pasos, `${N} gravado`, n2(r2(monto).menos(exento)), 'lisr-93-xiv');
  return exento;
}
function resultadoExtra(base, monto, exento, isr, anio, mes, pasos, avisos, claves) {
  if (exento === null) avisos.push(`La UMA que rige en ${pad(mes)}/${anio} todavía no se publica: no se calcula la parte exenta ni el ISR (por publicarse).`);
  else if (isr === null) avisos.push(`La tarifa del ISR de ${anio} todavía no se publica en el DOF: el ISR queda por publicarse.`);
  return {
    ...base, monto: n2(monto), exento: exento === null ? null : n2(exento), gravado: exento === null ? null : n2(r2(monto).menos(exento)),
    isr: isr ? isr.isr : null, tasa: isr ? isr.tasa : null, metodo: isr ? isr.metodo : null, neto: isr ? n2(r2(monto).menos(isr.isr)) : null,
    pasos, avisos, fundamento: fundamentos(claves), aviso: AVISO,
  };
}
const bisiesto = (a) => a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0);

export function aguinaldo({ salarioDiario, diasTrabajados = 365, diasDeAguinaldo = 15, sueldoMensual = null, anio = 2026, mes = 12, metodo = 'articulo-96' } = {}) {
  [anio, mes] = anioMes(anio, mes);
  const sd = num(salarioDiario, 'Salario diario');
  const diasAnio = bisiesto(anio) ? 366 : 365;
  const trab = num(diasTrabajados, 'Días trabajados en el año');
  if (trab.cmp(diasAnio) > 0) throw new RangeError(`Días trabajados: no pueden ser más de ${diasAnio}.`);
  const da = num(diasDeAguinaldo, 'Días de aguinaldo');
  if (da.cmp(15) < 0) throw new RangeError('Días de aguinaldo: la LFT da por lo menos quince (artículo 87).');
  const sueldo = vacio(sueldoMensual) ? r2(sd.por(30)) : num(sueldoMensual, 'Sueldo mensual');
  const pasos = [], avisos = [], claves = ['lft-87'];
  const monto = r2(sd.por(da).por(trab).entre(diasAnio));
  paso(pasos, 'Aguinaldo', n2(monto), 'lft-87', `Salario diario ${pesos(sd)} por ${da.txt(0)} días${trab.cmp(diasAnio) < 0 ? `, por ${trab.num()} de ${diasAnio} días trabajados` : ''}.`);
  const exento = exencion(monto, 30, anio, mes, pasos, claves, 'aguinaldo');
  const isr = exento === null ? null : isrPagoExtraordinario(monto.menos(exento), sueldo, anio, mes, metodo, pasos, claves, 'aguinaldo');
  return resultadoExtra({ salarioDiario: n2(sd), diasTrabajados: trab.num(), sueldoMensual: n2(sueldo), anio, mes }, monto, exento, isr, anio, mes, pasos, avisos, claves);
}

export function primaVacacional({ salarioDiario, aniosDeServicio = 1, porcentaje = 25, diasPorContrato = null, sueldoMensual = null, anio = 2026, mes = 12, metodo = 'articulo-96' } = {}) {
  [anio, mes] = anioMes(anio, mes);
  const sd = num(salarioDiario, 'Salario diario');
  const n = Math.trunc(num(aniosDeServicio, 'Años de servicio').num());
  const pct = num(porcentaje, 'Porcentaje de prima');
  if (pct.cmp(25) < 0) throw new RangeError('Porcentaje de prima: la LFT da por lo menos 25 % (artículo 80).');
  const pasos = [], avisos = [], claves = ['lft-76', 'lft-80'];
  let dv;
  if (vacio(diasPorContrato)) {
    if (n < 1) throw new RangeError('Años de servicio: las vacaciones del artículo 76 se generan al cumplir un año; para menos, use el finiquito (parte proporcional, artículo 79).');
    dv = F.de(diasDeVacaciones(n));
    paso(pasos, `Días de vacaciones con ${n} año${n !== 1 ? 's' : ''} de servicio`, dv.num(), 'lft-76');
  } else {
    dv = num(diasPorContrato, 'Días de vacaciones');
    paso(pasos, 'Días de vacaciones (los que usted escribió)', dv.num(), 'lft-76', n >= 1 ? `La LFT da ${diasDeVacaciones(n)} con ${n} año(s); un contrato puede dar más.` : null);
  }
  const vac = r2(sd.por(dv));
  paso(pasos, 'Salario de las vacaciones', n2(vac), 'lft-76', `${pesos(sd)} por ${dv.num()} días.`);
  const monto = r2(vac.por(pct).entre(100));
  paso(pasos, `Prima vacacional (${pct.num()} %)`, n2(monto), 'lft-80');
  const exento = exencion(monto, 15, anio, mes, pasos, claves, 'prima vacacional');
  let isr = null;
  if (exento !== null) {
    const sueldo = vacio(sueldoMensual) ? r2(sd.por(30)) : num(sueldoMensual, 'Sueldo mensual');
    isr = isrPagoExtraordinario(monto.menos(exento), sueldo, anio, mes, metodo, pasos, claves, 'prima vacacional');
  }
  return resultadoExtra({ salarioDiario: n2(sd), aniosDeServicio: n, diasDeVacaciones: dv.num(), salarioDeVacaciones: n2(vac), porcentaje: pct.num(), anio, mes }, monto, exento, isr, anio, mes, pasos, avisos, claves);
}

export function ptu({ monto, sueldoMensual, anio = 2026, mes = 5, metodo = 'articulo-96' } = {}) {
  [anio, mes] = anioMes(anio, mes);
  const m = num(monto, 'PTU');
  const sueldo = num(sueldoMensual, 'Sueldo mensual');
  const pasos = [], avisos = [], claves = [];
  paso(pasos, 'PTU que recibe la persona', n2(m));
  const exento = exencion(m, 15, anio, mes, pasos, claves, 'PTU');
  const isr = exento === null ? null : isrPagoExtraordinario(r2(m).menos(exento), sueldo, anio, mes, metodo, pasos, claves, 'PTU');
  return resultadoExtra({ sueldoMensual: n2(sueldo), anio, mes }, m, exento, isr, anio, mes, pasos, avisos, claves);
}

// ---------------------------------------------------------------------------------------------- finiquito
function fecha(x, nombre) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(x || ''));
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1) throw new RangeError(`${nombre}: escriba la fecha como AAAA-MM-DD.`);
  return d;
}
const DIA = 86400000;
const masDias = (d, n) => new Date(d.getTime() + n * DIA);
const difDias = (a, b) => Math.round((a - b) / DIA);
const isoD = (d) => d.toISOString().slice(0, 10);
function masAnios(d, n) {
  const a = d.getUTCFullYear() + n, m = d.getUTCMonth(), dd = d.getUTCDate();
  if (m === 1 && dd === 29 && !bisiesto(a)) return new Date(Date.UTC(a, 2, 1));
  return new Date(Date.UTC(a, m, dd));
}
function masMeses(d, n) {
  let m = d.getUTCMonth() + n; const a = d.getUTCFullYear() + Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  const dias = [31, bisiesto(a) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m];
  if (d.getUTCDate() > dias) return masDias(new Date(Date.UTC(a, m, dias)), 1);
  return new Date(Date.UTC(a, m, d.getUTCDate()));
}
function antiguedadF(ini, baja) {
  if (baja < ini) throw new RangeError('La fecha de baja no puede ser anterior a la de ingreso.');
  const fin = masDias(baja, 1);
  let n = 0;
  while (masAnios(ini, n + 1) <= fin) n++;
  const aniv = masAnios(ini, n);
  const dias = difDias(fin, aniv);
  const masDeSeis = masMeses(aniv, 6) < fin;
  return { anios: n, diasDesdeAniversario: dias, ultimoAniversario: isoD(aniv), aniosConFraccion: F.de(n).mas(new F(B(dias), 365n)), aniosParaExencion: n + (masDeSeis ? 1 : 0), diasTotales: difDias(fin, ini) };
}
export function antiguedad(fechaDeIngreso, fechaDeBaja) {
  const a = antiguedadF(fecha(fechaDeIngreso, 'Fecha de ingreso'), fecha(fechaDeBaja, 'Fecha de baja'));
  return { ...a, aniosConFraccion: n4(a.aniosConFraccion) };
}

export function finiquito({
  fechaDeIngreso, fechaDeBaja, salarioDiario, salarioDiarioIntegrado = null, zona = 'general', diasDeSalarioPendientes = 0,
  diasDeVacacionesPendientes = 0, porcentajePrimaVacacional = 25, diasDeAguinaldo = 15, aguinaldoYaPagado = false,
  otrosSueldosDelMes = 0, ultimoSueldoMensual = null, primaDeAntiguedad = false, tresMeses = false, veinteDiasPorAnio = false,
} = {}) {
  const ini = fecha(fechaDeIngreso, 'Fecha de ingreso'), baja = fecha(fechaDeBaja, 'Fecha de baja');
  const [anio, mes] = anioMes(baja.getUTCFullYear(), baja.getUTCMonth() + 1);
  const sd = num(salarioDiario, 'Salario diario');
  const sdi = vacio(salarioDiarioIntegrado) ? sd : num(salarioDiarioIntegrado, 'Salario diario integrado');
  if (sdi.cmp(sd) < 0) throw new RangeError('El salario diario integrado no puede ser menor que el salario diario.');
  const a = antiguedadF(ini, baja);
  const pasos = [], avisos = [], claves = [], conceptos = [];
  const concepto = (clave, nombre, monto, exento, fund, detalle) => conceptos.push({ clave, concepto: nombre, monto: n2(monto), exento: exento === null ? null : n2(exento), gravado: exento === null ? null : n2(r2(monto).menos(exento)), fundamento: fund, detalle });
  const af = a.aniosConFraccion.txt(4);
  paso(pasos, 'Antigüedad', `${a.anios} años y ${a.diasDesdeAniversario} días`, null, `Del ${isoD(ini)} al ${isoD(baja)}, contando el día de la baja; con fracción, ${af} años (días entre 365).`);
  const u = umaVigente(anio, mes), sm = salarioMinimo(anio, zona);
  if (!u || !sm) throw new PorPublicarse(`La UMA o el salario mínimo que rigen en ${pad(mes)}/${anio} todavía no se publican: por publicarse.`);
  const dsp = num(diasDeSalarioPendientes, 'Días de salario pendientes');
  const sp = r2(sd.por(dsp));
  if (sp.cmp(0) > 0) concepto('salarios', 'Salarios pendientes', sp, CERO, ['lisr-96'], `${pesos(sd)} por ${dsp.num()} días.`);
  const diasAnio = bisiesto(anio) ? 366 : 365;
  const inicioAnio = new Date(Math.max(ini.getTime(), Date.UTC(anio, 0, 1)));
  const trab = difDias(baja, inicioAnio) + 1;
  const da = num(diasDeAguinaldo, 'Días de aguinaldo');
  if (!aguinaldoYaPagado) {
    const ag = r2(sd.por(da).por(trab).entre(diasAnio));
    concepto('aguinaldo', 'Aguinaldo proporcional', ag, min(ag, r2(u.diaria.por(30))), ['lft-87', 'lisr-93-xiv'], `${pesos(sd)} por ${da.num()} días por ${trab} de ${diasAnio} días del año; exento hasta 30 UMA (${pesos(u.diaria.por(30))}).`);
    claves.push('lft-87', 'lisr-93-xiv', 'desindexacion', 'uma');
  }
  const dvAnio = diasDeVacaciones(a.anios + 1);
  const vacProp = F.de(dvAnio).por(a.diasDesdeAniversario).entre(365);
  const vpd = num(diasDeVacacionesPendientes, 'Días de vacaciones pendientes');
  const vac = r2(sd.por(vacProp.mas(vpd)));
  if (vac.cmp(0) > 0) {
    concepto('vacaciones', 'Vacaciones (proporcionales y pendientes)', vac, CERO, ['lft-76', 'lft-79'], `${dvAnio} días del año de servicio en curso por ${a.diasDesdeAniversario} de 365 días = ${vacProp.txt(4)} días${vpd.cmp(0) > 0 ? `, más ${vpd.num()} pendientes` : ''}, por ${pesos(sd)}.`);
    claves.push('lft-76', 'lft-79');
  }
  const pct = num(porcentajePrimaVacacional, 'Porcentaje de prima vacacional');
  const pv = r2(vac.por(pct).entre(100));
  if (pv.cmp(0) > 0) {
    concepto('prima_vacacional', 'Prima vacacional', pv, min(pv, r2(u.diaria.por(15))), ['lft-80', 'lisr-93-xiv'], `${pct.num()} % de las vacaciones; exento hasta 15 UMA (${pesos(u.diaria.por(15))}).`);
    claves.push('lft-80', 'lisr-93-xiv', 'desindexacion', 'uma');
  }
  const sep = [];
  if (primaDeAntiguedad) {
    const base = min(max(sdi, sm), r2(sm.por(2)));
    sep.push(['prima_de_antiguedad', 'Prima de antigüedad', r2(base.por(12).por(a.aniosConFraccion)), ['lft-162', 'lft-485', 'lft-486'], `12 días por ${af} años por ${pesos(base)} (salario entre el mínimo y el doble del mínimo de la zona, ${pesos(sm)} y ${pesos(sm.por(2))}).`]);
    claves.push('lft-162', 'lft-485', 'lft-486', 'salario-minimo');
  }
  if (tresMeses) {
    sep.push(['tres_meses', 'Indemnización de tres meses', r2(sdi.por(90)), ['lft-48', 'lft-50', 'lft-89'], `90 días (tres meses de 30 días, artículo 89) por ${pesos(sdi)}.`]);
    claves.push('lft-48', 'lft-50', 'lft-89');
  }
  if (veinteDiasPorAnio) {
    sep.push(['veinte_dias', 'Veinte días por año de servicios', r2(sdi.por(20).por(a.aniosConFraccion)), ['lft-50', 'lft-89'], `20 días por ${af} años por ${pesos(sdi)}.`]);
    claves.push('lft-50', 'lft-89');
  }
  const totalSep = sep.reduce((s, x) => s.mas(x[2]), CERO);
  const topeSep = r2(u.diaria.por(90).por(a.aniosParaExencion));
  const exSep = min(totalSep, topeSep);
  let restante = exSep;
  for (const [clave, nombre, m, fund, det] of sep) { const e = min(m, restante); restante = restante.menos(e); concepto(clave, nombre, m, e, [...fund, 'lisr-93-xiii'], det); }
  if (sep.length) {
    claves.push('lisr-93-xiii', 'desindexacion', 'tesis-uma-xiii', 'uma');
    paso(pasos, 'Tope exento de los pagos por separación', n2(topeSep), ['lisr-93-xiii', 'desindexacion', 'tesis-uma-xiii'], `90 UMA (${pesos(u.diaria)}) por ${a.aniosParaExencion} año(s) de servicio (toda fracción de más de seis meses cuenta como año); la exención se reparte en el orden de los conceptos.`);
  }
  for (const c of conceptos) paso(pasos, c.concepto, c.monto, c.fundamento, c.detalle);
  const total = conceptos.reduce((s, c) => s.mas(c.monto), CERO);
  const ordinario = conceptos.filter((c) => ['salarios', 'aguinaldo', 'vacaciones', 'prima_vacacional'].includes(c.clave)).reduce((s, c) => s.mas(c.gravado), CERO);
  const gravadoSep = totalSep.menos(exSep);
  let isrOrd = null, isrSep = null, tasaSep = null;
  const usmo = vacio(ultimoSueldoMensual) ? r2(sd.por(30)) : num(ultimoSueldoMensual, 'Último sueldo mensual ordinario');
  if (!tarifa(anio, 'mensual')) avisos.push(`La tarifa del ISR de ${anio} todavía no se publica: el ISR queda por publicarse.`);
  else {
    claves.push('lisr-96', 'anexo-8', 'subsidio');
    const otros = num(otrosSueldosDelMes, 'Otros sueldos del mes');
    const n1 = netoDelMes(otros.mas(ordinario), anio, mes)[2], n0 = netoDelMes(otros, anio, mes)[2];
    isrOrd = n1.menos(n0);
    paso(pasos, 'Gravado ordinario (salarios, vacaciones, aguinaldo y prima vacacional)', n2(ordinario), 'lisr-96');
    paso(pasos, 'ISR del gravado ordinario', n2(isrOrd), ['lisr-96', 'anexo-8', 'subsidio'], `ISR del mes con el finiquito menos el ISR del mes sin él (tarifa mensual menos subsidio), sumando los sueldos del mes ya pagados (${pesos(otros)}).`);
    if (sep.length) {
      claves.push('lisr-95');
      paso(pasos, 'Gravado de los pagos por separación', n2(gravadoSep), 'lisr-93-xiii');
      if (gravadoSep.cmp(0) <= 0) isrSep = CERO;
      else if (gravadoSep.cmp(usmo) < 0) {
        isrSep = isrTarifa(gravadoSep, anio, 'mensual')._isr;
        paso(pasos, 'ISR de la separación: tarifa mensual', n2(isrSep), ['lisr-96', 'anexo-8'], `El gravado es menor que el último sueldo mensual ordinario (${pesos(usmo)}): se le aplica la tarifa (artículo 96).`);
      } else {
        const t = isrTarifa(usmo, anio, 'mensual');
        tasaSep = t._isr.entre(usmo).por(100);
        isrSep = r2(gravadoSep.por(t._isr).entre(usmo));
        paso(pasos, 'Tasa: ISR del último sueldo mensual ordinario entre ese sueldo', n4(tasaSep), ['lisr-96', 'lisr-95'], `ISR de ${pesos(usmo)} con la tarifa: ${pesos(t._isr)}; en por ciento.`);
        paso(pasos, 'ISR de la separación: gravado por la tasa', n2(isrSep), ['lisr-96', 'lisr-95']);
      }
    }
  }
  const isrTotal = isrOrd === null ? null : isrOrd.mas(isrSep || CERO);
  if (isrTotal) { paso(pasos, 'ISR a retener', n2(isrTotal)); paso(pasos, 'Neto a pagar', n2(total.menos(isrTotal))); }
  if (!sep.length) avisos.push('No se marcó ningún concepto de separación: es el finiquito de partes proporcionales. La prima de antigüedad, los tres meses y los veinte días por año se agregan sólo si usted los marca; esta calculadora no dice si proceden.');
  return {
    antiguedad: { anios: a.anios, diasDesdeAniversario: a.diasDesdeAniversario, aniosConFraccion: n4(a.aniosConFraccion), aniosParaExencion: a.aniosParaExencion },
    conceptos, total: n2(total), exento: n2(conceptos.reduce((s, c) => s.mas(c.exento), CERO)), gravadoOrdinario: n2(ordinario), gravadoSeparacion: n2(gravadoSep),
    isrOrdinario: isrOrd === null ? null : n2(isrOrd), isrSeparacion: isrSep === null ? null : n2(isrSep), tasaSeparacion: tasaSep === null ? null : n4(tasaSep),
    isr: isrTotal === null ? null : n2(isrTotal), neto: isrTotal === null ? null : n2(total.menos(isrTotal)), pasos, avisos, fundamento: fundamentos(claves), aviso: AVISO,
  };
}

// ---------------------------------------------------------------------------------------------- cuotas IMSS e INFONAVIT
function rangoCesantia(sbc, sm, umaD) {
  if (sbc.cmp(sm) <= 0) return 0;
  const veces = r2(sbc.entre(umaD));
  const lims = ['1.50', '2.00', '2.50', '3.00', '3.50', '4.00'];
  for (let i = 0; i < lims.length; i++) if (veces.cmp(lims[i]) <= 0) return i + 1;
  return 7;
}
export function cuotasImss({ sbcDiario, dias = null, primaRiesgo = '0.54355', anio = 2026, mes = 12, zona = 'general' } = {}) {
  [anio, mes] = anioMes(anio, mes);
  const sbcIn = num(sbcDiario, 'Salario base de cotización diario');
  const diasMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  dias = vacio(dias) ? diasMes : Math.trunc(num(dias, 'Días cotizados').num());
  if (dias < 0 || dias > 31) throw new RangeError('Días cotizados: de 0 a 31.');
  const prima = num(primaRiesgo, 'Prima de riesgo de trabajo');
  if (prima.cmp(15) > 0) throw new RangeError('Prima de riesgo de trabajo: en por ciento (por ejemplo 0.54355).');
  const u = umaVigente(anio, mes), sm = salarioMinimo(anio, zona);
  const filas = CUOTAS.registros.filter((r) => r.ejercicio === anio);
  const faltan = [['la UMA', u], ['el salario mínimo', sm], ['los porcentajes', filas.length ? filas : null]].filter((x) => !x[1]).map((x) => x[0]);
  if (faltan.length) throw new PorPublicarse(`Para ${pad(mes)}/${anio} falta${faltan.length > 1 ? 'n' : ''} ${faltan.join(' y ')}: por publicarse.`);
  const pasos = [], avisos = [], claves = ['lss-28', 'desindexacion', 'uma', 'salario-minimo'];
  const tope = r2(u.diaria.por(25));
  let sbc = sbcIn;
  if (sbc.cmp(tope) > 0) { sbc = tope; avisos.push(`El SBC excede de 25 UMA (${pesos(tope)}): se cotiza con el tope (LSS 28).`); }
  if (sbc.cmp(sm) < 0) { sbc = sm; avisos.push(`El SBC es menor que el salario mínimo de la zona (${pesos(sm)}): se cotiza con el mínimo (LSS 28).`); }
  paso(pasos, 'Salario base de cotización diario', n2(sbc), 'lss-28', `Entre el salario mínimo (${pesos(sm)}) y 25 UMA (${pesos(tope)}).`);
  paso(pasos, 'Días cotizados', dias);
  const pct = {};
  for (const r of filas) pct[`${r.ramo}|${r.concepto}`] = [F.de(r.patron_pct), F.de(r.trabajador_pct)];
  const rangos = filas.filter((r) => r.ramo.startsWith('Cesantía') && r.concepto.startsWith('Cuota patronal'));
  const ces = rangos[rangoCesantia(sbc, sm, u.diaria)];
  const exc3 = max(CERO, sbc.menos(u.diaria.por(3)));
  const sd = sbc.por(dias);
  const p = (ramo, c) => pct[`${ramo}|${c}`];
  const renglones = [
    ['Enfermedades y maternidad: cuota fija', u.diaria.por(dias), p('Enfermedades y maternidad', 'Prestaciones en especie: cuota fija por cada asegurado'), 'lss-106', `UMA diaria ${pesos(u.diaria)} por ${dias} días`],
    ['Enfermedades y maternidad: excedente de 3 UMA', exc3.por(dias), p('Enfermedades y maternidad', 'Prestaciones en especie: excedente de tres UMA'), 'lss-106', `SBC menos 3 UMA (${pesos(exc3)}) por ${dias} días`],
    ['Enfermedades y maternidad: prestaciones en dinero', sd, p('Enfermedades y maternidad', 'Prestaciones en dinero'), 'lss-107', null],
    ['Enfermedades y maternidad: gastos médicos de pensionados', sd, p('Enfermedades y maternidad', 'Gastos médicos de pensionados y sus beneficiarios'), 'lss-25', null],
    ['Riesgos de trabajo', sd, [prima, CERO], 'lss-71-73', 'Prima de la empresa'],
    ['Invalidez y vida', sd, p('Invalidez y vida', 'Cuota'), 'lss-147', null],
    ['Guarderías y prestaciones sociales', sd, p('Guarderías y prestaciones sociales', 'Prima'), 'lss-211', null],
    ['Retiro', sd, p('Retiro', 'Cuota'), 'lss-168', null],
    [`Cesantía y vejez: ${ces.concepto.replace('Cuota patronal, salario base de cotización de ', 'patrón, rango ')}`, sd, [F.de(ces.patron_pct), CERO], 'lss-168', null],
    ['Cesantía y vejez: trabajador', sd, p('Cesantía en edad avanzada y vejez', 'Cuota del trabajador'), 'lss-168', null],
    ['INFONAVIT', sd, p('Vivienda (INFONAVIT)', 'Aportación patronal'), 'linfonavit-29', null],
  ];
  const minimo = sbc.cmp(sm) <= 0;
  if (minimo) { claves.push('lss-36'); avisos.push('El trabajador cotiza con el salario mínimo: su cuota la paga íntegra el patrón (LSS 36).'); }
  const detalle = []; let tp = CERO, tt = CERO;
  for (const [nombre, base, [pp, pt], fund, det] of renglones) {
    let cp = r2(base.por(pp).entre(100)), ct = r2(base.por(pt).entre(100));
    if (minimo && ct.cmp(0) > 0) { cp = cp.mas(ct); ct = CERO; }
    tp = tp.mas(cp); tt = tt.mas(ct); claves.push(fund);
    detalle.push({ concepto: nombre, base: n2(base), patronPct: pp.num(), trabajadorPct: pt.num(), patron: n2(cp), trabajador: n2(ct), fundamento: fund });
    paso(pasos, nombre, n2(cp.mas(ct)), fund, `${det ? det + '; ' : ''}patrón ${pp.num()} %, trabajador ${pt.num()} %`);
  }
  paso(pasos, 'Total del patrón (IMSS e INFONAVIT)', n2(tp), 'lss-39');
  paso(pasos, 'Total del trabajador (se le retiene)', n2(tt));
  const infonavit = detalle[detalle.length - 1].patron;
  return { sbc: n2(sbc), dias, anio, mes, rangoCesantia: ces.concepto, detalle, totalPatron: n2(tp), totalTrabajador: n2(tt), imssPatron: n2(tp.menos(infonavit)), infonavit, total: n2(tp.mas(tt)), pasos, avisos, fundamento: fundamentos(claves), aviso: AVISO };
}
