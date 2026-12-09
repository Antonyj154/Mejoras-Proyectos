import type { EstadoFase, EstadoMejora, EstadoTarea, NumeroFase, TipoColumna } from './constants';

export interface OpcionLista {
  id: string;
  label: string;
}

export interface Columna {
  id: number;
  mejora_id: number;
  nombre: string;
  tipo: TipoColumna;
  opciones: OpcionLista[];
  orden: number;
}

/** Valor tipado de una columna personalizada. `null` = vacío. */
export type ValorColumna = string | number | boolean | null;

export interface Tarea {
  id: number;
  fase_id: number;
  fase: NumeroFase;
  nombre: string;
  estado: EstadoTarea;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  orden: number;
  created_at: string;
  updated_at: string;
  /** columna_id -> valor */
  valores: Record<number, ValorColumna>;
}

export interface Fase {
  id: number;
  mejora_id: number;
  numero: NumeroFase;
  nombre: string;
  descripcion: string;
  evidencia_avance: string;
  factor_evidencia: string;
  tareas: Tarea[];
}

export interface Riesgo {
  id: number;
  mejora_id: number;
  descripcion: string;
  resuelto: boolean;
  orden: number;
  created_at: string;
}

export interface Mejora {
  id: number;
  nombre: string;
  responsable: string;
  dueno_proceso: string;
  fecha_corte: string | null;
  objetivo: string;
  indicador_exito: string;
  estado: EstadoMejora;
  criterio_exito: string;
  columna_responsable_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface MejoraDetalle {
  mejora: Mejora;
  fases: Fase[];
  columnas: Columna[];
  riesgos: Riesgo[];
}

export interface ResumenFase {
  numero: NumeroFase;
  estado: EstadoFase;
  total: number;
  listas: number;
}

export interface MejoraResumen {
  id: number;
  nombre: string;
  estado: EstadoMejora;
  responsable: string;
  created_at: string;
  updated_at: string;
  total_tareas: number;
  tareas_listas: number;
  avance: number;
  riesgos_activos: number;
  fases: ResumenFase[];
}
