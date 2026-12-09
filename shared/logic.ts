/**
 * Reglas de negocio derivadas (se usan en el servidor y en el cliente).
 * Nada de lo que se calcula aquí se almacena: siempre se deriva de las tareas.
 */
import type { EstadoFase, NumeroFase } from './constants';
import { FASES } from './constants';
import type { Columna, Fase, MejoraDetalle, Tarea, ValorColumna } from './types';

type TareaMin = Pick<Tarea, 'estado' | 'fecha_inicio' | 'fecha_fin' | 'orden'>;

/** Sin iniciar: sin tareas o ninguna iniciada. Completada: todas "Lista". En curso: el resto. */
export function estadoFase(tareas: Pick<Tarea, 'estado'>[]): EstadoFase {
  if (tareas.length === 0) return 'sin_iniciar';
  if (tareas.every((t) => t.estado === 'lista')) return 'completada';
  if (tareas.every((t) => t.estado === 'pendiente')) return 'sin_iniciar';
  return 'en_curso';
}

export interface FechasFase {
  inicio: string | null;
  fin: string | null;
  /** true si alguna tarea tiene fechas fuera del rango calculado (revisar el orden). */
  fueraDeRango: boolean;
}

/** Inicio = fecha de inicio de la primera tarea; fin = fecha de fin de la última (según el orden de la lista). */
export function fechasFase(tareas: TareaMin[]): FechasFase {
  const ordenadas = [...tareas].sort((a, b) => a.orden - b.orden);
  if (ordenadas.length === 0) return { inicio: null, fin: null, fueraDeRango: false };
  const inicio = ordenadas[0].fecha_inicio ?? null;
  const fin = ordenadas[ordenadas.length - 1].fecha_fin ?? null;
  const fueraDeRango = ordenadas.some((t) => {
    const fechas = [t.fecha_inicio, t.fecha_fin].filter(Boolean) as string[];
    return fechas.some((f) => (inicio && f < inicio) || (fin && f > fin));
  });
  return { inicio, fin, fueraDeRango };
}

export function progreso(tareas: Pick<Tarea, 'estado'>[]) {
  const total = tareas.length;
  const listas = tareas.filter((t) => t.estado === 'lista').length;
  return { total, listas, pct: total ? Math.round((listas / total) * 100) : 0 };
}

export function infoFase(numero: NumeroFase) {
  return FASES[numero - 1];
}

/** Devuelve la columna usada como "Responsable" en Próximos pasos. */
export function columnaResponsable(detalle: Pick<MejoraDetalle, 'mejora' | 'columnas'>): Columna | null {
  const { mejora, columnas } = detalle;
  return columnas.find((c) => c.id === mejora.columna_responsable_id) ?? null;
}

export function valorComoTexto(col: Columna, valor: ValorColumna | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '';
  switch (col.tipo) {
    case 'lista':
      return col.opciones.find((o) => o.id === valor)?.label ?? '';
    case 'check':
      return valor ? 'Sí' : 'No';
    case 'porcentaje':
      return `${valor} %`;
    case 'duracion':
      return `${valor} ${Number(valor) === 1 ? 'día' : 'días'}`;
    default:
      return String(valor);
  }
}

export interface ProximoPaso {
  tarea: Tarea;
  fase: Pick<Fase, 'numero' | 'nombre'>;
  responsable: string;
  fecha_fin: string;
}

/** Tareas no "Lista" con fecha de fin, ordenadas de la más próxima a la más lejana. */
export function proximosPasos(detalle: MejoraDetalle): ProximoPaso[] {
  const colResp = columnaResponsable(detalle);
  const pasos: ProximoPaso[] = [];
  for (const fase of detalle.fases) {
    for (const tarea of fase.tareas) {
      if (tarea.estado === 'lista' || !tarea.fecha_fin) continue;
      pasos.push({
        tarea,
        fase: { numero: fase.numero, nombre: fase.nombre },
        responsable: colResp ? valorComoTexto(colResp, tarea.valores[colResp.id]) : '',
        fecha_fin: tarea.fecha_fin,
      });
    }
  }
  return pasos.sort(
    (a, b) =>
      a.fecha_fin.localeCompare(b.fecha_fin) || a.fase.numero - b.fase.numero || a.tarea.orden - b.tarea.orden,
  );
}

export const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;
export function esFechaValida(v: unknown): v is string {
  if (typeof v !== 'string' || !ES_FECHA.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
