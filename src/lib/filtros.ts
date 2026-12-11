import { ESTADOS_TAREA, type EstadoTarea } from '../../shared/constants';
import { avanceEsperado, desviacion, estaVencida } from '../../shared/logic';
import type { Columna, Tarea, ValorColumna } from '../../shared/types';

/** Filtros de la pantalla de tareas (se guardan en la URL para poder compartirlos y volver atrás). */
export interface Filtros {
  q: string;
  estado: EstadoTarea | '';
  vencidas: boolean;
  ini_desde: string;
  ini_hasta: string;
  fin_desde: string;
  fin_hasta: string;
}
export type Direccion = 'asc' | 'desc';
export interface Orden {
  clave: string;
  dir: Direccion;
}

const CLAVES_FILTRO = ['q', 'estado', 'vencidas', 'ini_desde', 'ini_hasta', 'fin_desde', 'fin_hasta'] as const;

export function leerFiltros(p: URLSearchParams): Filtros {
  const estado = p.get('estado') ?? '';
  return {
    q: p.get('q') ?? '',
    estado: ESTADOS_TAREA.some((e) => e.value === estado) ? (estado as EstadoTarea) : '',
    vencidas: p.get('vencidas') === '1',
    ini_desde: p.get('ini_desde') ?? '',
    ini_hasta: p.get('ini_hasta') ?? '',
    fin_desde: p.get('fin_desde') ?? '',
    fin_hasta: p.get('fin_hasta') ?? '',
  };
}
export const hayFiltros = (f: Filtros) => !!(f.q.trim() || f.estado || f.vencidas || f.ini_desde || f.ini_hasta || f.fin_desde || f.fin_hasta);
export const quitarFiltros = (p: URLSearchParams) => {
  const n = new URLSearchParams(p);
  CLAVES_FILTRO.forEach((k) => n.delete(k));
  return n;
};

export function leerOrden(p: URLSearchParams): Orden | null {
  const clave = p.get('orden');
  return clave ? { clave, dir: p.get('dir') === 'desc' ? 'desc' : 'asc' } : null;
}

/** Sin tildes y en minúsculas, para buscar «implementacion» y encontrar «Implementación». */
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filtrarTareas(tareas: Tarea[], f: Filtros, hoy: string): Tarea[] {
  const q = normalizar(f.q.trim());
  return tareas.filter((t) => {
    if (q && !normalizar(t.nombre).includes(q)) return false;
    if (f.estado && t.estado !== f.estado) return false;
    if (f.vencidas && !estaVencida(t, hoy)) return false;
    if ((f.ini_desde || f.ini_hasta) && !t.fecha_inicio) return false;
    if (f.ini_desde && t.fecha_inicio! < f.ini_desde) return false;
    if (f.ini_hasta && t.fecha_inicio! > f.ini_hasta) return false;
    if ((f.fin_desde || f.fin_hasta) && !t.fecha_fin) return false;
    if (f.fin_desde && t.fecha_fin! < f.fin_desde) return false;
    if (f.fin_hasta && t.fecha_fin! > f.fin_hasta) return false;
    return true;
  });
}

/** Columnas por las que se puede ordenar, en el mismo orden en que aparecen en la tabla. */
export function opcionesOrden(columnas: Columna[], gestion: boolean, conFase: boolean): { clave: string; nombre: string }[] {
  return [
    { clave: 'nombre', nombre: 'Tarea' },
    ...(conFase ? [{ clave: 'fase', nombre: 'Fase' }] : []),
    { clave: 'estado', nombre: 'Estado' },
    { clave: 'fecha_inicio', nombre: 'Fecha inicio' },
    { clave: 'fecha_fin', nombre: 'Fecha fin' },
    ...columnas.map((c) => ({ clave: `c${c.id}`, nombre: c.nombre })),
    ...(gestion
      ? [
          { clave: 'avance_real', nombre: 'Avance real' },
          { clave: 'avance_esperado', nombre: 'Avance esperado' },
          { clave: 'desviacion', nombre: 'Desviación' },
        ]
      : []),
  ];
}

type Clave = string | number | boolean | null;

function valorOrden(t: Tarea, clave: string, ctx: { columnas: Columna[]; personas: Record<number, string>; hoy: string; posicionFase: Record<number, number> }): Clave {
  switch (clave) {
    case 'nombre':
      return normalizar(t.nombre);
    case 'fase':
      return ctx.posicionFase[t.fase_id] ?? null;
    case 'estado':
      return ESTADOS_TAREA.findIndex((e) => e.value === t.estado);
    case 'fecha_inicio':
      return t.fecha_inicio;
    case 'fecha_fin':
      return t.fecha_fin;
    case 'avance_real':
      return t.avance_real ?? 0;
    case 'avance_esperado':
      return avanceEsperado(t, ctx.hoy);
    case 'desviacion':
      return desviacion(t, ctx.hoy);
  }
  const col = ctx.columnas.find((c) => `c${c.id}` === clave);
  if (!col) return null;
  const v: ValorColumna | undefined = t.valores[col.id];
  if (v === null || v === undefined || v === '') return null;
  switch (col.tipo) {
    case 'lista': {
      const i = col.opciones.findIndex((o) => o.id === v);
      return i < 0 ? null : i;
    }
    case 'usuario':
      return normalizar(ctx.personas[Number(v)] ?? '');
    case 'texto':
      return normalizar(String(v));
    case 'check':
      return v === true;
    default:
      return v;
  }
}

/** Ordena una copia de las tareas. Los vacíos van siempre al final. */
export function ordenarTareas(
  tareas: Tarea[],
  orden: Orden | null,
  ctx: { columnas: Columna[]; personas: Record<number, string>; hoy: string; posicionFase: Record<number, number> },
): Tarea[] {
  if (!orden) return tareas;
  const signo = orden.dir === 'asc' ? 1 : -1;
  return tareas
    .map((t, i) => ({ t, i, v: valorOrden(t, orden.clave, ctx) }))
    .sort((a, b) => {
      if (a.v === null && b.v === null) return a.i - b.i;
      if (a.v === null) return 1;
      if (b.v === null) return -1;
      const c = typeof a.v === 'string' && typeof b.v === 'string' ? a.v.localeCompare(b.v, 'es') : Number(a.v) - Number(b.v);
      return c !== 0 ? c * signo : a.i - b.i;
    })
    .map((x) => x.t);
}
