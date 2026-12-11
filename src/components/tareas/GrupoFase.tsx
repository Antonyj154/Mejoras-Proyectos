import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, CalendarDays, Eye, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ESTADOS_TAREA, ESTADOS_FASE, label } from '../../../shared/constants';
import { avanceEsperado, desviacion, estadoFase, estaVencida, fechasFase, metricasGestion, progreso } from '../../../shared/logic';
import type { Fase, MejoraDetalle, Tarea } from '../../../shared/types';
import type { AccionesMejora } from '../../api/hooks';
import { colorFase, estiloEstadoFase, estiloEstadoTarea } from '../../lib/fases';
import type { Orden } from '../../lib/filtros';
import { fechaCorta, hoyISO } from '../../lib/formato';
import { BarraGestion, CeldaAvanceReal, COLOR_ESPERADO, PillDesviacion, ResumenGestion } from '../Gestion';
import { ValorCelda } from '../CamposPersonalizados';
import { IconoEstadoFase, NumeroFaseCirculo } from '../Indicadores';
import { CampoAuto } from '../ui/CampoAuto';
import { useToast } from '../ui/Toast';

export const accesibilidadDnd = {
  screenReaderInstructions: { draggable: 'Para reordenar, presiona espacio o Enter, usa las flechas para mover y vuelve a presionar espacio para soltar. Escape cancela.' },
  announcements: {
    onDragStart: () => 'Elemento tomado.',
    onDragOver: () => 'Moviendo.',
    onDragEnd: () => 'Elemento soltado.',
    onDragCancel: () => 'Movimiento cancelado.',
  },
};

/** Lo que necesitan las tablas de tareas, común a la vista por fase y a la lista completa. */
export interface ContextoTabla {
  detalle: MejoraDetalle;
  acciones: AccionesMejora;
  onEditar: (t: Tarea) => void;
  onEliminar: (t: Tarea) => void;
  resaltada?: number | null;
  orden: Orden | null;
  onOrdenar: (clave: string) => void;
}

interface Props extends ContextoTabla {
  fase: Fase;
  /** Tareas visibles (ya filtradas y ordenadas). */
  tareas: Tarea[];
  /** Hay filtros u orden activos: se desactiva el arrastre. */
  filtrando: boolean;
}

/** Celeste necesita texto oscuro para tener contraste. */
const esClaro = (numero: number) => colorFase(numero).base === '#42A9E8';

export function GrupoFase({ fase, tareas, filtrando, ...ctx }: Props) {
  const { detalle, acciones } = ctx;
  const { permisos } = detalle;
  const gestion = detalle.mejora.columnas_gestion;
  const c = colorFase(fase.numero);
  const estado = estadoFase(fase.tareas);
  const fechas = fechasFase(fase.tareas);
  const p = progreso(fase.tareas);
  const m = gestion ? metricasGestion(fase.tareas, hoyISO()) : null;
  const toast = useToast();
  const [nueva, setNueva] = useState('');

  const agregarRapida = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = nueva.trim();
    if (!nombre) return;
    acciones.crearTarea.mutate({ nombre, fase_id: fase.id }, { onSuccess: () => (setNueva(''), toast.ok('Tarea creada')) });
  };

  const textoClaro = esClaro(fase.numero);

  return (
    <section className="overflow-hidden rounded-xl border border-linea bg-white shadow-suave" aria-label={`Fase ${fase.numero}: ${fase.nombre}`} data-testid="grupo-fase">
      {/* Barra gruesa de la fase */}
      <header className={clsx('px-5 py-4', textoClaro ? 'text-azul-oscuro' : 'text-white')} style={{ background: textoClaro ? `linear-gradient(90deg, ${c.base}, #6cc0f0)` : `linear-gradient(90deg, ${c.base}, ${c.base}e6)` }}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex min-w-[260px] flex-1 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[20px] font-extrabold shadow" style={{ color: c.base }}>{fase.numero}</span>
            <div className="min-w-0">
              <h2 className="text-[19px] leading-tight font-bold">Fase {fase.numero} · {fase.nombre}</h2>
              {fase.descripcion && <p className={clsx('text-[13.5px]', textoClaro ? 'text-azul-oscuro/75' : 'text-white/75')}>{fase.descripcion}</p>}
            </div>
          </div>
          <Dato titulo="Fecha de inicio" valor={fechas.inicio} claro={textoClaro} />
          <Dato titulo="Fecha de fin" valor={fechas.fin} claro={textoClaro} />
          <div>
            <div className={clsx('text-[11px] font-semibold tracking-wide uppercase', textoClaro ? 'text-azul-oscuro/70' : 'text-white/70')}>Estado de la fase</div>
            <span className={clsx('mt-0.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-bold ring-1', estado === 'sin_iniciar' && textoClaro ? 'bg-white/40 text-azul-oscuro ring-white/50' : estiloEstadoFase[estado])}>
              <IconoEstadoFase estado={estado} className={clsx('size-3.5', estado !== 'sin_iniciar' ? '!text-current' : textoClaro ? '!text-azul-oscuro' : '!text-white')} />
              {label(ESTADOS_FASE, estado)}
            </span>
          </div>
          <div className="min-w-[90px]">
            <div className={clsx('text-[11px] font-semibold tracking-wide uppercase', textoClaro ? 'text-azul-oscuro/70' : 'text-white/70')}>Tareas listas</div>
            <div className="text-[15px] font-bold">{p.listas}/{p.total} <span className="font-medium opacity-75">({p.pct}%)</span></div>
          </div>
          {m && <ResumenGestion m={m} variante="oscuro" className="rounded-lg bg-black/10 px-3 py-1.5" />}
        </div>
        {fechas.fueraDeRango && (
          <p className={clsx('mt-2 flex items-center gap-1.5 text-[12.5px] font-medium', textoClaro ? 'text-azul-oscuro' : 'text-white/90')}>
            <AlertTriangle className="size-3.5" /> Hay tareas con fechas fuera del rango calculado. Revisa el orden de las tareas: el inicio se toma de la primera y el fin de la última.
          </p>
        )}
        <div className={clsx('mt-3 flex flex-col gap-1.5 rounded-lg px-3 py-2 sm:flex-row sm:items-center sm:gap-3', textoClaro ? 'bg-white/45' : 'bg-white/12')}>
          <label htmlFor={`factor-${fase.id}`} className="shrink-0 text-[12px] font-bold tracking-wide uppercase opacity-90">Factor clave de éxito</label>
          <div className="flex-1" id={`factor-${fase.id}`}>
            <CampoAuto
              valor={fase.factor_clave_exito}
              ariaLabel={`Factor clave de éxito de la fase ${fase.numero}`}
              soloLectura={!permisos.avance}
              placeholder={permisos.avance ? '¿Qué factor es clave para que esta fase sea exitosa? Ej.: Procedimiento aprobado y publicado' : 'Sin definir'}
              onGuardar={(v) => acciones.actualizarFase.mutate({ faseId: fase.id, factor_clave_exito: v })}
              className={clsx('!border-transparent !bg-white/90 !py-1.5 text-[14px] focus:!bg-white')}
            />
          </div>
        </div>
      </header>

      <TablaTareas
        {...ctx}
        tareas={tareas}
        arrastrable={!filtrando}
        onReordenar={(ids) => acciones.reordenarTareas.mutate({ faseId: fase.id, ids })}
        vacio={
          fase.tareas.length > 0
            ? 'Ninguna tarea de esta fase coincide con los filtros.'
            : permisos.editar
              ? 'Esta fase aún no tiene tareas. Agrega la primera abajo.'
              : 'Esta fase aún no tiene tareas.'
        }
      />
      {permisos.editar && (
      <form onSubmit={agregarRapida} className="flex items-center gap-2 border-t border-linea px-4 py-2">
        <Plus className="size-4 shrink-0" style={{ color: c.base }} />
        <input
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          maxLength={200}
          placeholder="Agregar tarea rápida y presionar Enter…"
          aria-label={`Agregar tarea en la fase ${fase.numero}`}
          className="h-9 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-400"
        />
        {nueva.trim() && (
          <button type="submit" className="rounded-md px-3 py-1 text-[13px] font-semibold text-white" style={{ background: c.base }} disabled={acciones.crearTarea.isPending}>
            Agregar
          </button>
        )}
      </form>
      )}
    </section>
  );
}

/**
 * Tabla de tareas con encabezados que ordenan al hacer clic. Si `arrastrable`, las filas se
 * pueden reordenar arrastrando (solo cuando no hay filtros ni orden activos).
 */
export function TablaTareas({
  detalle,
  acciones,
  tareas,
  onEditar,
  onEliminar,
  resaltada,
  orden,
  onOrdenar,
  arrastrable,
  onReordenar,
  conFase,
  vacio,
}: ContextoTabla & { tareas: Tarea[]; arrastrable: boolean; onReordenar?: (ids: number[]) => void; conFase?: boolean; vacio: string }) {
  const { columnas, permisos } = detalle;
  const gestion = detalle.mejora.columnas_gestion;
  const hoy = hoyISO();
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const puedeArrastrar = arrastrable && permisos.editar && !!onReordenar;
  const fases = new Map(detalle.fases.map((f) => [f.id, f]));

  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || !onReordenar) return;
    const ids = tareas.map((t) => t.id);
    onReordenar(arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id))));
  };

  const th = (clave: string, nombre: string, className: string, normal = false) => {
    const activo = orden?.clave === clave;
    const Icono = !activo ? ArrowUpDown : orden.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th key={clave} className={clsx('px-3 py-2.5', className)} aria-sort={activo ? (orden.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
        <button
          type="button"
          onClick={() => onOrdenar(clave)}
          className={clsx('group/th inline-flex items-center gap-1 uppercase hover:text-azul-oscuro', normal && 'tracking-normal normal-case', activo && 'text-azul-oscuro')}
          title={`Ordenar por ${nombre}`}
        >
          {nombre}
          <Icono className={clsx('size-3.5 shrink-0', activo ? 'text-magenta' : 'opacity-0 group-hover/th:opacity-60')} />
        </button>
      </th>
    );
  };

  const totalCols = 6 + columnas.length + (gestion ? 3 : 0) + (conFase ? 1 : 0);
  return (
    <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={alSoltar} modifiers={[restrictToVerticalAxis, restrictToParentElement]} accessibility={accesibilidadDnd}>
      <div className="scroll-fino overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-[14px]" data-testid="tabla-tareas">
          <thead>
            <tr className="border-b border-linea bg-slate-50 text-left text-[12.5px] font-semibold tracking-wide text-tenue uppercase">
              <th className="w-9" aria-label="Reordenar" />
              {th('nombre', 'Tarea', 'min-w-[260px]')}
              {conFase && th('fase', 'Fase', 'min-w-[170px]')}
              {th('estado', 'Estado', 'w-[150px]')}
              {th('fecha_inicio', 'Fecha inicio', 'w-[150px] whitespace-nowrap')}
              {th('fecha_fin', 'Fecha fin', 'w-[150px] whitespace-nowrap')}
              {columnas.map((col) => th(`c${col.id}`, col.nombre, 'min-w-[150px] whitespace-nowrap text-[13px]', true))}
              {gestion && (
                <>
                  {th('avance_real', 'Avance real', 'min-w-[150px] whitespace-nowrap bg-[#F1F5FB] text-[13px]', true)}
                  {th('avance_esperado', 'Avance esperado', 'min-w-[150px] whitespace-nowrap bg-[#F1F5FB] text-[13px]', true)}
                  {th('desviacion', 'Desviación', 'min-w-[120px] whitespace-nowrap bg-[#F1F5FB] text-[13px]', true)}
                </>
              )}
              <th className="w-[84px]" aria-label="Acciones" />
            </tr>
          </thead>
          <SortableContext items={tareas.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <tbody>
              {tareas.map((t) => (
                <FilaTarea
                  key={t.id}
                  tarea={t}
                  detalle={detalle}
                  acciones={acciones}
                  onEditar={onEditar}
                  onEliminar={onEliminar}
                  resaltada={resaltada === t.id}
                  arrastrable={puedeArrastrar}
                  fase={conFase ? fases.get(t.fase_id) : undefined}
                  hoy={hoy}
                />
              ))}
            </tbody>
          </SortableContext>
          {tareas.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={totalCols} className="px-6 py-7 text-center text-[14px] text-slate-400">{vacio}</td>
              </tr>
            </tbody>
          )}
        </table>
      </div>
    </DndContext>
  );
}

function Dato({ titulo, valor, claro }: { titulo: string; valor: string | null; claro: boolean }) {
  return (
    <div className="min-w-[120px]">
      <div className={clsx('text-[11px] font-semibold tracking-wide uppercase', claro ? 'text-azul-oscuro/70' : 'text-white/70')}>{titulo}</div>
      <div className="flex items-center gap-1.5 text-[15px] font-bold tabular-nums">
        <CalendarDays className="size-4 opacity-70" />
        {valor ? fechaCorta(valor) : <span className="font-medium opacity-60">Sin información</span>}
      </div>
    </div>
  );
}

function FilaTarea({
  tarea,
  detalle,
  acciones,
  onEditar,
  onEliminar,
  resaltada,
  arrastrable,
  fase,
  hoy,
}: {
  tarea: Tarea;
  detalle: MejoraDetalle;
  acciones: AccionesMejora;
  onEditar: (t: Tarea) => void;
  onEliminar: (t: Tarea) => void;
  resaltada: boolean;
  arrastrable: boolean;
  fase?: Fase;
  hoy: string;
}) {
  const { columnas, permisos, personas } = detalle;
  const gestion = detalle.mejora.columnas_gestion;
  const vencida = estaVencida(tarea, hoy);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: tarea.id, disabled: !arrastrable });
  const toast = useToast();
  const actualizar = (campos: Parameters<AccionesMejora['actualizarTarea']['mutate']>[0]) => acciones.actualizarTarea.mutate(campos);

  const cambiarFecha = (campo: 'fecha_inicio' | 'fecha_fin', v: string) => {
    const ini = campo === 'fecha_inicio' ? v : tarea.fecha_inicio;
    const fin = campo === 'fecha_fin' ? v : tarea.fecha_fin;
    if (ini && fin && fin < ini) return toast.error('La fecha de fin no puede ser anterior a la fecha de inicio');
    actualizar({ tareaId: tarea.id, [campo]: v || null });
  };

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={clsx(
        'group border-b border-slate-100 bg-white transition-colors last:border-0 hover:bg-[#F7F9FC]',
        isDragging && 'relative z-10 shadow-flotante',
        resaltada && 'bg-amber-50/70 ring-2 ring-amber-300 ring-inset',
      )}
    >
      <td className="pl-2">
        {arrastrable && <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="cursor-grab rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-500 active:cursor-grabbing" aria-label={`Mover tarea ${tarea.nombre}`}>
          <GripVertical className="size-4" />
        </button>}
      </td>
      <td className="px-3 py-2">
        <button className={clsx('text-left font-semibold hover:text-azul hover:underline', tarea.estado === 'lista' ? 'text-slate-500' : 'text-tinta')} onClick={() => onEditar(tarea)}>
          {tarea.nombre}
        </button>
      </td>
      {fase && (
        <td className="px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-600">
            <NumeroFaseCirculo numero={fase.numero} tam={20} />
            <span className="max-w-[180px] truncate">{fase.nombre}</span>
          </span>
        </td>
      )}
      <td className="px-3 py-2">
        <div className={clsx('relative inline-flex items-center rounded-full ring-1', estiloEstadoTarea[tarea.estado].pill)}>
          <span className={clsx('pointer-events-none absolute left-2.5 size-1.5 rounded-full', estiloEstadoTarea[tarea.estado].punto)} />
          <select
            value={tarea.estado}
            onChange={(e) => actualizar({ tareaId: tarea.id, estado: e.target.value as Tarea['estado'] })}
            disabled={!permisos.avance}
            className="cursor-pointer appearance-none disabled:cursor-default rounded-full bg-transparent py-1 pr-3 pl-6 text-[12.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-celeste"
            aria-label="Estado de la tarea"
          >
            {ESTADOS_TAREA.map((e) => (
              <option key={e.value} value={e.value}>{e.label}</option>
            ))}
          </select>
        </div>
      </td>
      <td className="px-2 py-2">
        <input type="date" value={tarea.fecha_inicio ?? ''} max={tarea.fecha_fin ?? undefined} onChange={(e) => cambiarFecha('fecha_inicio', e.target.value)} disabled={!permisos.editar} aria-label="Fecha de inicio" className="h-8 disabled:text-tinta w-[140px] rounded-md border border-transparent bg-transparent px-1.5 text-[13.5px] tabular-nums outline-none hover:border-linea focus:border-celeste focus:bg-white" />
      </td>
      <td className="px-2 py-2">
        <input type="date" value={tarea.fecha_fin ?? ''} min={tarea.fecha_inicio ?? undefined} onChange={(e) => cambiarFecha('fecha_fin', e.target.value)} disabled={!permisos.editar} aria-label="Fecha de fin" title={vencida ? 'Tarea vencida' : undefined} className={clsx('h-8 w-[140px] rounded-md border border-transparent bg-transparent px-1.5 text-[13.5px] tabular-nums outline-none hover:border-linea focus:border-celeste focus:bg-white', vencida ? 'font-semibold text-rose-600 disabled:text-rose-600' : 'disabled:text-tinta')} />
      </td>
      {columnas.map((col) => (
        <td key={col.id} className={clsx('px-3 py-2 text-tinta', col.tipo !== 'check' && 'cursor-pointer')} onClick={() => col.tipo !== 'check' && onEditar(tarea)}>
          <ValorCelda col={col} valor={tarea.valores[col.id]} personas={personas} onCheck={permisos.avance ? (v) => actualizar({ tareaId: tarea.id, valores: { [col.id]: v } }) : undefined} />
        </td>
      ))}
      {gestion && (
        <>
          <td className="bg-[#FAFCFE] px-3 py-1.5">
            <CeldaAvanceReal
              valor={tarea.avance_real}
              etiqueta={`Avance real de ${tarea.nombre}`}
              onGuardar={permisos.avance ? (v) => actualizar({ tareaId: tarea.id, avance_real: v }) : undefined}
            />
          </td>
          <td className="bg-[#FAFCFE] px-3 py-2" title={tarea.fecha_inicio && tarea.fecha_fin ? 'Según la fecha de hoy entre el inicio y el fin de la tarea' : 'Requiere fecha de inicio y de fin'}>
            <BarraGestion pct={avanceEsperado(tarea, hoy)} color={COLOR_ESPERADO} />
          </td>
          <td className="bg-[#FAFCFE] px-3 py-2">
            <PillDesviacion valor={desviacion(tarea, hoy)} />
          </td>
        </>
      )}
      <td className="pr-3">
        <div className="flex justify-end opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
          <button className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-azul" onClick={() => onEditar(tarea)} aria-label={permisos.avance ? 'Editar tarea' : 'Ver tarea'} title={permisos.avance ? 'Editar' : 'Ver'}>
            {permisos.avance ? <Pencil className="size-4" /> : <Eye className="size-4" />}
          </button>
          {permisos.editar && (
            <button className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-rose-600" onClick={() => onEliminar(tarea)} aria-label="Eliminar tarea" title="Eliminar">
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
