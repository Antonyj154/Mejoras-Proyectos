import { arrayMove } from '@dnd-kit/sortable';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, CalendarRange, Check, ChevronDown, ChevronUp, FilePlus2, FolderKanban, Lightbulb, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ESTADOS_MEJORA, LIMITES, ROLES_MEJORA, TIPOS_COLUMNA, label, type EstadoMejora, type TipoMejora } from '../../shared/constants';
import { PLANTILLAS, plantilla } from '../../shared/plantillas';
import type { Mejora, MejoraDetalle } from '../../shared/types';
import { useAccionesMejora, useCrearMejora, useMejora, type AccionesMejora, type NuevaColumna } from '../api/hooks';
import { colorFase } from '../lib/fases';
import { FormColumna, ICONOS, InterruptorGestion } from './ColumnasModal';
import { aEditables, aNuevas, EditorFases, problemaFases, type FaseEditable } from './EditorFases';
import { useSesionActual } from '../lib/sesion';
import { aEditable, aEntrada, EditorEquipo, problemaEquipo, type MiembroEditable } from './Equipo';
import { estiloEstadoMejora } from '../lib/fases';
import { Boton } from './ui/Boton';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

/** Columna propuesta en el asistente de creación (aún sin id). */
interface ColumnaBorrador extends NuevaColumna {
  clave: string;
}
let secCol = 0;

const PASOS = ['Plantilla', 'Fases', 'Columnas', 'Equipo'] as const;
const ICONO_PLANTILLA: Record<TipoMejora, typeof Lightbulb> = { mejora: Lightbulb, proyecto: FolderKanban, seguimiento: CalendarRange, blanco: FilePlus2 };

/**
 * Crear una mejora o proyecto en cuatro pasos. La plantilla propone las fases, las columnas
 * personalizadas y si se activan las columnas de gestión; todo se puede ajustar antes de crear.
 */
export function CrearMejoraModal({ abierto, onClose, onCreada }: { abierto: boolean; onClose: () => void; onCreada: (id: number) => void }) {
  const { usuario } = useSesionActual();
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoMejora>('mejora');
  const [fases, setFases] = useState<FaseEditable[]>([]);
  const [columnas, setColumnas] = useState<ColumnaBorrador[]>([]);
  const [gestion, setGestion] = useState(false);
  const [formCol, setFormCol] = useState<{ modo: 'crear' } | { modo: 'editar'; clave: string } | null>(null);
  const [equipo, setEquipo] = useState<MiembroEditable[]>([]);
  const crear = useCrearMejora();

  const aplicarPlantilla = (id: TipoMejora) => {
    const p = plantilla(id);
    setTipo(id);
    setFases(aEditables(p.fases));
    setColumnas(p.columnas.map((c) => ({ ...c, clave: `c${++secCol}` })));
    setGestion(p.columnas_gestion);
    setFormCol(null);
  };
  useEffect(() => {
    if (abierto) (setPaso(0), setNombre(''), setEquipo([]), aplicarPlantilla('mejora'));
  }, [abierto]);

  const problemaNombre = !nombre.trim() ? 'Escribe el nombre.' : null;
  const problemaF = problemaFases(fases);
  const problemaE = problemaEquipo(equipo, true);
  const nombresCol = columnas.map((c) => c.nombre.trim().toLowerCase());
  const problemaC = nombresCol.some((n, i) => nombresCol.indexOf(n) !== i) ? 'Hay columnas con el mismo nombre.' : null;
  const problemas = [problemaNombre, problemaF, problemaC, problemaE];
  const p = plantilla(tipo);
  const etiqueta = tipo === 'proyecto' ? 'proyecto' : 'mejora';

  const enviar = () => {
    const primero = problemas.findIndex(Boolean);
    if (primero >= 0) return setPaso(primero);
    crear.mutate(
      {
        nombre: nombre.trim(),
        tipo,
        fases: aNuevas(fases),
        columnas: columnas.map(({ clave: _c, ...c }) => c),
        columnas_gestion: gestion,
        miembros: equipo.map(aEntrada),
      },
      { onSuccess: (d) => onCreada(d.mejora.id) },
    );
  };
  const siguiente = () => (problemas[paso] ? undefined : paso < PASOS.length - 1 ? setPaso(paso + 1) : enviar());

  const columnaEditada = formCol?.modo === 'editar' ? columnas.find((c) => c.clave === formCol.clave) : undefined;

  return (
    <Modal
      abierto={abierto}
      onClose={onClose}
      titulo="Nueva mejora o proyecto"
      subtitulo="Elige una plantilla para empezar más rápido. Todo se puede personalizar."
      ancho="max-w-3xl"
      pie={
        <>
          {paso > 0 && (
            <Boton className="mr-auto" onClick={() => setPaso(paso - 1)}>
              <ArrowLeft className="size-4" /> Atrás
            </Boton>
          )}
          <Boton onClick={onClose}>Cancelar</Boton>
          {paso < PASOS.length - 1 && (
            <Boton onClick={enviar} disabled={problemas.some(Boolean) || crear.isPending} title="Crear con lo configurado hasta ahora">
              Crear ahora
            </Boton>
          )}
          <Boton variante="primario" onClick={siguiente} disabled={!!problemas[paso] || !!formCol || crear.isPending}>
            {paso < PASOS.length - 1 ? (
              <>
                Siguiente <ArrowRight className="size-4" />
              </>
            ) : (
              `Crear ${etiqueta}`
            )}
          </Boton>
        </>
      }
    >
      {/* Pasos */}
      <ol className="mb-5 flex items-center gap-2 text-[13px]" aria-label="Pasos">
        {PASOS.map((n, i) => (
          <li key={n} className="flex flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => (i <= paso || !problemas.slice(0, i).some(Boolean)) && setPaso(i)}
              aria-current={i === paso ? 'step' : undefined}
              className={clsx('flex items-center gap-2 font-semibold', i === paso ? 'text-azul-oscuro' : i < paso ? 'text-azul' : 'text-slate-400')}
            >
              <span className={clsx('flex size-6 items-center justify-center rounded-full text-[12px]', i === paso ? 'bg-magenta text-white' : i < paso ? 'bg-azul text-white' : 'bg-slate-200 text-slate-500')}>
                {i < paso ? <Check className="size-3.5" /> : i + 1}
              </span>
              {n}
            </button>
            {i < PASOS.length - 1 && <span className="h-px flex-1 bg-linea" />}
          </li>
        ))}
      </ol>

      {paso === 0 && (
        <div>
          <label className="etiqueta" htmlFor="nombre-mejora">Nombre</label>
          <input
            id="nombre-mejora"
            autoFocus
            className="input text-base"
            maxLength={LIMITES.nombre}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && siguiente()}
            placeholder="Ej. Automatización de conciliaciones bancarias"
          />
          <div className="mt-5 mb-2 text-[14px] font-bold text-azul-oscuro">Tipo y plantilla</div>
          <div role="radiogroup" aria-label="Plantilla" className="grid gap-3 sm:grid-cols-2">
            {PLANTILLAS.map((pl) => {
              const Icono = ICONO_PLANTILLA[pl.id];
              const activo = tipo === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => aplicarPlantilla(pl.id)}
                  className={clsx('flex gap-3 rounded-xl border-2 p-3 text-left transition', activo ? 'border-magenta bg-[#FDF3F7]' : 'border-linea hover:border-slate-300')}
                >
                  <span className={clsx('flex size-10 shrink-0 items-center justify-center rounded-lg', activo ? 'bg-magenta text-white' : 'bg-slate-100 text-azul-oscuro')}>
                    <Icono className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold text-azul-oscuro">{pl.nombre}</span>
                    <span className="block text-[12.5px] leading-snug text-tenue">{pl.descripcion}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1 text-[11.5px] font-semibold">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{pl.fases.length} {pl.fases.length === 1 ? 'fase' : 'fases'}</span>
                      {pl.columnas.length > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{pl.columnas.map((c) => c.nombre).join(', ')}</span>}
                      {pl.columnas_gestion && <span className="rounded-full bg-[#EEF3FB] px-2 py-0.5 text-azul">Columnas de gestión</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <VistaPrevia fases={fases} columnas={columnas} gestion={gestion} />
        </div>
      )}

      {paso === 1 && (
        <div>
          <p className="mb-3 text-[13.5px] text-tenue">
            Fases propuestas por la plantilla <strong>{p.nombre}</strong>. Puedes renombrarlas, agregar nuevas, eliminarlas y cambiar su orden.
          </p>
          <EditorFases valor={fases} onCambiar={setFases} />
          {problemaF && <p className="mt-2 text-[13px] text-rose-600">{problemaF}</p>}
        </div>
      )}

      {paso === 2 && (
        <div>
          <InterruptorGestion activo={gestion} onCambiar={setGestion} />
          <div className="mt-5 mb-2 flex items-baseline justify-between">
            <span className="text-[14px] font-bold text-azul-oscuro">Columnas personalizadas</span>
            <span className="text-[12.5px] text-tenue">Además de Tarea, Estado, Fecha inicio y Fecha fin</span>
          </div>
          {formCol ? (
            <div className="rounded-xl border border-linea p-4">
              <FormColumna
                key={formCol.modo === 'editar' ? formCol.clave : 'nueva'}
                edicion={columnaEditada ? { modo: 'editar', columna: { nombre: columnaEditada.nombre, tipo: columnaEditada.tipo, opciones: columnaEditada.opciones ?? [], decimales: columnaEditada.decimales ?? null } } : { modo: 'crear' }}
                totalTareas={0}
                guardando={false}
                onCancelar={() => setFormCol(null)}
                onGuardar={(d) => {
                  setColumnas(
                    columnaEditada
                      ? columnas.map((c) => (c.clave === columnaEditada.clave ? { ...d, clave: c.clave } : c))
                      : [...columnas, { ...d, clave: `c${++secCol}` }],
                  );
                  setFormCol(null);
                }}
              />
            </div>
          ) : (
            <>
              {columnas.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-linea px-6 py-5 text-center text-[13.5px] text-tenue">Sin columnas personalizadas.</div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {columnas.map((c, i) => {
                    const Icono = ICONOS[c.tipo];
                    return (
                      <li key={c.clave} className="flex items-center gap-3 rounded-xl border border-linea px-3 py-2">
                        <Icono className="size-4 shrink-0 text-azul" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-tinta">{c.nombre}</span>
                          <span className="text-[12px] text-tenue">
                            {label(TIPOS_COLUMNA, c.tipo)}
                            {c.tipo === 'lista' && ` · ${c.opciones?.length ?? 0} opciones`}
                            {c.tipo === 'numero' && ` · ${c.decimales ? `${c.decimales} decimales` : 'entero'}`}
                          </span>
                        </span>
                        <button type="button" className="rounded p-1 text-slate-400 hover:text-azul disabled:opacity-30" disabled={i === 0} onClick={() => setColumnas(arrayMove(columnas, i, i - 1))} aria-label={`Subir columna ${c.nombre}`}>
                          <ChevronUp className="size-4" />
                        </button>
                        <button type="button" className="rounded p-1 text-slate-400 hover:text-azul disabled:opacity-30" disabled={i === columnas.length - 1} onClick={() => setColumnas(arrayMove(columnas, i, i + 1))} aria-label={`Bajar columna ${c.nombre}`}>
                          <ChevronDown className="size-4" />
                        </button>
                        <button type="button" className="rounded p-1.5 text-slate-400 hover:text-azul" onClick={() => setFormCol({ modo: 'editar', clave: c.clave })} aria-label={`Editar columna ${c.nombre}`}>
                          <Pencil className="size-4" />
                        </button>
                        <button type="button" className="rounded p-1.5 text-slate-400 hover:text-rose-600" onClick={() => setColumnas(columnas.filter((x) => x.clave !== c.clave))} aria-label={`Quitar columna ${c.nombre}`}>
                          <Trash2 className="size-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <Boton tam="sm" className="mt-3" onClick={() => setFormCol({ modo: 'crear' })} disabled={columnas.length >= LIMITES.columnas}>
                <Plus className="size-4" /> Agregar columna
              </Boton>
            </>
          )}
          {problemaC && <p className="mt-2 text-[13px] text-rose-600">{problemaC}</p>}
        </div>
      )}

      {paso === 3 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[14px] font-bold text-azul-oscuro">Equipo</span>
            <span className="text-[12.5px] text-tenue">Opcional · puedes agregarlo después</span>
          </div>
          <EditorEquipo valor={equipo} onCambiar={setEquipo} fijo={{ id: usuario.id, nombre: usuario.nombre, usuario: usuario.usuario }} />
          {problemaE && <p className="mt-2 text-[13px] text-rose-600">{problemaE}</p>}
          <VistaPrevia fases={fases} columnas={columnas} gestion={gestion} />
        </div>
      )}
    </Modal>
  );
}

/** Resumen de cómo quedará la mejora o proyecto con la configuración actual. */
function VistaPrevia({ fases, columnas, gestion }: { fases: FaseEditable[]; columnas: NuevaColumna[]; gestion: boolean }) {
  const cols = ['Tarea', 'Estado', 'Fecha inicio', 'Fecha fin', ...columnas.map((c) => c.nombre), ...(gestion ? ['Avance real', 'Avance esperado', 'Desviación'] : [])];
  return (
    <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3" data-testid="vista-previa">
      <div className="mb-2 text-[12px] font-bold tracking-wide text-tenue uppercase">Así quedará</div>
      {fases.length ? (
        <div className="scroll-fino flex gap-1.5 overflow-x-auto pb-1">
          {fases.map((f, i) => (
            <span key={f.clave} className="flex shrink-0 items-center gap-1.5 rounded-full bg-white py-0.5 pr-2.5 pl-0.5 text-[12.5px] font-semibold text-azul-oscuro ring-1 ring-linea">
              <span className="flex size-5 items-center justify-center rounded-full text-[11px] text-white" style={{ background: colorFase(i + 1).base }}>{i + 1}</span>
              {f.nombre || 'Sin nombre'}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-tenue">Sin fases (podrás agregarlas después).</p>
      )}
      <div className="mt-2 flex flex-wrap gap-1 text-[12px]">
        {cols.map((c, i) => (
          <span key={i} className={clsx('rounded border px-1.5 py-0.5', i >= cols.length - (gestion ? 3 : 0) ? 'border-azul/30 bg-[#EEF3FB] text-azul' : 'border-linea bg-white text-slate-600')}>
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ver o editar el equipo de una mejora (responsables y administradores pueden editarlo). */
export function EquipoModal({ abierto, onClose, detalle, acciones }: { abierto: boolean; onClose: () => void; detalle: MejoraDetalle; acciones: AccionesMejora }) {
  const { usuario } = useSesionActual();
  const navigate = useNavigate();
  const toast = useToast();
  const [equipo, setEquipo] = useState<MiembroEditable[]>([]);
  useEffect(() => {
    if (abierto) setEquipo(detalle.miembros.map(aEditable));
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps
  const editable = detalle.permisos.editar;
  const problema = problemaEquipo(equipo);
  const meQuito = usuario.rol !== 'administrador' && detalle.miembros.some((m) => m.usuario_id === usuario.id) && !equipo.some((m) => m.usuario_id === usuario.id);
  const guardar = () =>
    acciones.establecerMiembros.mutate(equipo.map(aEntrada), {
      onSuccess: (d) => {
        toast.ok('Equipo actualizado');
        onClose();
        if (!d) navigate('/');
      },
    });
  return (
    <Modal
      abierto={abierto}
      onClose={onClose}
      titulo="Equipo de la mejora"
      subtitulo={editable ? 'Agrega personas existentes y define su rol en esta mejora' : 'Personas con acceso a esta mejora'}
      ancho="max-w-xl"
      pie={
        editable ? (
          <>
            <Boton onClick={onClose}>Cancelar</Boton>
            <Boton variante="primario" onClick={guardar} disabled={!!problema || acciones.establecerMiembros.isPending}>
              Guardar equipo
            </Boton>
          </>
        ) : (
          <Boton onClick={onClose}>Cerrar</Boton>
        )
      }
    >
      <EditorEquipo valor={equipo} onCambiar={setEquipo} soloLectura={!editable} />
      {editable && problema && <p className="mt-2 text-[13px] text-rose-600">{problema}</p>}
      {editable && meQuito && !problema && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">Te estás quitando del equipo: al guardar dejarás de ver esta mejora.</p>
      )}
      <AyudaRoles />
    </Modal>
  );
}

function AyudaRoles() {
  return (
    <dl className="mt-4 grid gap-1.5 rounded-xl bg-slate-50 px-4 py-3 text-[12.5px]">
      {ROLES_MEJORA.map((r) => (
        <div key={r.value} className="flex gap-2">
          <dt className="w-24 shrink-0 font-semibold text-azul-oscuro">{r.label}</dt>
          <dd className="text-tenue">{r.descripcion}</dd>
        </div>
      ))}
    </dl>
  );
}

type Borrador = Pick<Mejora, 'nombre' | 'responsable' | 'dueno_proceso' | 'fecha_corte' | 'objetivo' | 'indicador_exito' | 'estado' | 'criterio_exito'>;

/** Editar la información general de una mejora (misma fuente de datos que la claqueta). */
export function EditarMejoraModal({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data } = useMejora(id ?? 0);
  const acciones = useAccionesMejora(id ?? 0);
  const toast = useToast();
  const navigate = useNavigate();
  const [b, setB] = useState<Borrador | null>(null);
  const [equipo, setEquipo] = useState<MiembroEditable[]>([]);

  useEffect(() => {
    if (id && data) {
      const { nombre, responsable, dueno_proceso, fecha_corte, objetivo, indicador_exito, estado, criterio_exito } = data.mejora;
      setB({ nombre, responsable, dueno_proceso, fecha_corte, objetivo, indicador_exito, estado, criterio_exito });
      setEquipo(data.miembros.map(aEditable));
    }
    if (!id) setB(null);
  }, [id, data?.mejora.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const problema = problemaEquipo(equipo);
  const equipoCambio =
    !!data &&
    JSON.stringify(data.miembros.map((m) => [m.usuario_id, m.rol]).sort()) !== JSON.stringify(equipo.map((m) => [m.usuario_id, m.rol]).sort());

  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB((x) => (x ? { ...x, [k]: v } : x));
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!b || !b.nombre.trim() || problema) return;
    acciones.actualizarMejora.mutate(
      { ...b, nombre: b.nombre.trim(), fecha_corte: b.fecha_corte || null },
      {
        onSuccess: () => {
          if (!equipoCambio) return (toast.ok('Mejora actualizada'), onClose());
          acciones.establecerMiembros.mutate(equipo.map(aEntrada), {
            onSuccess: (d) => {
              toast.ok('Mejora actualizada');
              onClose();
              if (!d) navigate('/');
            },
          });
        },
      },
    );
  };

  return (
    <Modal abierto={id !== null} onClose={onClose} titulo="Editar mejora" subtitulo="Información general que alimenta la claqueta ejecutiva" ancho="max-w-2xl">
      {!b ? (
        <div className="py-10 text-center text-tenue">Cargando…</div>
      ) : (
        <form onSubmit={guardar} className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-nombre">Nombre de la mejora *</label>
            <input id="e-nombre" className="input" maxLength={LIMITES.nombre} value={b.nombre} onChange={(e) => set('nombre', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="e-resp">Responsable</label>
            <input id="e-resp" className="input" value={b.responsable} onChange={(e) => set('responsable', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="e-dueno">Dueño del proceso</label>
            <input id="e-dueno" className="input" value={b.dueno_proceso} onChange={(e) => set('dueno_proceso', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="e-fecha">Fecha de corte</label>
            <input id="e-fecha" type="date" className="input" value={b.fecha_corte ?? ''} onChange={(e) => set('fecha_corte', e.target.value || null)} />
          </div>
          <div>
            <span className="etiqueta">Estado general</span>
            <SelectorEstado valor={b.estado} onCambiar={(v) => set('estado', v)} compacto />
          </div>
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-obj">Objetivo</label>
            <textarea id="e-obj" rows={2} className="input resize-none" value={b.objetivo} onChange={(e) => set('objetivo', e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-kpi">Indicador de éxito / KPI</label>
            <textarea id="e-kpi" rows={2} className="input resize-none" value={b.indicador_exito} onChange={(e) => set('indicador_exito', e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-crit">Criterio de éxito de la implementación</label>
            <textarea
              id="e-crit"
              rows={3}
              className="input resize-none"
              placeholder="¿Qué condiciones deben cumplirse para considerar exitosa la implementación?"
              value={b.criterio_exito}
              onChange={(e) => set('criterio_exito', e.target.value)}
            />
          </div>
          <div className="col-span-2 border-t border-linea pt-4">
            <div className="mb-2 text-[14px] font-bold text-azul-oscuro">Equipo</div>
            <EditorEquipo valor={equipo} onCambiar={setEquipo} />
            {problema && <p className="mt-2 text-[13px] text-rose-600">{problema}</p>}
          </div>
          <div className="col-span-2 mt-2 flex justify-end gap-2">
            <Boton onClick={onClose}>Cancelar</Boton>
            <Boton type="submit" variante="primario" disabled={!b.nombre.trim() || !!problema || acciones.actualizarMejora.isPending || acciones.establecerMiembros.isPending}>
              Guardar cambios
            </Boton>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Tres alternativas visuales del estado general (como en la lámina de referencia). */
export function SelectorEstado({
  valor,
  onCambiar,
  compacto,
  deshabilitado,
}: {
  valor: EstadoMejora;
  onCambiar: (v: EstadoMejora) => void;
  compacto?: boolean;
  deshabilitado?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Estado general" className="flex flex-wrap gap-2">
      {ESTADOS_MEJORA.map((e) => {
        const est = estiloEstadoMejora[e.value];
        const activo = valor === e.value;
        return (
          <button
            key={e.value}
            type="button"
            role="radio"
            aria-checked={activo}
            disabled={deshabilitado}
            onClick={() => onCambiar(e.value)}
            className={`flex items-center gap-2 rounded-lg px-3 font-medium transition ${compacto ? 'h-9 text-[13px]' : 'h-10 text-[13.5px]'} ${activo ? 'shadow-sm ring-2' : deshabilitado ? 'opacity-45' : 'opacity-80 hover:opacity-100'} disabled:cursor-default`}
            style={{ background: est.suave, color: est.texto, ['--tw-ring-color' as string]: est.color }}
          >
            <span className="flex size-[18px] items-center justify-center rounded-full border-2 bg-white" style={{ borderColor: est.color }}>
              {activo && <span className="size-2 rounded-full" style={{ background: est.color }} />}
            </span>
            {e.label}
          </button>
        );
      })}
    </div>
  );
}
