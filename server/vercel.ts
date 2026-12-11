/**
 * Adaptador de la función de Vercel. Express ve la ruta original `/api/...`.
 * La aplicación (y su limitador en memoria) se crea una vez por instancia.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { crearApp } from './app';
import { arranque } from './arranque';

function texto(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? valor[0] : valor;
}

type Consulta = Record<string, string | string[] | undefined>;

/** Fuera de Next, `api/[...path]` solo cubre un segmento. La reescritura manda todo /api/* a /api?__ruta=… */
const RUTA_INTERNA = '__ruta';

function pieza(valor: string | string[] | undefined | null) {
  const textoValor = Array.isArray(valor) ? valor[0] : valor;
  if (textoValor == null) return null;
  return textoValor.replace(/^\/+/, '').replace(/\/+$/, '');
}

/**
 * Express tiene que ver `/api/auth/login`, no el destino `/api` de la reescritura.
 * Si la URL ya trae el camino completo, se deja. Si Vercel entregó `/api?__ruta=`, se reconstruye.
 */
export function restaurarRuta(req: IncomingMessage) {
  const url = req.url || '/';
  const corte = url.indexOf('?');
  const camino = corte === -1 ? url : url.slice(0, corte);
  const params = new URLSearchParams(corte === -1 ? '' : url.slice(corte + 1));
  const consulta = (req as IncomingMessage & { query?: Consulta }).query;
  const embebida = pieza(params.get(RUTA_INTERNA) ?? consulta?.[RUTA_INTERNA]);
  const quitarRuta = () => {
    params.delete(RUTA_INTERNA);
    if (consulta) delete consulta[RUTA_INTERNA];
  };
  if (embebida != null && (camino === '/api' || camino === '/api/' || camino === '/')) {
    quitarRuta();
    const resto = params.toString();
    req.url = embebida ? `/api/${embebida}${resto ? `?${resto}` : ''}` : `/api${resto ? `?${resto}` : ''}`;
    return;
  }
  if (camino === '/api' || camino.startsWith('/api/')) {
    if (params.has(RUTA_INTERNA)) {
      quitarRuta();
      const resto = params.toString();
      req.url = `${camino}${resto ? `?${resto}` : ''}`;
    }
    return;
  }
  for (const nombre of ['x-forwarded-uri', 'x-original-url', 'x-vercel-original-url', 'x-rewrite-url']) {
    const candidato = texto(req.headers[nombre]);
    if (candidato?.startsWith('/api/')) {
      req.url = candidato;
      return;
    }
  }
  const trozo = consulta?.path ?? consulta?.slug;
  const partes = Array.isArray(trozo) ? trozo : typeof trozo === 'string' && trozo ? [trozo] : [];
  if (!partes.length) return;
  const resto = params.toString();
  req.url = `/api/${partes.join('/')}${resto ? `?${resto}` : ''}`;
}

let aplicacion: Promise<ReturnType<typeof crearApp>> | undefined;

function obtenerApp() {
  aplicacion ??= arranque()
    .then((db) => crearApp(db))
    .catch((error) => {
      aplicacion = undefined;
      throw error;
    });
  return aplicacion;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  restaurarRuta(req);
  return new Promise<void>((resolve) => {
    const terminar = () => resolve();
    res.once('finish', terminar);
    res.once('close', terminar);
    obtenerApp()
      .then((app) => {
        app(req, res);
      })
      .catch((error) => {
        console.error(error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Error interno del servidor' }));
        } else res.end();
      });
  });
}
