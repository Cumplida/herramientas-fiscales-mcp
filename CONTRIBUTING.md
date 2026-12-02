# Cómo contribuir

Gracias por su interés en `herramientas-fiscales-mcp`. Las primeras secciones de este documento son iguales en todos los
repositorios abiertos de Cumplida; la última dice lo propio de éste.

## Antes de empezar

- Lea el [código de conducta](CODE_OF_CONDUCT.md).
- Para un error o una propuesta, abra primero un *issue* con la plantilla que corresponda: «Error», «Error en un texto
  legal o en un dato» o «Propuesta». Un *issue* con la entrada, lo que esperaba y lo que obtuvo es igual de útil que
  una corrección.
- No incluya datos reales de personas ni de contribuyentes (RFC, CURP, nombres, CFDI, montos de un cliente): invente
  uno que reproduzca el problema.
- Una vulnerabilidad no va en un *issue* público: siga [`SECURITY.md`](SECURITY.md).

## Reglas comunes

1. **Un cambio por *pull request*,** chico y con su motivo.
2. **Todo dato oficial lleva su fuente** (DOF u otra publicación oficial), su liga y su fecha. Nunca se estima ni se
   extrapola un dato que no se ha publicado.
3. **Los textos van en español llano y de usted,** sin emojis ni signos de exclamación, y dicen por qué y qué revisar.
4. **Las pruebas del repositorio pasan** antes de pedir revisión.
5. **El cambio se anota** en [`CHANGELOG.md`](CHANGELOG.md), en la sección «Sin publicar», cuando el repositorio lo
   lleva.

## Licencia de las contribuciones

Al contribuir, usted acepta que su aportación se publique con la licencia de este repositorio (MIT).

## En este repositorio

El servidor (`src/`) envuelve las librerías abiertas de Cumplida, copiadas en versión fija en `src/librerias/`.

1. **Las librerías no se editan aquí.** Un error en un cálculo se corrige en su repositorio, con su caso, y aquí se
   actualiza la copia con `node herramientas/librerias.mjs --actualizar`.
2. **Toda herramienta responde con el mismo sobre** (resultado, procedimiento, fundamento, avisos, lo que no hace y
   fuente) y tiene un esquema de entrada estricto.
3. **Sólo `consultar_69b` usa la red.** No se aceptan cambios que hagan llamadas de red en las demás herramientas ni que
   envíen datos de la persona a otro sitio.
4. Antes de abrir el *pull request*:

   ```sh
   npm ci && node --test
   node herramientas/librerias.mjs --integridad
   ```
