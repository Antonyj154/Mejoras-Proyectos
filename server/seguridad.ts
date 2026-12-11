/** Contraseñas (scrypt), tokens de sesión y claves temporales. Solo usa node:crypto. */
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const scrypt = (clave: string, sal: Buffer, largo: number, opciones: ScryptOptions) =>
  new Promise<Buffer>((ok, mal) => scryptCb(clave, sal, largo, opciones, (e, k) => (e ? mal(e) : ok(k))));

const N = 16384, R = 8, P = 1, LARGO = 64;

/** Formato: scrypt$N$r$p$sal(base64)$hash(base64) */
export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scrypt(clave.normalize('NFC'), sal, LARGO, { N, r: R, p: P });
  return ['scrypt', N, R, P, sal.toString('base64'), hash.toString('base64')].join('$');
}

export async function verificarClave(clave: string, guardado: string): Promise<boolean> {
  const [alg, n, r, p, sal, hash] = guardado.split('$');
  if (alg !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64');
  const calculado = await scrypt(clave.normalize('NFC'), Buffer.from(sal, 'base64'), esperado.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

/** Hash ficticio para igualar tiempos cuando el usuario no existe. */
export const HASH_FICTICIO = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

/** Clave temporal legible: 10 caracteres sin ambiguos (0/O, 1/l/I), con letras y números. */
export function claveTemporal(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const numeros = '23456789';
  const todos = letras + numeros;
  for (;;) {
    const c = Array.from({ length: 10 }, () => todos[randomInt(todos.length)]).join('');
    if (/[A-Za-z]/.test(c) && /\d/.test(c)) return c;
  }
}

export const nuevoToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
