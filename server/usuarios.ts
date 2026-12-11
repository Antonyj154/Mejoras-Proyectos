/** Usuarios, sesiones y administración. */
import type { z } from 'zod';
import { rolMaximoEnMejora, type Rol } from '../shared/constants';
import type { actualizarUsuarioSchema, crearUsuarioSchema } from '../shared/schemas';
import type { Credenciales, Usuario, UsuarioOpcion } from '../shared/types';
import { candidatosUsuario, nombreCompleto, nombreCorto, usuarioBase, type NombresPersona } from '../shared/usuarios';
import type { Db } from './db';
import { ErrorHttp, ErrorValidacion, NoEncontrado } from './errores';
import { claveTemporal, hashClave, hashToken, HASH_FICTICIO, nuevoToken, verificarClave } from './seguridad';

type Fila = Record<string, unknown>;
const HORAS_SESION = Number(process.env.SESION_HORAS ?? 12);

export function filaUsuario(r: Fila): Usuario {
  return {
    id: r.id as number,
    usuario: r.usuario as string,
    primer_nombre: r.primer_nombre as string,
    segundo_nombre: r.segundo_nombre as string,
    primer_apellido: r.primer_apellido as string,
    segundo_apellido: r.segundo_apellido as string,
    nombre: nombreCompleto(r as unknown as NombresPersona),
    rol: (r.rol as Rol) ?? null,
    activo: r.activo as boolean,
    debe_cambiar_clave: r.debe_cambiar_clave as boolean,
    ultimo_acceso: (r.ultimo_acceso as string) ?? null,
    created_at: r.created_at as string,
  };
}

export function crearRepoUsuarios(raiz: Db) {
  const porId = async (db: Db, id: number) => {
    const r = (await db.query('select * from usuarios where id = $1', [id]))[0];
    if (!r) throw new NoEncontrado('El usuario no existe');
    return filaUsuario(r);
  };

  /** Crea un usuario con nombre de usuario generado y clave temporal. Devuelve las credenciales. */
  async function crear(datos: z.infer<typeof crearUsuarioSchema>, creadoPor: number | null): Promise<Credenciales & { id: number }> {
    const nombres: NombresPersona = {
      primer_nombre: datos.primer_nombre,
      segundo_nombre: datos.segundo_nombre ?? '',
      primer_apellido: datos.primer_apellido,
      segundo_apellido: datos.segundo_apellido,
    };
    const base = usuarioBase(nombres);
    if (!/^[a-z]+\d+$/.test(base) || base.length < 3) throw new ErrorValidacion('Los nombres deben contener letras');
    const clave = claveTemporal();
    const hash = await hashClave(clave);
    return raiz.tx(async (db) => {
      // Se bloquea la tabla brevemente para que dos registros simultáneos no tomen el mismo usuario.
      await db.query('lock table usuarios in share row exclusive mode');
      const existentes = new Set(
        (await db.query<{ usuario: string }>('select usuario from usuarios where usuario like $1', [base + '%'])).map((r) => r.usuario),
      );
      let usuario = '';
      for (const c of candidatosUsuario(base)) if (!existentes.has(c)) { usuario = c; break; }
      const r = (
        await db.query<{ id: number }>(
          `insert into usuarios (usuario, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, clave_hash, rol, creado_por)
           values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
          [usuario, nombres.primer_nombre, nombres.segundo_nombre, nombres.primer_apellido, nombres.segundo_apellido, hash, datos.rol ?? null, creadoPor],
        )
      )[0];
      return { id: r.id, usuario, nombre: nombreCompleto(nombres), clave_temporal: clave };
    });
  }

  /** Crea el primer administrador si no existe ninguno. El bloqueo es de la transacción (válido en el pooler). */
  async function asegurarAdministrador(): Promise<Credenciales | null> {
    return raiz.tx(async (db) => {
      await db.query('lock table usuarios in share row exclusive mode');
      const hay = await db.query("select 1 from usuarios where rol = 'administrador' limit 1");
      if (hay.length) return null;
      const clave = process.env.ADMIN_CLAVE_INICIAL || claveTemporal();
      const usuario = (process.env.ADMIN_USUARIO || 'admin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'admin';
      await db.query(
        `insert into usuarios (usuario, primer_nombre, primer_apellido, segundo_apellido, clave_hash, rol)
         values ($1, 'Administrador', 'General', 'MGI', $2, 'administrador')
         on conflict (usuario) do update set rol = 'administrador', activo = true, clave_hash = excluded.clave_hash, debe_cambiar_clave = true`,
        [usuario, await hashClave(clave)],
      );
      return { usuario, nombre: 'Administrador General MGI', clave_temporal: clave };
    });
  }

  async function listar(): Promise<Usuario[]> {
    return (await raiz.query('select * from usuarios order by (rol is null) desc, activo desc, primer_nombre, primer_apellido')).map(filaUsuario);
  }

  /** Usuarios activos con rol: los que se pueden agregar a una mejora. */
  async function opciones(): Promise<UsuarioOpcion[]> {
    return (
      await raiz.query<Fila>('select id, usuario, primer_nombre, primer_apellido, rol from usuarios where activo and rol is not null order by primer_nombre, primer_apellido')
    ).map((r) => ({
      id: r.id as number,
      usuario: r.usuario as string,
      nombre: nombreCorto(r as { primer_nombre: string; primer_apellido: string }),
      rol: r.rol as Rol,
    }));
  }

  const adminsActivos = async (db: Db, excepto: number) =>
    (await db.query<{ n: number }>("select count(*)::int as n from usuarios where rol = 'administrador' and activo and id <> $1", [excepto]))[0].n;

  async function actualizar(id: number, patch: z.infer<typeof actualizarUsuarioSchema>, actorId: number): Promise<Usuario> {
    return raiz.tx(async (db) => {
      const u = await porId(db, id);
      const pierdeAdmin = u.rol === 'administrador' && ((patch.rol && patch.rol !== 'administrador') || patch.activo === false);
      if (id === actorId && (pierdeAdmin || patch.activo === false))
        throw new ErrorValidacion('No puedes quitarte el rol de administrador ni desactivar tu propia cuenta');
      if (pierdeAdmin && (await adminsActivos(db, id)) === 0) throw new ErrorValidacion('Debe existir al menos un administrador activo');

      const campos: Record<string, unknown> = { ...patch };
      const claves = Object.keys(campos);
      if (claves.length) {
        await db.query(
          `update usuarios set ${claves.map((c, i) => `${c} = $${i + 2}`).join(', ')}, updated_at = now() where id = $1`,
          [id, ...claves.map((c) => campos[c])],
        );
      }
      // Si baja su rol global, sus roles en las mejoras se ajustan al nuevo máximo.
      if (patch.rol) {
        const max = rolMaximoEnMejora(patch.rol);
        if (max === 'colaborador') await db.query("update mejora_miembros set rol = 'colaborador' where usuario_id = $1 and rol = 'responsable'", [id]);
        if (max === 'observador') await db.query("update mejora_miembros set rol = 'observador' where usuario_id = $1 and rol <> 'observador'", [id]);
      }
      if (patch.activo === false) await db.query('delete from sesiones where usuario_id = $1', [id]);
      return porId(db, id);
    });
  }

  async function restablecerClave(id: number): Promise<Credenciales> {
    const u = await porId(raiz, id);
    const clave = claveTemporal();
    await raiz.tx(async (db) => {
      await db.query('update usuarios set clave_hash = $2, debe_cambiar_clave = true, updated_at = now() where id = $1', [id, await hashClave(clave)]);
      await db.query('delete from sesiones where usuario_id = $1', [id]);
    });
    return { usuario: u.usuario, nombre: u.nombre, clave_temporal: clave };
  }

  async function eliminar(id: number, actorId: number) {
    await raiz.tx(async (db) => {
      const u = await porId(db, id);
      if (id === actorId) throw new ErrorValidacion('No puedes eliminar tu propia cuenta');
      if (u.rol === 'administrador' && (await adminsActivos(db, id)) === 0) throw new ErrorValidacion('Debe existir al menos un administrador activo');
      await db.query('delete from usuarios where id = $1', [id]);
    });
  }

  /* ───────────── sesiones ───────────── */
  async function iniciarSesion(usuario: string, clave: string): Promise<{ token: string; usuario: Usuario }> {
    const r = (await raiz.query('select * from usuarios where usuario = $1', [usuario.trim().toLowerCase()]))[0];
    const valida = await verificarClave(clave, (r?.clave_hash as string) ?? HASH_FICTICIO);
    if (!r || !valida) throw new ErrorHttp(401, 'Usuario o contraseña incorrectos', 'CREDENCIALES');
    if (!r.activo) throw new ErrorHttp(403, 'Tu cuenta está desactivada. Contacta al administrador.', 'INACTIVO');
    const token = nuevoToken();
    await raiz.tx(async (db) => {
      await db.query('delete from sesiones where expira < now()');
      await db.query(`insert into sesiones (token_hash, usuario_id, expira) values ($1, $2, now() + make_interval(hours => $3))`, [
        hashToken(token),
        r.id,
        HORAS_SESION,
      ]);
      await db.query('update usuarios set ultimo_acceso = now() where id = $1', [r.id]);
    });
    return { token, usuario: filaUsuario(r) };
  }

  /** Devuelve el usuario de un token válido (y extiende la sesión si está por vencer). */
  async function usuarioDeToken(token: string): Promise<Usuario | null> {
    const h = hashToken(token);
    const r = (
      await raiz.query<Fila>(
        `select u.*, s.expira from sesiones s join usuarios u on u.id = s.usuario_id
         where s.token_hash = $1 and s.expira > now() and u.activo`,
        [h],
      )
    )[0];
    if (!r) return null;
    if (new Date(r.expira as string).getTime() - Date.now() < (HORAS_SESION * 3600 * 1000) / 2)
      await raiz.query('update sesiones set expira = now() + make_interval(hours => $2) where token_hash = $1', [h, HORAS_SESION]);
    return filaUsuario(r);
  }

  async function cerrarSesion(token: string) {
    await raiz.query('delete from sesiones where token_hash = $1', [hashToken(token)]);
  }

  /** Cambia la clave y cierra las demás sesiones del usuario. */
  async function cambiarClave(id: number, actual: string, nueva: string, tokenActual: string) {
    const r = (await raiz.query<{ clave_hash: string }>('select clave_hash from usuarios where id = $1', [id]))[0];
    if (!r || !(await verificarClave(actual, r.clave_hash))) throw new ErrorValidacion('La contraseña actual no es correcta');
    const hash = await hashClave(nueva);
    await raiz.tx(async (db) => {
      await db.query('update usuarios set clave_hash = $2, debe_cambiar_clave = false, updated_at = now() where id = $1', [id, hash]);
      await db.query('delete from sesiones where usuario_id = $1 and token_hash <> $2', [id, hashToken(tokenActual)]);
    });
  }

  return { crear, asegurarAdministrador, listar, opciones, actualizar, restablecerClave, eliminar, iniciarSesion, usuarioDeToken, cerrarSesion, cambiarClave, porId: (id: number) => porId(raiz, id) };
}

export type RepoUsuarios = ReturnType<typeof crearRepoUsuarios>;
