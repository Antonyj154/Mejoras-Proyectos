/**
 * PostgreSQL para producción (Vercel + Supavisor en modo transacción, puerto 6543).
 * Las sentencias con parámetros van sin nombre: `pg` usa una preparada anónima, que el
 * pooler admite. No se usa SET, LISTEN ni bloqueos de sesión. Las migraciones se
 * aplican dentro de una transacción con LOCK TABLE (el bloqueo muere con la transacción).
 * Sin DATABASE_URL, el desarrollo y las pruebas usan PGlite desde server/abrir.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';
import { migracionesEmbebidas } from './migraciones-embebidas';

export interface Db {
  /** Ejecuta SQL con parámetros $1, $2… y devuelve las filas. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Ejecuta `fn` dentro de una transacción (BEGIN/COMMIT; ROLLBACK si falla). */
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  /** Ejecuta un script SQL con varias sentencias (sin parámetros). */
  exec(sql: string): Promise<void>;
  cerrar(): Promise<void>;
}

// Fechas DATE como 'AAAA-MM-DD' y marcas de tiempo como ISO (sin desfases de zona horaria).
export const T_DATE = 1082;
export const T_TIMESTAMPTZ = 1184;
export const aISO = (v: string) => new Date(v).toISOString();

let tiposListos = false;
function configurarTipos() {
  if (tiposListos) return;
  tiposListos = true;
  pg.types.setTypeParser(T_DATE, (v) => v);
  pg.types.setTypeParser(T_TIMESTAMPTZ, aISO);
}

type Ejecutor = pg.Pool | pg.PoolClient;

/** Sin `name` a propósito: una preparada con nombre se rompe en el pooler de transacciones. */
async function filas<T>(cliente: Ejecutor, sql: string, params: unknown[] = []): Promise<T[]> {
  const consulta = params.length ? { text: sql, values: params } : { text: sql };
  const resultado = await cliente.query(consulta);
  return resultado.rows as T[];
}

async function ejecutarScript(cliente: Ejecutor, sql: string) {
  for (const sentencia of sentenciasSQL(sql)) await filas(cliente, sentencia);
}

function limpiarUrl(url: string) {
  return url
    .replace(/([?&])(?:sslmode|pgbouncer)=[^&]*/g, '$1')
    .replace(/[?&]+$/, '')
    .replace(/\?&/g, '?')
    .replace(/&&+/g, '&');
}

function esLocal(url: string) {
  if (process.env.DATABASE_SSL === 'false') return true;
  return /@(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|\?|$)/.test(url);
}

function maxPool() {
  const defecto = process.env.VERCEL ? 1 : 5;
  const n = Number(process.env.DATABASE_POOL_MAX ?? defecto);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : defecto;
}

/** Pool de `pg`. En Vercel, attachDatabasePool suelta las conexiones ociosas al suspender la instancia. */
export async function conectarPg(url: string): Promise<Db> {
  configurarTipos();
  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n');
  const pool = new pg.Pool({
    connectionString: limpiarUrl(url),
    max: maxPool(),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
    application_name: 'portal-mejoras',
    ssl: esLocal(url) ? false : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
  });
  attachDatabasePool(pool);
  pool.on('error', (e) => console.error('Error en conexión inactiva de PostgreSQL', e));
  const db: Db = {
    query: (sql, params) => filas(pool, sql, params),
    async tx(fn) {
      const client = await pool.connect();
      const txDb: Db = {
        query: (sql, params) => filas(client, sql, params),
        tx: (f) => f(txDb),
        exec: (sql) => ejecutarScript(client, sql),
        cerrar: async () => {},
      };
      try {
        await client.query('BEGIN');
        const r = await fn(txDb);
        await client.query('COMMIT');
        return r;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    exec: (sql) => ejecutarScript(pool, sql),
    cerrar: () => pool.end(),
  };
  return db;
}

export function carpetaMigraciones() {
  const candidatos = [path.resolve(process.cwd(), 'supabase/migrations')];
  // En el paquete, import.meta.url es server/handler.js → ../supabase/migrations.
  const url = import.meta.url;
  if (url) {
    try {
      candidatos.push(fileURLToPath(new URL('../supabase/migrations/', url)));
    } catch {
      /* sin URL de módulo */
    }
  }
  return candidatos.find((c) => fs.existsSync(c)) ?? candidatos[0];
}

/**
 * Parte un script en sentencias. Respeta comentarios, cadenas y bloques dollar-quote
 * (`$$ ... $$`), que el pooler no puede recibir juntos en un solo mensaje.
 */
export function sentenciasSQL(sql: string): string[] {
  const sentencias: string[] = [];
  let inicio = 0;
  let i = 0;
  const n = sql.length;
  const guardar = (hasta: number) => {
    const texto = sql.slice(inicio, hasta).trim();
    if (!texto) return;
    const sinComentarios = texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '').trim();
    if (sinComentarios) sentencias.push(texto);
  };
  while (i < n) {
    const c = sql[i];
    const d = sql[i + 1];
    if (c === '-' && d === '-') {
      const fin = sql.indexOf('\n', i + 2);
      i = fin === -1 ? n : fin + 1;
      continue;
    }
    if (c === '/' && d === '*') {
      const fin = sql.indexOf('*/', i + 2);
      i = fin === -1 ? n : fin + 2;
      continue;
    }
    if (c === "'" || c === '"') {
      const comilla = c;
      i++;
      while (i < n) {
        if (sql[i] === comilla) {
          if (sql[i + 1] === comilla) {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (c === '$') {
      const marca = /^\$[A-Za-z0-9_]*\$/.exec(sql.slice(i));
      if (marca) {
        const etiqueta = marca[0];
        const fin = sql.indexOf(etiqueta, i + etiqueta.length);
        i = fin === -1 ? n : fin + etiqueta.length;
        continue;
      }
    }
    if (c === ';') {
      guardar(i);
      i++;
      inicio = i;
      continue;
    }
    i++;
  }
  guardar(n);
  return sentencias;
}

/** Archivos .sql del disco, o los que esbuild dejó dentro del paquete de la función. */
export function leerMigraciones(carpeta = carpetaMigraciones()) {
  if (fs.existsSync(carpeta)) {
    const archivos = fs
      .readdirSync(carpeta)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((archivo) => ({ archivo, sql: fs.readFileSync(path.join(carpeta, archivo), 'utf8') }));
    if (archivos.length) return archivos;
  }
  if (migracionesEmbebidas?.length) return migracionesEmbebidas;
  throw new Error(`No se encontró la carpeta de migraciones: ${carpeta}`);
}

/** Aplica, en orden, los archivos de supabase/migrations que aún no se hayan aplicado. */
export async function migrar(db: Db, carpeta = carpetaMigraciones()) {
  const archivos = leerMigraciones(carpeta);
  const nuevas: string[] = [];
  await db.tx(async (t) => {
    await t.query(`create table if not exists mgi_migraciones (
      archivo text primary key,
      aplicada timestamptz not null default now())`);
    // Exclusivo y transaccional: el pooler en modo transacción no conserva bloqueos de sesión.
    await t.query('lock table mgi_migraciones in exclusive mode');
    await t.query('alter table mgi_migraciones enable row level security');
    const aplicadas = new Set((await t.query<{ archivo: string }>('select archivo from mgi_migraciones')).map((r) => r.archivo));
    for (const { archivo, sql } of archivos) {
      if (aplicadas.has(archivo)) continue;
      try {
        for (const sentencia of sentenciasSQL(sql)) await t.query(sentencia);
        await t.query('insert into mgi_migraciones (archivo) values ($1) on conflict (archivo) do nothing', [archivo]);
      } catch (error) {
        const mensaje = error instanceof Error ? error.message : String(error);
        throw new Error(`Falló la migración ${archivo}: ${mensaje}`, { cause: error });
      }
      nuevas.push(archivo);
    }
  });
  for (const archivo of nuevas) console.log(`Migración aplicada: ${archivo}`);
}
