/**
 * Simula la función de Vercel contra DATABASE_URL.
 * Comprueba migraciones con un rol sin superusuario, /api/salud, el administrador
 * inicial y que un segundo arranque no vuelva a aplicar nada ni cambie su clave.
 *
 * Con PG_SUPER_URL (solo en CI) crea antes la base mgi_vercel y el rol mgi_app.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { conectarPg, migrar, type Db } from '../server/db';
import { crearRepoUsuarios } from '../server/usuarios';
import handler from '../server/vercel';

function urlConBase(url: string, base: string) {
  return url.replace(/\/[^/?]*(\?|$)/, `/${base}$1`);
}

async function preparar() {
  const superUrl = process.env.PG_SUPER_URL;
  if (!superUrl) return;
  const admin = await conectarPg(superUrl);
  await admin.query(`do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'mgi_app') then
      create role mgi_app login password 'mgi_app' nosuperuser nocreatedb nocreaterole;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin;
    end if;
  end $$`);
  const existe = await admin.query<{ n: number }>("select 1 as n from pg_database where datname = 'mgi_vercel'");
  if (!existe.length) await admin.query('create database mgi_vercel');
  await admin.cerrar();
  const db = await conectarPg(urlConBase(superUrl, 'mgi_vercel'));
  await db.query('grant connect on database mgi_vercel to mgi_app');
  await db.query('grant usage, create on schema public to mgi_app');
  await db.query('alter role mgi_app set search_path to public');
  await db.cerrar();
}

async function hashAdmin(db: Db) {
  const hay = await db.query<{ n: number }>(
    "select 1 as n from information_schema.tables where table_schema = current_schema() and table_name = 'usuarios'",
  );
  if (!hay.length) return undefined;
  const fila = (await db.query<{ clave_hash: string }>("select clave_hash from usuarios where rol = 'administrador' limit 1"))[0];
  return fila?.clave_hash;
}

async function pedir(base: string, ruta: string, init?: RequestInit) {
  const cabeceras = new Headers(init?.headers);
  cabeceras.set('x-forwarded-for', '203.0.113.8');
  cabeceras.set('x-forwarded-proto', 'https');
  const respuesta = await fetch(base + ruta, { ...init, headers: cabeceras });
  const texto = await respuesta.text();
  return { estado: respuesta.status, texto, json: texto ? JSON.parse(texto) : null, cookies: respuesta.headers.get('set-cookie') ?? '' };
}

async function main() {
  const url = process.env.DATABASE_URL;
  const clave = process.env.ADMIN_CLAVE_INICIAL;
  const usuario = process.env.ADMIN_USUARIO || 'admin';
  if (!url) throw new Error('Falta DATABASE_URL');
  if (!clave) throw new Error('Falta ADMIN_CLAVE_INICIAL');

  await preparar();
  const db = await conectarPg(url);
  const yo = (await db.query<{ usuario: string; rolsuper: boolean }>('select current_user as usuario, rolsuper from pg_roles where rolname = current_user'))[0];
  assert.equal(yo.rolsuper, false, `el rol ${yo.usuario} no debe ser superusuario`);
  const antes = await hashAdmin(db);
  await migrar(db);
  await migrar(db);
  const creado = await crearRepoUsuarios(db).asegurarAdministrador();
  const despues = await hashAdmin(db);
  assert.ok(despues, 'no quedó un administrador');
  if (antes) {
    assert.equal(creado, null, 'un segundo arranque no debe recrear el administrador');
    assert.equal(despues, antes, 'un segundo arranque no debe cambiar la clave');
  } else {
    assert.ok(creado, 'el primer arranque debe crear el administrador');
    assert.equal(creado.usuario, usuario);
  }
  const aplicadas = (await db.query<{ archivo: string }>('select archivo from mgi_migraciones order by archivo')).map((r) => r.archivo);
  assert.deepEqual(aplicadas, ['20261210000000_esquema_inicial.sql', '20261211000000_fases_plantillas_gestion.sql']);
  await db.cerrar();

  const servidor = http.createServer((req, res) => {
    void handler(req, res);
  });
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', () => ok()));
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  try {
    const salud = await pedir(base, '/api/salud');
    assert.equal(salud.estado, 200, salud.texto);
    assert.deepEqual(salud.json, { ok: true });
    const otra = await pedir(base, '/api/salud');
    assert.deepEqual(otra.json, { ok: true });
    // Las rutas desconocidas pasan por la sesión: Express responde JSON, no el index.html de la SPA.
    const no = await pedir(base, '/api/no-existe');
    assert.equal(no.estado, 401, no.texto);
    assert.equal(no.json.codigo, 'NO_AUTENTICADO');

    const login = await pedir(base, '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mgi': '1' },
      body: JSON.stringify({ usuario, clave }),
    });
    assert.equal(login.estado, 200, login.texto);
    assert.equal(login.json.usuario.usuario, usuario);
    assert.equal(login.json.usuario.debe_cambiar_clave, true);
    assert.match(login.cookies, /mgi_sesion=/);
    assert.match(login.cookies, /HttpOnly/i);
    assert.match(login.cookies, /SameSite=Lax/i);
    if (process.env.NODE_ENV === 'production') assert.match(login.cookies, /Secure/i);
    const sesion = await pedir(base, '/api/auth/sesion', { headers: { cookie: login.cookies.split(';')[0] } });
    assert.equal(sesion.estado, 200, sesion.texto);
    assert.equal(sesion.json.usuario.usuario, usuario);
  } finally {
    await new Promise<void>((ok, mal) => servidor.close((e) => (e ? mal(e) : ok())));
  }

  const despuesHttp = await conectarPg(url);
  assert.equal(await hashAdmin(despuesHttp), despues, 'la función no debe cambiar la clave del administrador');
  await migrar(despuesHttp);
  await despuesHttp.cerrar();
  console.log(`Rol ${yo.usuario} sin superusuario. Migraciones aplicadas. /api/salud ok. Login de ${usuario} ok.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
