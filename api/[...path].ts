/** Una sola función para todo `/api/*`. Vercel enruta por el nombre del archivo; la URL original llega a Express. */
import handler from '../server/vercel';

export default handler;
