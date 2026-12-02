// Las once herramientas del servidor: esquema de entrada, cálculo con las librerías abiertas de Cumplida y una salida
// con el mismo sobre para todas (resultado, procedimiento, fundamento, avisos, lo que no hace y la fuente).
// No depende del protocolo: servidor.js las registra y las pruebas pueden llamarlas directo.

import { readFileSync } from 'node:fs';
import * as z from 'zod';

import * as rfcMx from './librerias/rfc-mx/index.js';
import * as dias from './librerias/dias-habiles-fiscales/index.js';
import * as recargos from './librerias/recargos-y-actualizacion/index.js';
import * as cfdi from './librerias/cfdi-lector/index.js';
import * as nomina from './librerias/calculadoras-de-nomina-mx/index.js';
import { consultar69b } from './listas.js';

const leerJson = (ruta) => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8'));
const VERSIONES = leerJson('./librerias/versiones.json');
const DATOS = Object.fromEntries(['uma', 'salarios-minimos', 'inpc-mensual', 'tasas-de-recargos', 'tarifas-isr']
  .map((n) => [n, leerJson(`./librerias/datos-fiscales-mx/${n}.json`)]));

export const BIBLIOTECA = 'https://mcp.cumplida.com/mcp';
export const LEY_VIGENTE = `Esta herramienta calcula; no lee la ley. Para el texto vigente a la fecha del hecho use la Biblioteca fiscal de Cumplida (conector ${BIBLIOTECA}, herramientas normativa_vigente y leer_disposicion) y cite la versión y el DOF que devuelva.`;

// --- Utilidades -------------------------------------------------------------------------------------------------------

export function hoyEnMexico() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function fuente(...repos) {
  return repos.map((repo) => {
    const l = VERSIONES.librerias.find((x) => x.repo === repo);
    return { libreria: repo, version: l.version, commit: l.commit, repositorio: l.url };
  });
}

const unicos = (xs) => [...new Set(xs.filter(Boolean))];
const pesos = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const fechaLarga = (f) => {
  const [a, m, d] = f.split('-').map(Number);
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${d} de ${meses[m - 1]} de ${a}`;
};

/** El sobre común de todas las respuestas. */
function sobre({ resultado, procedimiento, fundamento, avisos = [], noHace, fuentes }) {
  return { resultado, procedimiento, fundamento: unicos(fundamento), avisos: unicos(avisos), no_hace: noHace, fuente: fuentes, ley_vigente: LEY_VIGENTE };
}

// --- Esquemas comunes -------------------------------------------------------------------------------------------------

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use el formato AAAA-MM-DD');
const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use el formato AAAA-MM');
const monto = z.union([z.number(), z.string().regex(/^-?[\d,]*\.?\d+$/, 'Escriba el monto con punto decimal, por ejemplo 12500.50')]);
const modo = z.enum(['tramite', 'declaracion']).describe('«tramite» (por omisión): no cuentan los días inhábiles ni las vacaciones generales del SAT. «declaracion»: plazo para presentar declaraciones o pagar contribuciones; las vacaciones generales del SAT sí cuentan como hábiles (CFF 12, segundo párrafo).');
const adicionales = z.array(z.strictObject({
  desde: fecha.describe('Primer día inhábil adicional (AAAA-MM-DD).'),
  hasta: fecha.optional().describe('Último día, si es un periodo.'),
  descripcion: z.string().max(200).optional().describe('Por qué es inhábil (por ejemplo, el acuerdo de la autoridad).'),
})).max(50).describe('Días que usted sabe inhábiles y no vienen en los datos, por ejemplo los de una autoridad local.');
const anioNomina = z.number().int().min(2026).max(2030).describe('Ejercicio del cálculo. Hoy hay tarifas, UMA y salarios de 2026; un año sin datos publicados devuelve un error que lo dice.');
const mesNum = z.number().int().min(1).max(12);
const metodo = z.enum(['articulo-96', 'reglamento-174']).describe('«articulo-96» (por omisión): el ISR se calcula sumando lo gravado al sueldo del mes. «reglamento-174»: el procedimiento opcional del artículo 174 del Reglamento de la LISR.');

const SALIDA = z.object({
  resultado: z.record(z.string(), z.unknown()).describe('El cálculo, tal como lo devuelve la librería.'),
  procedimiento: z.array(z.string()).describe('Los pasos, en el orden en que se hicieron.'),
  fundamento: z.array(z.string()).describe('Las disposiciones que sustentan cada paso, con su fecha.'),
  avisos: z.array(z.string()).describe('Lo que conviene saber antes de usar el resultado.'),
  no_hace: z.array(z.string()).describe('Lo que esta herramienta no revisa ni decide.'),
  fuente: z.array(z.object({ libreria: z.string(), version: z.string(), commit: z.string(), repositorio: z.string() })),
  ley_vigente: z.string(),
});

const SOLO_LECTURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

// --- Textos de fundamento que traen las librerías ---------------------------------------------------------------------

const F = {
  rfcGenericos: 'RMF para 2026, regla 2.7.1.23 (DOF del 28 de diciembre de 2025): XAXX010101000 sin RFC del receptor y XEXX010101000 para residentes en el extranjero no inscritos; regla 2.7.1.21 y CFF, artículos 29 y 29-A, fracción IV.',
  rfcAlgoritmo: 'Instructivo del SAT para generar el RFC (homoclave y dígito verificador de módulo 11). No se publica en el DOF.',
  curp: 'Instructivo Normativo para la Asignación de la Clave Única de Registro de Población (Secretaría de Gobernación, RENAPO): estructura y dígito verificador de módulo 10.',
  cff12: 'CFF, artículo 12, texto vigente desde el 1 de enero de 2022 (DOF del 12 de noviembre de 2021): primer párrafo (sábados, domingos y días de descanso), segundo párrafo (vacaciones generales de las autoridades fiscales, salvo para declarar y pagar), cuarto párrafo (plazos por mes o año) y quinto párrafo (prórroga al siguiente día hábil).',
  cff135: 'CFF, artículo 135: las notificaciones surten efectos al día hábil siguiente.',
  rmf216: 'RMF, regla 2.1.6 de cada año: días inhábiles y vacaciones generales del SAT (la versión más reciente en los datos es la de la Cuarta Resolución de Modificaciones a la RMF para 2026, DOF del 30 de octubre de 2026).',
  cff17a: 'CFF, artículo 17-A (compilación vigente, última reforma DOF del 9 de abril de 2026): factor de actualización con el INPC del mes anterior al más reciente entre el del mes anterior al más antiguo, hasta el diezmilésimo y nunca menor a 1.',
  cff21: 'CFF, artículo 21, texto vigente desde el 1 de enero de 2022 (DOF del 12 de noviembre de 2021): recargos sobre el monto actualizado por cada mes o fracción, con la tasa de mora (la de la Ley de Ingresos más 50 %), hasta por cinco años.',
  cff20: 'CFF, artículo 20: ajuste a pesos para efectuar el pago.',
  lif: 'Ley de Ingresos de la Federación de cada ejercicio: tasa mensual de recargos por prórroga (0.98 % de 2021 a 2025, artículo 8, fracción I; 1.38 % en 2026 y 2027, artículo 11, fracción I).',
  cff29: 'CFF, artículo 29, texto vigente desde el 1 de enero de 2022 (DOF del 12 de noviembre de 2021): obligación de expedir el CFDI con los complementos y especificaciones que publica el SAT.',
  cff29a: 'CFF, artículo 29-A, texto vigente desde el 1 de enero de 2026 (DOF del 7 de noviembre de 2025): requisitos del comprobante, asentados con los catálogos del SAT.',
  anexo20: 'Anexo 20 de la RMF y esquemas XSD del SAT (CFDI 4.0 y 3.3, Timbre Fiscal Digital 1.1, Pagos 1.0 y 2.0, Nómina 1.2, impuestos locales y catCFDI), revisados el 1 de diciembre de 2026.',
  cff69b: 'CFF, artículo 69-B, texto vigente desde el 1 de enero de 2022 (DOF del 12 de noviembre de 2021): presunción de operaciones inexistentes, listado definitivo (cuarto párrafo), sin efecto fiscal alguno (quinto), desvirtuados y sentencias favorables (sexto) y treinta días siguientes a la publicación para acreditar la operación o corregir la situación (octavo).',
  cff69: 'CFF, artículo 69, mismo texto vigente: supuestos de publicación de nombre y RFC (fracciones I a X).',
};

// --- Herramientas -----------------------------------------------------------------------------------------------------

function procedimientoRfc(r) {
  const pasos = [`Se normalizó la entrada «${r.entrada}» a ${r.rfc || '(vacío)'}: mayúsculas, sin espacios, guiones ni puntos.`];
  if (r.tipo === 'generico_nacional' || r.tipo === 'generico_extranjero') {
    pasos.push(`Es un RFC genérico del SAT (${r.tipo === 'generico_nacional' ? 'público en general' : 'residente en el extranjero'}); no lleva fecha ni dígito propio.`);
    return pasos;
  }
  pasos.push('Se revisó la estructura: cuatro letras (persona física) o tres (persona moral), fecha AAMMDD y homoclave de tres caracteres.');
  if (r.fecha) pasos.push(`Se revisó que la fecha exista: año ${r.fecha.anio}, mes ${r.fecha.mes}, día ${r.fecha.dia} (el siglo no viene en el RFC).`);
  if (r.digitoEsperado) pasos.push(`Se calculó el dígito verificador de módulo 11 con los demás caracteres: debe ser ${r.digitoEsperado}; el RFC trae ${r.rfc.slice(-1)}.`);
  pasos.push(r.valido ? 'Resultado: la forma del RFC es válida.' : `Resultado: no es válido (${r.errores.map((e) => e.codigo).join(', ')}).`);
  return pasos;
}

const validarRfc = {
  nombre: 'validar_rfc',
  titulo: 'Validar un RFC',
  descripcion: 'Revisa la forma de un RFC mexicano (persona física, moral o genérico): estructura, fecha y dígito verificador, y explica en español por qué no es válido. Úsela antes de timbrar, al capturar un proveedor o cuando un RFC «no pasa». No consulta al SAT: no dice si el RFC existe, está activo o es de esa persona.',
  entrada: z.strictObject({ rfc: z.string().max(64).describe('El RFC a revisar; se aceptan espacios, guiones y minúsculas.') }),
  ejecutar({ rfc }) {
    const r = rfcMx.validarRfc(rfc);
    return sobre({
      resultado: r,
      procedimiento: procedimientoRfc(r),
      fundamento: [F.rfcGenericos, F.rfcAlgoritmo],
      avisos: r.advertencias,
      noHace: ['No consulta al SAT: un RFC bien formado puede no existir, estar suspendido o ser de otra persona. Para confirmarlo, el servicio de validación de RFC del SAT.', 'No revisa las listas de los artículos 69 y 69-B (para eso, consultar_69b).'],
      fuentes: fuente('rfc-mx'),
    });
  },
};

const validarCurp = {
  nombre: 'validar_curp',
  titulo: 'Validar una CURP',
  descripcion: 'Revisa la forma de una CURP: estructura, fecha de nacimiento, sexo, entidad y dígito verificador, y explica por qué no es válida. Úsela al capturar a un trabajador o a un contribuyente persona física. No consulta a RENAPO.',
  entrada: z.strictObject({
    curp: z.string().max(64).describe('La CURP de 18 caracteres.'),
    hoy: fecha.optional().describe('Fecha contra la que se revisa que la fecha de nacimiento no sea futura (AAAA-MM-DD). Por omisión, hoy en la Ciudad de México.'),
  }),
  ejecutar({ curp, hoy }) {
    const r = rfcMx.validarCurp(curp, { hoy: hoy ?? hoyEnMexico() });
    const pasos = [`Se normalizó la entrada a ${r.curp || '(vacío)'}.`,
      'Se revisó la estructura: cuatro letras, fecha AAMMDD, sexo (H, M o X), entidad de nacimiento, tres consonantes internas, diferenciador de siglo y dígito.'];
    if (r.fechaDeNacimiento) pasos.push(`Fecha de nacimiento leída: ${r.fechaDeNacimiento} (el siglo sale de la posición 17).`);
    if (r.entidad) pasos.push(`Entidad: ${r.entidad}. Sexo: ${r.sexo}.`);
    if (r.digitoEsperado) pasos.push(`Dígito verificador de módulo 10: debe ser ${r.digitoEsperado}; la CURP trae ${r.curp.slice(-1)}.`);
    pasos.push(r.valido ? 'Resultado: la forma de la CURP es válida.' : `Resultado: no es válida (${r.errores.map((e) => e.codigo).join(', ')}).`);
    return sobre({
      resultado: r, procedimiento: pasos, fundamento: [F.curp], avisos: r.advertencias,
      noHace: ['No consulta a RENAPO: una CURP bien formada puede no estar asignada o ser de otra persona.'],
      fuentes: fuente('rfc-mx'),
    });
  },
};

function opcionesDias({ modo: m, dias_inhabiles_adicionales: extra }) {
  const o = {};
  if (m) o.modo = m;
  if (extra?.length) o.diasInhabilesAdicionales = extra;
  return o;
}

function lineaSaltado(s) {
  return `${s.fecha}: ${s.motivos.map((m) => m.descripcion).join('; ')}`;
}

function fundamentosDeSaltados(saltados) {
  return saltados.flatMap((s) => s.motivos.map((m) => m.fundamento));
}

const NO_HACE_DIAS = [
  'No sabe de días inhábiles que el SAT todavía no publica ni de los de una autoridad local o un tribunal: agréguelos en dias_inhabiles_adicionales.',
  'Los plazos ante tribunales (por ejemplo, el juicio ante el TFJA) y los de otras leyes pueden contarse con otras reglas; esta herramienta aplica el artículo 12 del CFF.',
  'No decide desde cuándo corre un plazo ni cuántos días da la ley: eso lo dice la disposición que lo fija (consúltela en la biblioteca).',
];

const esDiaHabil = {
  nombre: 'es_dia_habil',
  titulo: '¿Es día hábil para el SAT?',
  descripcion: 'Dice si una fecha es día hábil para efectos fiscales federales (CFF 12 y días inhábiles y vacaciones del SAT de la regla 2.1.6 de la RMF) y, si no, por qué. Úsela antes de fijar o revisar un vencimiento. Para contar un plazo completo, contar_plazo.',
  entrada: z.strictObject({
    fecha: fecha.describe('La fecha a revisar (AAAA-MM-DD).'),
    modo: modo.optional(),
    dias_inhabiles_adicionales: adicionales.optional(),
  }),
  ejecutar(e) {
    const r = dias.esDiaHabil(e.fecha, opcionesDias(e));
    const pasos = [`${r.diaDeLaSemana} ${fechaLarga(r.fecha)}, modo «${e.modo ?? 'tramite'}».`];
    pasos.push(r.habil ? 'No es sábado ni domingo, ni día de descanso del artículo 12, ni día inhábil o de vacaciones del SAT que cuente en este modo: es hábil.'
      : `No es hábil: ${r.motivos.map((m) => `${m.descripcion} (${m.fundamento})`).join('; ')}.`);
    return sobre({
      resultado: r, procedimiento: pasos, fundamento: [F.cff12, F.rmf216, ...r.motivos.map((m) => m.fundamento)], avisos: r.avisos,
      noHace: NO_HACE_DIAS, fuentes: fuente('dias-habiles-fiscales'),
    });
  },
};

const contarPlazo = {
  nombre: 'contar_plazo',
  titulo: 'Contar un plazo fiscal',
  descripcion: 'Cuenta un plazo fiscal federal en días hábiles conforme al artículo 12 del CFF y los días inhábiles y vacaciones del SAT, y lista cada día que no contó y por qué. Tipos: «dias_habiles» (N días hábiles después de una fecha), «desde_notificacion» (surte efectos al día hábil siguiente, CFF 135, y desde ahí corren N días), «fecha_limite» (una fecha fija que, si es inhábil, se corre al siguiente hábil, como el día 17), «meses» (plazo por meses) y «contar_entre» (cuántos días hábiles hay entre dos fechas). Úsela para vencimientos de requerimientos, recursos y pagos. No dice cuántos días da la ley: eso se lee en la disposición.',
  entrada: z.strictObject({
    tipo: z.enum(['dias_habiles', 'desde_notificacion', 'fecha_limite', 'meses', 'contar_entre']).describe('Cómo se cuenta (vea la descripción de la herramienta).'),
    desde: fecha.describe('La fecha de inicio, de notificación o la fecha límite, según el tipo (AAAA-MM-DD). La fecha de inicio no se cuenta.'),
    dias: z.number().int().min(0).max(1000).optional().describe('Número de días hábiles; obligatorio en «dias_habiles» y «desde_notificacion».'),
    meses: z.number().int().min(1).max(120).optional().describe('Número de meses; obligatorio en «meses».'),
    hasta: fecha.optional().describe('Fecha final; obligatoria en «contar_entre» (se cuenta).'),
    modo: modo.optional(),
    pago_en_banco: z.boolean().optional().describe('Sólo en «fecha_limite»: si el último día es viernes y el pago se hace en una institución de crédito, se corre al siguiente día hábil (CFF 12, quinto párrafo).'),
    dias_inhabiles_adicionales: adicionales.optional(),
  }),
  ejecutar(e) {
    const o = opcionesDias(e);
    const falta = (campo) => { throw new Error(`Para el tipo «${e.tipo}» falta «${campo}».`); };
    let r; const pasos = []; const fundamento = [F.cff12, F.rmf216];
    if (e.tipo === 'dias_habiles') {
      if (e.dias === undefined) falta('dias');
      r = dias.sumarDiasHabiles(e.desde, e.dias, o);
      pasos.push(`Se cuentan ${e.dias} días hábiles después del ${fechaLarga(e.desde)} (ese día no se cuenta), modo «${e.modo ?? 'tramite'}».`);
    } else if (e.tipo === 'desde_notificacion') {
      if (e.dias === undefined) falta('dias');
      r = dias.plazoDesdeNotificacion(e.desde, e.dias, o);
      fundamento.push(F.cff135, r.fundamento);
      pasos.push(`Notificación: ${fechaLarga(r.notificacion)}. Surte efectos el día hábil siguiente: ${fechaLarga(r.surteEfectos)}.`,
        `Desde el día hábil siguiente a ése se cuentan ${e.dias} días hábiles.`);
    } else if (e.tipo === 'fecha_limite') {
      r = dias.vencimientoEnFecha(e.desde, { ...o, pagoEnBanco: Boolean(e.pago_en_banco) });
      fundamento.push(r.fundamento);
      pasos.push(`Fecha límite: ${fechaLarga(r.fecha)}.`, r.prorrogado ? `Es inhábil${e.pago_en_banco ? ' o viernes con pago en banco' : ''}: se corre al siguiente día hábil.` : 'Es día hábil: no se corre.');
    } else if (e.tipo === 'meses') {
      if (!e.meses) falta('meses');
      r = dias.vencimientoPorMeses(e.desde, e.meses, o);
      fundamento.push(r.fundamento);
      pasos.push(`Plazo de ${e.meses} ${e.meses === 1 ? 'mes' : 'meses'} desde el ${fechaLarga(e.desde)}: vence el mismo día del mes de calendario correspondiente (CFF 12, cuarto párrafo); si ese día es inhábil, el siguiente hábil.`);
    } else {
      if (!e.hasta) falta('hasta');
      r = dias.contarDiasHabiles(e.desde, e.hasta, o);
      pasos.push(`Se cuentan los días hábiles después del ${fechaLarga(e.desde)} y hasta el ${fechaLarga(e.hasta)}, incluido: ${r.dias}.`);
    }
    const saltados = r.inhabilesSaltados ?? r.inhabiles ?? [];
    const entreSemana = saltados.filter((s) => s.motivos.some((m) => m.tipo !== 'sabado' && m.tipo !== 'domingo'));
    const finesDeSemana = saltados.length - entreSemana.length;
    if (saltados.length) {
      pasos.push(`No se contaron ${saltados.length} días: ${finesDeSemana} de fin de semana${entreSemana.length ? ` y ${entreSemana.length} entre semana (${entreSemana.map(lineaSaltado).join(' · ')})` : ''}.`);
    }
    if (r.vence) pasos.push(`Vence: ${r.diaDeLaSemana} ${fechaLarga(r.vence)}.`);
    return sobre({
      resultado: r, procedimiento: pasos, fundamento: [...fundamento, ...fundamentosDeSaltados(entreSemana)], avisos: r.avisos,
      noHace: NO_HACE_DIAS, fuentes: fuente('dias-habiles-fiscales'),
    });
  },
};

const calcularRecargos = {
  nombre: 'calcular_recargos_y_actualizacion',
  titulo: 'Calcular actualización y recargos',
  descripcion: 'Calcula la actualización (CFF 17-A, con el INPC publicado en el DOF) y los recargos por mora (CFF 21, con la tasa de la Ley de Ingresos de cada año) de una contribución federal pagada después de su fecha límite, y el importe a pagar ajustado a pesos. Úsela para pagos extemporáneos o para revisar un cálculo. No calcula multas ni parcialidades.',
  entrada: z.strictObject({
    monto: monto.describe('La contribución omitida, en pesos.'),
    fecha_limite: fecha.describe('El último día en que debió pagarse, ya corrido si cayó en inhábil (para obtenerlo, contar_plazo con «fecha_limite»).'),
    fecha_de_pago: fecha.describe('El día en que se paga.'),
    inpc: z.record(mes, z.union([z.number(), z.string()])).optional().describe('INPC que no estén en los datos o que quiera sustituir, por mes: {"2026-11": "147.500"}.'),
    tasas_de_prorroga: z.record(z.string().regex(/^\d{4}$/), z.union([z.number(), z.string()])).optional().describe('Tasa mensual de recargos por prórroga de la Ley de Ingresos que no esté en los datos, por año: {"2020": "0.98"}.'),
    tope_de_cinco_anios: z.boolean().optional().describe('Por omisión true: recargos hasta por cinco años (CFF 21). Use false sólo en los casos de excepción que la ley prevé.'),
    redondeo: z.enum(['truncar', 'redondear']).optional().describe('Cómo se lleva el factor al diezmilésimo; por omisión «truncar».'),
  }),
  ejecutar(e) {
    const r = recargos.calcular({
      monto: e.monto, fechaLimite: e.fecha_limite, fechaDePago: e.fecha_de_pago, inpc: e.inpc, tasasDeProrroga: e.tasas_de_prorroga,
      topeDeCincoAnios: e.tope_de_cinco_anios, redondeo: e.redondeo,
    });
    const pasos = [];
    if (r.inpcAntiguo && r.inpcReciente) {
      pasos.push(`Factor de actualización = INPC de ${r.inpcReciente.mes} (${r.inpcReciente.valor}) entre INPC de ${r.inpcAntiguo.mes} (${r.inpcAntiguo.valor}) = ${r.factor}.`);
    }
    pasos.push(`Actualización = ${pesos(r.contribucion)} × (${r.factor} − 1) = ${pesos(r.actualizacion)}.`);
    const tramos = r.porAnio.map((p) => `${p.meses} ${p.meses === 1 ? 'mes' : 'meses'} de ${p.anio} al ${p.tasaMensual} %`).join(', ');
    pasos.push(`Recargos: ${r.mesesConRecargos} meses o fracción${tramos ? ` (${tramos})` : ''}; tasa acumulada ${r.tasaTotal} % sobre el monto actualizado ${pesos(r.contribucion + r.actualizacion)} = ${pesos(r.recargos)}.`);
    pasos.push(`Total: ${pesos(r.total)}. Ajustado a pesos (CFF 20): contribución ${pesos(r.aPagar.contribucion)}, actualización ${pesos(r.aPagar.actualizacion)}, recargos ${pesos(r.aPagar.recargos)}; total ${pesos(r.aPagar.total)}.`);
    return sobre({
      resultado: r, procedimiento: pasos, fundamento: [F.cff17a, F.cff21, F.cff20, F.lif, ...r.porAnio.map((p) => p.fuente)], avisos: r.avisos,
      noHace: ['No calcula multas (CFF 76 y siguientes), su reducción, condonaciones ni pagos en parcialidades.', 'No determina la fecha límite: désela ya corrida al siguiente día hábil (contar_plazo, tipo «fecha_limite»).', 'No estima un INPC o una tasa que todavía no se publican: lo avisa.'],
      fuentes: fuente('recargos-y-actualizacion'),
    });
  },
};

const leerCfdi = {
  nombre: 'leer_cfdi',
  titulo: 'Leer un CFDI',
  descripcion: 'Lee el XML de un CFDI 4.0 o 3.3 (ingreso, egreso, traslado, pago o nómina, con sus complementos de pagos, nómina e impuestos locales) que usted pega como texto, y lo devuelve como datos: emisor, receptor, conceptos, impuestos, timbre y un resumen de IVA, ISR e IEPS, con la descripción de cada clave del catálogo y avisos de lo que no pudo leer o no cuadra. Úsela para explicar o revisar una factura. No valida el sello ni consulta al SAT si está vigente o cancelada.',
  entrada: z.strictObject({ xml: z.string().min(1).max(5_000_000).describe('El contenido completo del archivo XML del CFDI, como texto.') }),
  ejecutar({ xml }) {
    const r = cfdi.leerCfdi(xml);
    const d = (cat, clave) => (clave ? cfdi.describir(cat, clave) : null);
    const descripciones = {
      tipoDeComprobante: d('tipoDeComprobante', r.tipoDeComprobante), formaPago: d('formaPago', r.formaPago),
      metodoPago: d('metodoPago', r.metodoPago), usoCFDI: d('usoCFDI', r.receptor?.usoCFDI),
      regimenFiscalEmisor: d('regimenFiscal', r.emisor?.regimenFiscal), regimenFiscalReceptor: d('regimenFiscal', r.receptor?.regimenFiscalReceptor),
    };
    const pasos = [];
    if (!r.ok) {
      pasos.push('El texto no se pudo leer como CFDI; vea los avisos.');
    } else {
      pasos.push(`Se leyó un CFDI ${r.version}, tipo ${descripciones.tipoDeComprobante ?? '—'}, del ${r.fecha ?? '—'}, sin expandir entidades ni declaraciones DOCTYPE.`);
      pasos.push(`Emisor: ${r.emisor?.rfc ?? '—'} ${r.emisor?.nombre ?? ''} (régimen ${descripciones.regimenFiscalEmisor ?? '—'}). Receptor: ${r.receptor?.rfc ?? '—'} ${r.receptor?.nombre ?? ''} (uso ${descripciones.usoCFDI ?? '—'}).`);
      pasos.push(`Importes: subtotal ${pesos(r.subTotal)}, descuento ${pesos(r.descuento)}, total ${pesos(r.total)} ${r.moneda ?? ''}; ${r.conceptos.length} conceptos.`);
      if (r.resumen) pasos.push(`Resumen de impuestos: IVA trasladado ${pesos(r.resumen.ivaTrasladado)}, ISR retenido ${pesos(r.resumen.isrRetenido)}, IVA retenido ${pesos(r.resumen.ivaRetenido)}, IEPS trasladado ${pesos(r.resumen.iepsTrasladado)}, impuestos locales trasladados ${pesos(r.resumen.impuestosLocalesTrasladados)} y retenidos ${pesos(r.resumen.impuestosLocalesRetenidos)}.`);
      pasos.push(r.timbre?.uuid ? `Timbre: UUID ${r.timbre.uuid}, timbrado el ${r.timbre.fechaTimbrado} por el PAC ${r.timbre.rfcProvCertif}.` : 'No trae Timbre Fiscal Digital.');
      if (r.complementos.length) pasos.push(`Complementos: ${r.complementos.join(', ')}.`);
    }
    pasos.push(r.avisos.length ? `${r.avisos.length} avisos: ${r.avisos.map((a) => a.codigo).join(', ')}.` : 'Sin avisos de lectura.');
    return sobre({
      resultado: { ...r, descripciones }, procedimiento: pasos, fundamento: [F.cff29, F.cff29a, F.anexo20],
      avisos: r.avisos.map((a) => `${a.codigo}: ${a.mensaje}${a.ruta ? ` (${a.ruta})` : ''}`),
      noHace: ['No valida el sello digital, la cadena original ni el certificado.', 'No consulta al SAT si el CFDI está vigente o cancelado.', 'No valida contra el esquema XSD ni las reglas de negocio del Anexo 20 (por ejemplo, forma de pago 99 con método PPD).', 'No decide si el gasto es deducible ni si el IVA es acreditable.'],
      fuentes: fuente('cfdi-lector'),
    });
  },
};

const consultar69bHerramienta = {
  nombre: 'consultar_69b',
  titulo: 'Cruzar RFC con las listas 69-B y 69',
  descripcion: 'Cruza una lista de RFC (por ejemplo, los proveedores de un contribuyente) con el listado del artículo 69-B del CFF que publica el SAT (presuntos, definitivos, desvirtuados y sentencias favorables) y, si se pide, con las listas del artículo 69. Para cada definitivo cuenta los treinta días hábiles del octavo párrafo del 69-B. Es la única herramienta que usa la red: descarga el dato público normalizado de github.com/Cumplida/listas-69b-mx (unos 5 MB; 39 MB más con el 69) y lo guarda en memoria seis horas; los RFC no salen de su equipo. No concluye si una operación fue real ni si un CFDI es deducible.',
  entrada: z.strictObject({
    rfcs: z.array(z.string().min(1).max(40)).min(1).max(5000).describe('Los RFC a revisar, uno por elemento.'),
    incluir_69: z.boolean().optional().describe('También las listas del artículo 69 (créditos firmes, exigibles, cancelados, no localizados, sentencias, CSD sin efectos). Descarga 39 MB más. Por omisión false.'),
  }),
  anotaciones: { ...SOLO_LECTURA, openWorldHint: true },
  async ejecutar({ rfcs, incluir_69: con69 = false }) {
    const r = await consultar69b(rfcs, { incluir69: con69, hoy: hoyEnMexico(), sumarDiasHabiles: dias.sumarDiasHabiles });
    const pasos = [
      `Se descargó el listado del 69-B normalizado por listas-69b-mx: corte del SAT al ${r.fecha_de_corte_69b}, archivo del SAT descargado el ${r.fuente_69b.descargado_el} (${r.url_69b}).`,
      ...(con69 ? [`Listas del artículo 69 con fecha declarada por el SAT ${r.fecha_declarada_69 ?? '—'} (${r.url_69}).`] : []),
      `Se revisaron ${r.revisados} RFC distintos${r.repetidos ? ` (${r.repetidos} repetidos)` : ''}${r.genericos.length ? `; los genéricos (${r.genericos.join(', ')}) no se cruzan` : ''}.`,
      r.coincidencias.length ? `Aparecen ${r.coincidencias.length}: ${r.coincidencias.map((c) => `${c.rfc} (${unicos(c.registros.map((x) => `${x.lista} ${x.situacion}`)).join(', ')})`).join('; ')}.` : 'Ninguno aparece en las listas consultadas.',
    ];
    const plazos = r.coincidencias.flatMap((c) => c.registros.filter((x) => x.plazo_octavo_parrafo && !x.plazo_octavo_parrafo.sin_fecha));
    if (plazos.length) pasos.push(`Para cada definitivo se contaron treinta días hábiles desde el día siguiente a su publicación en el DOF (CFF 69-B, octavo párrafo; CFF 12): ${plazos.map((x) => `${x.rfc} vence el ${x.plazo_octavo_parrafo.vence}${x.plazo_octavo_parrafo.vencido ? ' (ya vencido)' : ''}`).join('; ')}.`);
    return sobre({
      resultado: r, procedimiento: pasos, fundamento: [F.cff69b, ...(con69 ? [F.cff69] : []), F.cff12],
      avisos: [r.advertencia, 'Una coincidencia de RFC no prueba que la operación de su cliente haya sido inexistente, ni su ausencia que sea real: lo decide la autoridad con las pruebas del caso.'],
      noHace: ['No dice si una operación fue real ni si un CFDI es deducible o su IVA acreditable.', 'No sabe de cambios posteriores al corte del SAT: confirme en el portal del SAT antes de actuar.', 'No cruza por nombre ni enriquece los datos: publica lo que publica el SAT.', 'El plazo del octavo párrafo se cuenta desde la publicación del listado definitivo en el DOF; no considera notificaciones particulares.'],
      fuentes: fuente('listas-69b-mx', 'dias-habiles-fiscales'),
    });
  },
};

function pasosNomina(r) {
  return r.pasos.map((p) => `${p.concepto}: ${typeof p.valor === 'number' ? pesos(p.valor) : p.valor}${p.detalle ? `. ${p.detalle}` : ''}`);
}

function fundamentoNomina(r) {
  return r.fundamento.map((f) => `${f.cita}: ${f.texto} (${f.vigencia}) ${f.url}`.trim());
}

function sinPasos(r) {
  const { pasos, fundamento, aviso, ...resto } = r;
  return resto;
}

const NO_HACE_NOMINA = ['Calcula con los datos que usted escribe; no revisa contratos, recibos ni si cada concepto procede.', 'No hace el cálculo anual del ISR (artículo 97 de la LISR) ni el de las cuotas de seguridad social del periodo.'];

const isrSueldo = {
  nombre: 'calcular_isr_sueldo',
  titulo: 'Calcular el ISR de un sueldo',
  descripcion: 'Calcula la retención del ISR de un pago de sueldo del periodo (diario, semanal, decenal, quincenal o mensual) con la tarifa del Anexo 8 de la RMF y el subsidio para el empleo, con cada paso y su artículo. Úsela para revisar un recibo de nómina. Recibe el ingreso gravado: no separa por usted las partes exentas.',
  entrada: z.strictObject({
    ingreso: monto.describe('Ingreso gravado del periodo, en pesos.'),
    periodo: z.enum(['diario', 'semanal', 'decenal', 'quincenal', 'mensual']).optional().describe('Por omisión «mensual».'),
    anio: anioNomina.optional(),
    mes: mesNum.optional().describe('Mes del pago (1 a 12); define la UMA y el subsidio vigentes. Por omisión 12.'),
    solo_salario_minimo: z.boolean().optional().describe('true si la persona sólo percibe el salario mínimo: no se le retiene (LISR 96).'),
  }),
  ejecutar(e) {
    const r = nomina.isrSueldo({ ingreso: e.ingreso, periodo: e.periodo, anio: e.anio, mes: e.mes, soloSalarioMinimo: e.solo_salario_minimo });
    return sobre({ resultado: sinPasos(r), procedimiento: pasosNomina(r), fundamento: fundamentoNomina(r), avisos: [...r.avisos, r.aviso], noHace: [...NO_HACE_NOMINA, 'No separa las percepciones exentas: désele el ingreso gravado.'], fuentes: fuente('calculadoras-de-nomina-mx') });
  },
};

const aguinaldo = {
  nombre: 'calcular_aguinaldo',
  titulo: 'Calcular el aguinaldo',
  descripcion: 'Calcula el aguinaldo (LFT 87), su parte exenta de 30 UMA (LISR 93, fracción XIV) y el ISR de la parte gravada, por el artículo 96 de la LISR o por el procedimiento opcional del artículo 174 de su Reglamento, con cada paso y su artículo.',
  entrada: z.strictObject({
    salario_diario: monto.describe('Salario diario, en pesos.'),
    dias_trabajados: z.number().min(0).max(366).optional().describe('Días trabajados en el año; por omisión 365.'),
    dias_de_aguinaldo: z.number().min(15).max(366).optional().describe('Días de aguinaldo que da el patrón; por omisión 15, el mínimo de ley.'),
    sueldo_mensual: monto.optional().describe('Sueldo mensual ordinario, para el ISR; por omisión, el salario diario por 30.4.'),
    anio: anioNomina.optional(),
    mes: mesNum.optional().describe('Mes del pago; por omisión 12.'),
    metodo: metodo.optional(),
  }),
  ejecutar(e) {
    const r = nomina.aguinaldo({ salarioDiario: e.salario_diario, diasTrabajados: e.dias_trabajados, diasDeAguinaldo: e.dias_de_aguinaldo, sueldoMensual: e.sueldo_mensual ?? null, anio: e.anio, mes: e.mes, metodo: e.metodo });
    return sobre({ resultado: sinPasos(r), procedimiento: pasosNomina(r), fundamento: fundamentoNomina(r), avisos: [...r.avisos, r.aviso], noHace: NO_HACE_NOMINA, fuentes: fuente('calculadoras-de-nomina-mx') });
  },
};

const finiquito = {
  nombre: 'calcular_finiquito',
  titulo: 'Calcular un finiquito o una liquidación',
  descripcion: 'Calcula un finiquito (salario pendiente, vacaciones y prima vacacional pendientes, aguinaldo proporcional) y, si se marcan, los conceptos de separación (prima de antigüedad, tres meses, veinte días por año), con la parte exenta de cada uno y el ISR ordinario y por separación (LISR 93, 95 y 96), con cada paso y su artículo. Sólo hace la aritmética: no dice si procede cada concepto ni si el despido fue justificado.',
  entrada: z.strictObject({
    fecha_de_ingreso: fecha.describe('Fecha de ingreso (AAAA-MM-DD).'),
    fecha_de_baja: fecha.describe('Fecha de baja (AAAA-MM-DD).'),
    salario_diario: monto.describe('Salario diario, en pesos.'),
    salario_diario_integrado: monto.optional().describe('Salario diario integrado, para la indemnización; por omisión, el salario diario.'),
    zona: z.enum(['general', 'frontera']).optional().describe('Zona del salario mínimo, para el tope de la prima de antigüedad; por omisión «general».'),
    dias_de_salario_pendientes: z.number().min(0).max(366).optional(),
    dias_de_vacaciones_pendientes: z.number().min(0).max(366).optional().describe('Días de vacaciones no disfrutadas; si se omite, la librería los calcula por la antigüedad.'),
    porcentaje_prima_vacacional: z.number().min(25).max(100).optional().describe('Por omisión 25, el mínimo de ley.'),
    dias_de_aguinaldo: z.number().min(15).max(366).optional(),
    aguinaldo_ya_pagado: z.boolean().optional(),
    otros_sueldos_del_mes: monto.optional().describe('Otros sueldos gravados del mes de la baja, para el ISR ordinario.'),
    ultimo_sueldo_mensual: monto.optional().describe('Último sueldo mensual ordinario, para la tasa del ISR por separación (LISR 96).'),
    prima_de_antiguedad: z.boolean().optional().describe('Incluir la prima de antigüedad (LFT 162).'),
    tres_meses: z.boolean().optional().describe('Incluir la indemnización de tres meses (LFT 50 y 48).'),
    veinte_dias_por_anio: z.boolean().optional().describe('Incluir veinte días por año (LFT 50, fracción II).'),
  }),
  ejecutar(e) {
    const r = nomina.finiquito({
      fechaDeIngreso: e.fecha_de_ingreso, fechaDeBaja: e.fecha_de_baja, salarioDiario: e.salario_diario, salarioDiarioIntegrado: e.salario_diario_integrado ?? null,
      zona: e.zona, diasDeSalarioPendientes: e.dias_de_salario_pendientes, diasDeVacacionesPendientes: e.dias_de_vacaciones_pendientes,
      porcentajePrimaVacacional: e.porcentaje_prima_vacacional, diasDeAguinaldo: e.dias_de_aguinaldo, aguinaldoYaPagado: e.aguinaldo_ya_pagado,
      otrosSueldosDelMes: e.otros_sueldos_del_mes, ultimoSueldoMensual: e.ultimo_sueldo_mensual ?? null,
      primaDeAntiguedad: e.prima_de_antiguedad, tresMeses: e.tres_meses, veinteDiasPorAnio: e.veinte_dias_por_anio,
    });
    return sobre({
      resultado: sinPasos(r), procedimiento: pasosNomina(r), fundamento: fundamentoNomina(r), avisos: [...r.avisos, r.aviso],
      noHace: ['No dice si procede la indemnización ni si la separación fue justificada: eso es materia laboral.', ...NO_HACE_NOMINA],
      fuentes: fuente('calculadoras-de-nomina-mx'),
    });
  },
};

// --- tarifa_o_indicador -----------------------------------------------------------------------------------------------

function porPublicarse(conjunto) {
  return (conjunto.por_publicarse ?? []).map((p) => `${p.que}: ${p.cuando} (${p.donde}).`);
}

function buscarIndicador(e) {
  const hoy = hoyEnMexico();
  const anioHoy = Number(hoy.slice(0, 4));
  switch (e.indicador) {
    case 'uma': {
      const c = DATOS.uma; const f = e.fecha ?? hoy;
      const r = c.registros.find((x) => x.vigente_desde <= f && (!x.vigente_hasta || f <= x.vigente_hasta));
      return { c, consulta: `UMA vigente el ${f}`, registros: r ? [r] : [], fundamento: c.fundamento };
    }
    case 'salario_minimo': {
      const c = DATOS['salarios-minimos']; const f = e.fecha ?? hoy; const zona = e.zona ?? 'general';
      const anio = Number(f.slice(0, 4));
      const r = c.registros.filter((x) => x.anio === anio && x.vigente_desde <= f && (zona === 'frontera') === /ZLFN|Frontera/.test(x.zona));
      return { c, consulta: `Salario mínimo general diario vigente el ${f}, zona ${zona}`, registros: r, fundamento: c.fundamento };
    }
    case 'inpc': {
      const c = DATOS['inpc-mensual'];
      const r = e.mes ? c.registros.filter((x) => x.mes === e.mes) : [c.registros.at(-1)];
      return { c, consulta: e.mes ? `INPC de ${e.mes}` : 'Último INPC publicado', registros: r, fundamento: c.fundamento, extra: { base: c.base } };
    }
    case 'tasa_de_recargos': {
      const c = DATOS['tasas-de-recargos']; const anio = e.anio ?? anioHoy;
      return { c, consulta: `Tasas mensuales de recargos de ${anio}`, registros: c.registros.filter((x) => x.ejercicio === anio), fundamento: `CFF, artículo 21; Ley de Ingresos de la Federación para ${anio}` };
    }
    case 'tarifa_isr': {
      const c = DATOS['tarifas-isr']; const anio = e.anio ?? anioHoy; const periodo = e.periodo ?? 'mensual';
      return { c, consulta: `Tarifa ${periodo} del ISR de ${anio}`, registros: c.registros.filter((x) => x.ejercicio === anio && x.tarifa === periodo), fundamento: c.fundamento };
    }
    default:
      throw new Error(`Indicador desconocido: ${e.indicador}`);
  }
}

const tarifaOIndicador = {
  nombre: 'tarifa_o_indicador',
  titulo: 'Tarifa o indicador fiscal',
  descripcion: 'Devuelve un dato oficial con su fuente, su liga al DOF y su fecha de publicación, tomado de datos-fiscales-mx: la UMA o el salario mínimo vigentes en una fecha, el INPC de un mes, la tasa mensual de recargos de un año o la tarifa del ISR de un periodo (diaria, semanal, decenal, quincenal, mensual o anual). Úsela en vez de recordar una cifra. Si el dato todavía no se publica, lo dice y no lo estima.',
  entrada: z.strictObject({
    indicador: z.enum(['uma', 'salario_minimo', 'inpc', 'tasa_de_recargos', 'tarifa_isr']).describe('Qué dato.'),
    fecha: fecha.optional().describe('Para «uma» y «salario_minimo»: la fecha en que debe estar vigente (AAAA-MM-DD). Por omisión, hoy.'),
    mes: mes.optional().describe('Para «inpc»: el mes (AAAA-MM). Por omisión, el último publicado.'),
    anio: z.number().int().min(2018).max(2035).optional().describe('Para «tasa_de_recargos» y «tarifa_isr»: el ejercicio. Por omisión, el año en curso.'),
    periodo: z.enum(['diaria', 'semanal', 'decenal', 'quincenal', 'mensual', 'anual']).optional().describe('Para «tarifa_isr»; por omisión «mensual».'),
    zona: z.enum(['general', 'frontera']).optional().describe('Para «salario_minimo»: «general» (por omisión) o «frontera» (Zona Libre de la Frontera Norte).'),
  }),
  ejecutar(e) {
    const b = buscarIndicador(e);
    const encontrado = b.registros.length > 0;
    const pasos = [`Se buscó: ${b.consulta}, en «${b.c.titulo}» (datos-fiscales-mx, consulta de las fuentes del ${b.c.fecha_de_consulta}).`,
      encontrado ? (b.registros.length === 1 ? 'Se encontró un registro, con su fuente oficial y su liga.' : `Se encontraron ${b.registros.length} registros, cada uno con su fuente oficial y su liga.`) : 'No hay dato publicado para lo que pidió en esta versión de los datos.'];
    return sobre({
      resultado: { indicador: e.indicador, consulta: b.consulta, encontrado, registros: b.registros, ...(b.extra ?? {}), conjunto: b.c.titulo, descripcion: b.c.descripcion, fecha_de_consulta: b.c.fecha_de_consulta, licencia: b.c.licencia },
      procedimiento: pasos, fundamento: [b.fundamento],
      avisos: encontrado ? [] : [...porPublicarse(b.c), 'Revise la publicación en el DOF; esta herramienta no estima datos que no se han publicado.'],
      noHace: ['No estima valores que no se han publicado.', 'No sustituye la publicación en el DOF: cite la liga de cada registro.'],
      fuentes: fuente('datos-fiscales-mx'),
    });
  },
};

export const HERRAMIENTAS = [
  validarRfc, validarCurp, contarPlazo, esDiaHabil, calcularRecargos, leerCfdi, consultar69bHerramienta,
  isrSueldo, aguinaldo, finiquito, tarifaOIndicador,
].map((h) => ({ anotaciones: SOLO_LECTURA, ...h }));

export { SALIDA };
