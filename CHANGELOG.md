# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones según
[SemVer](https://semver.org/lang/es/).

## Sin publicar

## [0.1.0] — 2026-12-01

Primera versión.

- Servidor MCP local por stdio con once herramientas de sólo cálculo: `validar_rfc`, `validar_curp`, `contar_plazo`,
  `es_dia_habil`, `calcular_recargos_y_actualizacion`, `leer_cfdi`, `consultar_69b`, `calcular_isr_sueldo`,
  `calcular_aguinaldo`, `calcular_finiquito` y `tarifa_o_indicador`.
- Cada respuesta trae resultado, procedimiento, fundamento, avisos, lo que la herramienta no hace y la fuente (librería,
  versión y commit). Esquemas de entrada estrictos y salida estructurada con su esquema.
- Copias en versión fija de rfc-mx 0.1.0, dias-habiles-fiscales 0.1.0, recargos-y-actualizacion 0.1.0, cfdi-lector
  0.1.0, listas-69b-mx 0.1.0, calculadoras-de-nomina-mx 0.1.0 y datos-fiscales-mx 2026-12-01
  (`src/librerias/versiones.json`), con `herramientas/librerias.mjs` para revisar que estén íntegras y al día.
- Cliente de prueba que arranca el servidor por stdio y llama cada herramienta con los casos de cada librería; prueba con
  red de `consultar_69b`; `server.json` para el registro oficial de MCP.
- SDK oficial de MCP para TypeScript, versión 2 (`@modelcontextprotocol/server` 2.4.0).
