import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { contarLetras, usuarioBase } from '../shared/usuarios';
import { cliente, iniciarServidor } from './ayuda';

let srv: Awaited<ReturnType<typeof iniciarServidor>>;
before(async () => (srv = await iniciarServidor()));
after(async () => srv.cerrar());

describe('Generación de usuarios', () => {
  test('ejemplo del enunciado: Anthony Joel Freyle Aroca → afreyle22', () => {
    const p = { primer_nombre: 'Anthony', segundo_nombre: 'Joel', primer_apellido: 'Freyle', segundo_apellido: 'Aroca' };
    assert.equal(contarLetras(p), 22);
    assert.equal(usuarioBase(p), 'afreyle22');
  });
  test('sin tildes, ñ → n, apellidos compuestos', () => {
    assert.equal(usuarioBase({ primer_nombre: 'Ángel', segundo_nombre: '', primer_apellido: 'Núñez', segundo_apellido: 'De la Torre' }), 'anunez19');
  });
});

describe('Flujo completo con roles', () => {
  const admin = () => clientes.admin;
  const clientes: Record<string, ReturnType<typeof cliente>> = {};
  const ids: Record<string, number> = {};
  const credenciales: Record<string, string> = {};

  test('el administrador inicial debe cambiar su clave antes de usar el portal', async () => {
    clientes.admin = cliente(srv.base);
    const r = await clientes.admin.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'Admin12345' });
    assert.equal(r.s, 200);
    assert.equal(r.j.usuario.debe_cambiar_clave, true);
    assert.equal((await admin().get('/mejoras')).j.codigo, 'CAMBIO_CLAVE');
    const debil = await admin().post('/auth/cambiar-clave', { actual: 'Admin12345', nueva: 'corta' });
    assert.equal(debil.s, 400);
    const ok = await admin().post('/auth/cambiar-clave', { actual: 'Admin12345', nueva: 'AdminNueva9' });
    assert.equal(ok.s, 200);
    assert.equal((await admin().get('/mejoras')).s, 200);
  });

  test('credenciales incorrectas y protección CSRF', async () => {
    const c = cliente(srv.base);
    assert.equal((await c.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'mala' })).s, 401);
    assert.equal((await c.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'AdminNueva9' }, true)).s, 403);
    assert.equal((await cliente(srv.base).get('/mejoras')).s, 401);
  });

  test('registro público: usuario generado, duplicados con letra, queda pendiente', async () => {
    const pub = cliente(srv.base);
    const datos = { primer_nombre: 'Anthony', segundo_nombre: 'Joel', primer_apellido: 'Freyle', segundo_apellido: 'Aroca' };
    const r1 = await pub.post('/auth/registro', datos);
    assert.equal(r1.s, 201);
    assert.equal(r1.j.usuario, 'afreyle22');
    assert.match(r1.j.clave_temporal, /^[A-Za-z0-9]{10}$/);
    const r2 = await pub.post('/auth/registro', datos);
    assert.equal(r2.j.usuario, 'afreyle22b');
    assert.equal((await pub.post('/auth/registro', { primer_nombre: 'Ana', primer_apellido: 'Paz' })).s, 400, 'segundo apellido obligatorio');

    clientes.pendiente = cliente(srv.base);
    await clientes.pendiente.entrar('afreyle22', r1.j.clave_temporal);
    const s = await clientes.pendiente.get('/auth/sesion');
    assert.equal(s.j.usuario.rol, null);
    assert.equal((await clientes.pendiente.get('/mejoras')).j.codigo, 'PENDIENTE');
    credenciales.afreyle22 = r1.j.clave_temporal;
  });

  test('el administrador crea usuarios y asigna roles', async () => {
    const crear = async (n: string, a: string, rol: string | null) => {
      const r = await admin().post('/admin/usuarios', { primer_nombre: n, segundo_nombre: '', primer_apellido: a, segundo_apellido: 'Prueba', rol });
      assert.equal(r.s, 201, JSON.stringify(r.j));
      return r.j;
    };
    for (const [clave, n, a, rol] of [
      ['resp', 'Rosa', 'Rivas', 'responsable'],
      ['resp2', 'Raúl', 'Ríos', 'responsable'],
      ['colab', 'Carla', 'Cruz', 'colaborador'],
      ['obs', 'Omar', 'Ortiz', 'observador'],
    ] as const) {
      const c = await crear(n, a, rol);
      clientes[clave] = cliente(srv.base);
      await clientes[clave].entrar(c.usuario, c.clave_temporal);
      ids[clave] = (await clientes[clave].get('/auth/sesion')).j.usuario.id;
    }
    const lista = (await admin().get('/admin/usuarios')).j;
    const pend = lista.find((u: any) => u.usuario === 'afreyle22');
    assert.equal(pend.rol, null);
    const asignado = await admin().patch(`/admin/usuarios/${pend.id}`, { rol: 'observador' });
    assert.equal(asignado.j.rol, 'observador');
    ids.anthony = pend.id;
    assert.equal((await clientes.pendiente.get('/mejoras')).s, 200, 'con rol ya puede ver el portal');
    // Solo el administrador gestiona usuarios.
    assert.equal((await clientes.resp.get('/admin/usuarios')).s, 403);
    assert.equal((await clientes.resp.patch(`/admin/usuarios/${ids.colab}`, { rol: 'responsable' })).s, 403);
  });

  test('crear mejora: solo responsables y administradores; equipo con lista de usuarios', async () => {
    assert.equal((await clientes.colab.post('/mejoras', { nombre: 'No permitida' })).s, 403);
    assert.equal((await clientes.obs.post('/mejoras', { nombre: 'No permitida' })).s, 403);
    const opciones = (await clientes.resp.get('/usuarios/opciones')).j;
    assert.ok(opciones.some((u: any) => u.id === ids.colab));
    assert.equal((await clientes.colab.get('/usuarios/opciones')).s, 403);

    // Un observador global no puede ser Responsable dentro de una mejora.
    const mal = await clientes.resp.post('/mejoras', { nombre: 'X', miembros: [{ usuario_id: ids.obs, rol: 'responsable' }] });
    assert.equal(mal.s, 400);

    const r = await clientes.resp.post('/mejoras', {
      nombre: 'Mejora con equipo',
      miembros: [
        { usuario_id: ids.colab, rol: 'colaborador' },
        { usuario_id: ids.obs, rol: 'observador' },
      ],
    });
    assert.equal(r.s, 201);
    assert.equal(r.j.fases.length, 6);
    assert.equal(r.j.mi_rol, 'responsable');
    assert.deepEqual(r.j.miembros.map((m: any) => m.rol), ['responsable', 'colaborador', 'observador']);
    ids.mejora = r.j.mejora.id;
    ids.otra = (await clientes.resp2.post('/mejoras', { nombre: 'Mejora ajena' })).j.mejora.id;
  });

  test('visibilidad: cada usuario ve solo las mejoras donde está agregado (admin ve todas)', async () => {
    const nombres = async (c: ReturnType<typeof cliente>) => (await c.get('/mejoras')).j.map((m: any) => m.nombre).sort();
    assert.deepEqual(await nombres(clientes.colab), ['Mejora con equipo']);
    assert.deepEqual(await nombres(clientes.obs), ['Mejora con equipo']);
    assert.deepEqual(await nombres(clientes.pendiente), []);
    assert.deepEqual(await nombres(admin()), ['Mejora ajena', 'Mejora con equipo']);
    assert.equal((await clientes.resp.get(`/mejoras/${ids.otra}`)).s, 404);
    assert.equal((await admin().get(`/mejoras/${ids.otra}`)).j.mi_rol, 'administrador');
  });

  test('permisos del Responsable, Colaborador y Observador', async () => {
    const m = `/mejoras/${ids.mejora}`;
    const f = (await clientes.resp.get(m)).j.fases.map((x: any) => x.id);
    const t = await clientes.resp.post(`${m}/tareas`, { nombre: 'Tarea 1', fase_id: f[1], fecha_inicio: '2026-12-01', fecha_fin: '2026-12-15' });
    assert.equal(t.s, 201);
    const tid = t.j.fases[1].tareas[0].id;
    // Las fechas viajan como 'YYYY-MM-DD' (sin hora ni zona) tanto en PGlite como en PostgreSQL.
    assert.equal(t.j.fases[1].tareas[0].fecha_inicio, '2026-12-01');
    assert.equal(t.j.fases[1].tareas[0].fecha_fin, '2026-12-15');
    assert.match(t.j.mejora.created_at, /^\d{4}-\d{2}-\d{2}T.*Z$/);
    const col = await clientes.resp.post(`${m}/columnas`, { nombre: 'Avance', tipo: 'porcentaje' });
    const cid = col.j.columnas[0].id;

    // Colaborador: estado, columnas personalizadas, evidencia, factor clave de éxito y riesgos.
    const c = clientes.colab;
    assert.equal((await c.patch(`${m}/tareas/${tid}`, { estado: 'en_curso', avance_real: 30, valores: { [cid]: 40 } })).s, 200);
    assert.equal((await c.patch(`${m}/fases/${f[1]}`, { evidencia_avance: 'Avance', factor_clave_exito: 'Procedimiento aprobado' })).s, 200);
    assert.equal((await c.post(`${m}/riesgos`, { descripcion: 'Riesgo del colaborador' })).s, 201);
    // …pero no nombre, fechas, crear/eliminar tareas, columnas, información general, equipo ni eliminar.
    assert.equal((await c.patch(`${m}/tareas/${tid}`, { nombre: 'Otro' })).s, 403);
    assert.equal((await c.patch(`${m}/tareas/${tid}`, { fecha_fin: '2026-12-20' })).s, 403);
    assert.equal((await c.patch(`${m}/tareas/${tid}`, { estado: 'lista', fase_id: f[2] })).s, 403);
    assert.equal((await c.post(`${m}/tareas`, { nombre: 'Nueva', fase_id: f[0] })).s, 403);
    assert.equal((await c.put(`${m}/fases`, { fases: [{ nombre: 'Única' }] })).s, 403, 'el colaborador no cambia la estructura de fases');
    assert.equal((await c.patch(m, { columnas_gestion: true })).s, 403);
    assert.equal((await c.del(`${m}/tareas/${tid}`)).s, 403);
    assert.equal((await c.post(`${m}/columnas`, { nombre: 'X', tipo: 'texto' })).s, 403);
    assert.equal((await c.patch(m, { objetivo: 'x' })).s, 403);
    assert.equal((await c.put(`${m}/miembros`, { miembros: [] })).s, 403);
    assert.equal((await c.del(m)).s, 403);

    // Observador: solo lectura.
    const o = clientes.obs;
    const det = await o.get(m);
    assert.equal(det.s, 200);
    assert.deepEqual(det.j.permisos, { editar: false, avance: false });
    assert.equal(det.j.fases[1].factor_clave_exito, 'Procedimiento aprobado');
    assert.equal((await o.patch(`${m}/tareas/${tid}`, { estado: 'lista' })).s, 403);
    assert.equal((await o.post(`${m}/riesgos`, { descripcion: 'x' })).s, 403);
    assert.equal((await o.patch(`${m}/fases/${f[0]}`, { evidencia_avance: 'x' })).s, 403);
    assert.equal((await o.patch(`${m}/tareas/${tid}`, { avance_real: 90 })).s, 403);
  });

  test('gestión del equipo: rol limitado por el rol global y al menos un Responsable', async () => {
    const m = `/mejoras/${ids.mejora}`;
    assert.equal((await clientes.resp.put(`${m}/miembros`, { miembros: [{ usuario_id: ids.colab, rol: 'colaborador' }] })).s, 400);
    const r = await clientes.resp.put(`${m}/miembros`, {
      miembros: [
        { usuario_id: ids.resp, rol: 'responsable' },
        { usuario_id: ids.resp2, rol: 'colaborador' },
        { usuario_id: ids.colab, rol: 'observador' },
      ],
    });
    assert.equal(r.s, 200);
    assert.equal((await clientes.obs.get(m)).s, 404, 'el observador retirado pierde el acceso');
    assert.equal((await clientes.colab.get(m)).j.mi_rol, 'observador');
    assert.equal((await clientes.resp2.get(m)).j.mi_rol, 'colaborador');
  });

  test('bajar el rol global ajusta los roles en las mejoras', async () => {
    await admin().patch(`/admin/usuarios/${ids.resp2}`, { rol: 'observador' });
    assert.equal((await clientes.resp2.get(`/mejoras/${ids.mejora}`)).j.mi_rol, 'observador');
    assert.equal((await clientes.resp2.get(`/mejoras/${ids.otra}`)).j.mi_rol, 'observador');
  });

  test('restablecer clave, desactivar y proteger al último administrador', async () => {
    const r = await admin().post(`/admin/usuarios/${ids.anthony}/restablecer-clave`);
    assert.equal(r.s, 200);
    assert.equal((await clientes.pendiente.get('/auth/sesion')).s, 401, 'las sesiones anteriores se cierran');
    const c = cliente(srv.base);
    const l = await c.llamar('POST', '/auth/login', { usuario: 'afreyle22', clave: r.j.clave_temporal });
    assert.equal(l.j.usuario.debe_cambiar_clave, true);

    await admin().patch(`/admin/usuarios/${ids.anthony}`, { activo: false });
    assert.equal((await cliente(srv.base).llamar('POST', '/auth/login', { usuario: 'afreyle22', clave: r.j.clave_temporal })).s, 403);

    const yo = (await admin().get('/auth/sesion')).j.usuario.id;
    assert.equal((await admin().patch(`/admin/usuarios/${yo}`, { rol: 'responsable' })).s, 400);
    assert.equal((await admin().del(`/admin/usuarios/${yo}`)).s, 400);
  });

  test('cerrar sesión invalida la cookie', async () => {
    const c = clientes.obs;
    assert.equal((await c.post('/auth/logout')).s, 204);
    assert.equal((await c.get('/mejoras')).s, 401);
  });

  test('eliminar una mejora elimina todo lo asociado', async () => {
    const m = `/mejoras/${ids.mejora}`;
    assert.equal((await clientes.resp.del(m)).s, 204);
    assert.equal((await admin().get(m)).s, 404);
    const quedan = await srv.db.query<{ n: number }>(
      `select (select count(*) from fases where mejora_id = $1) + (select count(*) from mejora_miembros where mejora_id = $1)
       + (select count(*) from riesgos where mejora_id = $1) + (select count(*) from columnas where mejora_id = $1) as n`,
      [ids.mejora],
    );
    assert.equal(Number(quedan[0].n), 0);
  });
});

describe('Reglas de tareas y columnas (regresión)', () => {
  test('fechas, columnas por mejora, conversión de tipos y reordenamiento', async () => {
    const a = cliente(srv.base);
    await a.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'AdminNueva9' });
    const r1 = (await a.post('/mejoras', { nombre: 'A' })).j;
    const r2 = (await a.post('/mejoras', { nombre: 'B' })).j;
    const [m1, m2] = [r1.mejora.id, r2.mejora.id];
    const f1 = r1.fases[0].id;
    assert.equal((await a.post(`/mejoras/${m1}/tareas`, { nombre: 'X', fase_id: f1, fecha_inicio: '2026-12-10', fecha_fin: '2026-12-01' })).s, 400);
    assert.equal((await a.post(`/mejoras/${m1}/tareas`, { nombre: 'X', fase_id: r2.fases[0].id })).s, 404, 'no se usa una fase de otra mejora');
    await a.post(`/mejoras/${m1}/tareas`, { nombre: 'T1', fase_id: f1 });
    let d = (await a.post(`/mejoras/${m1}/tareas`, { nombre: 'T2', fase_id: f1 })).j;
    d = (await a.post(`/mejoras/${m1}/columnas`, { nombre: 'Prioridad', tipo: 'lista', opciones: [{ id: 'nueva-1', label: 'Alta' }] })).j;
    const col = d.columnas[0];
    const [t1, t2] = d.fases[0].tareas;
    assert.equal(t1.valores[col.id], null, 'tareas existentes reciben valor vacío');
    d = (await a.patch(`/mejoras/${m1}/tareas/${t1.id}`, { valores: { [col.id]: col.opciones[0].id } })).j;
    const b = (await a.get(`/mejoras/${m2}`)).j;
    assert.equal(b.columnas.length, 0, 'columnas no se mezclan entre mejoras');
    const t2b = (await a.post(`/mejoras/${m2}/tareas`, { nombre: 'TB', fase_id: r2.fases[0].id })).j.fases[0].tareas[0];
    assert.equal((await a.patch(`/mejoras/${m2}/tareas/${t2b.id}`, { valores: { [col.id]: 'x' } })).s, 400);
    d = (await a.patch(`/mejoras/${m1}/columnas/${col.id}`, { tipo: 'texto' })).j;
    assert.equal(d.fases[0].tareas[0].valores[col.id], 'Alta');
    d = (await a.put(`/mejoras/${m1}/fases/${f1}/orden`, { ids: [t2.id, t1.id] })).j;
    assert.deepEqual(d.fases[0].tareas.map((t: any) => t.nombre), ['T2', 'T1']);
  });
});

describe('Plantillas, fases parametrizables, gestión y nuevos tipos de columna', () => {
  let a: ReturnType<typeof cliente>;
  test('plantillas: Mejora, Proyecto, Seguimiento de actividades y En blanco', async () => {
    a = cliente(srv.base);
    await a.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'AdminNueva9' });
    const mej = (await a.post('/mejoras', { nombre: 'P1', tipo: 'mejora' })).j;
    assert.equal(mej.fases.length, 6);
    assert.equal(mej.fases[0].nombre, 'Objetivo y valor');
    assert.equal(mej.mejora.columnas_gestion, true);
    const pro = (await a.post('/mejoras', { nombre: 'P2', tipo: 'proyecto' })).j;
    assert.deepEqual(pro.fases.map((f: any) => f.nombre), ['Inicio', 'Planificación', 'Ejecución', 'Seguimiento y control', 'Cierre']);
    const seg = (await a.post('/mejoras', { nombre: 'P3', tipo: 'seguimiento' })).j;
    assert.equal(seg.fases.length, 12);
    assert.equal(seg.fases[11].nombre, 'Diciembre');
    assert.equal(seg.mejora.columnas_gestion, false);
    assert.deepEqual(seg.columnas.map((c: any) => [c.nombre, c.tipo]), [['Porcentaje', 'porcentaje']]);
    const bla = (await a.post('/mejoras', { nombre: 'P4', tipo: 'blanco' })).j;
    assert.equal(bla.fases.length + bla.columnas.length, 0);
    assert.equal(bla.mejora.columnas_gestion, false);
    // Plantilla personalizada antes de crear.
    const per = (
      await a.post('/mejoras', {
        nombre: 'P5',
        tipo: 'proyecto',
        fases: [{ nombre: 'Arranque', descripcion: 'Kick-off' }, { nombre: 'Entrega' }],
        columnas: [{ nombre: 'Costo', tipo: 'moneda' }, { nombre: 'Horas', tipo: 'numero', decimales: 1 }],
        columnas_gestion: false,
      })
    ).j;
    assert.deepEqual(per.fases.map((f: any) => [f.numero, f.nombre]), [[1, 'Arranque'], [2, 'Entrega']]);
    assert.deepEqual(per.columnas.map((c: any) => [c.tipo, c.decimales]), [['moneda', null], ['numero', 1]]);
    assert.equal(per.mejora.tipo, 'proyecto');
  });

  test('estructura de fases: renombrar, reordenar, crear y eliminar (con sus tareas)', async () => {
    const d0 = (await a.post('/mejoras', { nombre: 'Fases', tipo: 'proyecto' })).j;
    const m = `/mejoras/${d0.mejora.id}`;
    const [inicio, plan, ejec] = d0.fases;
    await a.post(`${m}/tareas`, { nombre: 'En ejecución', fase_id: ejec.id });
    await a.post(`${m}/tareas`, { nombre: 'En inicio', fase_id: inicio.id });
    const d = (
      await a.put(`${m}/fases`, {
        fases: [
          { id: plan.id, nombre: 'Planificación detallada', descripcion: 'Nueva descripción' },
          { id: inicio.id, nombre: 'Inicio' },
          { nombre: 'Fase nueva' },
        ],
      })
    ).j;
    assert.deepEqual(d.fases.map((f: any) => f.nombre), ['Planificación detallada', 'Inicio', 'Fase nueva']);
    assert.deepEqual(d.fases.map((f: any) => f.numero), [1, 2, 3]);
    assert.equal(d.fases[0].id, plan.id, 'las fases conservan su id al reordenarse');
    assert.deepEqual(d.fases[1].tareas.map((t: any) => t.nombre), ['En inicio']);
    const restantes = await srv.db.query('select 1 from tareas where nombre = $1', ['En ejecución']);
    assert.equal(restantes.length, 0, 'eliminar una fase elimina sus tareas');
    const otra = (await a.post('/mejoras', { nombre: 'Otra', tipo: 'mejora' })).j;
    assert.equal((await a.put(`${m}/fases`, { fases: [{ id: otra.fases[0].id, nombre: 'X' }] })).s, 400, 'no se puede tomar una fase de otra mejora');
    assert.equal((await a.put(`${m}/fases`, { fases: [{ nombre: '' }] })).s, 400);
    assert.equal((await a.put(`${m}/fases`, { fases: [] })).j.fases.length, 0, 'se permite dejar la mejora sin fases');
  });

  test('columnas de gestión, vencidas y promedios en la lista', async () => {
    const d0 = (await a.post('/mejoras', { nombre: 'Gestión', tipo: 'mejora' })).j;
    const m = `/mejoras/${d0.mejora.id}`;
    const f = d0.fases[0].id;
    // 1–30 nov, hoy 15 nov → esperado 50 %. Real 20 % → desviación 30 %.
    await a.post(`${m}/tareas`, { nombre: 'A', fase_id: f, fecha_inicio: '2026-11-01', fecha_fin: '2026-11-30', avance_real: 20 });
    // Vencida al 15 nov (fin 10 nov, no lista). Esperado 100 %, real 100 % → desviación 0.
    await a.post(`${m}/tareas`, { nombre: 'B', fase_id: f, fecha_inicio: '2026-11-01', fecha_fin: '2026-11-10', avance_real: 100 });
    // Sin fechas: solo cuenta para el avance real (0 %).
    await a.post(`${m}/tareas`, { nombre: 'C', fase_id: f });
    assert.equal((await a.post(`${m}/tareas`, { nombre: 'D', fase_id: f, avance_real: 120 })).s, 400);
    const lista = (await a.get('/mejoras?hoy=2026-11-15')).j;
    const r = lista.find((x: any) => x.id === d0.mejora.id);
    assert.equal(r.tareas_vencidas, 1);
    assert.deepEqual(r.gestion, { real: 40, esperado: 75, desviacion: 15, tareas: 3, con_fechas: 2 });
    assert.equal(r.fases.length, 6);
    await a.patch(m, { columnas_gestion: false });
    assert.equal((await a.get('/mejoras?hoy=2026-11-15')).j.find((x: any) => x.id === d0.mejora.id).gestion, null);
  });

  test('nuevos tipos: moneda, número y usuario del equipo', async () => {
    const d0 = (await a.post('/mejoras', { nombre: 'Tipos', tipo: 'blanco', fases: [{ nombre: 'Única' }] })).j;
    const m = `/mejoras/${d0.mejora.id}`;
    const yo = (await a.get('/auth/sesion')).j.usuario.id;
    let d = (await a.post(`${m}/columnas`, { nombre: 'Costo', tipo: 'moneda' })).j;
    d = (await a.post(`${m}/columnas`, { nombre: 'Cantidad', tipo: 'numero', decimales: 0 })).j;
    d = (await a.post(`${m}/columnas`, { nombre: 'Responsable', tipo: 'usuario' })).j;
    const [costo, cant, resp] = d.columnas.map((c: any) => c.id);
    assert.equal(d.mejora.columna_responsable_id, resp, 'una columna «Responsable» de tipo usuario se usa en Próximos pasos');
    d = (await a.post(`${m}/tareas`, { nombre: 'T', fase_id: d0.fases[0].id, valores: { [costo]: 1234.567, [cant]: 2.6, [resp]: yo } })).j;
    const t = d.fases[0].tareas[0];
    assert.deepEqual([t.valores[costo], t.valores[cant], t.valores[resp]], [1234.57, 3, yo]);
    assert.ok(d.personas[yo]);
    const ajeno = (await srv.db.query<{ id: number }>("select id from usuarios where usuario <> 'admin' limit 1"))[0].id;
    assert.equal((await a.patch(`${m}/tareas/${t.id}`, { valores: { [resp]: ajeno } })).s, 400, 'solo personas del equipo');
    // Cambiar de número a moneda conserva el valor; de usuario a texto pone el nombre.
    d = (await a.patch(`${m}/columnas/${cant}`, { tipo: 'moneda' })).j;
    assert.equal(d.fases[0].tareas[0].valores[cant], 3);
    d = (await a.patch(`${m}/columnas/${resp}`, { tipo: 'texto' })).j;
    assert.equal(d.fases[0].tareas[0].valores[resp], d.personas[yo] ?? 'Administrador General');
  });
});
