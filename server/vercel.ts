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

/** Si el enrutado entregara solo el sufijo, se reconstruye `/api/...`. */
export function restaurarRuta(req: IncomingMessage) {
  const url = req.url || '/';
  const ruta = url.split('?')[0];
  if (ruta === '/api' || ruta.startsWith('/api/')) return;
  for (const nombre of ['x-forwarded-uri', 'x-original-url', 'x-vercel-original-url', 'x-rewrite-url']) {
    const candidato = texto(req.headers[nombre]);
    if (candidato?.startsWith('/api/')) {
      req.url = candidato;
      return;
    }
  }
  const consulta = (req as IncomingMessage & { query?: Record<string, string | string[] | undefined> }).query;
  const trozo = consulta?.path ?? consulta?.slug;
  const partes = Array.isArray(trozo) ? trozo : typeof trozo === 'string' && trozo ? [trozo] : [];
  if (!partes.length) return;
  const qs = url.includes('?') ? url.slice(url.indexOf('?')) : '';
  req.url = `/api/${partes.join('/')}${qs}`;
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
