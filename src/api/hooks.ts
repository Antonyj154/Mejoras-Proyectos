import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RolMejora, TipoMejora } from '../../shared/constants';
import type { MejoraDetalle, MejoraResumen, ValorColumna, Tarea, Columna, Mejora, Fase, Riesgo, OpcionLista } from '../../shared/types';
import { useToast } from '../components/ui/Toast';
import { hoyISO } from '../lib/formato';
import { http } from './http';

export interface MiembroEntrada {
  usuario_id: number;
  rol: RolMejora;
}

export const claves = {
  lista: ['mejoras'] as const,
  detalle: (id: number) => ['mejora', id] as const,
};

/** La fecha de hoy del navegador se envía para calcular vencidas y avance esperado en su zona horaria. */
export const useMejoras = () =>
  useQuery({ queryKey: [...claves.lista, hoyISO()], queryFn: () => http<MejoraResumen[]>('GET', `/mejoras?hoy=${hoyISO()}`) });

export interface NuevaFase {
  id?: number;
  nombre: string;
  descripcion: string;
}
export interface NuevaColumna {
  nombre: string;
  tipo: Columna['tipo'];
  opciones?: OpcionLista[];
  decimales?: number | null;
}
export interface DatosNuevaMejora {
  nombre: string;
  tipo: TipoMejora;
  fases: NuevaFase[];
  columnas: NuevaColumna[];
  columnas_gestion: boolean;
  miembros?: MiembroEntrada[];
}

export const useMejora = (id: number) =>
  useQuery({ queryKey: claves.detalle(id), queryFn: () => http<MejoraDetalle>('GET', `/mejoras/${id}`), enabled: id > 0 });

export function useCrearMejora() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (v: DatosNuevaMejora) => http<MejoraDetalle>('POST', '/mejoras', v),
    onSuccess: (d) => {
      qc.setQueryData(claves.detalle(d.mejora.id), d);
      qc.invalidateQueries({ queryKey: claves.lista });
    },
    onError: (e) => toast.error(e.message),
  });
}

export function useEliminarMejora() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => http<void>('DELETE', `/mejoras/${id}`),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: claves.detalle(id) });
      qc.invalidateQueries({ queryKey: claves.lista });
      toast.ok('Mejora eliminada');
    },
    onError: (e) => toast.error(e.message),
  });
}

type CamposMejora = Partial<Omit<Mejora, 'id' | 'created_at' | 'updated_at'>>;
type CamposTarea = Partial<Pick<Tarea, 'nombre' | 'estado' | 'fecha_inicio' | 'fecha_fin' | 'avance_real' | 'fase_id'>> & {
  valores?: Record<number, ValorColumna>;
};
type CamposColumna = Partial<Pick<Columna, 'nombre' | 'tipo' | 'decimales'>> & { opciones?: OpcionLista[] };

/**
 * Todas las mutaciones de una mejora devuelven su detalle completo; se escribe en la caché
 * para que claqueta, tareas e indicadores se actualicen al instante y sin recargar.
 * Opcionalmente se aplica una actualización optimista.
 */
export function useAccionesMejora(id: number) {
  const qc = useQueryClient();
  const toast = useToast();
  const base = `/mejoras/${id}`;

  const m = <V,>(fn: (v: V) => Promise<MejoraDetalle>, optimista?: (d: MejoraDetalle, v: V) => MejoraDetalle) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({
      mutationFn: fn,
      onMutate: async (v: V) => {
        if (!optimista) return;
        await qc.cancelQueries({ queryKey: claves.detalle(id) });
        const previo = qc.getQueryData<MejoraDetalle>(claves.detalle(id));
        if (previo) qc.setQueryData(claves.detalle(id), optimista(structuredClone(previo), v));
        return { previo };
      },
      onSuccess: (d) => {
        qc.setQueryData(claves.detalle(id), d);
        qc.invalidateQueries({ queryKey: claves.lista });
      },
      onError: (e, _v, ctx) => {
        if (ctx && (ctx as { previo?: MejoraDetalle }).previo) qc.setQueryData(claves.detalle(id), (ctx as { previo: MejoraDetalle }).previo);
        toast.error(e.message);
      },
    });

  return {
    actualizarMejora: m(
      (v: CamposMejora) => http<MejoraDetalle>('PATCH', base, v),
      (d, v) => ({ ...d, mejora: { ...d.mejora, ...v } }),
    ),
    actualizarFase: m(
      (v: { faseId: number } & Partial<Pick<Fase, 'evidencia_avance' | 'factor_clave_exito'>>) => {
        const { faseId, ...resto } = v;
        return http<MejoraDetalle>('PATCH', `${base}/fases/${faseId}`, resto);
      },
      (d, v) => {
        const { faseId, ...resto } = v;
        return { ...d, fases: d.fases.map((f) => (f.id === faseId ? { ...f, ...resto } : f)) };
      },
    ),
    /** Crear, renombrar, reordenar y eliminar fases en una sola operación. */
    estructurarFases: m((fases: NuevaFase[]) => http<MejoraDetalle>('PUT', `${base}/fases`, { fases })),
    crearTarea: m((v: CamposTarea & { nombre: string; fase_id: number }) => http<MejoraDetalle>('POST', `${base}/tareas`, v)),
    actualizarTarea: m(
      (v: { tareaId: number } & CamposTarea) => {
        const { tareaId, ...resto } = v;
        return http<MejoraDetalle>('PATCH', `${base}/tareas/${tareaId}`, resto);
      },
      (d, v) => {
        const { tareaId, valores, fase_id, ...resto } = v;
        if (fase_id !== undefined) return d; // mover de fase: esperar al servidor
        d.fases.forEach((f) =>
          f.tareas.forEach((t, i) => {
            if (t.id === tareaId) f.tareas[i] = { ...t, ...resto, valores: { ...t.valores, ...(valores ?? {}) } };
          }),
        );
        return d;
      },
    ),
    eliminarTarea: m(
      (tareaId: number) => http<MejoraDetalle>('DELETE', `${base}/tareas/${tareaId}`),
      (d, tareaId) => ({ ...d, fases: d.fases.map((f) => ({ ...f, tareas: f.tareas.filter((t) => t.id !== tareaId) })) }),
    ),
    reordenarTareas: m(
      (v: { faseId: number; ids: number[] }) => http<MejoraDetalle>('PUT', `${base}/fases/${v.faseId}/orden`, { ids: v.ids }),
      (d, v) => ({
        ...d,
        fases: d.fases.map((f) =>
          f.id !== v.faseId
            ? f
            : { ...f, tareas: v.ids.map((tid, i) => ({ ...f.tareas.find((t) => t.id === tid)!, orden: i })) },
        ),
      }),
    ),
    crearColumna: m((v: Required<Pick<CamposColumna, 'nombre' | 'tipo'>> & CamposColumna) =>
      http<MejoraDetalle>('POST', `${base}/columnas`, v),
    ),
    actualizarColumna: m((v: { columnaId: number } & CamposColumna) => {
      const { columnaId, ...resto } = v;
      return http<MejoraDetalle>('PATCH', `${base}/columnas/${columnaId}`, resto);
    }),
    eliminarColumna: m((columnaId: number) => http<MejoraDetalle>('DELETE', `${base}/columnas/${columnaId}`)),
    reordenarColumnas: m(
      (ids: number[]) => http<MejoraDetalle>('PUT', `${base}/columnas/orden`, { ids }),
      (d, ids) => ({ ...d, columnas: ids.map((cid, i) => ({ ...d.columnas.find((c) => c.id === cid)!, orden: i })) }),
    ),
    establecerMiembros: useMutation({
      mutationFn: (miembros: MiembroEntrada[]) => http<MejoraDetalle | null>('PUT', `${base}/miembros`, { miembros }),
      onSuccess: (d) => {
        if (d) qc.setQueryData(claves.detalle(id), d);
        else qc.removeQueries({ queryKey: claves.detalle(id) });
        qc.invalidateQueries({ queryKey: claves.lista });
      },
      onError: (e) => toast.error(e.message),
    }),
    crearRiesgo: m((descripcion: string) => http<MejoraDetalle>('POST', `${base}/riesgos`, { descripcion })),
    actualizarRiesgo: m(
      (v: { riesgoId: number } & Partial<Pick<Riesgo, 'descripcion' | 'resuelto'>>) => {
        const { riesgoId, ...resto } = v;
        return http<MejoraDetalle>('PATCH', `${base}/riesgos/${riesgoId}`, resto);
      },
      (d, v) => ({ ...d, riesgos: d.riesgos.map((r) => (r.id === v.riesgoId ? { ...r, ...v } : r)) }),
    ),
    eliminarRiesgo: m(
      (riesgoId: number) => http<MejoraDetalle>('DELETE', `${base}/riesgos/${riesgoId}`),
      (d, riesgoId) => ({ ...d, riesgos: d.riesgos.filter((r) => r.id !== riesgoId) }),
    ),
  };
}

export type AccionesMejora = ReturnType<typeof useAccionesMejora>;
