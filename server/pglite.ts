/** PostgreSQL embebido para desarrollo local y pruebas. No entra en la función de Vercel. */
import fs from 'node:fs';
import { aISO, T_DATE, T_TIMESTAMPTZ, type Db } from './db';

export async function conPGlite(destino: string): Promise<Db> {
  const { PGlite, types } = await import('@electric-sql/pglite');
  const enMemoria = destino === 'memoria';
  if (!enMemoria) fs.mkdirSync(destino, { recursive: true });
  const pgl = new PGlite(enMemoria ? undefined : destino, {
    parsers: { [types.DATE]: (v: string) => v, [types.TIMESTAMPTZ]: aISO },
  });
  await pgl.waitReady;
  let cola: Promise<unknown> = Promise.resolve();
  const enCola = <T,>(fn: () => Promise<T>): Promise<T> => {
    const r = cola.then(fn, fn);
    cola = r.catch(() => {});
    return r;
  };
  type Resultado = { rows: Record<string, unknown>[]; fields: { name: string; dataTypeID: number }[] };
  type TxPG = { query: (s: string, p?: unknown[]) => Promise<Resultado>; exec: (s: string) => Promise<unknown> };
  const normalizar = (r: Resultado) => {
    const fechas = r.fields.filter((f) => f.dataTypeID === T_DATE || f.dataTypeID === T_TIMESTAMPTZ);
    if (fechas.length)
      for (const fila of r.rows)
        for (const f of fechas) {
          const v = fila[f.name];
          if (v instanceof Date) fila[f.name] = f.dataTypeID === T_DATE ? v.toISOString().slice(0, 10) : v.toISOString();
        }
    return r.rows as never;
  };
  const envolver = (q: TxPG): Db => {
    const d: Db = {
      query: async (sql, params = []) => normalizar(await q.query(sql, params)),
      tx: (f) => f(d),
      exec: async (sql) => void (await q.exec(sql)),
      cerrar: async () => {},
    };
    return d;
  };
  return {
    query: (sql, params = []) => enCola(async () => normalizar((await pgl.query(sql, params)) as unknown as Resultado)),
    tx: (fn) => enCola(() => pgl.transaction((t) => fn(envolver(t as unknown as TxPG)))),
    exec: (sql) => enCola(async () => void (await pgl.exec(sql))),
    cerrar: () => pgl.close(),
  };
}
