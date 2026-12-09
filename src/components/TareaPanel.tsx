import { Settings2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ESTADOS_TAREA, FASES, LIMITES, type EstadoTarea, type NumeroFase } from '../../shared/constants';
import type { MejoraDetalle, Tarea, ValorColumna } from '../../shared/types';
import type { AccionesMejora } from '../api/hooks';
import { estiloEstadoTarea } from '../lib/fases';
import { EditorValor } from './CamposPersonalizados';
import { Boton } from './ui/Boton';
import { Panel } from './ui/Modal';
import clsx from 'clsx';

export type EstadoPanel = { modo: 'crear'; fase: NumeroFase } | { modo: 'editar'; tarea: Tarea } | null;

interface Borrador {
  nombre: string;
  estado: EstadoTarea;
  fecha_inicio: string;
  fecha_fin: string;
  fase: NumeroFase;
  valores: Record<number, ValorColumna>;
}

export function TareaPanel({
  estado,
  onClose,
  detalle,
  acciones,
  onEliminar,
  abrirColumnas,
}: {
  estado: EstadoPanel;
  onClose: () => void;
  detalle: MejoraDetalle;
  acciones: AccionesMejora;
  onEliminar: (t: Tarea) => void;
  abrirColumnas: () => void;
}) {
  const [b, setB] = useState<Borrador | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (!estado) return setB(null);
    if (estado.modo === 'crear') {
      setB({ nombre: '', estado: 'pendiente', fecha_inicio: '', fecha_fin: '', fase: estado.fase, valores: {} });
    } else {
      const t = estado.tarea;
      setB({ nombre: t.nombre, estado: t.estado, fecha_inicio: t.fecha_inicio ?? '', fecha_fin: t.fecha_fin ?? '', fase: t.fase, valores: { ...t.valores } });
    }
  }, [estado]);

  if (!estado || !b) return null;
  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB((x) => (x ? { ...x, [k]: v } : x));
  const pendiente = acciones.crearTarea.isPending || acciones.actualizarTarea.isPending;

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!b.nombre.trim()) return setError('El nombre de la tarea es obligatorio.');
    if (b.fecha_inicio && b.fecha_fin && b.fecha_fin < b.fecha_inicio) return setError('La fecha de fin no puede ser anterior a la fecha de inicio.');
    const datos = {
      nombre: b.nombre.trim(),
      estado: b.estado,
      fecha_inicio: b.fecha_inicio || null,
      fecha_fin: b.fecha_fin || null,
      fase: b.fase,
      valores: Object.fromEntries(detalle.columnas.map((c) => [c.id, b.valores[c.id] ?? null])),
    };
    if (estado.modo === 'crear') acciones.crearTarea.mutate(datos, { onSuccess: onClose, onError: (e) => setError(e.message) });
    else acciones.actualizarTarea.mutate({ tareaId: estado.tarea.id, ...datos }, { onSuccess: onClose, onError: (e) => setError(e.message) });
  };

  const fase = FASES[b.fase - 1];
  return (
    <Panel
      abierto
      onClose={onClose}
      ancho="max-w-[520px]"
      subtitulo={`${detalle.mejora.nombre} · Fase ${fase.numero}: ${fase.nombre}`}
      titulo={estado.modo === 'crear' ? 'Nueva tarea' : 'Editar tarea'}
      pie={
        <>
          {estado.modo === 'editar' && (
            <Boton variante="fantasma" className="mr-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => onEliminar(estado.tarea)}>
              <Trash2 className="size-4" /> Eliminar
            </Boton>
          )}
          <Boton onClick={onClose}>Cancelar</Boton>
          <Boton variante="primario" type="submit" form="form-tarea" disabled={pendiente || !b.nombre.trim()}>
            {estado.modo === 'crear' ? 'Crear tarea' : 'Guardar cambios'}
          </Boton>
        </>
      }
    >
      <form id="form-tarea" noValidate onSubmit={guardar} className="flex flex-col gap-5">
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <div>
          <label className="etiqueta" htmlFor="t-nombre">Nombre de la tarea *</label>
          <textarea
            id="t-nombre"
            autoFocus
            rows={2}
            maxLength={LIMITES.nombre}
            className="input resize-none text-base font-semibold"
            value={b.nombre}
            onChange={(e) => set('nombre', e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), (e.currentTarget.form as HTMLFormElement).requestSubmit())}
          />
        </div>

        <div>
          <span className="etiqueta">Estado</span>
          <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Estado de la tarea">
            {ESTADOS_TAREA.map((e) => (
              <button
                key={e.value}
                type="button"
                role="radio"
                aria-checked={b.estado === e.value}
                onClick={() => set('estado', e.value)}
                className={clsx(
                  'flex h-10 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold ring-1 transition',
                  b.estado === e.value ? clsx(estiloEstadoTarea[e.value].pill, 'ring-2') : 'bg-white text-tenue ring-linea hover:bg-slate-50',
                )}
              >
                <span className={clsx('size-2 rounded-full', estiloEstadoTarea[e.value].punto)} />
                {e.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="etiqueta" htmlFor="t-ini">Fecha de inicio</label>
            <input id="t-ini" type="date" className="input" value={b.fecha_inicio} max={b.fecha_fin || undefined} onChange={(e) => set('fecha_inicio', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="t-fin">Fecha de fin</label>
            <input id="t-fin" type="date" className="input" value={b.fecha_fin} min={b.fecha_inicio || undefined} onChange={(e) => set('fecha_fin', e.target.value)} />
          </div>
        </div>

        <div>
          <label className="etiqueta" htmlFor="t-fase">Fase</label>
          <select id="t-fase" className="input" value={b.fase} onChange={(e) => set('fase', Number(e.target.value) as NumeroFase)}>
            {FASES.map((f) => (
              <option key={f.numero} value={f.numero}>{f.numero}. {f.nombre}</option>
            ))}
          </select>
        </div>

        <div className="border-t border-linea pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-bold tracking-wide text-azul-oscuro uppercase">Campos personalizados</h3>
            <button type="button" className="flex items-center gap-1 text-[13px] font-semibold text-azul hover:underline" onClick={abrirColumnas}>
              <Settings2 className="size-3.5" /> Configurar columnas
            </button>
          </div>
          {detalle.columnas.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-3 py-3 text-[13px] text-tenue">Esta mejora aún no tiene columnas personalizadas.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {detalle.columnas.map((c) => (
                <div key={c.id}>
                  <label className="etiqueta" htmlFor={`cp-${c.id}`}>{c.nombre}</label>
                  <EditorValor id={`cp-${c.id}`} col={c} valor={b.valores[c.id]} onCambiar={(v) => set('valores', { ...b.valores, [c.id]: v })} />
                </div>
              ))}
            </div>
          )}
        </div>
      </form>
    </Panel>
  );
}
