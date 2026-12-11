import clsx from 'clsx';
import { ArrowDown, ArrowLeft, ArrowUp, Layers, List, Plus, Search, Settings2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ESTADOS_TAREA } from '../../shared/constants';
import { estadoFase, estaVencida, metricasGestion } from '../../shared/logic';
import type { Tarea } from '../../shared/types';
import { MenuExcel } from '../components/Excel';
import { ResumenGestion } from '../components/Gestion';
import { IconoEstadoFase, NumeroFaseCirculo } from '../components/Indicadores';
import { TareaPanel, type EstadoPanel } from '../components/TareaPanel';
import { GrupoFase, TablaTareas, type ContextoTabla } from '../components/tareas/GrupoFase';
import { Boton } from '../components/ui/Boton';
import { Confirmar } from '../components/ui/Confirmar';
import { colorFase } from '../lib/fases';
import { filtrarTareas, hayFiltros, leerFiltros, leerOrden, opcionesOrden, ordenarTareas, quitarFiltros, type Filtros } from '../lib/filtros';
import { hoyISO } from '../lib/formato';
import { useContextoMejora } from './MejoraLayout';

export function TareasPage() {
  const { detalle, acciones, abrirColumnas, abrirFases } = useContextoMejora();
  const { mejora, fases, columnas } = detalle;
  const params = useParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [busqueda, setBusqueda] = useSearchParams();
  const faseId = Number(params.faseId);
  const fase = params.faseId !== undefined ? fases.find((f) => f.id === faseId) : undefined;
  const indice = fase ? fases.indexOf(fase) : -1;

  const [panel, setPanel] = useState<EstadoPanel>(null);
  const [borrar, setBorrar] = useState<Tarea | null>(null);
  const [resaltada, setResaltada] = useState<number | null>(null);

  const filtros = leerFiltros(busqueda);
  const orden = leerOrden(busqueda);
  const vistaLista = !fase && busqueda.get('vista') === 'lista';
  const filtrando = hayFiltros(filtros) || !!orden;
  const hoy = hoyISO();

  // Abrir una tarea concreta (p. ej. desde "Próximos pasos").
  const tareaParam = Number(busqueda.get('tarea'));
  useEffect(() => {
    if (!tareaParam) return;
    const t = fases.flatMap((f) => f.tareas).find((x) => x.id === tareaParam);
    if (t) {
      setResaltada(t.id);
      setPanel({ modo: 'editar', tarea: t });
      setTimeout(() => setResaltada(null), 2500);
    }
    const n = urlActual();
    n.delete('tarea');
    setBusqueda(n, { replace: true });
  }, [tareaParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctxOrden = useMemo(
    () => ({ columnas, personas: detalle.personas, hoy, posicionFase: Object.fromEntries(fases.map((f) => [f.id, f.numero])) }),
    [columnas, detalle.personas, hoy, fases],
  );
  const preparar = (tareas: Tarea[]) => ordenarTareas(filtrarTareas(tareas, filtros, hoy), orden, ctxOrden);

  if (params.faseId !== undefined && !fase) {
    navigate(`/mejoras/${mejora.id}/tareas${search}`, { replace: true });
    return null;
  }

  const visibles = fase ? [fase] : fases;
  const todas = visibles.flatMap((f) => f.tareas);
  const coinciden = visibles.reduce((n, f) => n + filtrarTareas(f.tareas, filtros, hoy).length, 0);
  const c = fase ? colorFase(fase.numero) : null;
  const m = mejora.columnas_gestion ? metricasGestion(fase ? fase.tareas : todas, hoy) : null;
  const vencidas = todas.filter((t) => estaVencida(t, hoy)).length;

  const cambiarParams = (cambios: Record<string, string | null>) => {
    // Se parte de la URL actual (no del último render) para que dos cambios seguidos no se pisen.
    const n = urlActual();
    for (const [k, v] of Object.entries(cambios)) v ? n.set(k, v) : n.delete(k);
    setBusqueda(n, { replace: true });
  };
  /** Clic en un encabezado: ascendente → descendente → sin orden. */
  const alOrdenar = (clave: string) => {
    const orden = leerOrden(urlActual());
    if (orden?.clave !== clave) return cambiarParams({ orden: clave, dir: 'asc' });
    if (orden.dir === 'asc') return cambiarParams({ dir: 'desc' });
    cambiarParams({ orden: null, dir: null });
  };

  const ctx: ContextoTabla = {
    detalle,
    acciones,
    onEditar: (t) => setPanel({ modo: 'editar', tarea: t }),
    onEliminar: setBorrar,
    resaltada,
    orden,
    onOrdenar: alOrdenar,
  };
  const conBusqueda = (ruta: string) => ({ pathname: ruta, search: quitarParam(search, 'tarea') });

  return (
    <main className="mx-auto max-w-[1680px] px-3 py-5 sm:px-6">
      {/* Encabezado de la pantalla de tareas */}
      <section className="tarjeta mb-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 px-5 py-4">
          {fase ? (
            <>
              <NumeroFaseCirculo numero={fase.numero} tam={56} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-tenue">{mejora.nombre}</p>
                <h1 className="text-[26px] leading-tight font-extrabold text-azul-oscuro">
                  <span style={{ color: c!.texto }}>Fase {fase.numero}</span> · {fase.nombre}
                </h1>
                {fase.descripcion && <p className="text-[15px] text-tenue">{fase.descripcion}</p>}
              </div>
            </>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-tenue">{mejora.nombre}</p>
              <h1 className="text-[26px] leading-tight font-extrabold text-azul-oscuro">Gestión de tareas · Todas las fases</h1>
              <p className="text-[15px] text-tenue">
                {fases.length} {fases.length === 1 ? 'fase' : 'fases'} · {todas.length} {todas.length === 1 ? 'tarea' : 'tareas'}
                {vencidas > 0 && <span className="font-semibold text-rose-600"> · {vencidas} {vencidas === 1 ? 'vencida' : 'vencidas'}</span>}
              </p>
            </div>
          )}
          {m && <ResumenGestion m={m} className="rounded-xl border border-linea px-4 py-2" />}
          <div className="flex flex-wrap gap-2">
            <Boton onClick={() => navigate(`/mejoras/${mejora.id}`)}>
              <ArrowLeft className="size-4" /> Volver a claqueta
            </Boton>
            <MenuExcel detalle={detalle} />
            {detalle.permisos.editar && fases.length > 0 && (
              <Boton variante="primario" onClick={() => setPanel({ modo: 'crear', faseId: fase?.id ?? fases[0].id })}>
                <Plus className="size-4" /> Nueva tarea
              </Boton>
            )}
          </div>
        </div>
        {/* Selector de fases */}
        <nav aria-label="Seleccionar fase" className="scroll-fino flex gap-1 overflow-x-auto border-t border-linea bg-slate-50/70 px-3 py-2">
          <Link
            to={conBusqueda(`/mejoras/${mejora.id}/tareas`)}
            className={clsx('flex shrink-0 items-center rounded-lg px-3 py-2 text-[13.5px] font-semibold transition', !fase ? 'bg-azul-oscuro text-white shadow-sm' : 'text-tenue hover:bg-white')}
          >
            Todas
          </Link>
          {fases.map((f) => {
            const activo = f.id === fase?.id;
            const col = colorFase(f.numero);
            return (
              <Link
                key={f.id}
                to={conBusqueda(`/mejoras/${mejora.id}/fases/${f.id}`)}
                aria-current={activo ? 'page' : undefined}
                className={clsx('flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold transition', activo ? 'bg-white shadow-sm ring-2' : 'text-tenue hover:bg-white')}
                style={activo ? { ['--tw-ring-color' as string]: col.base, color: col.texto } : undefined}
              >
                <NumeroFaseCirculo numero={f.numero} tam={24} />
                <span className="whitespace-nowrap">{f.nombre}</span>
                <IconoEstadoFase estado={estadoFase(f.tareas)} className="size-3.5" />
                <span className="rounded-full bg-slate-200/70 px-1.5 text-[11.5px] text-slate-600">{f.tareas.length}</span>
              </Link>
            );
          })}
          {detalle.permisos.editar && (
            <button type="button" onClick={abrirFases} className="ml-1 flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-azul hover:bg-white" title="Configurar fases">
              <Settings2 className="size-4" /> Fases
            </button>
          )}
        </nav>
        {fases.length > 0 && (
          <BarraFiltros
            filtros={filtros}
            orden={orden}
            opciones={opcionesOrden(columnas, mejora.columnas_gestion, vistaLista)}
            cambiar={cambiarParams}
            limpiar={() => setBusqueda(quitarFiltros(urlActual()), { replace: true })}
            coinciden={coinciden}
            total={todas.length}
            vista={fase ? null : vistaLista ? 'lista' : 'fases'}
          />
        )}
      </section>

      {fases.length === 0 ? (
        <div className="tarjeta px-6 py-14 text-center">
          <Layers className="mx-auto size-10 text-slate-300" />
          <p className="mt-3 text-lg font-semibold text-azul-oscuro">Aún no hay fases</p>
          <p className="mt-1 text-tenue">Las tareas se organizan por fases. {detalle.permisos.editar ? 'Crea la primera para empezar.' : 'El Responsable debe configurarlas.'}</p>
          {detalle.permisos.editar && (
            <Boton variante="primario" className="mt-4" onClick={abrirFases}>
              <Settings2 className="size-4" /> Configurar fases
            </Boton>
          )}
        </div>
      ) : vistaLista ? (
        <section className="overflow-hidden rounded-xl border border-linea bg-white shadow-suave" aria-label="Lista completa de tareas">
          <TablaTareas
            {...ctx}
            tareas={preparar(todas)}
            arrastrable={false}
            conFase
            vacio={todas.length ? 'Ninguna tarea coincide con los filtros.' : 'Aún no hay tareas.'}
          />
        </section>
      ) : (
        <div className="flex flex-col gap-5">
          {visibles
            .filter((f) => fase || !hayFiltros(filtros) || filtrarTareas(f.tareas, filtros, hoy).length > 0)
            .map((f) => (
              <GrupoFase key={f.id} {...ctx} fase={f} tareas={preparar(f.tareas)} filtrando={filtrando} />
            ))}
          {!fase && hayFiltros(filtros) && coinciden === 0 && (
            <div className="tarjeta px-6 py-10 text-center text-tenue">Ninguna tarea coincide con los filtros.</div>
          )}
        </div>
      )}

      {fase && (
        <div className="mt-5 flex justify-between text-[14px] font-semibold">
          {indice > 0 ? (
            <Link className="text-azul hover:underline" to={conBusqueda(`/mejoras/${mejora.id}/fases/${fases[indice - 1].id}`)}>
              ← Fase {indice}: {fases[indice - 1].nombre}
            </Link>
          ) : (
            <span />
          )}
          {indice < fases.length - 1 && (
            <Link className="text-azul hover:underline" to={conBusqueda(`/mejoras/${mejora.id}/fases/${fases[indice + 1].id}`)}>
              Fase {indice + 2}: {fases[indice + 1].nombre} →
            </Link>
          )}
        </div>
      )}

      <TareaPanel
        estado={panel}
        onClose={() => setPanel(null)}
        detalle={detalle}
        acciones={acciones}
        abrirColumnas={detalle.permisos.editar ? abrirColumnas : undefined}
        onEliminar={(t) => setBorrar(t)}
      />
      <Confirmar
        abierto={!!borrar}
        titulo="Eliminar tarea"
        onCancelar={() => setBorrar(null)}
        onConfirmar={() => {
          if (!borrar) return;
          acciones.eliminarTarea.mutate(borrar.id);
          if (panel?.modo === 'editar' && panel.tarea.id === borrar.id) setPanel(null);
          setBorrar(null);
        }}
      >
        ¿Eliminar la tarea <strong>«{borrar?.nombre}»</strong>? También se eliminarán sus valores personalizados.
      </Confirmar>
    </main>
  );
}

const urlActual = () => new URLSearchParams(window.location.search);

function quitarParam(search: string, clave: string) {
  const p = new URLSearchParams(search);
  p.delete(clave);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Búsqueda, filtros por estado y fechas, orden y tipo de vista. */
function BarraFiltros({
  filtros,
  orden,
  opciones,
  cambiar,
  limpiar,
  coinciden,
  total,
  vista,
}: {
  filtros: Filtros;
  orden: { clave: string; dir: 'asc' | 'desc' } | null;
  opciones: { clave: string; nombre: string }[];
  cambiar: (c: Record<string, string | null>) => void;
  limpiar: () => void;
  coinciden: number;
  total: number;
  vista: 'fases' | 'lista' | null;
}) {
  // La búsqueda se escribe en la URL con un pequeño retraso para no saturar el historial.
  const [q, setQ] = useState(filtros.q);
  useEffect(() => setQ(filtros.q), [filtros.q]);
  useEffect(() => {
    if (q === filtros.q) return;
    const t = setTimeout(() => cambiar({ q: q || null }), 200);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const activos = hayFiltros(filtros);
  const fecha = 'h-9 w-[138px] rounded-lg border border-linea bg-white px-2 text-[13px] tabular-nums outline-none focus:border-celeste';
  return (
    <div className="flex flex-col gap-2 border-t border-linea px-4 py-3" role="search" aria-label="Filtrar tareas">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar tarea por nombre…"
            aria-label="Buscar tarea por nombre"
            className="h-9 w-full rounded-lg border border-linea bg-white pr-3 pl-9 text-[14px] outline-none focus:border-celeste"
          />
        </div>
        <select
          value={filtros.estado}
          onChange={(e) => cambiar({ estado: e.target.value || null })}
          aria-label="Filtrar por estado"
          className={clsx('h-9 rounded-lg border bg-white px-2 text-[13.5px] outline-none focus:border-celeste', filtros.estado ? 'border-azul font-semibold text-azul-oscuro' : 'border-linea')}
        >
          <option value="">Todos los estados</option>
          {ESTADOS_TAREA.map((e) => (
            <option key={e.value} value={e.value}>{e.label}</option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={filtros.vencidas}
          onClick={() => cambiar({ vencidas: filtros.vencidas ? null : '1' })}
          className={clsx('h-9 rounded-lg border px-3 text-[13.5px] font-semibold transition', filtros.vencidas ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-linea bg-white text-tenue hover:text-azul-oscuro')}
        >
          Solo vencidas
        </button>
        <div className="flex items-center gap-1.5">
          <label htmlFor="orden-tareas" className="text-[13px] font-semibold text-tenue">Ordenar por</label>
          <select
            id="orden-tareas"
            value={orden?.clave ?? ''}
            onChange={(e) => cambiar(e.target.value ? { orden: e.target.value, dir: orden?.dir ?? 'asc' } : { orden: null, dir: null })}
            className={clsx('h-9 max-w-[200px] rounded-lg border bg-white px-2 text-[13.5px] outline-none focus:border-celeste', orden ? 'border-azul font-semibold text-azul-oscuro' : 'border-linea')}
          >
            <option value="">Orden manual</option>
            {opciones.map((o) => (
              <option key={o.clave} value={o.clave}>{o.nombre}</option>
            ))}
          </select>
          {orden && (
            <button
              type="button"
              onClick={() => cambiar({ dir: orden.dir === 'asc' ? 'desc' : 'asc' })}
              className="flex size-9 items-center justify-center rounded-lg border border-linea bg-white text-azul-oscuro hover:bg-slate-50"
              aria-label={orden.dir === 'asc' ? 'Orden ascendente. Cambiar a descendente' : 'Orden descendente. Cambiar a ascendente'}
              title={orden.dir === 'asc' ? 'Ascendente' : 'Descendente'}
            >
              {orden.dir === 'asc' ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}
            </button>
          )}
        </div>
        {vista && (
          <div className="ml-auto flex rounded-lg border border-linea bg-white p-0.5" role="group" aria-label="Vista">
            {(
              [
                ['fases', 'Por fase', Layers],
                ['lista', 'Lista completa', List],
              ] as const
            ).map(([v, nombre, Icono]) => (
              <button
                key={v}
                type="button"
                aria-pressed={vista === v}
                onClick={() => cambiar({ vista: v === 'lista' ? 'lista' : null })}
                className={clsx('flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold', vista === v ? 'bg-azul-oscuro text-white' : 'text-tenue hover:text-azul-oscuro')}
              >
                <Icono className="size-4" /> {nombre}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <fieldset className="flex items-center gap-1.5">
          <legend className="sr-only">Fecha de inicio</legend>
          <span className="font-semibold text-tenue">Inicio</span>
          <input type="date" className={fecha} value={filtros.ini_desde} max={filtros.ini_hasta || undefined} onChange={(e) => cambiar({ ini_desde: e.target.value || null })} aria-label="Fecha de inicio desde" />
          <span className="text-slate-400">a</span>
          <input type="date" className={fecha} value={filtros.ini_hasta} min={filtros.ini_desde || undefined} onChange={(e) => cambiar({ ini_hasta: e.target.value || null })} aria-label="Fecha de inicio hasta" />
        </fieldset>
        <fieldset className="flex items-center gap-1.5">
          <legend className="sr-only">Fecha de fin</legend>
          <span className="font-semibold text-tenue">Fin</span>
          <input type="date" className={fecha} value={filtros.fin_desde} max={filtros.fin_hasta || undefined} onChange={(e) => cambiar({ fin_desde: e.target.value || null })} aria-label="Fecha de fin desde" />
          <span className="text-slate-400">a</span>
          <input type="date" className={fecha} value={filtros.fin_hasta} min={filtros.fin_desde || undefined} onChange={(e) => cambiar({ fin_hasta: e.target.value || null })} aria-label="Fecha de fin hasta" />
        </fieldset>
        <span className="ml-auto text-tenue" data-testid="conteo-tareas" aria-live="polite">
          {activos ? (
            <>
              <strong className="text-azul-oscuro">{coinciden}</strong> de {total} {total === 1 ? 'tarea' : 'tareas'}
            </>
          ) : (
            `${total} ${total === 1 ? 'tarea' : 'tareas'}`
          )}
          {orden && ' · el orden manual (arrastrar) se desactiva mientras ordenas'}
        </span>
        {activos && (
          <button type="button" onClick={limpiar} className="flex items-center gap-1 font-semibold text-azul hover:underline">
            <X className="size-3.5" /> Limpiar filtros
          </button>
        )}
      </div>
    </div>
  );
}
