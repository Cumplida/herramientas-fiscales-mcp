# Publicar herramientas-fiscales-mcp

Estado al 2026-12-01: el servidor se usa desde GitHub (`npx -y github:Cumplida/herramientas-fiscales-mcp#v0.1.0`).
**No está publicado en npm** ni en el registro oficial de MCP: las dos cosas las hace el titular de la cuenta de npm.

## 1. npm

El nombre `herramientas-fiscales-mcp` estaba libre en npm el 2026-12-01.

```bash
npm ci && node --test                           # pruebas en verde
node herramientas/librerias.mjs --revisar       # copias al día
npm pack --dry-run                              # revise la lista: src/, README.md, LICENSE, CHANGELOG.md y package.json
npm login                                       # con la cuenta dueña del paquete
npm publish --access public
```

Después de publicar:

1. Cambie en el README la instalación por `npx -y herramientas-fiscales-mcp@<versión>` (deje la de GitHub como
   alternativa) y agregue la insignia de npm.
2. Compruebe desde un directorio vacío: `npx -y herramientas-fiscales-mcp@0.1.0 --version`.

Cada versión nueva: suba `version` en `package.json`, `server.json` (dos lugares) y `CITATION.cff`, mueva «Sin
publicar» del `CHANGELOG.md` a la versión, etiquete (`git tag v<versión> && git push --tags`) y publique.
`pruebas/manifiestos.test.mjs` falla si alguno de esos archivos no coincide.

## 2. Registro oficial de MCP

`server.json` valida contra `https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json` (revisado el
2026-12-01). El registro comprueba que el paquete de npm sea de quien publica leyendo `mcpName` en su `package.json`,
que debe ser igual al `name` de `server.json` (`com.cumplida/herramientas-fiscales`)
([guía oficial](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/package-types.mdx)).
Por eso este paso va **después** de publicar en npm.

Los nombres `com.cumplida/*` se autentican por DNS de `cumplida.com`, con la misma llave Ed25519 con que se publicó
`com.cumplida/biblioteca` (el procedimiento está en `LISTADOS.md` de
[biblioteca-fiscal-mcp](https://github.com/Cumplida/biblioteca-fiscal-mcp/blob/main/LISTADOS.md)):

```bash
MCP_PRIVATE_KEY="…" mcp-publisher login dns --domain cumplida.com
mcp-publisher publish                           # desde esta carpeta; lee server.json
curl -s "https://registry.modelcontextprotocol.io/v0.1/servers?search=com.cumplida"
```

## 3. Otros directorios

Glama, mcp.so y otros catálogos suelen importar del registro oficial. Revise después de publicar y reclame la ficha
con la cuenta de Cumplida.
