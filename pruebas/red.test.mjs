// Prueba con red de consultar_69b contra el listado público de GitHub. Sólo corre con PROBAR_RED=1:
//
//   PROBAR_RED=1 node --test pruebas/red.test.mjs

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HERRAMIENTAS } from '../src/herramientas.js';

test('consultar_69b descarga el listado público y cruza', { skip: process.env.PROBAR_RED !== '1' && 'sin PROBAR_RED=1' }, async () => {
  const h = HERRAMIENTAS.find((x) => x.nombre === 'consultar_69b');
  const s = await h.ejecutar({ rfcs: ['XAXX010101000', 'ZZZ991231AB2'] });
  assert.match(s.resultado.fecha_de_corte_69b, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(s.resultado.url_69b, /^https:\/\/raw\.githubusercontent\.com\/Cumplida\/listas-69b-mx\//);
  assert.deepEqual(s.resultado.genericos, ['XAXX010101000']);
  assert.equal(s.resultado.revisados, 1);
  assert.deepEqual(s.resultado.sin_coincidencia, ['ZZZ991231AB2']);
});
