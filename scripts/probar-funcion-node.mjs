/**
 * Arranca el handler ya compilado con node (sin tsx), en un directorio que imita /var/task:
 * api/index.js, server/handler.js y, en una pasada, supabase/migrations.
 * La segunda pasada no copia los .sql: tienen que salir del paquete.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const handler = path.join(raiz, 'server/handler.js');
if (!fs.existsSync(handler)) {
  console.error('Falta server/handler.js. Ejecuta npm run build.');
  process.exit(1);
}
if (!process.env.DATABASE_URL || !process.env.ADMIN_CLAVE_INICIAL) {
  console.error('Hacen falta DATABASE_URL y ADMIN_CLAVE_INICIAL');
  process.exit(1);
}

function preparar(destino, conSql) {
  fs.mkdirSync(path.join(destino, 'api'), { recursive: true });
  fs.mkdirSync(path.join(destino, 'server'), { recursive: true });
  fs.copyFileSync(path.join(raiz, 'api/index.js'), path.join(destino, 'api/index.js'));
  fs.copyFileSync(handler, path.join(destino, 'server/handler.js'));
  // Como en la función de Vercel: las dependencias están junto al código, no hace falta tsx.
  fs.symlinkSync(path.join(raiz, 'node_modules'), path.join(destino, 'node_modules'), 'dir');
  if (conSql) {
    const origen = path.join(raiz, 'supabase/migrations');
    const dest = path.join(destino, 'supabase/migrations');
    fs.mkdirSync(dest, { recursive: true });
    for (const archivo of fs.readdirSync(origen)) {
      if (archivo.endsWith('.sql')) fs.copyFileSync(path.join(origen, archivo), path.join(dest, archivo));
    }
  }
  fs.writeFileSync(
    path.join(destino, 'arrancar.mjs'),
    `import http from 'node:http';
import handler from './api/index.js';
const server = http.createServer((req, res) => { void handler(req, res); });
server.listen(0, '127.0.0.1', () => process.stdout.write('LISTO ' + server.address().port + '\\n'));
`,
  );
}

function puertoDe(child) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error(`la función no arrancó\n${buf}`)), 20000);
    const mirar = (chunk) => {
      buf += chunk.toString();
      const encontrado = buf.match(/LISTO (\d+)/);
      if (!encontrado) return;
      clearTimeout(timer);
      resolve(Number(encontrado[1]));
    };
    child.stdout.on('data', mirar);
    child.stderr.on('data', (chunk) => {
      buf += chunk.toString();
      process.stderr.write(chunk);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`node salió con código ${code}\n${buf}`));
    });
  });
}

async function pedir(base, ruta, init) {
  const cabeceras = new Headers(init?.headers);
  cabeceras.set('x-forwarded-for', '203.0.113.8');
  cabeceras.set('x-forwarded-proto', 'https');
  const respuesta = await fetch(base + ruta, { ...init, headers: cabeceras });
  const texto = await respuesta.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = null;
  }
  return { estado: respuesta.status, texto, json, cookies: respuesta.headers.get('set-cookie') ?? '' };
}

async function comprobar(base) {
  const salud = await pedir(base, '/api/salud');
  if (salud.estado !== 200 || salud.json?.ok !== true) throw new Error(`/api/salud → ${salud.estado} ${salud.texto}`);
  const usuario = process.env.ADMIN_USUARIO || 'admin';
  const login = await pedir(base, '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-mgi': '1' },
    body: JSON.stringify({ usuario, clave: process.env.ADMIN_CLAVE_INICIAL }),
  });
  if (login.estado !== 200) throw new Error(`login → ${login.estado} ${login.texto}`);
  if (login.json?.usuario?.usuario !== usuario) throw new Error(`login inesperado: ${login.texto}`);
  if (process.env.NODE_ENV === 'production' && !/Secure/i.test(login.cookies)) throw new Error(`cookie sin Secure: ${login.cookies}`);
  // La reescritura de Vercel entrega /api?__ruta=auth/login en vez de /api/auth/login.
  const malo = await pedir(base, '/api?__ruta=auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-mgi': '1' },
    body: JSON.stringify({ usuario: 'admin', clave: 'clave-incorrecta' }),
  });
  if (malo.estado !== 401 || !malo.json?.error) throw new Error(`login reescrito → ${malo.estado} ${malo.texto}`);
  const sesion = await pedir(base, '/api?__ruta=auth/sesion');
  if (sesion.estado !== 401 || !sesion.json?.error) throw new Error(`sesión reescrita → ${sesion.estado} ${sesion.texto}`);
  const mejora = await pedir(base, '/api?__ruta=mejoras/1');
  if (mejora.estado !== 401 || !mejora.json?.error) throw new Error(`mejora reescrita → ${mejora.estado} ${mejora.texto}`);
}

async function ronda(conSql) {
  const destino = fs.mkdtempSync(path.join(os.tmpdir(), conSql ? 'vercel-sql-' : 'vercel-embebido-'));
  preparar(destino, conSql);
  const child = spawn(process.execPath, ['arrancar.mjs'], { cwd: destino, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const puerto = await puertoDe(child);
    await comprobar(`http://127.0.0.1:${puerto}`);
    console.log(conSql ? 'node + SQL en disco: /api/salud y login ok' : 'node + SQL embebido: /api/salud y login ok');
  } finally {
    child.kill('SIGTERM');
  }
}

await ronda(true);
await ronda(false);
