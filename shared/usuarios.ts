/** Reglas para generar usuarios y validar contraseñas (compartidas entre servidor e interfaz). */

export interface NombresPersona {
  primer_nombre: string;
  segundo_nombre?: string | null;
  primer_apellido: string;
  segundo_apellido: string;
}

/** Minúsculas, sin tildes, ñ → n, solo letras a-z. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** Cantidad de letras de los dos nombres y los dos apellidos (sin contar espacios ni signos). */
export function contarLetras(p: NombresPersona): number {
  return [p.primer_nombre, p.segundo_nombre ?? '', p.primer_apellido, p.segundo_apellido]
    .join('')
    .normalize('NFC')
    .replace(/[^\p{L}]/gu, '').length;
}

/**
 * Usuario base: inicial del primer nombre + primer apellido + cantidad de letras.
 * Ej.: Anthony Joel Freyle Aroca → afreyle22.
 */
export function usuarioBase(p: NombresPersona): string {
  return `${normalizar(p.primer_nombre).charAt(0)}${normalizar(p.primer_apellido)}${contarLetras(p)}`;
}

/** Candidatos en orden si el usuario ya existe: afreyle22, afreyle22b, afreyle22c… */
export function* candidatosUsuario(base: string): Generator<string> {
  yield base;
  const letras = 'bcdefghijklmnopqrstuvwxyz';
  for (const l of letras) yield base + l;
  for (const a of letras) for (const b of letras) yield base + a + b;
}

export function nombreCompleto(p: NombresPersona): string {
  return [p.primer_nombre, p.segundo_nombre, p.primer_apellido, p.segundo_apellido].filter((x) => x && x.trim()).join(' ');
}
export function nombreCorto(p: Pick<NombresPersona, 'primer_nombre' | 'primer_apellido'>): string {
  return `${p.primer_nombre} ${p.primer_apellido}`;
}
export function iniciales(p: Pick<NombresPersona, 'primer_nombre' | 'primer_apellido'>): string {
  return `${p.primer_nombre.trim().charAt(0)}${p.primer_apellido.trim().charAt(0)}`.toUpperCase();
}

export const REGLA_CLAVE = 'Mínimo 8 caracteres, con al menos una letra y un número.';
export function problemaClave(clave: string): string | null {
  if (clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (clave.length > 100) return 'La contraseña no puede superar 100 caracteres';
  if (!/\p{L}/u.test(clave) || !/\d/.test(clave)) return 'La contraseña debe incluir al menos una letra y un número';
  return null;
}
