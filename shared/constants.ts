/**
 * Catálogo fijo del Modelo de Gestión de Implementaciones (MGI).
 * Las seis fases son una estructura del sistema: no se crean, renombran,
 * reordenan ni eliminan desde la aplicación.
 */
export const FASES = [
  { numero: 1, nombre: 'Objetivo y valor', descripcion: 'Qué problema resuelve y cómo medimos el éxito', color: 'morado' },
  { numero: 2, nombre: 'Diseño y estandarización', descripcion: 'Cómo debe operar la solución', color: 'celeste' },
  { numero: 3, nombre: 'Habilitación y documentación', descripcion: 'Qué debe estar listo para ejecutar', color: 'magenta' },
  { numero: 4, nombre: 'Implementación y validación', descripcion: 'Qué ya fue probado y aceptado', color: 'azulOscuro' },
  { numero: 5, nombre: 'Adopción y transición', descripcion: 'Qué tan preparada está la operación', color: 'morado' },
  { numero: 6, nombre: 'Resultados y estabilización', descripcion: 'Qué resultados genera y cómo se sostiene', color: 'celeste' },
] as const;

export type NumeroFase = 1 | 2 | 3 | 4 | 5 | 6;
export const NUMEROS_FASE: NumeroFase[] = [1, 2, 3, 4, 5, 6];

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
] as const;
export type TipoColumna = (typeof TIPOS_COLUMNA)[number]['value'];

export const label = <T extends { value: string; label: string }>(list: readonly T[], value: string | null | undefined) =>
  list.find((i) => i.value === value)?.label ?? '';

export const LIMITES = {
  nombre: 200,
  textoCorto: 200,
  textoLargo: 4000,
  opcionesLista: 50,
  columnas: 40,
} as const;
