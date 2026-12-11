import { createContext, useContext } from 'react';
import type { Sesion } from '../../shared/types';

export const SesionContexto = createContext<Sesion | null>(null);
/** Sesión del usuario autenticado (solo dentro de la aplicación protegida). */
export function useSesionActual(): Sesion {
  const s = useContext(SesionContexto);
  if (!s) throw new Error('Sin sesión');
  return s;
}
