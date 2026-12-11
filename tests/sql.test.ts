import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { sentenciasSQL } from '../server/db';

test('las migraciones se parten sin romper los bloques $$ ni pedir superusuario', () => {
  const carpeta = path.resolve('supabase/migrations');
  const archivos = fs.readdirSync(carpeta).filter((f) => f.endsWith('.sql')).sort();
  assert.deepEqual(archivos, ['20261210000000_esquema_inicial.sql', '20261211000000_fases_plantillas_gestion.sql']);
  for (const archivo of archivos) {
    const sql = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
    assert.equal(/create\s+extension/i.test(sql), false, archivo);
    const partes = sentenciasSQL(sql);
    assert.ok(partes.length > 5, archivo);
    for (const parte of partes) {
      const marcas = parte.match(/\$\$/g)?.length ?? 0;
      assert.equal(marcas % 2, 0, `${archivo}: ${parte.slice(0, 60)}`);
      assert.equal(parte.trimStart().startsWith('end'), false, archivo);
    }
  }
});
