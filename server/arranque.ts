/**
 * Arranque de la API en Vercel: una sola promesa por instancia (arranque en frío).
 * Conecta, migra y crea el administrador inicial. Si falla, la siguiente petición reintenta.
 */
import type { Credenciales } from '../shared/types';
import { conectarPg, migrar, type Db } from './db';
import { crearRepoUsuarios } from './usuarios';

let promesa: Promise<Db> | undefined;

export function anunciarAdministrador(admin: Credenciales) {
  console.log('────────────────────────────────────────────────────────');
  console.log(' Se creó el administrador inicial (cambiará la clave al ingresar):');
  console.log(`   Usuario: ${admin.usuario}`);
  console.log(process.env.ADMIN_CLAVE_INICIAL ? '   Clave:   la definida en ADMIN_CLAVE_INICIAL' : `   Clave temporal: ${admin.clave_temporal}`);
  console.log('────────────────────────────────────────────────────────');
}

export function arranque(): Promise<Db> {
  promesa ??= iniciar().catch((error) => {
    promesa = undefined;
    throw error;
  });
  return promesa;
}

async function iniciar(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL es obligatoria para ejecutar la API');
  const db = await conectarPg(url);
  try {
    await migrar(db);
    const admin = await crearRepoUsuarios(db).asegurarAdministrador();
    if (admin) anunciarAdministrador(admin);
    return db;
  } catch (error) {
    await db.cerrar().catch(() => {});
    throw error;
  }
}
