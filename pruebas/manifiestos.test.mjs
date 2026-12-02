// Los manifiestos dicen lo mismo: package.json, server.json, CITATION.cff y CHANGELOG.md.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const leer = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const paquete = JSON.parse(leer('package.json'));
const servidor = JSON.parse(leer('server.json'));

test('server.json y package.json coinciden', () => {
  assert.equal(servidor.name, paquete.mcpName, 'el registro de MCP exige que mcpName sea el nombre de server.json');
  assert.equal(servidor.version, paquete.version);
  assert.equal(servidor.packages[0].identifier, paquete.name);
  assert.equal(servidor.packages[0].version, paquete.version);
  assert.ok(servidor.description.length <= 100, 'el registro admite hasta 100 caracteres');
});

test('CITATION.cff y CHANGELOG.md traen la versión', () => {
  assert.match(leer('CITATION.cff'), new RegExp(`^version: "${paquete.version}"`, 'm'));
  assert.match(leer('CHANGELOG.md'), new RegExp(`## \\[${paquete.version}\\]`));
});

test('dependencias en versión exacta', () => {
  for (const [n, v] of Object.entries({ ...paquete.dependencies, ...paquete.devDependencies })) assert.match(v, /^\d+\.\d+\.\d+$/, `${n}@${v}`);
});
