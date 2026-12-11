/**
 * Única función de la API. vercel.json reescribe /api/* aquí.
 * `npm run build` genera ../server/handler.js. La extensión .js es obligatoria (ESM).
 */
import handler from '../server/handler.js';

export default handler;
