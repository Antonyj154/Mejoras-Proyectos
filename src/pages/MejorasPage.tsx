import clsx from 'clsx';
import { AlertTriangle, CalendarDays, ListChecks, Pencil, Plus, Search, Trash2, UserRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ESTADOS_FASE, ESTADOS_MEJORA, FASES, label, type EstadoMejora } from '../../shared/constants';
import type { MejoraResumen } from '../../shared/types';
import { useEliminarMejora, useMejoras } from '../api/hooks';
import { BarraAvance, PillEstadoMejora } from '../components/Indicadores';
import { CrearMejoraModal, EditarMejoraModal } from '../components/MejoraForm';
import { Boton } from '../components/ui/Boton';
import { Confirmar } from '../components/ui/Confirmar';
import { colorFase, estiloEstadoMejora } from '../lib/fases';
import { fechaDeMarca } from '../lib/formato';

type Filtro = 'todas' | EstadoMejora;

export function MejorasPage() {
  const { data, isLoading, error } = useMejoras();
  const navigate = useNavigate();
  const eliminar = useEliminarMejora();
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [borrando, setBorrando] = useState<MejoraResumen | null>(null);

  const mejoras = data ?? [];
  const conteo = useMemo(() => {
    const c: Record<Filtro, number> = { todas: mejoras.length, en_diseno: 0, en_implementacion: 0, estabilizada: 0 };
    mejoras.forEach((m) => c[m.estado]++);
    return c;
  }, [mejoras]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return mejoras.filter(
      (m) => (filtro === 'todas' || m.estado === filtro) && (!q || m.nombre.toLowerCase().includes(q) || m.responsable.toLowerCase().includes(q)),
    );
  }, [mejoras, busqueda, filtro]);

  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6">
      <section className="flex flex-wrap items-end justify-between gap-4 pt-8 pb-6">
        <div>
          <p className="text-[12px] font-semibold tracking-[0.14em] text-magenta uppercase">Modelo de Gestión de Implementaciones</p>
          <h1 className="mt-1 text-[34px] leading-tight font-extrabold tracking-tight text-azul-oscuro">Gestión de Mejoras</h1>
          <p className="mt-1 text-[16px] text-tenue">Administración y seguimiento de iniciativas de Transformación y Mejora Continua</p>
        </div>
        <Boton variante="primario" className="h-11 px-5 text-[15px]" onClick={() => setCreando(true)}>
          <Plus className="size-5" /> Nueva mejora
        </Boton>
      </section>

      <section className="tarjeta mb-6 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input h-10 pl-9"
            placeholder="Buscar por nombre o responsable…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar mejoras"
          />
          {busqueda && (
            <button className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600" onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar por estado">
          {(['todas', ...ESTADOS_MEJORA.map((e) => e.value)] as Filtro[]).map((f) => {
            const activo = filtro === f;
            const color = f === 'todas' ? '#102B63' : estiloEstadoMejora[f].color;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={activo}
                onClick={() => setFiltro(f)}
                className={clsx(
                  'flex h-10 items-center gap-2 rounded-lg px-3.5 text-[14px] font-semibold transition',
                  activo ? 'text-white shadow-sm' : 'bg-slate-50 text-tenue hover:bg-slate-100',
                )}
                style={activo ? { background: color } : undefined}
              >
                {f === 'todas' ? 'Todas' : label(ESTADOS_MEJORA, f)}
                <span className={clsx('rounded-full px-1.5 text-[12px]', activo ? 'bg-white/25' : 'bg-white text-slate-500')}>{conteo[f]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="tarjeta h-64 animate-pulse bg-slate-50" />
          ))}
        </div>
      ) : error ? (
        <div className="tarjeta p-10 text-center text-rose-600">No se pudo cargar la información: {error.message}</div>
      ) : mejoras.length === 0 ? (
        <EstadoVacio onCrear={() => setCreando(true)} />
      ) : visibles.length === 0 ? (
        <div className="tarjeta p-12 text-center text-tenue">No hay mejoras que coincidan con la búsqueda o el filtro.</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map((m) => (
            <TarjetaMejora
              key={m.id}
              m={m}
              onAbrir={() => navigate(`/mejoras/${m.id}`)}
              onEditar={() => setEditando(m.id)}
              onEliminar={() => setBorrando(m)}
            />
          ))}
        </div>
      )}

      <CrearMejoraModal abierto={creando} onClose={() => setCreando(false)} onCreada={(id) => navigate(`/mejoras/${id}`)} />
      <EditarMejoraModal id={editando} onClose={() => setEditando(null)} />
      <Confirmar
        abierto={!!borrando}
        titulo="Eliminar mejora"
        textoConfirmar="Eliminar definitivamente"
        ocupado={eliminar.isPending}
        onCancelar={() => setBorrando(null)}
        onConfirmar={() => borrando && eliminar.mutate(borrando.id, { onSuccess: () => setBorrando(null) })}
      >
        <p>
          ¿Seguro que deseas eliminar <strong>«{borrando?.nombre}»</strong>?
        </p>
        <p className="mt-2 text-sm text-tenue">
          También se eliminarán sus seis fases, sus {borrando?.total_tareas ?? 0} tareas, sus riesgos y alertas, y sus columnas
          personalizadas. Esta acción no se puede deshacer.
        </p>
      </Confirmar>
    </main>
  );
}

function TarjetaMejora({ m, onAbrir, onEditar, onEliminar }: { m: MejoraResumen; onAbrir: () => void; onEditar: () => void; onEliminar: () => void }) {
  const color = estiloEstadoMejora[m.estado].color;
  return (
    <article
      className="group tarjeta relative flex cursor-pointer flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-flotante focus-within:ring-3 focus-within:ring-celeste/30"
      onClick={onAbrir}
    >
      <div className="h-1" style={{ background: color }} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start gap-3">
          <h2 className="line-clamp-2 flex-1 text-[18px] leading-snug font-bold text-azul-oscuro">
            <button className="text-left outline-none" onClick={onAbrir}>
              {m.nombre}
            </button>
          </h2>
          <div className="-mt-1 -mr-2 flex opacity-60 transition group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
            <button className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-azul" onClick={onEditar} aria-label={`Editar ${m.nombre}`} title="Editar">
              <Pencil className="size-4" />
            </button>
            <button className="rounded-md p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" onClick={onEliminar} aria-label={`Eliminar ${m.nombre}`} title="Eliminar">
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-tenue">
          <PillEstadoMejora estado={m.estado} />
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" /> Creada {fechaDeMarca(m.created_at)}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-[14px]">
          <UserRound className="size-4 text-slate-400" />
          {m.responsable ? <span className="font-medium text-tinta">{m.responsable}</span> : <span className="text-slate-400 italic">Sin responsable asignado</span>}
        </div>

        <div className="mt-auto pt-5">
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="text-[12px] font-semibold tracking-wide text-tenue uppercase">Avance general</span>
            <span className="text-[20px] font-extrabold text-azul-oscuro">{m.avance}%</span>
          </div>
          <BarraAvance pct={m.avance} color="#2C5DA8" className="h-2" />
          <div className="mt-3 grid grid-cols-6 gap-1" aria-label="Estado por fase">
            {m.fases.map((f) => {
              const c = colorFase(f.numero);
              const relleno = f.total ? Math.round((f.listas / f.total) * 100) : 0;
              return (
                <div key={f.numero} title={`${f.numero}. ${FASES[f.numero - 1].nombre} — ${label(ESTADOS_FASE, f.estado)} (${f.listas}/${f.total})`}>
                  <div className="h-1.5 overflow-hidden rounded-full" style={{ background: c.suave }}>
                    <div className="h-full" style={{ width: `${f.estado === 'en_curso' ? Math.max(relleno, 12) : relleno}%`, background: c.base }} />
                  </div>
                  <div className="mt-1 text-center text-[11px] font-bold" style={{ color: f.estado === 'sin_iniciar' ? '#94a3b8' : c.texto }}>
                    {f.numero}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4 border-t border-linea bg-slate-50/60 px-5 py-2.5 text-[13px] text-tenue">
        <span className="flex items-center gap-1.5">
          <ListChecks className="size-4" /> {m.total_tareas ? `${m.tareas_listas}/${m.total_tareas} tareas listas` : 'Sin tareas aún'}
        </span>
        {m.riesgos_activos > 0 && (
          <span className="flex items-center gap-1.5 font-semibold text-magenta">
            <AlertTriangle className="size-4" /> {m.riesgos_activos} {m.riesgos_activos === 1 ? 'riesgo activo' : 'riesgos activos'}
          </span>
        )}
      </div>
    </article>
  );
}

function EstadoVacio({ onCrear }: { onCrear: () => void }) {
  return (
    <div className="tarjeta flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-6 flex items-center gap-1.5">
        {FASES.map((f) => (
          <span key={f.numero} className="flex size-9 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: colorFase(f.numero).base }}>
            {f.numero}
          </span>
        ))}
      </div>
      <h2 className="text-xl font-bold text-azul-oscuro">Aún no hay mejoras registradas</h2>
      <p className="mt-2 max-w-md text-tenue">
        Crea tu primera iniciativa con solo su nombre. Se generarán automáticamente sus seis fases de implementación y su claqueta ejecutiva.
      </p>
      <Boton variante="primario" className="mt-6" onClick={onCrear}>
        <Plus className="size-4" /> Nueva mejora
      </Boton>
    </div>
  );
}
