/** Límite simple de intentos en memoria (por proceso). */
import { ErrorHttp } from './errores';

export function limitador({ maximo, ventanaMin }: { maximo: number; ventanaMin: number }) {
  const intentos = new Map<string, { n: number; desde: number }>();
  const ventana = ventanaMin * 60 * 1000;
  return {
    verificar(clave: string) {
      const ahora = Date.now();
      if (intentos.size > 10000) {
        for (const [k, v] of intentos) if (ahora - v.desde > ventana) intentos.delete(k);
        while (intentos.size > 10000) {
          const primero = intentos.keys().next().value;
          if (primero === undefined) break;
          intentos.delete(primero);
        }
      }
      const e = intentos.get(clave);
      if (!e || ahora - e.desde > ventana) return void intentos.set(clave, { n: 1, desde: ahora });
      if (++e.n > maximo) throw new ErrorHttp(429, `Demasiados intentos. Espera ${ventanaMin} minutos e inténtalo de nuevo.`, 'LIMITE');
    },
    reiniciar(clave: string) {
      intentos.delete(clave);
    },
  };
}
