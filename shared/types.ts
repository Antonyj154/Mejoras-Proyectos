import type { EstadoFase, EstadoMejora, EstadoTarea, NumeroFase, Rol, RolMejora, TipoColumna, TipoMejora } from './constants';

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
  /** Solo tipo «número»: cantidad de decimales (0 = entero). */
  decimales: number | null;
  orden: number;
}

/** Valor tipado de una columna personalizada. `null` = vacío. */
export type ValorColumna = string | number | boolean | null;

export interface Tarea {
  id: number;
  fase_id: number;
  nombre: string;
  estado: EstadoTarea;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  /** Columna de gestión «Avance real» (0–100), editable por el usuario. */
  avance_real: number | null;
  orden: number;
  created_at: string;
  updated_at: string;
  /** columna_id -> valor */
  valores: Record<number, ValorColumna>;
}

export interface Fase {
  id: number;
  mejora_id: number;
  /** Posición de la fase (1, 2, 3…), calculada según su orden. */
  numero: NumeroFase;
  orden: number;
  nombre: string;
  descripcion: string;
  evidencia_avance: string;
  factor_clave_exito: string;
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
  tipo: TipoMejora;
  /** Muestra las columnas de gestión: avance real, avance esperado y desviación. */
  columnas_gestion: boolean;
  created_at: string;
  updated_at: string;
}

/** Rol con que el usuario actual ve una mejora (el administrador ve todas). */
export type MiRol = 'administrador' | RolMejora;

export interface Permisos {
  /** Responsable/administrador: información general, tareas, columnas, equipo y eliminar. */
  editar: boolean;
  /** Colaborador o superior: estados, columnas personalizadas, evidencias, factores clave y riesgos. */
  avance: boolean;
}

export interface Miembro {
  usuario_id: number;
  usuario: string;
  nombre: string;
  rol: RolMejora;
  rol_global: Rol | null;
  activo: boolean;
}

export interface MejoraDetalle {
  mejora: Mejora;
  fases: Fase[];
  columnas: Columna[];
  riesgos: Riesgo[];
  miembros: Miembro[];
  /** Nombres de las personas referidas en columnas «Usuario» (incluye exmiembros). */
  personas: Record<number, string>;
  mi_rol: MiRol;
  permisos: Permisos;
}

/** Promedios de las columnas de gestión (en %). */
export interface MetricasGestion {
  real: number;
  esperado: number | null;
  desviacion: number | null;
  /** Tareas consideradas y tareas con fechas (para el esperado y la desviación). */
  tareas: number;
  con_fechas: number;
}

export interface ResumenFase {
  id: number;
  numero: NumeroFase;
  nombre: string;
  estado: EstadoFase;
  total: number;
  listas: number;
}

export interface MejoraResumen {
  id: number;
  nombre: string;
  tipo: TipoMejora;
  estado: EstadoMejora;
  responsable: string;
  created_at: string;
  updated_at: string;
  total_tareas: number;
  tareas_listas: number;
  /** Tareas no «Lista» cuya fecha de fin ya pasó. */
  tareas_vencidas: number;
  /** Solo si la mejora tiene activas las columnas de gestión. */
  gestion: MetricasGestion | null;
  avance: number;
  riesgos_activos: number;
  fases: ResumenFase[];
  mi_rol: MiRol;
  miembros: { usuario_id: number; nombre: string; rol: RolMejora }[];
}

/* ───────────── Usuarios ───────────── */
export interface Usuario {
  id: number;
  usuario: string;
  primer_nombre: string;
  segundo_nombre: string;
  primer_apellido: string;
  segundo_apellido: string;
  nombre: string;
  rol: Rol | null;
  activo: boolean;
  debe_cambiar_clave: boolean;
  ultimo_acceso: string | null;
  created_at: string;
}

/** Usuario disponible para agregarse a una mejora (lista desplegable). */
export interface UsuarioOpcion {
  id: number;
  usuario: string;
  nombre: string;
  rol: Rol;
}

export interface Sesion {
  usuario: Usuario;
  /** Puede crear mejoras (administrador o responsable). */
  puede_crear_mejoras: boolean;
}

/** Credenciales que se entregan una única vez al registrar o restablecer un usuario. */
export interface Credenciales {
  usuario: string;
  nombre: string;
  clave_temporal: string;
}

/* ───────────── Importación desde Excel ───────────── */
export interface ProblemaImportacion {
  /** Fila de la hoja (como la ve el usuario en Excel); null si es del archivo completo. */
  fila: number | null;
  columna: string | null;
  mensaje: string;
}
export interface ResultadoImportacion {
  /** Filas con datos encontradas en la hoja «Tareas». */
  total: number;
  /** Filas sin errores (las que se importarían). */
  validas: number;
  errores: ProblemaImportacion[];
  /** Avisos que no impiden importar (redondeos, columnas ignoradas, posibles duplicados). */
  avisos: ProblemaImportacion[];
  /** Cuántas tareas irían a cada fase. */
  por_fase: { fase: string; tareas: number }[];
  /** Solo al confirmar: tareas creadas y detalle actualizado. */
  importadas?: number;
  detalle?: MejoraDetalle;
}
