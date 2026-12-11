/**
 * Entrada de la función de Vercel (ESM).
 * `npm run build` genera ../server/handler.js: un solo archivo, sin imports relativos.
 * La extensión .js es obligatoria porque package.json tiene "type": "module".
 */
import handler from '../server/handler.js';

export default handler;
