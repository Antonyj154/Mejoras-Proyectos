/** Utilidades de prueba: servidor en un puerto libre y clientes con su propia cookie de sesión. */
import type { AddressInfo } from 'node:net';
import { crearApp } from '../server/app';
import { abrirDB, type Db } from '../server/abrir';
import { crearRepoUsuarios } from '../server/usuarios';

export async function iniciarServidor() {
  // Por defecto: PostgreSQL embebido en memoria. Con TEST_DATABASE_URL se prueba contra un PostgreSQL real.
  if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  else process.env.DB_PATH = 'memoria';
  const db: Db = await abrirDB();
  if (process.env.TEST_DATABASE_URL) {
    await db.exec(`truncate usuarios, mejoras restart identity cascade`);
  }
  process.env.ADMIN_CLAVE_INICIAL = 'Admin12345';
  await crearRepoUsuarios(db).asegurarAdministrador();
  const servidor = crearApp(db).listen(0);
  const base = `http://localhost:${(servidor.address() as AddressInfo).port}/api`;
  return {
    base,
    db,
    async cerrar() {
      servidor.close();
      await db.cerrar();
    },
  };
}

export type Respuesta = { s: number; j: any };

export function cliente(base: string) {
  let cookie = '';
  const llamar = async (metodo: string, ruta: string, cuerpo?: unknown, sinCabecera = false): Promise<Respuesta> => {
    const headers: Record<string, string> = {};
    if (cookie) headers.cookie = cookie;
    if (cuerpo !== undefined) headers['content-type'] = 'application/json';
    if (!sinCabecera) headers['x-mgi'] = '1';
    const r = await fetch(base + ruta, { method: metodo, headers, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const t = await r.text();
    return { s: r.status, j: t ? JSON.parse(t) : null };
  };
  return {
    llamar,
    get: (ruta: string) => llamar('GET', ruta),
    post: (ruta: string, c?: unknown) => llamar('POST', ruta, c ?? {}),
    patch: (ruta: string, c: unknown) => llamar('PATCH', ruta, c),
    put: (ruta: string, c: unknown) => llamar('PUT', ruta, c),
    del: (ruta: string) => llamar('DELETE', ruta),
    /** GET de un archivo binario (p. ej. Excel): devuelve estado, cabeceras y contenido. */
    async descargar(ruta: string) {
      const r = await fetch(base + ruta, { headers: cookie ? { cookie } : {} });
      return { s: r.status, tipo: r.headers.get('content-type') ?? '', disposicion: r.headers.get('content-disposition') ?? '', buf: Buffer.from(await r.arrayBuffer()) };
    },
    /** Inicia sesión y, si es la primera vez, cambia la clave temporal. */
    async entrar(usuario: string, clave: string, nueva = 'ClaveNueva1') {
      const r = await llamar('POST', '/auth/login', { usuario, clave });
      if (r.s !== 200) throw new Error(`login ${usuario}: ${r.s} ${JSON.stringify(r.j)}`);
      if (r.j.usuario.debe_cambiar_clave) {
        const c = await llamar('POST', '/auth/cambiar-clave', { actual: clave, nueva });
        if (c.s !== 200) throw new Error(`cambio clave ${usuario}: ${JSON.stringify(c.j)}`);
      }
      return r;
    },
  };
}
