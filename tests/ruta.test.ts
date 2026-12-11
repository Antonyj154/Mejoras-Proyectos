import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import { test } from 'node:test';
import { restaurarRuta } from '../server/vercel';

function peticion(url: string, query?: Record<string, string | string[]>) {
  return { url, headers: {}, query } as IncomingMessage & { query?: Record<string, string | string[]> };
}

test('la reescritura /api?__ruta= reconstruye caminos de varios segmentos', () => {
  const login = peticion('/api?__ruta=auth/login');
  restaurarRuta(login);
  assert.equal(login.url, '/api/auth/login');

  const anidada = peticion('/api?__ruta=mejoras/1&hoy=2026-12-11');
  restaurarRuta(anidada);
  assert.equal(anidada.url, '/api/mejoras/1?hoy=2026-12-11');

  const porQuery = peticion('/api', { __ruta: 'auth/sesion' });
  restaurarRuta(porQuery);
  assert.equal(porQuery.url, '/api/auth/sesion');
  assert.equal(porQuery.query?.__ruta, undefined);
});

test('una ruta que ya viene completa no se sustituye', () => {
  const directa = peticion('/api/salud');
  restaurarRuta(directa);
  assert.equal(directa.url, '/api/salud');

  const conMarca = peticion('/api/auth/login?__ruta=otra');
  restaurarRuta(conMarca);
  assert.equal(conMarca.url, '/api/auth/login');
});
