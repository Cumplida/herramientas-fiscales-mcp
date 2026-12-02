# Seguridad

## Alcance

El servidor corre en la computadora de quien lo instala y se comunica por stdio con su cliente MCP. Sólo la herramienta `consultar_69b` hace llamadas de red, para descargar el listado público de listas-69b-mx desde GitHub; los RFC que se consultan no salen del equipo. Son vulnerabilidades, por ejemplo, una entrada que haga que el servidor se cuelgue o consuma memoria sin límite, una forma de que envíe datos a otro sitio, o una dependencia con una falla conocida.

## Cómo reportar una vulnerabilidad

Escriba a **soporte@cumplida.com** con el asunto «Seguridad: herramientas-fiscales-mcp» e incluya:

- la entrada o la petición exacta que reproduce el problema;
- lo que esperaba y lo que obtuvo;
- la fecha y la hora, con zona horaria, en que lo observó.

No abra un *issue* público para una vulnerabilidad y no incluya datos personales ni de terceros. Cumplida acusa recibo
en un plazo de cinco días hábiles y da seguimiento por el mismo correo. La política general de seguridad de Cumplida
está en [cumplida.com/security](https://cumplida.com/security).

## Versiones con soporte

La más reciente publicada en este repositorio (la etiqueta más reciente).

## Fuera de alcance

Un dato oficial que todavía no se publica o una diferencia contra la ley no es una vulnerabilidad: repórtelo con la plantilla «Error en un texto legal o en un dato», de preferencia en el repositorio de la librería que hace el cálculo.
