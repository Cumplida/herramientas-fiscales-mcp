<!-- cumplida:cabecera -->
<p align="center">
  <a href="https://cumplida.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/marca/logo-oscuro.svg">
      <img src=".github/marca/logo-claro.svg" alt="Cumplida" width="176">
    </picture>
  </a>
</p>

<h1 align="center">herramientas-fiscales-mcp</h1>

<p align="center">Servidor MCP local para su asistente de inteligencia artificial: valida RFC y CURP, cuenta plazos en días hábiles, calcula recargos, lee CFDI, cruza el 69-B y calcula ISR de sueldos, aguinaldo y finiquito, con su fundamento.</p>

<p align="center">
  <a href="https://github.com/Cumplida/herramientas-fiscales-mcp/actions/workflows/ci.yml"><img alt="Pruebas" src="https://img.shields.io/github/actions/workflow/status/Cumplida/herramientas-fiscales-mcp/ci.yml?branch=main&label=pruebas&style=flat-square&labelColor=67645c&color=1a2b4a"></a>
  <a href="https://github.com/Cumplida/herramientas-fiscales-mcp/blob/main/LICENSE"><img alt="Licencia" src="https://img.shields.io/badge/licencia-MIT-1a2b4a?style=flat-square&labelColor=67645c"></a>
  <a href="https://github.com/Cumplida/herramientas-fiscales-mcp/blob/main/CHANGELOG.md"><img alt="Versión" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FCumplida%2Fherramientas-fiscales-mcp%2Fmain%2Fserver.json&query=%24.version&label=versi%C3%B3n&style=flat-square&labelColor=67645c&color=1a2b4a"></a>
  <a href="https://modelcontextprotocol.io"><img alt="MCP" src="https://img.shields.io/badge/MCP-stdio-1a2b4a?style=flat-square&labelColor=67645c"></a>
</p>

<p align="center">
  <a href="#instalación">Instalación</a> ·
  <a href="#herramientas">Herramientas</a> ·
  <a href="#límites">Límites</a> ·
  <a href="https://github.com/Cumplida/biblioteca-fiscal-mcp">Biblioteca fiscal (la ley)</a>
</p>
<!-- /cumplida:cabecera -->

## Para qué sirve y para quién

Es un servidor MCP que corre en su computadora y le da a su asistente de inteligencia artificial (Claude, Cursor u otro
cliente MCP) once herramientas fiscales de México que **calculan** en vez de recordar: validar un RFC o una CURP, contar
un plazo en días hábiles, saber si un día es hábil para el SAT, calcular actualización y recargos, leer un CFDI, cruzar
RFC con las listas del 69-B, calcular el ISR de un sueldo, el aguinaldo y un finiquito, y consultar la UMA, el salario
mínimo, el INPC, la tasa de recargos o la tarifa del ISR con su liga al DOF.

Es para contadores, fiscalistas y despachos que ya trabajan con un asistente, y para quien programa uno. Cada respuesta
trae el resultado, el procedimiento paso a paso, el fundamento legal con su fecha, los avisos y lo que la herramienta no
hace, para que el asistente conteste con la cuenta hecha y no con una cifra de memoria.

**La ley vigente no está aquí: está en la [Biblioteca fiscal de Cumplida](https://github.com/Cumplida/biblioteca-fiscal-mcp)**
(conector remoto `https://mcp.cumplida.com/mcp`, sin cuenta). Los dos se complementan: la biblioteca dice qué dispone la
ley a la fecha del hecho y con qué publicación del DOF; este servidor hace la cuenta. Conéctelos juntos.

## Uso en cinco líneas

Con [Node.js](https://nodejs.org/) 20 o posterior, en la configuración de su cliente MCP:

```json
{ "mcpServers": { "herramientas-fiscales": {
  "command": "npx", "args": ["-y", "github:Cumplida/herramientas-fiscales-mcp#v0.1.0"] } } }
```

Después pregunte, por ejemplo: «Me notificaron un requerimiento el 26 de marzo de 2026; ¿cuándo vence el plazo de 30
días para el recurso de revocación?».

### Instalación

**Todavía no está publicado en npm.** Se instala desde este repositorio con `npx` (lo descarga y lo arranca; no hay que
clonar nada). La etiqueta `#v0.1.0` fija la versión: así su cliente no cambia de versión sin que usted lo decida. Para
comprobar que arranca, en una terminal:

```bash
npx -y github:Cumplida/herramientas-fiscales-mcp#v0.1.0 --version
```

#### Claude Desktop

Menú **Claude › Settings…** (el de la barra del sistema, no el de la ventana), pestaña **Developer**, **Edit Config**. Se
abre `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`; Windows: `%APPDATA%\Claude\`;
Linux: `~/.config/Claude/`). Agregue:

```json
{
  "mcpServers": {
    "herramientas-fiscales": {
      "command": "npx",
      "args": ["-y", "github:Cumplida/herramientas-fiscales-mcp#v0.1.0"]
    }
  }
}
```

Cierre Claude Desktop por completo y vuelva a abrirlo. Guía oficial:
[Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers). La biblioteca se
agrega aparte, como conector remoto: vea [Conectarlo](https://github.com/Cumplida/biblioteca-fiscal-mcp#conectarlo).

#### Claude Code

```bash
claude mcp add --transport stdio herramientas-fiscales -- npx -y github:Cumplida/herramientas-fiscales-mcp#v0.1.0
claude mcp add --transport http cumplida-biblioteca https://mcp.cumplida.com/mcp
```

Con `--scope user` quedan para todos sus proyectos; con `--scope project` se escriben en el `.mcp.json` del proyecto:

```json
{
  "mcpServers": {
    "herramientas-fiscales": {
      "command": "npx",
      "args": ["-y", "github:Cumplida/herramientas-fiscales-mcp#v0.1.0"]
    },
    "cumplida-biblioteca": {
      "type": "http",
      "url": "https://mcp.cumplida.com/mcp"
    }
  }
}
```

Guía oficial: [Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp). Las skills de
[skills-fiscales-mx](https://github.com/Cumplida/skills-fiscales-mx) usan estos dos servidores.

#### Cursor

En `~/.cursor/mcp.json` (todos los proyectos) o `.cursor/mcp.json` (un proyecto):

```json
{
  "mcpServers": {
    "herramientas-fiscales": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "github:Cumplida/herramientas-fiscales-mcp#v0.1.0"]
    },
    "cumplida-biblioteca": {
      "url": "https://mcp.cumplida.com/mcp"
    }
  }
}
```

Guía oficial: [MCP en Cursor](https://cursor.com/docs/context/mcp).

#### ChatGPT

ChatGPT no arranca servidores locales: se conecta a servidores MCP remotos por una URL pública. Según su
[guía oficial](https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt-beta),
un servidor que corre en su computadora se alcanza con un túnel; eso queda fuera de este repositorio. La biblioteca sí
se conecta directo, porque es remota:
[instrucciones](https://github.com/Cumplida/biblioteca-fiscal-mcp#chatgpt).

#### Cualquier otro cliente MCP

Transporte stdio, comando `npx` con los argumentos `-y github:Cumplida/herramientas-fiscales-mcp#v0.1.0`. Sin variables
de entorno ni llaves. También puede clonar el repositorio y usar `node src/servidor.js` después de `npm ci`.

## Consulta en línea

Las mismas cuentas, sin instalar nada: las calculadoras de [cumplida.com/herramientas](https://cumplida.com/herramientas)
y las páginas de cada librería ([validador de RFC](https://cumplida.github.io/rfc-mx/),
[días hábiles](https://cumplida.github.io/dias-habiles-fiscales/),
[recargos](https://cumplida.github.io/recargos-y-actualizacion/),
[lector de CFDI](https://cumplida.github.io/cfdi-lector/), [69-B](https://cumplida.github.io/listas-69b-mx/),
[nómina](https://cumplida.github.io/calculadoras-de-nomina-mx/) y
[tablas fiscales](https://cumplida.github.io/datos-fiscales-mx/)). La ley, en
[cumplida.com/biblioteca](https://cumplida.com/biblioteca); los conectores, en
[cumplida.com/conectores](https://cumplida.com/conectores).

## Herramientas

Once, todas de sólo lectura (`readOnlyHint: true`). Las fechas van en `AAAA-MM-DD` y los meses en `AAAA-MM`; los montos,
como número o como texto con punto decimal. El esquema de entrada de cada una es estricto: un argumento de más se rechaza.

| Herramienta | Qué hace | Librería |
| --- | --- | --- |
| `validar_rfc` | Forma del RFC (física, moral o genérico): estructura, fecha y dígito verificador, y por qué no es válido. | [rfc-mx](https://github.com/Cumplida/rfc-mx) |
| `validar_curp` | Forma de la CURP: estructura, fecha de nacimiento, sexo, entidad y dígito verificador. | [rfc-mx](https://github.com/Cumplida/rfc-mx) |
| `es_dia_habil` | Si una fecha es hábil para efectos fiscales federales y, si no, por qué. | [dias-habiles-fiscales](https://github.com/Cumplida/dias-habiles-fiscales) |
| `contar_plazo` | Plazos en días hábiles, desde una notificación, a fecha fija (día 17), por meses, o días hábiles entre dos fechas, con cada día no contado. | [dias-habiles-fiscales](https://github.com/Cumplida/dias-habiles-fiscales) |
| `calcular_recargos_y_actualizacion` | Factor de actualización con el INPC, recargos por mora e importe a pagar ajustado a pesos. | [recargos-y-actualizacion](https://github.com/Cumplida/recargos-y-actualizacion) |
| `leer_cfdi` | Lee el XML de un CFDI 4.0 o 3.3 (con pagos, nómina e impuestos locales) y describe sus claves. | [cfdi-lector](https://github.com/Cumplida/cfdi-lector) |
| `consultar_69b` | Cruza RFC con el listado del 69-B (y, si se pide, del 69) y cuenta el plazo del octavo párrafo. **Usa la red.** | [listas-69b-mx](https://github.com/Cumplida/listas-69b-mx) |
| `calcular_isr_sueldo` | Retención del ISR de un sueldo del periodo con la tarifa del Anexo 8 y el subsidio para el empleo. | [calculadoras-de-nomina-mx](https://github.com/Cumplida/calculadoras-de-nomina-mx) |
| `calcular_aguinaldo` | Aguinaldo, parte exenta de 30 UMA e ISR (artículo 96 o artículo 174 del Reglamento). | [calculadoras-de-nomina-mx](https://github.com/Cumplida/calculadoras-de-nomina-mx) |
| `calcular_finiquito` | Finiquito y, si se marcan, conceptos de separación, con su parte exenta y el ISR ordinario y por separación. | [calculadoras-de-nomina-mx](https://github.com/Cumplida/calculadoras-de-nomina-mx) |
| `tarifa_o_indicador` | UMA, salario mínimo, INPC, tasa de recargos o tarifa del ISR por periodo, con su fuente y su liga al DOF. | [datos-fiscales-mx](https://github.com/Cumplida/datos-fiscales-mx) |

Todas responden con el mismo sobre, en `structuredContent` y como texto JSON:

| Campo | Qué trae |
| --- | --- |
| `resultado` | El cálculo, tal como lo devuelve la librería. |
| `procedimiento` | Los pasos, en el orden en que se hicieron. |
| `fundamento` | Las disposiciones de cada paso, con su fecha y su DOF. |
| `avisos` | Lo que conviene saber antes de usar el resultado (por ejemplo, un dato que todavía no se publica). |
| `no_hace` | Lo que la herramienta no revisa ni decide. |
| `fuente` | La librería, su versión, su commit y su repositorio. |
| `ley_vigente` | Dónde leer la ley vigente: la biblioteca. |

### Ejemplos de llamada y respuesta

Respuestas reales del 2026-12-01 (versión 0.1.0), recortadas. La respuesta completa de cada herramienta está en
[`ejemplos/respuestas/`](ejemplos/respuestas/); la genera `node herramientas/ejemplos.mjs` llamando al servidor por stdio.
Los RFC y el CFDI son inventados.

**`contar_plazo`** · `{"tipo":"desde_notificacion","desde":"2026-03-26","dias":30}`

```json
{
  "resultado": { "notificacion": "2026-03-26", "surteEfectos": "2026-03-27", "dias": 30, "vence": "2026-05-14", "diaDeLaSemana": "jueves" },
  "procedimiento": [
    "Notificación: 26 de marzo de 2026. Surte efectos el día hábil siguiente: 27 de marzo de 2026.",
    "Desde el día hábil siguiente a ése se cuentan 30 días hábiles.",
    "No se contaron 18 días: 14 de fin de semana y 4 entre semana (2026-04-02: Días inhábiles para el SAT: 2 y 3 de abril de 2026 · 2026-04-03: Días inhábiles para el SAT: 2 y 3 de abril de 2026 · 2026-05-01: 1o. de mayo · 2026-05-05: 5 de mayo).",
    "Vence: jueves 14 de mayo de 2026."
  ],
  "fundamento": ["CFF, artículo 12, texto vigente desde el 1 de enero de 2022 (DOF del 12 de noviembre de 2021): …", "CFF, artículo 135: las notificaciones surten efectos al día hábil siguiente.", "…"]
}
```

**`calcular_recargos_y_actualizacion`** · `{"monto":10000,"fecha_limite":"2026-02-17","fecha_de_pago":"2026-11-20"}`

```json
{
  "resultado": { "factor": "1.0239", "actualizacion": 239, "recargos": 2119.47, "total": 12358.47,
                 "aPagar": { "contribucion": 10000, "actualizacion": 239, "recargos": 2119, "total": 12358 } },
  "procedimiento": [
    "Factor de actualización = INPC de 2026-10 (147.026) entre INPC de 2026-01 (143.588) = 1.0239.",
    "Actualización = 10,000.00 × (1.0239 − 1) = 239.00.",
    "Recargos: 10 meses o fracción (10 meses de 2026 al 2.07 %); tasa acumulada 20.70 % sobre el monto actualizado 10,239.00 = 2,119.47.",
    "Total: 12,358.47. Ajustado a pesos (CFF 20): contribución 10,000.00, actualización 239.00, recargos 2,119.00; total 12,358.00."
  ]
}
```

**`validar_rfc`** · `{"rfc":"ZZZ991231AB3"}`

```json
{
  "resultado": { "rfc": "ZZZ991231AB3", "valido": false, "tipo": "moral", "digitoEsperado": "2",
                 "errores": [{ "codigo": "DIGITO_VERIFICADOR", "mensaje": "El dígito verificador no coincide: con los primeros 11 caracteres debería ser «2» y dice «3». Casi siempre es un error de captura en alguna posición." }] },
  "no_hace": ["No consulta al SAT: un RFC bien formado puede no existir, estar suspendido o ser de otra persona. …", "…"]
}
```

**`leer_cfdi`** · `{"xml":"<?xml version=\"1.0\" encoding=\"UTF-8\"?><cfdi:Comprobante …"}`

```json
{
  "resultado": { "version": "4.0", "tipoDeComprobante": "I", "metodoPago": "PPD", "total": 19066.66,
                 "descripciones": { "formaPago": "99 Por definir", "metodoPago": "PPD Pago en parcialidades o diferido", "usoCFDI": "G03 Gastos en general",
                                    "regimenFiscalEmisor": "612 Personas Físicas con Actividades Empresariales y Profesionales" },
                 "resumen": { "ivaTrasladado": 3200, "isrRetenido": 2000, "ivaRetenido": 2133.34 } },
  "no_hace": ["No valida el sello digital, la cadena original ni el certificado.", "No consulta al SAT si el CFDI está vigente o cancelado.", "…"]
}
```

**`consultar_69b`** · `{"rfcs":["EJE010101AB1","PRUE800101AB2","SIN123456ZZ9"]}` (con el listado de prueba de listas-69b-mx)

```json
{
  "resultado": { "fecha_de_corte_69b": "2026-10-31", "revisados": 3, "sin_coincidencia": ["SIN123456ZZ9"],
                 "por_situacion": { "69-B · Definitivo": 1, "69-B · Sentencia Favorable": 1, "69-B · Presunto": 1 } },
  "procedimiento": ["…", "Para cada definitivo se contaron treinta días hábiles desde el día siguiente a su publicación en el DOF (CFF 69-B, octavo párrafo; CFF 12): EJE010101AB1 vence el 2025-11-03 (ya vencido)."],
  "avisos": ["La situación de un contribuyente puede cambiar después de la fecha de corte del SAT.", "Una coincidencia de RFC no prueba que la operación de su cliente haya sido inexistente, ni su ausencia que sea real: lo decide la autoridad con las pruebas del caso."]
}
```

**`calcular_isr_sueldo`** · `{"ingreso":15000,"periodo":"mensual","anio":2026,"mes":11}` →
`isrTarifa` 1,402.82, `subsidio` 0, `isrARetener` 1,402.82, con los ocho pasos de la tarifa y el subsidio.

**`calcular_aguinaldo`** · `{"salario_diario":400,"dias_trabajados":365,"sueldo_mensual":12000,"anio":2026,"mes":12}` →
`monto` 6,000.00, `exento` 3,519.30, `gravado` 2,480.70, `isr` 366.29, `neto` 5,633.71.

**`tarifa_o_indicador`** · `{"indicador":"uma","fecha":"2026-06-01"}` → UMA 2026: diaria 117.31, mensual 3,566.22, anual
42,794.64, vigente del 1 de febrero de 2026 al 31 de enero de 2027, DOF del 9 de enero de 2026 con su liga.

## Cómo se usa con la biblioteca

Una pregunta como «¿cuánto pago de recargos si presento el pago de enero en noviembre, y en qué artículo está?» se
contesta mejor con los dos servidores conectados:

1. `calcular_recargos_y_actualizacion` hace la cuenta y dice qué artículos aplicó.
2. `leer_disposicion` de la biblioteca (`{"referencia":"CFF 21","fecha":"2026-11-20"}`) trae el texto vigente ese día y
   su decreto del DOF.
3. Antes de entregar un texto con citas, `verificar_citas` de la biblioteca coteja cada cita.

El servidor lo dice en sus instrucciones, para que el asistente lo haga solo.

## Fundamento legal

Cada herramienta devuelve el suyo en `fundamento`, tomado de su librería. Los textos se leyeron el 1 de diciembre de 2026
en la [Biblioteca fiscal de Cumplida](https://github.com/Cumplida/biblioteca-fiscal-mcp):

- **CFF, artículo 12** (vigente desde el 1 de enero de 2022, DOF del 12 de noviembre de 2021), **artículo 135** y
  **regla 2.1.6 de la RMF** de cada año: días hábiles, notificaciones y días inhábiles del SAT.
- **CFF, artículos 17-A, 20 y 21** y **Ley de Ingresos de la Federación** de cada año: actualización, ajuste a pesos y
  recargos.
- **CFF, artículos 29 y 29-A** y **Anexo 20 de la RMF** con los esquemas XSD del SAT: el CFDI.
- **CFF, artículos 69 y 69-B** (vigentes desde el 1 de enero de 2022): listas del SAT y plazo del octavo párrafo.
- **LISR, artículos 93, 95 y 96**, **Anexo 8 de la RMF para 2026** (DOF del 28 de diciembre de 2025), **RLISR 174**,
  **LFT 48, 50, 76, 80, 87 y 162** y el **decreto del subsidio para el empleo**: nómina.
- **RMF para 2026, reglas 2.7.1.21 y 2.7.1.23**: RFC genéricos.

El detalle, con cada texto y su liga, está en el README y en los datos de cada librería.

## Límites

- **No es asesoría fiscal.** Calcula con los datos que usted da; el resultado lo revisa y lo firma el contador.
- **No lee la ley.** El fundamento que devuelve es el que cada librería verificó a su fecha; para el texto vigente a la
  fecha del hecho, use la biblioteca.
- **No consulta al SAT.** No dice si un RFC existe, si un CFDI está vigente o cancelado ni la situación actual de un
  contribuyente. `consultar_69b` usa el corte publicado por el SAT, que puede haber cambiado.
- **No estima datos que no se han publicado** (la UMA, la tarifa o el INPC de un mes futuro): lo dice en `avisos` o
  devuelve un error que lo explica.
- **No decide lo que la ley deja al criterio del contador:** si un gasto es deducible, si procede una indemnización o
  desde cuándo corre un plazo.
- **Sólo `consultar_69b` usa la red**, para descargar el listado público de
  [listas-69b-mx](https://github.com/Cumplida/listas-69b-mx) desde GitHub (unos 5 MB; 39 MB más con el 69). Los RFC
  que usted pega no salen de su equipo. Lo guarda en memoria seis horas.
- Los datos tienen la fecha de su librería (`fuente.commit` en cada respuesta). Para datos más nuevos, actualice el
  servidor.

## Cómo citar

> Cumplida (2026). *herramientas-fiscales-mcp: herramientas fiscales de México para asistentes de inteligencia
> artificial, por MCP* (versión 0.1.0). https://github.com/Cumplida/herramientas-fiscales-mcp

También en [`CITATION.cff`](CITATION.cff).

## Desarrollo

```sh
npm ci
node --test                                   # arranca el servidor por stdio y llama cada herramienta con los casos de cada librería
PROBAR_RED=1 node --test pruebas/red.test.mjs # consultar_69b contra el listado público
node herramientas/librerias.mjs --integridad  # las copias son las fijadas
node herramientas/librerias.mjs --revisar     # las copias están al día con cada repositorio (usa la red)
node herramientas/librerias.mjs --actualizar  # trae la rama main de cada librería y fija su commit
node herramientas/ejemplos.mjs                # regenera ejemplos/respuestas/
```

El servidor usa el SDK oficial de MCP para TypeScript en su versión 2, la línea estable (`@modelcontextprotocol/server`
2.4.0, en versión exacta; la versión 1, `@modelcontextprotocol/sdk`, quedó en mantenimiento) y `zod`. Las librerías de
Cumplida están copiadas en [`src/librerias/`](src/librerias/) con su versión y su commit en
[`versiones.json`](src/librerias/versiones.json): no se editan aquí. Un error en un cálculo se corrige en la librería,
con su caso, y aquí se actualiza la copia. Publicación en npm y en el registro de MCP: [`PUBLICAR.md`](PUBLICAR.md).

Cómo contribuir: [`CONTRIBUTING.md`](CONTRIBUTING.md). Soporte: [`SUPPORT.md`](SUPPORT.md). Seguridad:
[`SECURITY.md`](SECURITY.md).

## English summary

A local MCP server (stdio) with eleven calculation tools for Mexican tax work: RFC and CURP validation, deadlines in
business days under article 12 of the Federal Tax Code and the SAT's non-business days, inflation adjustment and late
payment surcharges, CFDI (e-invoice) parsing, cross-checking taxpayer IDs against the SAT's 69-B list (the only tool
that uses the network), payroll income tax, year-end bonus, severance, and official figures (UMA, minimum wage, INPC,
surcharge rate, income tax tables) with their Official Gazette source. Every answer includes the procedure, the legal
basis and what the tool does not do. It does not read the law: pair it with Cumplida's remote tax library connector
(`https://mcp.cumplida.com/mcp`). Not tax advice. MIT license. Made by [Cumplida](https://cumplida.com).

<!-- cumplida:pie -->
---

## Sobre Cumplida

Cumplida es software de auditoría y cumplimiento fiscal para despachos contables de México. Con la e.firma de cada cliente descarga del SAT sus CFDI y declaraciones y los concilia todos los días para decirle al despacho qué falta, qué no cuadra y qué riesgo tiene.

[cumplida.com](https://cumplida.com) · [Biblioteca fiscal](https://cumplida.com/biblioteca) · [Conectores de Cumplida](https://cumplida.com/conectores) · [Todas las herramientas abiertas](https://github.com/Cumplida) · [hola@cumplida.com](mailto:hola@cumplida.com)

### Otras herramientas abiertas de Cumplida

| Repositorio | Qué hace | Para quién |
| --- | --- | --- |
| [biblioteca-fiscal-mcp](https://github.com/Cumplida/biblioteca-fiscal-mcp) | Ley fiscal y jurisprudencia de México por MCP, vigentes a una fecha y listas para citar. Sin cuenta, sólo lectura. | Asistentes de inteligencia artificial |
| [rfc-mx](https://github.com/Cumplida/rfc-mx) | Valida RFC y CURP con su dígito verificador y explica por qué no son válidos. JavaScript, Python y línea de comandos. | Contadores y fiscalistas · Quienes programan |
| [dias-habiles-fiscales](https://github.com/Cumplida/dias-habiles-fiscales) | Cuenta plazos fiscales en días hábiles conforme al artículo 12 del CFF, con los días inhábiles del SAT. JavaScript y Python. | Contadores y fiscalistas · Quienes programan |
| [recargos-y-actualizacion](https://github.com/Cumplida/recargos-y-actualizacion) | Calcula la actualización y los recargos de una contribución (CFF 17-A y 21) con el INPC y las tasas oficiales. JavaScript y Python. | Contadores y fiscalistas · Quienes programan |
| [calculadoras-de-nomina-mx](https://github.com/Cumplida/calculadoras-de-nomina-mx) | Calculadoras de nómina en línea y biblioteca de JavaScript y Python: ISR de sueldos con subsidio, aguinaldo, prima vacacional, PTU, finiquito y liquidación, y cuotas del IMSS e INFONAVIT. | Contadores y fiscalistas · Quienes programan |
| [datos-fiscales-mx](https://github.com/Cumplida/datos-fiscales-mx) | Datos fiscales de fuente oficial en JSON, CSV y Excel: tarifas del ISR y del RESICO, UMA, salarios mínimos, INPC, recargos, cuotas del IMSS y el calendario fiscal 2027. | Contadores y fiscalistas · Quienes programan |
| [skills-fiscales-mx](https://github.com/Cumplida/skills-fiscales-mx) | Skills para Claude: consulta de ley fiscal con la versión vigente a la fecha del hecho, explicar un CFDI, contar un plazo fiscal y revisar proveedores en el 69-B. | Asistentes de inteligencia artificial |
| [listas-69b-mx](https://github.com/Cumplida/listas-69b-mx) | Las listas de los artículos 69 y 69-B del CFF publicadas por el SAT, normalizadas y con historial. | Contadores y fiscalistas · Quienes programan |
| [cfdi-lector](https://github.com/Cumplida/cfdi-lector) | Lee CFDI 4.0 y 3.3 (ingreso, egreso, traslado, pago y nómina) con sus complementos y los entrega como datos. JavaScript, Python y línea de comandos. | Quienes programan |
| [xml-a-excel](https://github.com/Cumplida/xml-a-excel) | Convierte los XML de sus CFDI, sueltos o en ZIP, a un Excel con comprobantes, conceptos, pagos, nómina y resumen por mes. En su navegador, sin subir nada. | Contadores y fiscalistas |
| [plantillas-fiscales-mx](https://github.com/Cumplida/plantillas-fiscales-mx) | Plantillas de Excel y formatos de Word para contadores: control de cartera, recargos, plazos en días hábiles, IVA mensual, ISR de sueldos y validación de RFC, sin macros y con su fundamento. | Contadores y fiscalistas |

<sub>© 2026 Cumplida · Zapopan, Jalisco, México · Licencia de este repositorio: [MIT](LICENSE) · No constituye asesoría fiscal ni legal.</sub>
<!-- /cumplida:pie -->
