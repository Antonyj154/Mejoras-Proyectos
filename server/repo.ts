/**
 * Acceso a datos de mejoras (PostgreSQL). Toda operación está acotada a una mejora
 * para no mezclar información. Los permisos se verifican en server/app.ts con rolEnMejora().
 */
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { LIMITES, TIPOS_RESPONSABLE, nivelRol, rolMaximoEnMejora, type Rol, type RolMejora, type TipoColumna } from '../shared/constants';
import { estadoFase, estaVencida, metricasGestion, progreso } from '../shared/logic';
import { plantilla } from '../shared/plantillas';
import type {
  actualizarColumnaSchema,
  actualizarFaseSchema,
  actualizarMejoraSchema,
  actualizarRiesgoSchema,
  actualizarTareaSchema,
  crearColumnaSchema,
  crearMejoraSchema,
  crearTareaSchema,
  estructuraFasesSchema,
  miembrosSchema,
} from '../shared/schemas';
import type { Columna, Fase, Mejora, MejoraDetalle, MejoraResumen, Miembro, MiRol, OpcionLista, Riesgo, Tarea } from '../shared/types';
import { nombreCorto } from '../shared/usuarios';
import type { Db } from './db';
import { ErrorValidacion, NoEncontrado } from './errores';
import type { TareaImportada } from './excel';
import { convertirValor, deserializarValor, serializarValor } from './valores';

export interface Actor {
  id: number;
  rol: Rol | null;
}
type Fila = Record<string, unknown>;
type MiembroEntrada = z.infer<typeof miembrosSchema>[number];

const COLS_MEJORA = `id, nombre, responsable, dueno_proceso, fecha_corte, objetivo, indicador_exito, estado,
  criterio_exito, columna_responsable_id, tipo, columnas_gestion, created_at, updated_at`;

/** Fecha de hoy (UTC) si el cliente no envía la suya. */
const hoyServidor = () => new Date().toISOString().slice(0, 10);

export function crearRepositorio(raiz: Db) {
  /* ───────────── helpers ───────────── */
  const uno = async <T = Fila,>(db: Db, sql: string, p: unknown[] = []) => (await db.query<T>(sql, p))[0];

  const mejoraExiste = async (db: Db, id: number) => {
    if (!(await uno(db, 'select 1 from mejoras where id = $1', [id]))) throw new NoEncontrado('La mejora no existe');
  };
  /** Verifica que la fase pertenezca a la mejora y devuelve su id. */
  const faseDeMejora = async (db: Db, mejoraId: number, faseId: number): Promise<number> => {
    const r = await uno<{ id: number }>(db, 'select id from fases where id = $1 and mejora_id = $2', [faseId, mejoraId]);
    if (!r) throw new NoEncontrado('La fase no existe en esta mejora');
    return r.id;
  };
  const tareaDeMejora = async (db: Db, mejoraId: number, tareaId: number) => {
    const r = await uno<Fila>(
      db,
      `select t.* from tareas t join fases f on f.id = t.fase_id
       where t.id = $1 and f.mejora_id = $2 for update of t`,
      [tareaId, mejoraId],
    );
    if (!r) throw new NoEncontrado('La tarea no existe en esta mejora');
    return r;
  };
  const filaColumna = (r: Fila): Columna => ({
    id: r.id as number,
    mejora_id: r.mejora_id as number,
    nombre: r.nombre as string,
    tipo: r.tipo as TipoColumna,
    opciones: (r.opciones as OpcionLista[]) ?? [],
    decimales: (r.decimales as number | null) ?? null,
    orden: r.orden as number,
  });
  const columnasDe = async (db: Db, mejoraId: number) =>
    (await db.query('select * from columnas where mejora_id = $1 order by orden, id', [mejoraId])).map(filaColumna);
  const columnaDeMejora = async (db: Db, mejoraId: number, columnaId: number) => {
    const r = await uno(db, 'select * from columnas where id = $1 and mejora_id = $2', [columnaId, mejoraId]);
    if (!r) throw new NoEncontrado('La columna no existe en esta mejora');
    return filaColumna(r);
  };
  const tocar = (db: Db, mejoraId: number) => db.query('update mejoras set updated_at = now() where id = $1', [mejoraId]);

  /** UPDATE con columnas tomadas de un objeto ya validado por zod (nombres seguros). */
  const actualizarCampos = async (db: Db, tabla: string, id: number, campos: Record<string, unknown>, extra = '') => {
    const claves = Object.keys(campos);
    if (!claves.length) return;
    const sets = claves.map((c, i) => `${c} = $${i + 2}`).join(', ');
    await db.query(`update ${tabla} set ${sets}${extra} where id = $1`, [id, ...claves.map((c) => campos[c])]);
  };

  const guardarValores = async (db: Db, mejoraId: number, tareaId: number, valores: Record<string, unknown>) => {
    const cols = new Map((await columnasDe(db, mejoraId)).map((c) => [c.id, c]));
    let equipo: Set<number> | null = null;
    for (const [k, v] of Object.entries(valores)) {
      const col = cols.get(Number(k));
      if (!col) throw new ErrorValidacion('Una de las columnas no pertenece a esta mejora');
      if (col.tipo === 'usuario' && v !== null && v !== '') {
        equipo ??= new Set((await db.query<{ usuario_id: number }>('select usuario_id from mejora_miembros where mejora_id = $1', [mejoraId])).map((r) => r.usuario_id));
        // Se permite conservar el valor actual aunque la persona ya no esté en el equipo.
        const actual = await uno<{ valor: string | null }>(db, 'select valor from valores where tarea_id = $1 and columna_id = $2', [tareaId, col.id]);
        if (!equipo.has(Number(v)) && actual?.valor !== String(v))
          throw new ErrorValidacion(`Columna "${col.nombre}": la persona debe pertenecer al equipo de la mejora`);
      }
      await db.query(
        `insert into valores (tarea_id, columna_id, valor) values ($1, $2, $3)
         on conflict (tarea_id, columna_id) do update set valor = excluded.valor`,
        [tareaId, col.id, serializarValor(col, v as never)],
      );
    }
  };

  /* ───────────── permisos ───────────── */
  /** Rol del usuario en la mejora; null si no tiene acceso. */
  async function rolEnMejora(actor: Actor, mejoraId: number, db: Db = raiz): Promise<MiRol | null> {
    if (actor.rol === 'administrador') {
      await mejoraExiste(db, mejoraId);
      return 'administrador';
    }
    if (!actor.rol) return null;
    const r = await uno<{ rol: RolMejora }>(db, 'select rol from mejora_miembros where mejora_id = $1 and usuario_id = $2', [mejoraId, actor.id]);
    if (!r) {
      await mejoraExiste(db, mejoraId);
      return null;
    }
    // El rol en la mejora nunca supera el rol global vigente.
    const max = rolMaximoEnMejora(actor.rol)!;
    return nivelRol(r.rol) > nivelRol(max) ? max : r.rol;
  }
  const permisosDe = (rol: MiRol) => ({
    editar: rol === 'administrador' || rol === 'responsable',
    avance: rol !== 'observador',
  });

  /* ───────────── mejoras ───────────── */
  async function listarMejoras(actor: Actor, hoy = hoyServidor()): Promise<MejoraResumen[]> {
    const esAdmin = actor.rol === 'administrador';
    if (!actor.rol) return [];
    const mejoras = await raiz.query<Fila>(
      esAdmin
        ? `select m.*, null::text as mi_rol from mejoras m order by m.created_at desc, m.id desc`
        : `select m.*, mm.rol as mi_rol from mejoras m
           join mejora_miembros mm on mm.mejora_id = m.id and mm.usuario_id = $1
           order by m.created_at desc, m.id desc`,
      esAdmin ? [] : [actor.id],
    );
    if (!mejoras.length) return [];
    const ids = mejoras.map((m) => m.id as number);
    const fases = await raiz.query<{ id: number; mejora_id: number; nombre: string }>(
      'select id, mejora_id, nombre from fases where mejora_id = any($1) order by orden, id',
      [ids],
    );
    const tareas = await raiz.query<Pick<Tarea, 'fase_id' | 'estado' | 'fecha_inicio' | 'fecha_fin' | 'avance_real'> & { mejora_id: number }>(
      `select f.mejora_id, t.fase_id, t.estado, t.fecha_inicio, t.fecha_fin, t.avance_real
       from tareas t join fases f on f.id = t.fase_id where f.mejora_id = any($1)`,
      [ids],
    );
    const riesgos = await raiz.query<{ mejora_id: number; n: number }>(
      `select mejora_id, count(*)::int as n from riesgos where resuelto = false and mejora_id = any($1) group by mejora_id`,
      [ids],
    );
    const miembros = await raiz.query<Fila>(
      `select mm.mejora_id, mm.usuario_id, mm.rol, u.primer_nombre, u.primer_apellido from mejora_miembros mm
       join usuarios u on u.id = mm.usuario_id where mm.mejora_id = any($1) order by mm.created_at`,
      [ids],
    );
    const riesgosMap = new Map(riesgos.map((r) => [r.mejora_id, r.n]));
    const max = rolMaximoEnMejora(actor.rol);

    return mejoras.map((m) => {
      const propias = tareas.filter((t) => t.mejora_id === m.id);
      const p = progreso(propias);
      const rolM = m.mi_rol as RolMejora | null;
      return {
        id: m.id as number,
        nombre: m.nombre as string,
        tipo: m.tipo as Mejora['tipo'],
        estado: m.estado as Mejora['estado'],
        responsable: m.responsable as string,
        created_at: m.created_at as string,
        updated_at: m.updated_at as string,
        total_tareas: p.total,
        tareas_listas: p.listas,
        avance: p.pct,
        tareas_vencidas: propias.filter((t) => estaVencida(t, hoy)).length,
        gestion: m.columnas_gestion ? metricasGestion(propias, hoy) : null,
        riesgos_activos: riesgosMap.get(m.id as number) ?? 0,
        fases: fases
          .filter((f) => f.mejora_id === m.id)
          .map((f, i) => {
            const deFase = propias.filter((t) => t.fase_id === f.id);
            const pf = progreso(deFase);
            return { id: f.id, numero: i + 1, nombre: f.nombre, estado: estadoFase(deFase), total: pf.total, listas: pf.listas };
          }),
        mi_rol: esAdmin ? 'administrador' : nivelRol(rolM) > nivelRol(max) ? max! : rolM!,
        miembros: miembros
          .filter((x) => x.mejora_id === m.id)
          .map((x) => ({
            usuario_id: x.usuario_id as number,
            rol: x.rol as RolMejora,
            nombre: nombreCorto(x as { primer_nombre: string; primer_apellido: string }),
          })),
      };
    });
  }

  /**
   * Crea una mejora/proyecto a partir de una plantilla. Las fases, columnas y columnas de gestión
   * enviadas reemplazan a las de la plantilla (el usuario pudo personalizarlas antes de crear).
   */
  async function crearMejora(datos: z.infer<typeof crearMejoraSchema>, actor: Actor): Promise<number> {
    const base = plantilla(datos.tipo);
    const fases = datos.fases ?? base.fases;
    const columnas = datos.columnas ?? base.columnas;
    const gestion = datos.columnas_gestion ?? base.columnas_gestion;
    return raiz.tx(async (db) => {
      const r = await uno<{ id: number }>(
        db,
        'insert into mejoras (nombre, tipo, columnas_gestion, creado_por) values ($1, $2, $3, $4) returning id',
        [datos.nombre, datos.tipo, gestion, actor.id],
      );
      const id = r!.id;
      for (const [i, f] of fases.entries())
        await db.query('insert into fases (mejora_id, nombre, descripcion, orden) values ($1, $2, $3, $4)', [id, f.nombre.trim(), (f.descripcion ?? '').trim(), i]);
      // Quien crea la mejora queda como Responsable.
      const miembros = datos.miembros ?? [];
      const equipo = [{ usuario_id: actor.id, rol: 'responsable' as RolMejora }, ...miembros.filter((m) => m.usuario_id !== actor.id)];
      await escribirMiembros(db, id, equipo);
      for (const c of columnas) await insertarColumna(db, id, c as z.infer<typeof crearColumnaSchema>);
      return id;
    });
  }

  async function obtenerDetalle(id: number, actor: Actor, db: Db = raiz): Promise<MejoraDetalle> {
    const mi_rol = await rolEnMejora(actor, id, db);
    if (!mi_rol) throw new NoEncontrado('La mejora no existe o no tienes acceso a ella');
    const m = await uno<Mejora>(db, `select ${COLS_MEJORA} from mejoras where id = $1`, [id]);
    if (!m) throw new NoEncontrado('La mejora no existe');
    const columnas = await columnasDe(db, id);
    const tiposCol = new Map(columnas.map((c) => [c.id, c.tipo]));
    const fasesFilas = await db.query<Fila>('select * from fases where mejora_id = $1 order by orden, id', [id]);
    const tareasFilas = await db.query<Fila>(
      `select t.* from tareas t join fases f on f.id = t.fase_id
       where f.mejora_id = $1 order by f.orden, t.orden, t.id`,
      [id],
    );
    const valoresFilas = await db.query<{ tarea_id: number; columna_id: number; valor: string | null }>(
      `select v.* from valores v join tareas t on t.id = v.tarea_id join fases f on f.id = t.fase_id where f.mejora_id = $1`,
      [id],
    );
    const valoresPorTarea = new Map<number, Record<number, Tarea['valores'][number]>>();
    for (const v of valoresFilas) {
      const tipo = tiposCol.get(v.columna_id);
      if (!tipo) continue;
      const rec = valoresPorTarea.get(v.tarea_id) ?? {};
      rec[v.columna_id] = deserializarValor(tipo, v.valor);
      valoresPorTarea.set(v.tarea_id, rec);
    }

    const fases: Fase[] = fasesFilas.map((f, i) => {
      return {
        id: f.id as number,
        mejora_id: id,
        numero: i + 1,
        orden: f.orden as number,
        nombre: f.nombre as string,
        descripcion: f.descripcion as string,
        evidencia_avance: f.evidencia_avance as string,
        factor_clave_exito: f.factor_clave_exito as string,
        tareas: tareasFilas
          .filter((t) => t.fase_id === f.id)
          .map((t) => {
            const guardados = valoresPorTarea.get(t.id as number) ?? {};
            const valores: Tarea['valores'] = {};
            for (const c of columnas) valores[c.id] = guardados[c.id] ?? null;
            return {
              id: t.id as number,
              fase_id: t.fase_id as number,
              nombre: t.nombre as string,
              estado: t.estado as Tarea['estado'],
              fecha_inicio: (t.fecha_inicio as string) ?? null,
              fecha_fin: (t.fecha_fin as string) ?? null,
              avance_real: (t.avance_real as number | null) ?? null,
              orden: t.orden as number,
              created_at: t.created_at as string,
              updated_at: t.updated_at as string,
              valores,
            };
          }),
      };
    });

    const riesgos: Riesgo[] = (
      await db.query<Fila>('select * from riesgos where mejora_id = $1 order by resuelto, orden, id', [id])
    ).map((r) => ({
      id: r.id as number,
      mejora_id: id,
      descripcion: r.descripcion as string,
      resuelto: r.resuelto as boolean,
      orden: r.orden as number,
      created_at: r.created_at as string,
    }));

    const miembros: Miembro[] = (
      await db.query<Fila>(
        `select mm.usuario_id, mm.rol, u.usuario, u.primer_nombre, u.primer_apellido, u.rol as rol_global, u.activo
         from mejora_miembros mm join usuarios u on u.id = mm.usuario_id
         where mm.mejora_id = $1 order by case mm.rol when 'responsable' then 1 when 'colaborador' then 2 else 3 end, u.primer_nombre`,
        [id],
      )
    ).map((r) => ({
      usuario_id: r.usuario_id as number,
      usuario: r.usuario as string,
      nombre: nombreCorto(r as { primer_nombre: string; primer_apellido: string }),
      rol: r.rol as RolMejora,
      rol_global: r.rol_global as Rol | null,
      activo: r.activo as boolean,
    }));

    // Nombres de las personas de las columnas «Usuario» (también de quienes ya salieron del equipo).
    const personas: Record<number, string> = {};
    for (const mb of miembros) personas[mb.usuario_id] = mb.nombre;
    const idsUsuario = new Set<number>();
    for (const c of columnas.filter((c) => c.tipo === 'usuario'))
      for (const f of fases) for (const t of f.tareas) if (t.valores[c.id] != null) idsUsuario.add(Number(t.valores[c.id]));
    const faltantes = [...idsUsuario].filter((u) => !(u in personas));
    if (faltantes.length)
      for (const u of await db.query<Fila>('select id, primer_nombre, primer_apellido from usuarios where id = any($1)', [faltantes]))
        personas[u.id as number] = nombreCorto(u as { primer_nombre: string; primer_apellido: string });

    return { mejora: m, fases, columnas, riesgos, miembros, personas, mi_rol, permisos: permisosDe(mi_rol) };
  }

  async function actualizarMejora(id: number, patch: z.infer<typeof actualizarMejoraSchema>) {
    await raiz.tx(async (db) => {
      await mejoraExiste(db, id);
      if (patch.columna_responsable_id != null) {
        const col = await columnaDeMejora(db, id, patch.columna_responsable_id);
        if (!TIPOS_RESPONSABLE.includes(col.tipo))
          throw new ErrorValidacion('La columna de responsable debe ser de tipo Texto, Lista desplegable o Usuario');
      }
      await actualizarCampos(db, 'mejoras', id, patch, ', updated_at = now()');
    });
  }

  async function eliminarMejora(id: number) {
    const r = await raiz.query('delete from mejoras where id = $1 returning id', [id]);
    if (!r.length) throw new NoEncontrado('La mejora no existe');
  }

  /* ───────────── equipo ───────────── */
  async function escribirMiembros(db: Db, mejoraId: number, miembros: MiembroEntrada[]) {
    if (!miembros.some((m) => m.rol === 'responsable')) throw new ErrorValidacion('La mejora debe tener al menos un Responsable');
    const ids = miembros.map((m) => m.usuario_id);
    const usuarios = await db.query<{ id: number; rol: Rol | null; activo: boolean; primer_nombre: string; primer_apellido: string }>(
      'select id, rol, activo, primer_nombre, primer_apellido from usuarios where id = any($1)',
      [ids],
    );
    for (const m of miembros) {
      const u = usuarios.find((x) => x.id === m.usuario_id);
      if (!u) throw new ErrorValidacion('Uno de los usuarios seleccionados no existe');
      const nombre = nombreCorto(u);
      if (!u.activo) throw new ErrorValidacion(`${nombre} está desactivado`);
      if (!u.rol) throw new ErrorValidacion(`${nombre} aún no tiene un rol asignado por el administrador`);
      const max = rolMaximoEnMejora(u.rol)!;
      if (nivelRol(m.rol) > nivelRol(max))
        throw new ErrorValidacion(`${nombre} solo puede participar como ${max === 'colaborador' ? 'Colaborador' : 'Observador'} o con un rol menor`);
    }
    await db.query('delete from mejora_miembros where mejora_id = $1 and not (usuario_id = any($2))', [mejoraId, ids]);
    for (const m of miembros) {
      await db.query(
        `insert into mejora_miembros (mejora_id, usuario_id, rol) values ($1, $2, $3)
         on conflict (mejora_id, usuario_id) do update set rol = excluded.rol`,
        [mejoraId, m.usuario_id, m.rol],
      );
    }
  }

  async function establecerMiembros(mejoraId: number, miembros: MiembroEntrada[]) {
    await raiz.tx(async (db) => {
      await mejoraExiste(db, mejoraId);
      await escribirMiembros(db, mejoraId, miembros);
      await tocar(db, mejoraId);
    });
  }

  /* ───────────── fases ───────────── */
  async function actualizarFase(mejoraId: number, faseId: number, patch: z.infer<typeof actualizarFaseSchema>) {
    await raiz.tx(async (db) => {
      await actualizarCampos(db, 'fases', await faseDeMejora(db, mejoraId, faseId), patch);
      await tocar(db, mejoraId);
    });
  }

  /**
   * Reemplaza la estructura de fases: actualiza nombre/descripción/orden de las existentes,
   * crea las nuevas (sin id) y elimina las que no vienen (con sus tareas).
   */
  async function estructurarFases(mejoraId: number, fases: z.infer<typeof estructuraFasesSchema>['fases']) {
    await raiz.tx(async (db) => {
      await mejoraExiste(db, mejoraId);
      const existentes = new Set((await db.query<{ id: number }>('select id from fases where mejora_id = $1 for update', [mejoraId])).map((r) => r.id));
      for (const f of fases) if (f.id && !existentes.has(f.id)) throw new ErrorValidacion('Una de las fases no pertenece a esta mejora');
      const conservar = fases.filter((f) => f.id).map((f) => f.id!);
      await db.query('delete from fases where mejora_id = $1 and not (id = any($2))', [mejoraId, conservar]);
      for (const [i, f] of fases.entries()) {
        if (f.id) await db.query('update fases set nombre = $1, descripcion = $2, orden = $3 where id = $4', [f.nombre, f.descripcion ?? '', i, f.id]);
        else await db.query('insert into fases (mejora_id, nombre, descripcion, orden) values ($1, $2, $3, $4)', [mejoraId, f.nombre, f.descripcion ?? '', i]);
      }
      await tocar(db, mejoraId);
    });
  }

  /* ───────────── tareas ───────────── */
  const siguienteOrden = async (db: Db, fid: number) =>
    (await uno<{ o: number }>(db, 'select coalesce(max(orden), -1) + 1 as o from tareas where fase_id = $1', [fid]))!.o;

  /**
   * Inserta muchas tareas de una vez (importación desde Excel) en una sola transacción:
   * o entran todas o ninguna. Usa `unnest` para no enviar una sentencia por tarea.
   */
  async function importarTareas(mejoraId: number, tareas: TareaImportada[]): Promise<number> {
    if (!tareas.length) return 0;
    return raiz.tx(async (db) => {
      await mejoraExiste(db, mejoraId);
      const fasesValidas = new Set((await db.query<{ id: number }>('select id from fases where mejora_id = $1 for update', [mejoraId])).map((f) => f.id));
      const cols = await columnasDe(db, mejoraId);
      const equipo = new Set((await db.query<{ usuario_id: number }>('select usuario_id from mejora_miembros where mejora_id = $1', [mejoraId])).map((r) => r.usuario_id));
      // Siguiente posición libre en cada fase.
      const siguiente = new Map<number, number>();
      for (const r of await db.query<{ fase_id: number; o: number }>(
        `select f.id as fase_id, coalesce(max(t.orden), -1) + 1 as o from fases f left join tareas t on t.fase_id = f.id where f.mejora_id = $1 group by f.id`,
        [mejoraId],
      ))
        siguiente.set(r.fase_id, Number(r.o));
      const orden: number[] = [];
      for (const t of tareas) {
        if (!fasesValidas.has(t.fase_id)) throw new ErrorValidacion(`Fila ${t.fila}: la fase ya no existe. Vuelve a validar el archivo.`);
        if (t.nombre.length > LIMITES.nombre || !t.nombre.trim()) throw new ErrorValidacion(`Fila ${t.fila}: nombre de tarea no válido`);
        const o = siguiente.get(t.fase_id) ?? 0;
        siguiente.set(t.fase_id, o + 1);
        orden.push(o);
      }
      // Los valores se serializan y validan con las mismas reglas que la edición manual.
      const serializados = tareas.map((t) =>
        cols.map((c) => {
          const v = t.valores[c.id] ?? null;
          if (c.tipo === 'usuario' && v !== null && !equipo.has(Number(v)))
            throw new ErrorValidacion(`Fila ${t.fila}, columna "${c.nombre}": la persona debe pertenecer al equipo`);
          try {
            return serializarValor(c, v);
          } catch (e) {
            throw new ErrorValidacion(`Fila ${t.fila}: ${(e as Error).message}`);
          }
        }),
      );
      const creadas = await db.query<{ id: number; fase_id: number; orden: number }>(
        `insert into tareas (fase_id, nombre, estado, fecha_inicio, fecha_fin, avance_real, orden)
         select * from unnest($1::int[], $2::text[], $3::text[], $4::date[], $5::date[], $6::smallint[], $7::int[])
         returning id, fase_id, orden`,
        [
          tareas.map((t) => t.fase_id),
          tareas.map((t) => t.nombre.trim()),
          tareas.map((t) => t.estado),
          tareas.map((t) => t.fecha_inicio),
          tareas.map((t) => t.fecha_fin),
          tareas.map((t) => t.avance_real),
          orden,
        ],
      );
      // fase + orden identifica cada tarea nueva (no se depende del orden de RETURNING).
      const idDe = new Map(creadas.map((r) => [`${r.fase_id}|${r.orden}`, r.id]));
      if (cols.length) {
        const tareaIds: number[] = [];
        const columnaIds: number[] = [];
        const valores: (string | null)[] = [];
        tareas.forEach((t, i) => {
          const id = idDe.get(`${t.fase_id}|${orden[i]}`)!;
          cols.forEach((c, j) => {
            tareaIds.push(id);
            columnaIds.push(c.id);
            valores.push(serializados[i][j]);
          });
        });
        await db.query(`insert into valores (tarea_id, columna_id, valor) select * from unnest($1::int[], $2::int[], $3::text[])`, [tareaIds, columnaIds, valores]);
      }
      await tocar(db, mejoraId);
      return creadas.length;
    });
  }

  async function crearTarea(mejoraId: number, data: z.infer<typeof crearTareaSchema>): Promise<number> {
    return raiz.tx(async (db) => {
      const fid = await faseDeMejora(db, mejoraId, data.fase_id);
      const r = await uno<{ id: number }>(
        db,
        `insert into tareas (fase_id, nombre, estado, fecha_inicio, fecha_fin, avance_real, orden)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [fid, data.nombre, data.estado ?? 'pendiente', data.fecha_inicio ?? null, data.fecha_fin ?? null, data.avance_real ?? null, await siguienteOrden(db, fid)],
      );
      const tid = r!.id;
      // Toda columna existente recibe un valor vacío para la nueva tarea.
      await db.query(
        `insert into valores (tarea_id, columna_id, valor) select $1, id, null from columnas where mejora_id = $2`,
        [tid, mejoraId],
      );
      if (data.valores) await guardarValores(db, mejoraId, tid, data.valores);
      await tocar(db, mejoraId);
      return tid;
    });
  }

  async function actualizarTarea(mejoraId: number, tareaId: number, patch: z.infer<typeof actualizarTareaSchema>) {
    await raiz.tx(async (db) => {
      const actual = await tareaDeMejora(db, mejoraId, tareaId);
      const inicio = patch.fecha_inicio !== undefined ? patch.fecha_inicio : (actual.fecha_inicio as string | null);
      const fin = patch.fecha_fin !== undefined ? patch.fecha_fin : (actual.fecha_fin as string | null);
      if (inicio && fin && fin < inicio) throw new ErrorValidacion('La fecha de fin no puede ser anterior a la fecha de inicio');

      const { valores, fase_id, ...basicos } = patch;
      const sets: Record<string, unknown> = { ...basicos };
      if (fase_id !== undefined && fase_id !== actual.fase_id) {
        const fid = await faseDeMejora(db, mejoraId, fase_id);
        sets.fase_id = fid;
        sets.orden = await siguienteOrden(db, fid);
      }
      await actualizarCampos(db, 'tareas', tareaId, sets, ', updated_at = now()');
      if (valores) await guardarValores(db, mejoraId, tareaId, valores);
      await tocar(db, mejoraId);
    });
  }

  async function eliminarTarea(mejoraId: number, tareaId: number) {
    await raiz.tx(async (db) => {
      await tareaDeMejora(db, mejoraId, tareaId);
      await db.query('delete from tareas where id = $1', [tareaId]);
      await tocar(db, mejoraId);
    });
  }

  async function reordenarTareas(mejoraId: number, faseId: number, ids: number[]) {
    await raiz.tx(async (db) => {
      const fid = await faseDeMejora(db, mejoraId, faseId);
      const existentes = (await db.query<{ id: number }>('select id from tareas where fase_id = $1 for update', [fid])).map((r) => r.id);
      if (existentes.length !== ids.length || !existentes.every((id) => ids.includes(id)))
        throw new ErrorValidacion('El nuevo orden debe incluir exactamente las tareas de la fase');
      for (const [i, id] of ids.entries()) await db.query('update tareas set orden = $1 where id = $2', [i, id]);
      await tocar(db, mejoraId);
    });
  }

  /* ───────────── columnas ───────────── */
  const conIds = (ops: OpcionLista[] | undefined) =>
    (ops ?? []).map((o) => ({ id: o.id.startsWith('nueva-') ? randomUUID().slice(0, 8) : o.id, label: o.label }));

  const decimalesDe = (tipo: TipoColumna, d: number | null | undefined) => (tipo === 'numero' ? (d ?? 0) : null);

  async function insertarColumna(db: Db, mejoraId: number, data: z.infer<typeof crearColumnaSchema>): Promise<number> {
    const n = (await uno<{ n: number }>(db, 'select count(*)::int as n from columnas where mejora_id = $1', [mejoraId]))!.n;
    if (n >= LIMITES.columnas) throw new ErrorValidacion(`Se alcanzó el máximo de ${LIMITES.columnas} columnas por mejora`);
    if (data.tipo === 'lista' && !data.opciones?.length) throw new ErrorValidacion(`Agrega al menos una opción a la lista desplegable «${data.nombre}»`);
    const opciones = data.tipo === 'lista' ? conIds(data.opciones) : [];
    const r = await uno<{ id: number }>(
      db,
      `insert into columnas (mejora_id, nombre, tipo, opciones, decimales, orden)
       values ($1, $2, $3, $4::jsonb, $5, (select coalesce(max(orden), -1) + 1 from columnas where mejora_id = $1)) returning id`,
      [mejoraId, data.nombre, data.tipo, JSON.stringify(opciones), decimalesDe(data.tipo, data.decimales)],
    );
    const cid = r!.id;
    await db.query(
      `insert into valores (tarea_id, columna_id, valor)
       select t.id, $1, null from tareas t join fases f on f.id = t.fase_id where f.mejora_id = $2`,
      [cid, mejoraId],
    );
    if (/responsable/i.test(data.nombre) && TIPOS_RESPONSABLE.includes(data.tipo))
      await db.query('update mejoras set columna_responsable_id = $1 where id = $2 and columna_responsable_id is null', [cid, mejoraId]);
    return cid;
  }

  async function crearColumna(mejoraId: number, data: z.infer<typeof crearColumnaSchema>): Promise<number> {
    return raiz.tx(async (db) => {
      await mejoraExiste(db, mejoraId);
      const cid = await insertarColumna(db, mejoraId, data);
      await tocar(db, mejoraId);
      return cid;
    });
  }

  async function actualizarColumna(mejoraId: number, columnaId: number, patch: z.infer<typeof actualizarColumnaSchema>) {
    await raiz.tx(async (db) => {
      const anterior = await columnaDeMejora(db, mejoraId, columnaId);
      const tipo = patch.tipo ?? anterior.tipo;
      const opciones = tipo === 'lista' ? conIds(patch.opciones ?? anterior.opciones) : [];
      if (tipo === 'lista' && !opciones.length) throw new ErrorValidacion('Agrega al menos una opción a la lista desplegable');
      const decimales = decimalesDe(tipo, patch.decimales !== undefined ? patch.decimales : anterior.decimales);
      const nueva = { nombre: patch.nombre ?? anterior.nombre, tipo, opciones, decimales };
      await db.query('update columnas set nombre = $1, tipo = $2, opciones = $3::jsonb, decimales = $4 where id = $5', [
        nueva.nombre,
        nueva.tipo,
        JSON.stringify(nueva.opciones),
        nueva.decimales,
        columnaId,
      ]);
      const filas = await db.query<{ tarea_id: number; valor: string | null }>('select tarea_id, valor from valores where columna_id = $1', [columnaId]);
      const personas: Record<number, string> = {};
      if (anterior.tipo === 'usuario' && tipo !== 'usuario')
        for (const u of await db.query<Fila>('select id, primer_nombre, primer_apellido from usuarios where id = any($1)', [filas.map((f) => Number(f.valor)).filter(Boolean)]))
          personas[u.id as number] = nombreCorto(u as { primer_nombre: string; primer_apellido: string });
      for (const f of filas) {
        const conv = convertirValor(anterior, nueva, f.valor, personas);
        if (conv !== f.valor) await db.query('update valores set valor = $1 where tarea_id = $2 and columna_id = $3', [conv, f.tarea_id, columnaId]);
      }
      if (!TIPOS_RESPONSABLE.includes(tipo))
        await db.query('update mejoras set columna_responsable_id = null where id = $1 and columna_responsable_id = $2', [mejoraId, columnaId]);
      await tocar(db, mejoraId);
    });
  }

  async function eliminarColumna(mejoraId: number, columnaId: number) {
    await raiz.tx(async (db) => {
      await columnaDeMejora(db, mejoraId, columnaId);
      await db.query('delete from columnas where id = $1', [columnaId]);
      await tocar(db, mejoraId);
    });
  }

  async function reordenarColumnas(mejoraId: number, ids: number[]) {
    await raiz.tx(async (db) => {
      const existentes = (await columnasDe(db, mejoraId)).map((c) => c.id);
      if (existentes.length !== ids.length || !existentes.every((id) => ids.includes(id)))
        throw new ErrorValidacion('El nuevo orden debe incluir exactamente las columnas de la mejora');
      for (const [i, id] of ids.entries()) await db.query('update columnas set orden = $1 where id = $2', [i, id]);
      await tocar(db, mejoraId);
    });
  }

  /* ───────────── riesgos ───────────── */
  async function crearRiesgo(mejoraId: number, descripcion: string) {
    await raiz.tx(async (db) => {
      await mejoraExiste(db, mejoraId);
      await db.query(
        `insert into riesgos (mejora_id, descripcion, orden)
         values ($1, $2, (select coalesce(max(orden), -1) + 1 from riesgos where mejora_id = $1))`,
        [mejoraId, descripcion],
      );
      await tocar(db, mejoraId);
    });
  }
  async function actualizarRiesgo(mejoraId: number, riesgoId: number, patch: z.infer<typeof actualizarRiesgoSchema>) {
    await raiz.tx(async (db) => {
      const r = await uno(db, 'select 1 from riesgos where id = $1 and mejora_id = $2', [riesgoId, mejoraId]);
      if (!r) throw new NoEncontrado('El riesgo no existe en esta mejora');
      await actualizarCampos(db, 'riesgos', riesgoId, patch);
      await tocar(db, mejoraId);
    });
  }
  async function eliminarRiesgo(mejoraId: number, riesgoId: number) {
    const r = await raiz.query('delete from riesgos where id = $1 and mejora_id = $2 returning id', [riesgoId, mejoraId]);
    if (!r.length) throw new NoEncontrado('El riesgo no existe en esta mejora');
    await tocar(raiz, mejoraId);
  }

  return {
    rolEnMejora,
    listarMejoras,
    crearMejora,
    obtenerDetalle,
    actualizarMejora,
    eliminarMejora,
    establecerMiembros,
    actualizarFase,
    estructurarFases,
    crearTarea,
    importarTareas,
    actualizarTarea,
    eliminarTarea,
    reordenarTareas,
    crearColumna,
    actualizarColumna,
    eliminarColumna,
    reordenarColumnas,
    crearRiesgo,
    actualizarRiesgo,
    eliminarRiesgo,
  };
}

export type Repositorio = ReturnType<typeof crearRepositorio>;
