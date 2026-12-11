/**
 * Reglas de negocio derivadas (se usan en el servidor y en el cliente).
 * Nada de lo que se calcula aquí se almacena: siempre se deriva de las tareas.
 */
import type { EstadoFase } from './constants';
import type { Columna, Fase, MejoraDetalle, MetricasGestion, Tarea, ValorColumna } from './types';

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

/** Devuelve la columna usada como "Responsable" en Próximos pasos. */
export function columnaResponsable(detalle: Pick<MejoraDetalle, 'mejora' | 'columnas'>): Columna | null {
  const { mejora, columnas } = detalle;
  return columnas.find((c) => c.id === mejora.columna_responsable_id) ?? null;
}

const fmtMoneda = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 1234.5 → "$1,234.50" (dólares, 2 decimales). */
export const formatoMoneda = (n: number) => fmtMoneda.format(n);
/** Número con la cantidad de decimales de la columna (separador de miles). */
export const formatoNumero = (n: number, decimales: number | null | undefined) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: decimales ?? 0, maximumFractionDigits: decimales ?? 0 }).format(n);

export function valorComoTexto(col: Columna, valor: ValorColumna | undefined, personas?: Record<number, string>): string {
  if (valor === null || valor === undefined || valor === '') return '';
  switch (col.tipo) {
    case 'usuario':
      return personas?.[Number(valor)] ?? '';
    case 'moneda':
      return formatoMoneda(Number(valor));
    case 'numero':
      return formatoNumero(Number(valor), col.decimales);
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
  fase: Pick<Fase, 'id' | 'numero' | 'nombre'>;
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
        fase: { id: fase.id, numero: fase.numero, nombre: fase.nombre },
        responsable: colResp ? valorComoTexto(colResp, tarea.valores[colResp.id], detalle.personas) : '',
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

/* ───────────── Columnas de gestión y vencimientos ───────────── */
const diaUTC = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, d) / 86400000;
};

/**
 * Avance esperado de una tarea a la fecha `hoy` (AAAA-MM-DD): proporción de días transcurridos,
 * contando el día de inicio y el día de hoy. Ej.: del 1 al 30 de noviembre, el 15 → 15/30 = 50 %.
 * Antes del inicio = 0 %; desde la fecha de fin = 100 %. Sin ambas fechas → null.
 */
export function avanceEsperado(t: Pick<Tarea, 'fecha_inicio' | 'fecha_fin'>, hoy: string): number | null {
  if (!t.fecha_inicio || !t.fecha_fin) return null;
  const ini = diaUTC(t.fecha_inicio);
  const fin = diaUTC(t.fecha_fin);
  const h = diaUTC(hoy);
  if (h < ini) return 0;
  if (h >= fin) return 100;
  return Math.round(((h - ini + 1) / (fin - ini + 1)) * 100);
}

/** Desviación = avance esperado − avance real (sin avance real = 0 %). Si es negativa, 0. */
export function desviacion(t: Pick<Tarea, 'fecha_inicio' | 'fecha_fin' | 'avance_real'>, hoy: string): number | null {
  const esp = avanceEsperado(t, hoy);
  if (esp === null) return null;
  return Math.max(0, esp - (t.avance_real ?? 0));
}

const promedio = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/**
 * Promedios de gestión de un conjunto de tareas (una fase o toda la mejora/proyecto).
 * Avance real: promedio de todas las tareas (sin valor = 0 %).
 * Avance esperado y desviación: promedio de las tareas que tienen fecha de inicio y de fin.
 */
export function metricasGestion(tareas: Pick<Tarea, 'fecha_inicio' | 'fecha_fin' | 'avance_real'>[], hoy: string): MetricasGestion {
  const conFechas = tareas.filter((t) => t.fecha_inicio && t.fecha_fin);
  return {
    real: promedio(tareas.map((t) => t.avance_real ?? 0)),
    esperado: conFechas.length ? promedio(conFechas.map((t) => avanceEsperado(t, hoy)!)) : null,
    desviacion: conFechas.length ? promedio(conFechas.map((t) => desviacion(t, hoy)!)) : null,
    tareas: tareas.length,
    con_fechas: conFechas.length,
  };
}

/** Tarea vencida: no está «Lista» y su fecha de fin ya pasó. */
export const estaVencida = (t: Pick<Tarea, 'estado' | 'fecha_fin'>, hoy: string) => t.estado !== 'lista' && !!t.fecha_fin && t.fecha_fin < hoy;
