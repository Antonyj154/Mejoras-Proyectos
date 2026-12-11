import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, BarChart3, Calendar, CheckSquare, ChevronDown, ChevronUp, CircleDollarSign, GripVertical, Hash, ListChecks, Lock, Pencil, Percent, Plus, Timer, Trash2, Type, UserRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TIPOS_COLUMNA, TIPOS_RESPONSABLE, label, type TipoColumna } from '../../shared/constants';
import type { Columna, MejoraDetalle, OpcionLista } from '../../shared/types';
import type { AccionesMejora } from '../api/hooks';
import { colorOpcion } from './CamposPersonalizados';
import { accesibilidadDnd } from './tareas/GrupoFase';
import { Boton } from './ui/Boton';
import { Confirmar } from './ui/Confirmar';
import { Modal } from './ui/Modal';

export const ICONOS: Record<TipoColumna, typeof Type> = {
  texto: Type,
  fecha: Calendar,
  duracion: Timer,
  lista: ListChecks,
  check: CheckSquare,
  porcentaje: Percent,
  moneda: CircleDollarSign,
  numero: Hash,
  usuario: UserRound,
};

export interface DatosColumna {
  nombre: string;
  tipo: TipoColumna;
  opciones?: OpcionLista[];
  decimales?: number | null;
}

/** Interruptor de las columnas de gestión (avance real, avance esperado y desviación). */
export function InterruptorGestion({ activo, onCambiar, deshabilitado }: { activo: boolean; onCambiar: (v: boolean) => void; deshabilitado?: boolean }) {
  return (
    <div className={clsx('flex items-start gap-3 rounded-xl border px-4 py-3', activo ? 'border-azul/40 bg-[#EEF3FB]' : 'border-linea bg-white')}>
      <BarChart3 className={clsx('mt-0.5 size-5 shrink-0', activo ? 'text-azul' : 'text-slate-400')} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-tinta">Columnas de gestión</div>
        <p className="text-[12.5px] leading-snug text-tenue">
          <strong>Avance real</strong> (lo registras en cada tarea), <strong>Avance esperado</strong> (según la fecha de hoy entre el inicio y el fin de la tarea) y{' '}
          <strong>Desviación</strong> (esperado − real; si es negativa, 0 %). Cada fase y la mejora/proyecto muestran sus promedios.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={activo}
        aria-label="Activar columnas de gestión"
        disabled={deshabilitado}
        onClick={() => onCambiar(!activo)}
        className={clsx('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50', activo ? 'bg-azul' : 'bg-slate-300')}
      >
        <span className={clsx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', activo ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </div>
  );
}

type Edicion = { modo: 'crear' } | { modo: 'editar'; columna: Columna } | null;

export function ColumnasModal({ abierto, onClose, detalle, acciones }: { abierto: boolean; onClose: () => void; detalle: MejoraDetalle; acciones: AccionesMejora }) {
  const [edicion, setEdicion] = useState<Edicion>(null);
  const [borrar, setBorrar] = useState<Columna | null>(null);
  const { columnas, mejora } = detalle;
  const totalTareas = detalle.fases.reduce((n, f) => n + f.tareas.length, 0);
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  useEffect(() => {
    if (!abierto) setEdicion(null);
  }, [abierto]);

  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = columnas.map((c) => c.id);
    acciones.reordenarColumnas.mutate(arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id))));
  };

  return (
    <>
      <Modal
        abierto={abierto && !borrar}
        onClose={() => (edicion ? setEdicion(null) : onClose())}
        titulo={edicion ? (edicion.modo === 'crear' ? 'Nueva columna' : 'Editar columna') : 'Configurar columnas'}
        subtitulo={edicion ? undefined : `Columnas personalizadas de las tareas de «${mejora.nombre}». No afectan a otras mejoras.`}
        ancho="max-w-2xl"
      >
        {edicion ? (
          <FormColumna
            edicion={edicion}
            totalTareas={totalTareas}
            onCancelar={() => setEdicion(null)}
            onGuardar={(datos) => {
              const listo = { onSuccess: () => setEdicion(null) };
              if (edicion.modo === 'crear') acciones.crearColumna.mutate(datos, listo);
              else acciones.actualizarColumna.mutate({ columnaId: edicion.columna.id, ...datos }, listo);
            }}
            guardando={acciones.crearColumna.isPending || acciones.actualizarColumna.isPending}
          />
        ) : (
          <div>
            <div className="mb-5">
              <InterruptorGestion
                activo={mejora.columnas_gestion}
                onCambiar={(v) => acciones.actualizarMejora.mutate({ columnas_gestion: v })}
                deshabilitado={acciones.actualizarMejora.isPending}
              />
            </div>
            <div className="mb-2 text-[12px] font-bold tracking-wide text-tenue uppercase">Campos básicos (siempre presentes)</div>
            <div className="mb-5 flex flex-wrap gap-2">
              {['Nombre de la tarea', 'Estado', 'Fecha de inicio', 'Fecha de fin'].map((b) => (
                <span key={b} className="flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-[13px] font-medium text-slate-600">
                  <Lock className="size-3" /> {b}
                </span>
              ))}
            </div>

            <div className="mb-2 flex items-center justify-between">
              <div className="text-[12px] font-bold tracking-wide text-tenue uppercase">Columnas personalizadas ({columnas.length})</div>
              <Boton tam="sm" variante="primario" onClick={() => setEdicion({ modo: 'crear' })}>
                <Plus className="size-4" /> Nueva columna
              </Boton>
            </div>

            {columnas.length === 0 ? (
              <div className="rounded-xl border border-dashed border-linea px-6 py-10 text-center">
                <p className="font-semibold text-azul-oscuro">Esta mejora aún no tiene columnas personalizadas</p>
                <p className="mt-1 text-sm text-tenue">Agrega columnas como Responsable, Sistema involucrado, % de avance o Requiere capacitación.</p>
              </div>
            ) : (
              <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={alSoltar} modifiers={[restrictToVerticalAxis, restrictToParentElement]} accessibility={accesibilidadDnd}>
                <SortableContext items={columnas.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                  <ul className="flex flex-col gap-2">
                    {columnas.map((c) => (
                      <FilaColumna
                        key={c.id}
                        col={c}
                        esResponsable={mejora.columna_responsable_id === c.id}
                        onResponsable={(v) => acciones.actualizarMejora.mutate({ columna_responsable_id: v ? c.id : null })}
                        onEditar={() => setEdicion({ modo: 'editar', columna: c })}
                        onEliminar={() => setBorrar(c)}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )}
            <p className="mt-4 flex items-start gap-2 text-[12.5px] text-tenue">
              <UserRound className="mt-0.5 size-3.5 shrink-0" />
              Marca una columna de tipo Texto, Lista o Usuario como «Responsable» para mostrarla en los Próximos pasos de la claqueta.
            </p>
          </div>
        )}
      </Modal>
      <Confirmar
        abierto={!!borrar}
        titulo="Eliminar columna"
        onCancelar={() => setBorrar(null)}
        onConfirmar={() => borrar && acciones.eliminarColumna.mutate(borrar.id, { onSuccess: () => setBorrar(null) })}
        ocupado={acciones.eliminarColumna.isPending}
      >
        ¿Eliminar la columna <strong>«{borrar?.nombre}»</strong>? Se eliminarán sus valores en las {totalTareas} tareas de esta mejora. Los campos básicos de las tareas no se ven afectados.
      </Confirmar>
    </>
  );
}

function FilaColumna({ col, esResponsable, onResponsable, onEditar, onEliminar }: { col: Columna; esResponsable: boolean; onResponsable: (v: boolean) => void; onEditar: () => void; onEliminar: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: col.id });
  const Icono = ICONOS[col.tipo];
  const puedeResponsable = TIPOS_RESPONSABLE.includes(col.tipo);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={clsx('flex items-center gap-3 rounded-xl border border-linea bg-white px-3 py-2.5', isDragging && 'z-10 shadow-flotante')}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="cursor-grab rounded p-1 text-slate-300 hover:text-slate-500" aria-label={`Mover columna ${col.nombre}`}>
        <GripVertical className="size-4" />
      </button>
      <span className="flex size-9 items-center justify-center rounded-lg bg-[#EEF3FB] text-azul">
        <Icono className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-tinta">{col.nombre}</div>
        <div className="text-[12.5px] text-tenue">
          {label(TIPOS_COLUMNA, col.tipo)}
          {col.tipo === 'lista' && ` · ${col.opciones.length} ${col.opciones.length === 1 ? 'opción' : 'opciones'}`}
          {col.tipo === 'numero' && ` · ${col.decimales ? `${col.decimales} decimales` : 'entero'}`}
        </div>
      </div>
      {puedeResponsable && (
        <button
          onClick={() => onResponsable(!esResponsable)}
          className={clsx('flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition', esResponsable ? 'bg-violeta text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200')}
          title="Usar como Responsable en Próximos pasos"
          aria-pressed={esResponsable}
        >
          <UserRound className="size-3" /> Responsable
        </button>
      )}
      <button className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-azul" onClick={onEditar} aria-label={`Editar columna ${col.nombre}`}>
        <Pencil className="size-4" />
      </button>
      <button className="rounded-md p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" onClick={onEliminar} aria-label={`Eliminar columna ${col.nombre}`}>
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}

let secOpcion = 0;
export function FormColumna({
  edicion,
  totalTareas,
  onCancelar,
  onGuardar,
  guardando,
}: {
  edicion: { modo: 'crear' } | { modo: 'editar'; columna: Pick<Columna, 'nombre' | 'tipo' | 'opciones' | 'decimales'> };
  totalTareas: number;
  onCancelar: () => void;
  onGuardar: (d: DatosColumna) => void;
  guardando: boolean;
}) {
  const original = edicion.modo === 'editar' ? edicion.columna : null;
  const [decimales, setDecimales] = useState<number>(original?.decimales ?? 0);
  const [nombre, setNombre] = useState(original?.nombre ?? '');
  const [tipo, setTipo] = useState<TipoColumna>(original?.tipo ?? 'texto');
  const [opciones, setOpciones] = useState<OpcionLista[]>(original?.opciones.length ? original.opciones : []);
  const [nuevaOpcion, setNuevaOpcion] = useState('');
  const [error, setError] = useState('');

  const agregarOpcion = () => {
    const l = nuevaOpcion.trim();
    if (!l) return;
    if (opciones.some((o) => o.label.toLowerCase() === l.toLowerCase())) return setError('Esa opción ya existe.');
    setOpciones([...opciones, { id: `nueva-${++secOpcion}`, label: l }]);
    setNuevaOpcion('');
    setError('');
  };
  const mover = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= opciones.length) return;
    setOpciones(arrayMove(opciones, i, j));
  };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return setError('El nombre de la columna es obligatorio.');
    const limpias = opciones.map((o) => ({ ...o, label: o.label.trim() })).filter((o) => o.label);
    if (tipo === 'lista' && limpias.length === 0) return setError('Agrega al menos una opción a la lista desplegable.');
    if (new Set(limpias.map((o) => o.label.toLowerCase())).size !== limpias.length) return setError('Hay opciones repetidas.');
    onGuardar({ nombre: nombre.trim(), tipo, ...(tipo === 'lista' ? { opciones: limpias } : {}), ...(tipo === 'numero' ? { decimales } : {}) });
  };

  const cambiaTipo = original && original.tipo !== tipo;
  const quitaOpciones = original?.tipo === 'lista' && tipo === 'lista' && original.opciones.some((o) => !opciones.find((x) => x.id === o.id));

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
      <div>
        <label className="etiqueta" htmlFor="col-nombre">1. Nombre de la columna</label>
        <input id="col-nombre" autoFocus className="input" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Sistema involucrado" />
      </div>
      <div>
        <span className="etiqueta">2. Tipo de dato</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tipo de dato">
          {TIPOS_COLUMNA.map((t) => {
            const Icono = ICONOS[t.value];
            const activo = tipo === t.value;
            return (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={activo}
                onClick={() => setTipo(t.value)}
                className={clsx('flex items-start gap-2.5 rounded-xl border p-3 text-left transition', activo ? 'border-azul bg-[#EEF3FB] ring-2 ring-azul/20' : 'border-linea hover:border-slate-300 hover:bg-slate-50')}
              >
                <Icono className={clsx('mt-0.5 size-4 shrink-0', activo ? 'text-azul' : 'text-slate-400')} />
                <span>
                  <span className="block text-[14px] font-semibold text-tinta">{t.label}</span>
                  <span className="block text-[12px] text-tenue">{t.ayuda}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {tipo === 'lista' && (
        <div>
          <span className="etiqueta">Opciones de la lista</span>
          <ul className="mb-2 flex flex-col gap-1.5">
            {opciones.map((o, i) => {
              const [bg, fg] = colorOpcion(i);
              return (
                <li key={o.id} className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: fg, boxShadow: `0 0 0 3px ${bg}` }} />
                  <input className="input h-9 py-1" value={o.label} maxLength={100} aria-label={`Opción ${i + 1}`} onChange={(e) => setOpciones(opciones.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)))} />
                  <button type="button" className="rounded p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir opción"><ChevronUp className="size-4" /></button>
                  <button type="button" className="rounded p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30" onClick={() => mover(i, 1)} disabled={i === opciones.length - 1} aria-label="Bajar opción"><ChevronDown className="size-4" /></button>
                  <button type="button" className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => setOpciones(opciones.filter((x) => x.id !== o.id))} aria-label="Quitar opción"><X className="size-4" /></button>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2">
            <input
              className="input h-9 py-1"
              value={nuevaOpcion}
              maxLength={100}
              placeholder="Nueva opción…"
              aria-label="Nueva opción"
              onChange={(e) => setNuevaOpcion(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), agregarOpcion())}
            />
            <Boton tam="sm" className="h-9" onClick={agregarOpcion}><Plus className="size-4" /> Agregar</Boton>
          </div>
        </div>
      )}

      {tipo === 'numero' && (
        <div>
          <label className="etiqueta" htmlFor="col-decimales">Formato del número</label>
          <select id="col-decimales" className="input max-w-xs" value={decimales} onChange={(e) => setDecimales(Number(e.target.value))}>
            <option value={0}>Sin decimales (entero)</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'decimal' : 'decimales'}
              </option>
            ))}
          </select>
        </div>
      )}
      {tipo === 'usuario' && <p className="text-[13px] text-tenue">Se elige de la lista de personas del equipo de la mejora o proyecto.</p>}

      {(cambiaTipo || quitaOpciones) && totalTareas > 0 && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {cambiaTipo
              ? `Al cambiar de «${label(TIPOS_COLUMNA, original!.tipo)}» a «${label(TIPOS_COLUMNA, tipo)}» se conservarán los valores compatibles; los demás quedarán vacíos.`
              : 'Las tareas que tengan una opción eliminada quedarán con el valor vacío.'}
          </span>
        </div>
      )}
      {!original && totalTareas > 0 && <p className="text-[13px] text-tenue">La columna se agregará vacía a las {totalTareas} tareas existentes de esta mejora.</p>}

      <div className="flex justify-between gap-2 border-t border-linea pt-4">
        <Boton variante="fantasma" onClick={onCancelar}><ArrowLeft className="size-4" /> Volver</Boton>
        <Boton type="submit" variante="primario" disabled={guardando || !nombre.trim()}>
          {original ? 'Guardar columna' : 'Crear columna'}
        </Boton>
      </div>
    </form>
  );
}
