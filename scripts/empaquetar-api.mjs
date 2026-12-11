/**
 * Empaqueta la API en server/handler.js para que Vercel no compile cada .ts por separado.
 * Node ESM no resuelve imports relativos sin extensión, y el compilador de Vercel no las añade.
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const raiz = process.cwd();
const carpeta = path.join(raiz, 'supabase/migrations');
const archivos = fs
  .readdirSync(carpeta)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((archivo) => ({ archivo, sql: fs.readFileSync(path.join(carpeta, archivo), 'utf8') }));
if (!archivos.length) {
  console.error('No hay archivos SQL en supabase/migrations');
  process.exit(1);
}

const pluginMigraciones = {
  name: 'migraciones-embebidas',
  setup(build) {
    build.onLoad({ filter: /migraciones-embebidas\.ts$/ }, () => ({
      contents: `export const migracionesEmbebidas = ${JSON.stringify(archivos)};\n`,
      loader: 'ts',
    }));
  },
};

const salida = path.join(raiz, 'server/handler.js');
await esbuild.build({
  entryPoints: [path.join(raiz, 'server/vercel.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Las dependencias siguen en node_modules (Express usa require dinámico).
  // El código propio queda en un solo archivo, sin imports relativos.
  packages: 'external',
  outfile: salida,
  legalComments: 'none',
  // PGlite no entra en la función. El resto del servidor sí, en un solo archivo.
  external: ['@electric-sql/pglite'],
  plugins: [pluginMigraciones],
  logLevel: 'info',
});

const texto = fs.readFileSync(salida, 'utf8');
if (/pglite|@electric-sql/i.test(texto)) {
  console.error('El paquete de la función incluye PGlite');
  process.exit(1);
}
for (const { archivo } of archivos) {
  if (!texto.includes(archivo)) {
    console.error(`El paquete no incluye la migración ${archivo}`);
    process.exit(1);
  }
}
const relativos = [...texto.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)].map((m) => m[1]);
const sinExtension = relativos.filter((r) => !/\.(?:js|json|node)$/.test(r));
if (sinExtension.length) {
  console.error('Imports relativos sin extensión en el paquete:', sinExtension);
  process.exit(1);
}
console.log(`Función empaquetada en server/handler.js (${archivos.length} migraciones, sin PGlite)`);
