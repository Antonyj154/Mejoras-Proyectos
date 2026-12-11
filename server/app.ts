import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';
import {
  actualizarColumnaSchema,
  actualizarFaseSchema,
  actualizarMejoraSchema,
  actualizarMiembrosSchema,
  actualizarRiesgoSchema,
  actualizarTareaSchema,
  actualizarUsuarioSchema,
  cambiarClaveSchema,
  crearColumnaSchema,
  crearMejoraSchema,
  crearRiesgoSchema,
  crearTareaSchema,
  crearUsuarioSchema,
  estructuraFasesSchema,
  hoySchema,
  importarExcelSchema,
  loginSchema,
  registroSchema,
  reordenarSchema,
} from '../shared/schemas';
import type { Sesion, Usuario } from '../shared/types';
import type { Db } from './db';
import { TAMANO_MAXIMO_EXCEL } from '../shared/constants';
import { ErrorHttp, ErrorValidacion, NoAutenticado, SinPermiso } from './errores';
import { cabeceraArchivo, generarExportacion, generarPlantilla, leerLibro, validarHoja } from './excel';
import { limitador } from './limitador';
import { crearRepositorio, type Actor } from './repo';
import { crearRepoUsuarios } from './usuarios';

const COOKIE = 'mgi_sesion';
const produccion = process.env.NODE_ENV === 'production';
// Vercel (producción y preview) termina TLS y reenvía X-Forwarded-*. `vercel dev` no es HTTPS.
const httpsPublico = produccion || process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview';
const detrasDeProxy = httpsPublico || Boolean(process.env.VERCEL);

const idParam = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0 || n > 2147483647) throw new ErrorValidacion('Identificador inválido');
  return n;
};
const parse = <T extends z.ZodType>(schema: T, body: unknown): z.infer<T> => {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new ErrorValidacion(r.error.issues.map((i) => i.message).join('. '));
  return r.data;
};
const leerCookie = (req: Request, nombre: string) => {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return decodeURIComponent(v.join('='));
  }
  return null;
};

type ReqAuth = Request & { usuario?: Usuario; token?: string };
const actorDe = (req: ReqAuth): Actor => ({ id: req.usuario!.id, rol: req.usuario!.rol });
const sesionDe = (u: Usuario): Sesion => ({ usuario: u, puede_crear_mejoras: u.rol === 'administrador' || u.rol === 'responsable' });

export function crearApp(db: Db, opciones: { estaticos?: string } = {}) {
  const repo = crearRepositorio(db);
  const usuarios = crearRepoUsuarios(db);
  const app = express();
  app.disable('x-powered-by');
  const proxy = process.env.TRUST_PROXY ?? (detrasDeProxy ? '1' : '');
  if (proxy) app.set('trust proxy', Number(proxy));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    next();
  });
  // Vercel puede entregar el JSON ya leído (getter de request.body). Si lo hay, no se vuelve a leer el stream.
  const analizarJson = express.json({ limit: '1mb' });
  // La importación de Excel trae el archivo (máx. 3 MB) en base64 dentro del JSON.
  const analizarJsonExcel = express.json({ limit: '5mb' });
  const RUTA_IMPORTAR = /^\/api\/mejoras\/\d+\/excel\/importar\/?$/;
  app.use((req, res, next) => {
    const tipo = req.headers['content-type'];
    const esJson = typeof tipo === 'string' && tipo.includes('application/json');
    const descriptor = Object.getOwnPropertyDescriptor(req, 'body');
    if (esJson && descriptor) {
      try {
        req.body = req.body ?? {};
        return next();
      } catch {
        return next(new ErrorValidacion('El cuerpo JSON no es válido'));
      }
    }
    return (RUTA_IMPORTAR.test(req.path) ? analizarJsonExcel : analizarJson)(req, res, next);
  });

  const api = express.Router();

  // Protección CSRF: toda escritura debe traer la cabecera X-MGI (un sitio ajeno no puede enviarla).
  api.use((req, _res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.get('X-MGI') !== '1') return next(new ErrorHttp(403, 'Solicitud no permitida'));
    next();
  });

  const opcionesCookie = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: httpsPublico && process.env.COOKIE_SECURE !== 'false',
    path: '/',
  };
  const ponerCookie = (res: Response, token: string) =>
    res.cookie(COOKIE, token, { ...opcionesCookie, maxAge: Number(process.env.SESION_HORAS ?? 12) * 3600 * 1000 });

  /* ───────────── Acceso (público) ───────────── */
  api.get('/salud', async (_req, res) => {
    await db.query('select 1');
    res.json({ ok: true });
  });

  const limiteLogin = limitador({ maximo: 10, ventanaMin: 15 });
  const limiteLoginIp = limitador({ maximo: 40, ventanaMin: 15 });
  api.post('/auth/login', async (req, res) => {
    const datos = parse(loginSchema, req.body);
    const clave = `${req.ip}|${datos.usuario.toLowerCase()}`;
    limiteLoginIp.verificar(req.ip ?? '');
    limiteLogin.verificar(clave);
    const { token, usuario } = await usuarios.iniciarSesion(datos.usuario, datos.clave);
    limiteLogin.reiniciar(clave);
    ponerCookie(res, token);
    res.json(sesionDe(usuario));
  });

  const limiteRegistro = limitador({ maximo: 5, ventanaMin: 60 });
  api.post('/auth/registro', async (req, res) => {
    limiteRegistro.verificar(req.ip ?? '');
    const datos = parse(registroSchema, req.body);
    const { id: _id, ...credenciales } = await usuarios.crear({ ...datos, rol: null }, null);
    res.status(201).json(credenciales);
  });

  /* ───────────── Sesión ───────────── */
  const autenticar = async (req: ReqAuth, _res: Response, next: NextFunction) => {
    const token = leerCookie(req, COOKIE);
    const u = token ? await usuarios.usuarioDeToken(token) : null;
    if (!u) return next(new NoAutenticado());
    req.usuario = u;
    req.token = token!;
    next();
  };
  api.get('/auth/sesion', autenticar, (req: ReqAuth, res) => res.json(sesionDe(req.usuario!)));
  api.post('/auth/logout', async (req, res) => {
    const token = leerCookie(req, COOKIE);
    if (token) await usuarios.cerrarSesion(token);
    res.clearCookie(COOKIE, opcionesCookie);
    res.status(204).end();
  });
  api.post('/auth/cambiar-clave', autenticar, async (req: ReqAuth, res) => {
    const { actual, nueva } = parse(cambiarClaveSchema, req.body);
    await usuarios.cambiarClave(req.usuario!.id, actual, nueva, req.token!);
    res.json(sesionDe(await usuarios.porId(req.usuario!.id)));
  });

  // A partir de aquí: sesión válida, contraseña ya cambiada y rol asignado.
  api.use(autenticar, (req: ReqAuth, _res, next) => {
    if (req.usuario!.debe_cambiar_clave) return next(new ErrorHttp(403, 'Debes cambiar tu contraseña temporal', 'CAMBIO_CLAVE'));
    if (!req.usuario!.rol) return next(new ErrorHttp(403, 'Tu cuenta está pendiente de asignación de rol', 'PENDIENTE'));
    next();
  });

  /* ───────────── Administración de usuarios ───────────── */
  const soloAdmin = (req: ReqAuth, _res: Response, next: NextFunction) =>
    next(req.usuario!.rol === 'administrador' ? undefined : new SinPermiso('Solo el administrador puede gestionar usuarios'));

  api.get('/admin/usuarios', soloAdmin, async (_req, res) => res.json(await usuarios.listar()));
  api.post('/admin/usuarios', soloAdmin, async (req: ReqAuth, res) => {
    const { id: _id, ...credenciales } = await usuarios.crear(parse(crearUsuarioSchema, req.body), req.usuario!.id);
    res.status(201).json(credenciales);
  });
  api.patch('/admin/usuarios/:uid', soloAdmin, async (req: ReqAuth, res) => {
    res.json(await usuarios.actualizar(idParam(req.params.uid), parse(actualizarUsuarioSchema, req.body), req.usuario!.id));
  });
  api.post('/admin/usuarios/:uid/restablecer-clave', soloAdmin, async (req, res) => {
    res.json(await usuarios.restablecerClave(idParam(req.params.uid)));
  });
  api.delete('/admin/usuarios/:uid', soloAdmin, async (req: ReqAuth, res) => {
    await usuarios.eliminar(idParam(req.params.uid), req.usuario!.id);
    res.status(204).end();
  });

  /** Usuarios disponibles para los equipos de las mejoras (lista desplegable). */
  api.get('/usuarios/opciones', async (req: ReqAuth, res) => {
    const r = req.usuario!.rol;
    if (r !== 'administrador' && r !== 'responsable') throw new SinPermiso();
    res.json(await usuarios.opciones());
  });

  /* ───────────── Mejoras ───────────── */
  type Nivel = 'ver' | 'avance' | 'editar';
  /** Verifica el permiso del usuario en la mejora :id y devuelve el id. */
  const exigir = async (req: ReqAuth, nivel: Nivel) => {
    const id = idParam(req.params.id);
    const rol = await repo.rolEnMejora(actorDe(req), id);
    if (!rol) throw new ErrorHttp(404, 'La mejora no existe o no tienes acceso a ella');
    const ok = nivel === 'ver' || (nivel === 'avance' ? rol !== 'observador' : rol === 'administrador' || rol === 'responsable');
    if (!ok)
      throw new SinPermiso(
        nivel === 'avance' ? 'Como Observador solo puedes consultar esta mejora' : 'Solo un Responsable de la mejora puede realizar este cambio',
      );
    return id;
  };
  // Cada mutación devuelve el detalle completo y actualizado de la mejora.
  const detalle = (req: ReqAuth, id: number) => repo.obtenerDetalle(id, actorDe(req));

  api.get('/mejoras', async (req: ReqAuth, res) => {
    const hoy = hoySchema.safeParse(req.query.hoy);
    res.json(await repo.listarMejoras(actorDe(req), hoy.success ? hoy.data : undefined));
  });
  api.post('/mejoras', async (req: ReqAuth, res) => {
    if (!sesionDe(req.usuario!).puede_crear_mejoras) throw new SinPermiso('Solo Responsables y Administradores pueden crear mejoras');
    const id = await repo.crearMejora(parse(crearMejoraSchema, req.body), actorDe(req));
    res.status(201).json(await detalle(req, id));
  });
  api.get('/mejoras/:id', async (req: ReqAuth, res) => res.json(await detalle(req, await exigir(req, 'ver'))));
  api.patch('/mejoras/:id', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.actualizarMejora(id, parse(actualizarMejoraSchema, req.body));
    res.json(await detalle(req, id));
  });
  api.delete('/mejoras/:id', async (req: ReqAuth, res) => {
    await repo.eliminarMejora(await exigir(req, 'editar'));
    res.status(204).end();
  });
  api.put('/mejoras/:id/miembros', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.establecerMiembros(id, parse(actualizarMiembrosSchema, req.body).miembros);
    // Si el usuario se quitó a sí mismo, puede perder el acceso.
    const rol = await repo.rolEnMejora(actorDe(req), id);
    res.json(rol ? await detalle(req, id) : null);
  });

  // Estructura de fases (crear, renombrar, reordenar, eliminar): solo Responsable/Administrador.
  api.put('/mejoras/:id/fases', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.estructurarFases(id, parse(estructuraFasesSchema, req.body).fases);
    res.json(await detalle(req, id));
  });
  // Evidencia/avance y factor clave de éxito: también el Colaborador.
  api.patch('/mejoras/:id/fases/:fid', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'avance');
    await repo.actualizarFase(id, idParam(req.params.fid), parse(actualizarFaseSchema, req.body));
    res.json(await detalle(req, id));
  });
  api.put('/mejoras/:id/fases/:fid/orden', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.reordenarTareas(id, idParam(req.params.fid), parse(reordenarSchema, req.body).ids);
    res.json(await detalle(req, id));
  });

  /* ───────────── Excel: plantilla, exportación e importación ───────────── */
  const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const enviarXlsx = (res: Response, nombre: string, buffer: Buffer) => {
    res.setHeader('Content-Type', TIPO_XLSX);
    res.setHeader('Content-Disposition', cabeceraArchivo(nombre));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', String(buffer.length));
    res.end(buffer);
  };
  const fechaDe = (req: ReqAuth) => {
    const hoy = hoySchema.safeParse(req.query.hoy);
    return hoy.success ? hoy.data : new Date().toISOString().slice(0, 10);
  };
  // La plantilla depende de las fases y columnas actuales de la mejora.
  api.get('/mejoras/:id/excel/plantilla', async (req: ReqAuth, res) => {
    const d = await detalle(req, await exigir(req, 'editar'));
    enviarXlsx(res, `Plantilla tareas - ${d.mejora.nombre}`, await generarPlantilla(d));
  });
  api.get('/mejoras/:id/excel/exportar', async (req: ReqAuth, res) => {
    const d = await detalle(req, await exigir(req, 'ver'));
    const hoy = fechaDe(req);
    enviarXlsx(res, `${d.mejora.nombre} - tareas ${hoy}`, await generarExportacion(d, hoy));
  });
  // confirmar=false: solo valida. confirmar=true: valida de nuevo e importa todo o nada.
  api.post('/mejoras/:id/excel/importar', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    const { archivo, confirmar } = parse(importarExcelSchema, req.body);
    const buffer = Buffer.from(archivo.replace(/^data:[^,]*,/, ''), 'base64');
    if (!buffer.length) throw new ErrorValidacion('El archivo está vacío');
    if (buffer.length > TAMANO_MAXIMO_EXCEL) throw new ErrorValidacion('El archivo supera los 3 MB');
    const hoja = await leerLibro(buffer);
    if ('error' in hoja) throw new ErrorValidacion(hoja.error);
    const d = await detalle(req, id);
    const { resultado, tareas } = validarHoja(hoja.encabezados, hoja.filas, d);
    if (!confirmar) return res.json(resultado);
    if (resultado.errores.length) throw new ErrorValidacion(`El archivo tiene errores (${resultado.errores.length}). Corrígelos y vuelve a validarlo.`);
    const importadas = await repo.importarTareas(id, tareas);
    res.json({ ...resultado, importadas, detalle: await detalle(req, id) });
  });

  api.post('/mejoras/:id/tareas', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.crearTarea(id, parse(crearTareaSchema, req.body));
    res.status(201).json(await detalle(req, id));
  });
  api.patch('/mejoras/:id/tareas/:tid', async (req: ReqAuth, res) => {
    const datos = parse(actualizarTareaSchema, req.body);
    // El Colaborador solo puede cambiar el estado, el avance real y los valores de las columnas personalizadas.
    const soloAvance = Object.keys(datos).every((k) => k === 'estado' || k === 'valores' || k === 'avance_real');
    const id = await exigir(req, soloAvance ? 'avance' : 'editar');
    await repo.actualizarTarea(id, idParam(req.params.tid), datos);
    res.json(await detalle(req, id));
  });
  api.delete('/mejoras/:id/tareas/:tid', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.eliminarTarea(id, idParam(req.params.tid));
    res.json(await detalle(req, id));
  });

  api.post('/mejoras/:id/columnas', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.crearColumna(id, parse(crearColumnaSchema, req.body));
    res.status(201).json(await detalle(req, id));
  });
  api.put('/mejoras/:id/columnas/orden', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.reordenarColumnas(id, parse(reordenarSchema, req.body).ids);
    res.json(await detalle(req, id));
  });
  api.patch('/mejoras/:id/columnas/:cid', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.actualizarColumna(id, idParam(req.params.cid), parse(actualizarColumnaSchema, req.body));
    res.json(await detalle(req, id));
  });
  api.delete('/mejoras/:id/columnas/:cid', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'editar');
    await repo.eliminarColumna(id, idParam(req.params.cid));
    res.json(await detalle(req, id));
  });

  api.post('/mejoras/:id/riesgos', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'avance');
    await repo.crearRiesgo(id, parse(crearRiesgoSchema, req.body).descripcion);
    res.status(201).json(await detalle(req, id));
  });
  api.patch('/mejoras/:id/riesgos/:rid', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'avance');
    await repo.actualizarRiesgo(id, idParam(req.params.rid), parse(actualizarRiesgoSchema, req.body));
    res.json(await detalle(req, id));
  });
  api.delete('/mejoras/:id/riesgos/:rid', async (req: ReqAuth, res) => {
    const id = await exigir(req, 'avance');
    await repo.eliminarRiesgo(id, idParam(req.params.rid));
    res.json(await detalle(req, id));
  });

  api.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  app.use('/api', api);

  if (opciones.estaticos && fs.existsSync(opciones.estaticos)) {
    app.use(express.static(opciones.estaticos, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(opciones.estaticos!, 'index.html')));
  }

  app.use((err: Error & { status?: number; codigo?: string; type?: string; code?: string }, _req: Request, res: Response, _next: NextFunction) => {
    let status = err instanceof ErrorHttp ? err.status : err.type === 'entity.parse.failed' ? 400 : err.type === 'entity.too.large' ? 413 : 500;
    let mensaje = err.type === 'entity.too.large' ? 'El contenido enviado es demasiado grande' : err.message;
    // Violaciones de restricciones de PostgreSQL → 400 con mensaje legible.
    if (status === 500 && typeof err.code === 'string' && /^(23|P0)/.test(err.code)) {
      status = 400;
      mensaje = err.code === '23505' ? 'El registro ya existe' : err.code.startsWith('P0') ? err.message : 'Los datos no cumplen las reglas de la base de datos';
    }
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Error interno del servidor' : mensaje, codigo: (err as ErrorHttp).codigo });
  });
  return app;
}
