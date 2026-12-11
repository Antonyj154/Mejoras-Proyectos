import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { AlertTriangle, ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LIMITES } from '../../shared/constants';
import type { MejoraDetalle } from '../../shared/types';
import type { AccionesMejora, NuevaFase } from '../api/hooks';
import { colorFase } from '../lib/fases';
import { accesibilidadDnd } from './tareas/GrupoFase';
import { Boton } from './ui/Boton';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

/** Fase en edición: `clave` identifica la fila en pantalla (las fases nuevas aún no tienen id). */
export interface FaseEditable extends NuevaFase {
  clave: string;
}

let secuencia = 0;
export const nuevaClave = () => `n${++secuencia}`;
export const aEditables = (fases: NuevaFase[]): FaseEditable[] => fases.map((f) => ({ ...f, clave: f.id ? `f${f.id}` : nuevaClave() }));
export const aNuevas = (fases: FaseEditable[]): NuevaFase[] =>
  fases.map(({ id, nombre, descripcion }) => ({ ...(id ? { id } : {}), nombre: nombre.trim(), descripcion: descripcion.trim() }));
export const problemaFases = (fases: FaseEditable[]) => (fases.some((f) => !f.nombre.trim()) ? 'Todas las fases necesitan un nombre.' : null);

/**
 * Lista reordenable de fases: se pueden renombrar, describir, agregar, eliminar y
 * arrastrar (o mover con las flechas) para cambiar el orden.
 */
export function EditorFases({ valor, onCambiar, tareasPorFase = {} }: { valor: FaseEditable[]; onCambiar: (v: FaseEditable[]) => void; tareasPorFase?: Record<number, number> }) {
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const [enfocar, setEnfocar] = useState<string | null>(null);

  const mover = (desde: number, hasta: number) => onCambiar(arrayMove(valor, desde, hasta));
  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const claves = valor.map((f) => f.clave);
    mover(claves.indexOf(String(active.id)), claves.indexOf(String(over.id)));
  };
  const cambiar = (clave: string, campos: Partial<FaseEditable>) => onCambiar(valor.map((f) => (f.clave === clave ? { ...f, ...campos } : f)));
  const agregar = () => {
    const clave = nuevaClave();
    onCambiar([...valor, { clave, nombre: '', descripcion: '' }]);
    setEnfocar(clave);
  };

  return (
    <div>
      {valor.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-linea px-6 py-6 text-center text-[13.5px] text-tenue">
          Sin fases. Agrega la primera fase para empezar a organizar las tareas.
        </div>
      ) : (
        <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={alSoltar} modifiers={[restrictToVerticalAxis, restrictToParentElement]} accessibility={accesibilidadDnd}>
          <SortableContext items={valor.map((f) => f.clave)} strategy={verticalListSortingStrategy}>
            <ol className="flex flex-col gap-2" aria-label="Fases">
              {valor.map((f, i) => (
                <FilaFase
                  key={f.clave}
                  fase={f}
                  posicion={i + 1}
                  total={valor.length}
                  tareas={f.id ? (tareasPorFase[f.id] ?? 0) : 0}
                  enfocar={enfocar === f.clave}
                  onCambiar={(c) => cambiar(f.clave, c)}
                  onSubir={() => mover(i, i - 1)}
                  onBajar={() => mover(i, i + 1)}
                  onEliminar={() => onCambiar(valor.filter((x) => x.clave !== f.clave))}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <Boton tam="sm" onClick={agregar} disabled={valor.length >= LIMITES.fases}>
          <Plus className="size-4" /> Agregar fase
        </Boton>
        <span className="text-[12.5px] text-tenue">
          {valor.length} {valor.length === 1 ? 'fase' : 'fases'} · arrastra <GripVertical className="inline size-3.5 align-[-2px]" /> para reordenar
        </span>
      </div>
    </div>
  );
}

function FilaFase({
  fase,
  posicion,
  total,
  tareas,
  enfocar,
  onCambiar,
  onSubir,
  onBajar,
  onEliminar,
}: {
  fase: FaseEditable;
  posicion: number;
  total: number;
  tareas: number;
  enfocar: boolean;
  onCambiar: (c: Partial<FaseEditable>) => void;
  onSubir: () => void;
  onBajar: () => void;
  onEliminar: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: fase.clave });
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (enfocar) ref.current?.focus();
  }, [enfocar]);
  const c = colorFase(posicion);
  const sinNombre = !fase.nombre.trim();
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={clsx('flex items-start gap-2 rounded-xl border bg-white px-2 py-2', isDragging ? 'relative z-10 border-celeste shadow-flotante' : 'border-linea')}
      data-testid="fila-fase"
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className="mt-1.5 cursor-grab rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-500 active:cursor-grabbing"
        aria-label={`Mover fase ${fase.nombre || posicion}`}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white" style={{ background: c.base }}>
        {posicion}
      </span>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <input
          ref={ref}
          className={clsx('input h-9 font-semibold', sinNombre && 'border-rose-300')}
          value={fase.nombre}
          maxLength={120}
          placeholder="Nombre de la fase"
          aria-label={`Nombre de la fase ${posicion}`}
          onChange={(e) => onCambiar({ nombre: e.target.value })}
        />
        <input
          className="input h-8 text-[13px]"
          value={fase.descripcion}
          maxLength={300}
          placeholder="Descripción breve (opcional)"
          aria-label={`Descripción de la fase ${posicion}`}
          onChange={(e) => onCambiar({ descripcion: e.target.value })}
        />
        {tareas > 0 && <span className="text-[12px] text-tenue">{tareas} {tareas === 1 ? 'tarea' : 'tareas'}</span>}
      </div>
      <div className="flex shrink-0 flex-col">
        <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-azul disabled:opacity-30" onClick={onSubir} disabled={posicion === 1} aria-label="Subir fase" title="Subir">
          <ChevronUp className="size-4" />
        </button>
        <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-azul disabled:opacity-30" onClick={onBajar} disabled={posicion === total} aria-label="Bajar fase" title="Bajar">
          <ChevronDown className="size-4" />
        </button>
      </div>
      <button type="button" className="mt-1 rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={onEliminar} aria-label={`Eliminar fase ${fase.nombre || posicion}`} title="Eliminar fase">
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}

/** Configurar las fases de una mejora o proyecto existente. */
export function FasesModal({ abierto, onClose, detalle, acciones }: { abierto: boolean; onClose: () => void; detalle: MejoraDetalle; acciones: AccionesMejora }) {
  const toast = useToast();
  const [fases, setFases] = useState<FaseEditable[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  useEffect(() => {
    if (abierto) (setFases(aEditables(detalle.fases.map(({ id, nombre, descripcion }) => ({ id, nombre, descripcion })))), setConfirmar(false));
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const tareasPorFase = Object.fromEntries(detalle.fases.map((f) => [f.id, f.tareas.length]));
  const quedan = new Set(fases.map((f) => f.id).filter(Boolean));
  const eliminadas = detalle.fases.filter((f) => !quedan.has(f.id));
  const tareasPerdidas = eliminadas.reduce((s, f) => s + f.tareas.length, 0);
  const problema = problemaFases(fases);

  const guardar = () => {
    if (problema) return;
    if (tareasPerdidas > 0 && !confirmar) return setConfirmar(true);
    acciones.estructurarFases.mutate(aNuevas(fases), { onSuccess: () => (toast.ok('Fases actualizadas'), onClose()) });
  };

  return (
    <Modal
      abierto={abierto}
      onClose={onClose}
      titulo="Configurar fases"
      subtitulo="Renombra, agrega, elimina o reordena las fases de esta mejora o proyecto"
      ancho="max-w-2xl"
      pie={
        <>
          <Boton onClick={onClose}>Cancelar</Boton>
          <Boton variante={confirmar ? 'peligro' : 'primario'} onClick={guardar} disabled={!!problema || acciones.estructurarFases.isPending}>
            {confirmar ? `Eliminar ${tareasPerdidas} ${tareasPerdidas === 1 ? 'tarea' : 'tareas'} y guardar` : 'Guardar fases'}
          </Boton>
        </>
      }
    >
      <EditorFases valor={fases} onCambiar={(v) => (setFases(v), setConfirmar(false))} tareasPorFase={tareasPorFase} />
      {problema && <p className="mt-2 text-[13px] text-rose-600">{problema}</p>}
      {eliminadas.length > 0 && (
        <div className={clsx('mt-3 flex gap-2 rounded-lg px-3 py-2 text-[13px]', tareasPerdidas ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800')}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Se eliminará{eliminadas.length > 1 ? 'n' : ''} {eliminadas.map((f) => `«${f.nombre}»`).join(', ')}
            {tareasPerdidas > 0 ? ` junto con ${tareasPerdidas} ${tareasPerdidas === 1 ? 'tarea' : 'tareas'}. Esta acción no se puede deshacer.` : '.'}
          </span>
        </div>
      )}
    </Modal>
  );
}
