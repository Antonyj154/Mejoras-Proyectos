/** Nombre del portal. */
export const NOMBRE_PORTAL = 'Gestión de Mejoras y Proyectos';

/** Posición de una fase dentro de su mejora/proyecto (1, 2, 3…). */
export type NumeroFase = number;

/** Tipo de mejora/proyecto = plantilla con la que se creó. */
export const TIPOS_MEJORA = [
  { value: 'mejora', label: 'Mejora' },
  { value: 'proyecto', label: 'Proyecto' },
  { value: 'seguimiento', label: 'Seguimiento de actividades' },
  { value: 'blanco', label: 'Personalizado' },
] as const;
export type TipoMejora = (typeof TIPOS_MEJORA)[number]['value'];

export const ESTADOS_MEJORA = [
  { value: 'en_diseno', label: 'En diseño' },
  { value: 'en_implementacion', label: 'En implementación' },
  { value: 'estabilizada', label: 'Estabilizada' },
] as const;
export type EstadoMejora = (typeof ESTADOS_MEJORA)[number]['value'];

export const ESTADOS_TAREA = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'en_curso', label: 'En curso' },
  { value: 'bloqueada', label: 'Bloqueada' },
  { value: 'lista', label: 'Lista' },
] as const;
export type EstadoTarea = (typeof ESTADOS_TAREA)[number]['value'];

export const ESTADOS_FASE = [
  { value: 'sin_iniciar', label: 'Sin iniciar' },
  { value: 'en_curso', label: 'En curso' },
  { value: 'completada', label: 'Completada' },
] as const;
export type EstadoFase = (typeof ESTADOS_FASE)[number]['value'];

export const TIPOS_COLUMNA = [
  { value: 'texto', label: 'Texto', ayuda: 'Texto libre' },
  { value: 'fecha', label: 'Fecha', ayuda: 'Selector de fecha' },
  { value: 'duracion', label: 'Duración', ayuda: 'Número de días' },
  { value: 'lista', label: 'Lista desplegable', ayuda: 'Opciones definidas por ti' },
  { value: 'check', label: 'Check', ayuda: 'Verdadero / falso' },
  { value: 'porcentaje', label: 'Porcentaje de avance', ayuda: 'Valor entre 0 % y 100 %' },
  { value: 'moneda', label: 'Moneda', ayuda: 'Dólares con 2 decimales' },
  { value: 'numero', label: 'Número', ayuda: 'Con o sin decimales' },
  { value: 'usuario', label: 'Usuario', ayuda: 'Persona del equipo' },
] as const;
export type TipoColumna = (typeof TIPOS_COLUMNA)[number]['value'];

export const label = <T extends { value: string; label: string }>(list: readonly T[], value: string | null | undefined) =>
  list.find((i) => i.value === value)?.label ?? '';

/** Tamaño máximo del Excel a importar (3 MB). */
export const TAMANO_MAXIMO_EXCEL = 3 * 1024 * 1024;

export const LIMITES = {
  nombre: 200,
  textoCorto: 200,
  textoLargo: 4000,
  opcionesLista: 50,
  columnas: 40,
  fases: 30,
} as const;

/** Tipos de columna que pueden usarse como «Responsable» en Próximos pasos. */
export const TIPOS_RESPONSABLE: readonly string[] = ['texto', 'lista', 'usuario'];

/* ───────────── Usuarios y roles ───────────── */
export const ROLES = [
  { value: 'administrador', label: 'Administrador', descripcion: 'Administra usuarios y roles. Acceso total a todas las mejoras.' },
  { value: 'responsable', label: 'Responsable', descripcion: 'Crea, edita y elimina mejoras y tareas.' },
  { value: 'colaborador', label: 'Colaborador', descripcion: 'Cambia estados, columnas personalizadas, evidencias y riesgos.' },
  { value: 'observador', label: 'Observador', descripcion: 'Consulta las mejoras en las que está agregado.' },
] as const;
export type Rol = (typeof ROLES)[number]['value'];

/** Roles que se pueden tener dentro de una mejora. */
export const ROLES_MEJORA = ROLES.filter((r) => r.value !== 'administrador') as unknown as readonly {
  value: RolMejora;
  label: string;
  descripcion: string;
}[];
export type RolMejora = Exclude<Rol, 'administrador'>;

const NIVEL: Record<Rol, number> = { observador: 1, colaborador: 2, responsable: 3, administrador: 4 };
export const nivelRol = (r: Rol | null | undefined) => (r ? NIVEL[r] : 0);

/** Rol máximo que un usuario puede tener dentro de una mejora según su rol global. */
export function rolMaximoEnMejora(rolGlobal: Rol | null): RolMejora | null {
  if (!rolGlobal) return null;
  return rolGlobal === 'administrador' ? 'responsable' : rolGlobal;
}
export function rolesMejoraPermitidos(rolGlobal: Rol | null): RolMejora[] {
  const max = nivelRol(rolMaximoEnMejora(rolGlobal));
  return ROLES_MEJORA.filter((r) => nivelRol(r.value) <= max).map((r) => r.value);
}
