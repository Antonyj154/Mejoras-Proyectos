import type { PostgrestError } from '@supabase/supabase-js';
import { z } from 'zod';
import { FASES, NUMEROS_FASE } from '../../shared/constants';
import { estadoFase, progreso } from '../../shared/logic';
import {
  actualizarColumnaSchema,
  actualizarFaseSchema,
  actualizarMejoraSchema,
  actualizarRiesgoSchema,
  actualizarTareaSchema,
  crearColumnaSchema,
  crearMejoraSchema,
  crearRiesgoSchema,
  crearTareaSchema,
  reordenarSchema,
} from '../../shared/schemas';
import type { Mejora, MejoraDetalle, MejoraResumen, Tarea } from '../../shared/types';
import { supabase } from '../lib/supabase';

export class ErrorApi extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function parse<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new ErrorApi(400, r.error.issues.map((i) => i.message).join('. '));
  return r.data;
}

function estadoHttp(error: PostgrestError): number {
  if (error.code === 'PT404' || error.code === 'PGRST116') return 404;
  if (/no existe/i.test(error.message)) return 404;
  return 400;
}

async function pedir<T>(consulta: PromiseLike<{ data: T; error: PostgrestError | null }>): Promise<T> {
  let res: { data: T; error: PostgrestError | null };
  try {
    res = await consulta;
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con Supabase');
  }
  if (res.error) throw new ErrorApi(estadoHttp(res.error), res.error.message || 'No se pudo completar la operación');
  return res.data;
}

interface FilaLista {
  id: number;
  nombre: string;
  estado: Mejora['estado'];
  responsable: string;
  created_at: string;
  updated_at: string;
  riesgos_activos: number;
  tareas: { numero: 1 | 2 | 3 | 4 | 5 | 6; estado: Tarea['estado'] }[];
}

function aResumen(fila: FilaLista): MejoraResumen {
  const tareas = fila.tareas ?? [];
  const p = progreso(tareas);
  return {
    id: fila.id,
    nombre: fila.nombre,
    estado: fila.estado,
    responsable: fila.responsable,
    created_at: fila.created_at,
    updated_at: fila.updated_at,
    total_tareas: p.total,
    tareas_listas: p.listas,
    avance: p.pct,
    riesgos_activos: fila.riesgos_activos ?? 0,
    fases: NUMEROS_FASE.map((numero) => {
      const deFase = tareas.filter((t) => t.numero === numero);
      const pf = progreso(deFase);
      return { numero, estado: estadoFase(deFase), total: pf.total, listas: pf.listas };
    }),
  };
}

/** Los nombres de fase salen del catálogo del código, igual que antes. */
function conCatalogo(detalle: MejoraDetalle): MejoraDetalle {
  return {
    ...detalle,
    fases: [...detalle.fases]
      .sort((a, b) => a.numero - b.numero)
      .map((f) => {
        const cat = FASES[f.numero - 1];
        return cat ? { ...f, nombre: cat.nombre, descripcion: cat.descripcion } : f;
      }),
  };
}

export async function listarMejoras(): Promise<MejoraResumen[]> {
  const filas = await pedir(supabase.rpc('listar_mejoras'));
  return ((filas ?? []) as FilaLista[]).map(aResumen);
}

export async function obtenerDetalle(id: number): Promise<MejoraDetalle> {
  const detalle = await pedir(supabase.rpc('obtener_detalle', { p_id: id }));
  if (!detalle) throw new ErrorApi(404, 'La mejora no existe');
  return conCatalogo(detalle as MejoraDetalle);
}

async function detalleTras(id: number, consulta: PromiseLike<{ data: unknown; error: PostgrestError | null }>) {
  await pedir(consulta);
  return obtenerDetalle(id);
}

export async function crearMejora(nombre: string): Promise<MejoraDetalle> {
  const { nombre: limpio } = parse(crearMejoraSchema, { nombre });
  const id = await pedir(supabase.rpc('crear_mejora', { p_nombre: limpio }));
  return obtenerDetalle(Number(id));
}

export async function actualizarMejora(id: number, patch: unknown): Promise<MejoraDetalle> {
  const datos = parse(actualizarMejoraSchema, patch);
  if (Object.keys(datos).length) {
    const filas = await pedir(supabase.from('mejoras').update(datos).eq('id', id).select('id'));
    if (!Array.isArray(filas) || filas.length === 0) throw new ErrorApi(404, 'La mejora no existe');
  }
  return obtenerDetalle(id);
}

export async function eliminarMejora(id: number): Promise<void> {
  const filas = await pedir(supabase.from('mejoras').delete().eq('id', id).select('id'));
  if (!Array.isArray(filas) || filas.length === 0) throw new ErrorApi(404, 'La mejora no existe');
}

export async function actualizarFase(id: number, numero: number, patch: unknown): Promise<MejoraDetalle> {
  if (!Number.isInteger(numero) || numero < 1 || numero > 6) throw new ErrorApi(400, 'Fase inválida');
  const datos = parse(actualizarFaseSchema, patch);
  if (Object.keys(datos).length) {
    const filas = await pedir(
      supabase.from('fases').update(datos).eq('mejora_id', id).eq('numero', numero).select('id'),
    );
    if (!Array.isArray(filas) || filas.length === 0) throw new ErrorApi(404, 'La fase no existe');
  }
  return obtenerDetalle(id);
}

export function crearTarea(id: number, body: unknown) {
  const datos = parse(crearTareaSchema, body);
  return detalleTras(
    id,
    supabase.rpc('crear_tarea', {
      p_mejora_id: id,
      p_fase: datos.fase,
      p_nombre: datos.nombre,
      p_estado: datos.estado ?? 'pendiente',
      p_fecha_inicio: datos.fecha_inicio ?? null,
      p_fecha_fin: datos.fecha_fin ?? null,
      p_valores: datos.valores ?? null,
    }),
  );
}

export function actualizarTarea(id: number, tareaId: number, body: unknown) {
  const datos = parse(actualizarTareaSchema, body);
  return detalleTras(id, supabase.rpc('actualizar_tarea', { p_mejora_id: id, p_tarea_id: tareaId, p_patch: datos }));
}

export function eliminarTarea(id: number, tareaId: number) {
  return detalleTras(id, supabase.rpc('eliminar_tarea', { p_mejora_id: id, p_tarea_id: tareaId }));
}

export function reordenarTareas(id: number, numero: number, ids: number[]) {
  const { ids: limpios } = parse(reordenarSchema, { ids });
  return detalleTras(id, supabase.rpc('reordenar_tareas', { p_mejora_id: id, p_numero: numero, p_ids: limpios }));
}

export function crearColumna(id: number, body: unknown) {
  const datos = parse(crearColumnaSchema, body);
  return detalleTras(
    id,
    supabase.rpc('crear_columna', {
      p_mejora_id: id,
      p_nombre: datos.nombre,
      p_tipo: datos.tipo,
      p_opciones: datos.opciones ?? [],
    }),
  );
}

export function actualizarColumna(id: number, columnaId: number, body: unknown) {
  const datos = parse(actualizarColumnaSchema, body);
  return detalleTras(
    id,
    supabase.rpc('actualizar_columna', { p_mejora_id: id, p_columna_id: columnaId, p_patch: datos }),
  );
}

export function eliminarColumna(id: number, columnaId: number) {
  return detalleTras(id, supabase.rpc('eliminar_columna', { p_mejora_id: id, p_columna_id: columnaId }));
}

export function reordenarColumnas(id: number, ids: number[]) {
  const { ids: limpios } = parse(reordenarSchema, { ids });
  return detalleTras(id, supabase.rpc('reordenar_columnas', { p_mejora_id: id, p_ids: limpios }));
}

export function crearRiesgo(id: number, descripcion: string) {
  const datos = parse(crearRiesgoSchema, { descripcion });
  return detalleTras(id, supabase.rpc('crear_riesgo', { p_mejora_id: id, p_descripcion: datos.descripcion }));
}

export function actualizarRiesgo(id: number, riesgoId: number, body: unknown) {
  const datos = parse(actualizarRiesgoSchema, body);
  return detalleTras(
    id,
    supabase.rpc('actualizar_riesgo', { p_mejora_id: id, p_riesgo_id: riesgoId, p_patch: datos }),
  );
}

export function eliminarRiesgo(id: number, riesgoId: number) {
  return detalleTras(id, supabase.rpc('eliminar_riesgo', { p_mejora_id: id, p_riesgo_id: riesgoId }));
}
