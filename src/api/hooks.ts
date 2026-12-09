import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NumeroFase } from '../../shared/constants';
import type { MejoraDetalle, ValorColumna, Tarea, Columna, Mejora, Fase, Riesgo, OpcionLista } from '../../shared/types';
import { useToast } from '../components/ui/Toast';
import * as datos from './datos';

export const claves = {
  lista: ['mejoras'] as const,
  detalle: (id: number) => ['mejora', id] as const,
};

export const useMejoras = () =>
  useQuery({ queryKey: claves.lista, queryFn: () => datos.listarMejoras() });

export const useMejora = (id: number) =>
  useQuery({ queryKey: claves.detalle(id), queryFn: () => datos.obtenerDetalle(id), enabled: id > 0 });

export function useCrearMejora() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (nombre: string) => datos.crearMejora(nombre),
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
    mutationFn: (id: number) => datos.eliminarMejora(id),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: claves.detalle(id) });
      qc.invalidateQueries({ queryKey: claves.lista });
      toast.ok('Mejora eliminada');
    },
    onError: (e) => toast.error(e.message),
  });
}

type CamposMejora = Partial<Omit<Mejora, 'id' | 'created_at' | 'updated_at'>>;
type CamposTarea = Partial<Pick<Tarea, 'nombre' | 'estado' | 'fecha_inicio' | 'fecha_fin'>> & {
  fase?: NumeroFase;
  valores?: Record<number, ValorColumna>;
};
type CamposColumna = Partial<Pick<Columna, 'nombre' | 'tipo'>> & { opciones?: OpcionLista[] };

/**
 * Todas las mutaciones de una mejora devuelven su detalle completo; se escribe en la caché
 * para que claqueta, tareas e indicadores se actualicen al instante y sin recargar.
 * Opcionalmente se aplica una actualización optimista.
 */
export function useAccionesMejora(id: number) {
  const qc = useQueryClient();
  const toast = useToast();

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
      (v: CamposMejora) => datos.actualizarMejora(id, v),
      (d, v) => ({ ...d, mejora: { ...d.mejora, ...v } }),
    ),
    actualizarFase: m(
      (v: { numero: NumeroFase } & Partial<Pick<Fase, 'evidencia_avance' | 'factor_evidencia'>>) => {
        const { numero, ...resto } = v;
        return datos.actualizarFase(id, numero, resto);
      },
      (d, v) => ({ ...d, fases: d.fases.map((f) => (f.numero === v.numero ? { ...f, ...v } : f)) }),
    ),
    crearTarea: m((v: CamposTarea & { nombre: string; fase: NumeroFase }) => datos.crearTarea(id, v)),
    actualizarTarea: m(
      (v: { tareaId: number } & CamposTarea) => {
        const { tareaId, ...resto } = v;
        return datos.actualizarTarea(id, tareaId, resto);
      },
      (d, v) => {
        const { tareaId, valores, fase, ...resto } = v;
        if (fase !== undefined) return d; // mover de fase: esperar al servidor
        d.fases.forEach((f) =>
          f.tareas.forEach((t, i) => {
            if (t.id === tareaId) f.tareas[i] = { ...t, ...resto, valores: { ...t.valores, ...(valores ?? {}) } };
          }),
        );
        return d;
      },
    ),
    eliminarTarea: m(
      (tareaId: number) => datos.eliminarTarea(id, tareaId),
      (d, tareaId) => ({ ...d, fases: d.fases.map((f) => ({ ...f, tareas: f.tareas.filter((t) => t.id !== tareaId) })) }),
    ),
    reordenarTareas: m(
      (v: { numero: NumeroFase; ids: number[] }) => datos.reordenarTareas(id, v.numero, v.ids),
      (d, v) => ({
        ...d,
        fases: d.fases.map((f) =>
          f.numero !== v.numero
            ? f
            : { ...f, tareas: v.ids.map((tid, i) => ({ ...f.tareas.find((t) => t.id === tid)!, orden: i })) },
        ),
      }),
    ),
    crearColumna: m((v: Required<Pick<CamposColumna, 'nombre' | 'tipo'>> & CamposColumna) => datos.crearColumna(id, v)),
    actualizarColumna: m((v: { columnaId: number } & CamposColumna) => {
      const { columnaId, ...resto } = v;
      return datos.actualizarColumna(id, columnaId, resto);
    }),
    eliminarColumna: m((columnaId: number) => datos.eliminarColumna(id, columnaId)),
    reordenarColumnas: m(
      (ids: number[]) => datos.reordenarColumnas(id, ids),
      (d, ids) => ({ ...d, columnas: ids.map((cid, i) => ({ ...d.columnas.find((c) => c.id === cid)!, orden: i })) }),
    ),
    crearRiesgo: m((descripcion: string) => datos.crearRiesgo(id, descripcion)),
    actualizarRiesgo: m(
      (v: { riesgoId: number } & Partial<Pick<Riesgo, 'descripcion' | 'resuelto'>>) => {
        const { riesgoId, ...resto } = v;
        return datos.actualizarRiesgo(id, riesgoId, resto);
      },
      (d, v) => ({ ...d, riesgos: d.riesgos.map((r) => (r.id === v.riesgoId ? { ...r, ...v } : r)) }),
    ),
    eliminarRiesgo: m(
      (riesgoId: number) => datos.eliminarRiesgo(id, riesgoId),
      (d, riesgoId) => ({ ...d, riesgos: d.riesgos.filter((r) => r.id !== riesgoId) }),
    ),
  };
}

export type AccionesMejora = ReturnType<typeof useAccionesMejora>;
