/**
 * Abre la base del proceso largo (`npm run dev` / `npm start`): PostgreSQL si hay
 * DATABASE_URL, o PGlite en disco o en memoria. La función de Vercel no importa este módulo.
 */
import path from 'node:path';
import { conectarPg, migrar, type Db } from './db';

export type { Db };

export async function abrirDB(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const db = await conectarPg(url);
    await migrar(db);
    return db;
  }
  const { conPGlite } = await import('./pglite');
  const destino = process.env.DB_PATH ?? path.resolve(process.cwd(), 'data/pglite');
  const db = await conPGlite(destino);
  await migrar(db);
  return db;
}
