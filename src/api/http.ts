export class ErrorApi extends Error {
  constructor(public status: number, message: string, public codigo?: string) {
    super(message);
  }
}

type Oyente = (e: ErrorApi) => void;
let oyenteSesion: Oyente | null = null;
/** Se avisa cuando la sesión expiró o cambió su estado (clave temporal, rol pendiente). */
export const alPerderSesion = (fn: Oyente) => (oyenteSesion = fn);

export async function http<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: {
        ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        // Cabecera exigida por el servidor en toda escritura (protección CSRF).
        'X-MGI': '1',
      },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con el servidor');
  }
  if (res.status === 204) return undefined as T;
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new ErrorApi(res.status, datos.error ?? `Error ${res.status}`, datos.codigo);
    if (ruta !== '/auth/sesion' && ruta !== '/auth/login' && (res.status === 401 || e.codigo === 'CAMBIO_CLAVE' || e.codigo === 'PENDIENTE'))
      oyenteSesion?.(e);
    throw e;
  }
  return datos as T;
}
