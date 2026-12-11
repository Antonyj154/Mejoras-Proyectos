/**
 * Plantillas para crear mejoras y proyectos. Cada plantilla define:
 *   1) las fases, 2) las columnas personalizadas y 3) si se activan las columnas de gestión
 *   (avance real, avance esperado y desviación).
 * Al crear, la plantilla solo propone la estructura: todo se puede personalizar.
 */
import type { TipoColumna, TipoMejora } from './constants';

export interface FasePlantilla {
  nombre: string;
  descripcion: string;
}
export interface ColumnaPlantilla {
  nombre: string;
  tipo: TipoColumna;
  decimales?: number | null;
  opciones?: { id: string; label: string }[];
}
export interface Plantilla {
  id: TipoMejora;
  nombre: string;
  descripcion: string;
  /** Subtítulo de la claqueta ejecutiva. */
  subtitulo: string;
  fases: FasePlantilla[];
  columnas: ColumnaPlantilla[];
  columnas_gestion: boolean;
}

export const FASES_MGI: FasePlantilla[] = [
  { nombre: 'Objetivo y valor', descripcion: 'Qué problema resuelve y cómo medimos el éxito' },
  { nombre: 'Diseño y estandarización', descripcion: 'Cómo debe operar la solución' },
  { nombre: 'Habilitación y documentación', descripcion: 'Qué debe estar listo para ejecutar' },
  { nombre: 'Implementación y validación', descripcion: 'Qué ya fue probado y aceptado' },
  { nombre: 'Adopción y transición', descripcion: 'Qué tan preparada está la operación' },
  { nombre: 'Resultados y estabilización', descripcion: 'Qué resultados genera y cómo se sostiene' },
];

export const FASES_PROYECTO: FasePlantilla[] = [
  { nombre: 'Inicio', descripcion: 'Alcance, objetivos y aprobación del proyecto' },
  { nombre: 'Planificación', descripcion: 'Cronograma, recursos, presupuesto y riesgos' },
  { nombre: 'Ejecución', descripcion: 'Desarrollo de los entregables' },
  { nombre: 'Seguimiento y control', descripcion: 'Monitoreo del avance, cambios y calidad' },
  { nombre: 'Cierre', descripcion: 'Entrega, aceptación y lecciones aprendidas' },
];

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'mejora',
    nombre: 'Mejora',
    descripcion: 'Las seis fases del Modelo de Gestión de Implementaciones, con columnas de gestión.',
    subtitulo: 'Modelo de Gestión de Implementaciones',
    fases: FASES_MGI,
    columnas: [],
    columnas_gestion: true,
  },
  {
    id: 'proyecto',
    nombre: 'Proyecto',
    descripcion: 'Cinco fases de gestión de proyectos, con columnas de gestión.',
    subtitulo: 'Gestión de proyecto',
    fases: FASES_PROYECTO,
    columnas: [],
    columnas_gestion: true,
  },
  {
    id: 'seguimiento',
    nombre: 'Seguimiento de actividades',
    descripcion: 'Una fase por cada mes del año y una columna «Porcentaje».',
    subtitulo: 'Seguimiento de actividades',
    fases: MESES.map((m) => ({ nombre: m, descripcion: '' })),
    columnas: [{ nombre: 'Porcentaje', tipo: 'porcentaje' }],
    columnas_gestion: false,
  },
  {
    id: 'blanco',
    nombre: 'En blanco',
    descripcion: 'Sin fases ni columnas: defines toda la estructura.',
    subtitulo: 'Gestión de Mejoras y Proyectos',
    fases: [],
    columnas: [],
    columnas_gestion: false,
  },
];

export const plantilla = (id: string): Plantilla => PLANTILLAS.find((p) => p.id === id) ?? PLANTILLAS[3];
