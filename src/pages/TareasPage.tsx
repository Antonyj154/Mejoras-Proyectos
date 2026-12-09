import clsx from 'clsx';
import { ArrowLeft, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { type NumeroFase } from '../../shared/constants';
import { estadoFase } from '../../shared/logic';
import type { Tarea } from '../../shared/types';
import { IconoEstadoFase, NumeroFaseCirculo } from '../components/Indicadores';
import { TareaPanel, type EstadoPanel } from '../components/TareaPanel';
import { GrupoFase } from '../components/tareas/GrupoFase';
import { Boton } from '../components/ui/Boton';
import { Confirmar } from '../components/ui/Confirmar';
import { colorFase } from '../lib/fases';
import { useContextoMejora } from './MejoraLayout';

export function TareasPage() {
  const { detalle, acciones, abrirColumnas } = useContextoMejora();
  const { mejora, fases, columnas } = detalle;
  const params = useParams();
  const navigate = useNavigate();
  const [busqueda, setBusqueda] = useSearchParams();
  const n = Number(params.numero);
  const numero = (n >= 1 && n <= 6 ? n : null) as NumeroFase | null;
  const fase = numero ? fases[numero - 1] : null;

  const [panel, setPanel] = useState<EstadoPanel>(null);
  const [borrar, setBorrar] = useState<Tarea | null>(null);
  const [resaltada, setResaltada] = useState<number | null>(null);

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
    busqueda.delete('tarea');
    setBusqueda(busqueda, { replace: true });
  }, [tareaParam]); // eslint-disable-line react-hooks/exhaustive-deps

  if (params.numero !== undefined && !numero) {
    navigate(`/mejoras/${mejora.id}/tareas`, { replace: true });
    return null;
  }

  const visibles = fase ? [fase] : fases;
  const c = numero ? colorFase(numero) : null;

  return (
    <main className="mx-auto max-w-[1680px] px-3 py-5 sm:px-6">
      {/* Encabezado de la pantalla de tareas */}
      <section className="tarjeta mb-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 px-5 py-4">
          {fase && numero ? (
            <>
              <NumeroFaseCirculo numero={numero} tam={56} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-tenue">{mejora.nombre}</p>
                <h1 className="text-[26px] leading-tight font-extrabold text-azul-oscuro">
                  <span style={{ color: c!.texto }}>Fase {numero}</span> · {fase.nombre}
                </h1>
                <p className="text-[15px] text-tenue">{fase.descripcion}</p>
              </div>
            </>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-tenue">{mejora.nombre}</p>
              <h1 className="text-[26px] leading-tight font-extrabold text-azul-oscuro">Gestión de tareas · Todas las fases</h1>
              <p className="text-[15px] text-tenue">Las seis fases del Modelo de Gestión de Implementaciones y sus tareas.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Boton onClick={() => navigate(`/mejoras/${mejora.id}`)}>
              <ArrowLeft className="size-4" /> Volver a claqueta
            </Boton>
            <Boton variante="primario" onClick={() => setPanel({ modo: 'crear', fase: numero ?? 1 })}>
              <Plus className="size-4" /> Nueva tarea
            </Boton>
          </div>
        </div>
        {/* Selector de fases */}
        <nav aria-label="Seleccionar fase" className="scroll-fino flex gap-1 overflow-x-auto border-t border-linea bg-slate-50/70 px-3 py-2">
          <Link
            to={`/mejoras/${mejora.id}/tareas`}
            className={clsx('flex shrink-0 items-center rounded-lg px-3 py-2 text-[13.5px] font-semibold transition', !numero ? 'bg-azul-oscuro text-white shadow-sm' : 'text-tenue hover:bg-white')}
          >
            Todas
          </Link>
          {fases.map((f) => {
            const activo = f.numero === numero;
            const col = colorFase(f.numero);
            return (
              <Link
                key={f.numero}
                to={`/mejoras/${mejora.id}/fases/${f.numero}`}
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
        </nav>
      </section>

      <div className="flex flex-col gap-5">
        {visibles.map((f) => (
          <GrupoFase
            key={f.numero}
            fase={f}
            columnas={columnas}
            acciones={acciones}
            resaltada={resaltada}
            onEditar={(t) => setPanel({ modo: 'editar', tarea: t })}
            onEliminar={setBorrar}
          />
        ))}
      </div>

      {numero && (
        <div className="mt-5 flex justify-between text-[14px] font-semibold">
          {numero > 1 ? (
            <Link className="text-azul hover:underline" to={`/mejoras/${mejora.id}/fases/${numero - 1}`}>← Fase {numero - 1}: {fases[numero - 2].nombre}</Link>
          ) : <span />}
          {numero < 6 && (
            <Link className="text-azul hover:underline" to={`/mejoras/${mejora.id}/fases/${numero + 1}`}>Fase {numero + 1}: {fases[numero].nombre} →</Link>
          )}
        </div>
      )}

      <TareaPanel
        estado={panel}
        onClose={() => setPanel(null)}
        detalle={detalle}
        acciones={acciones}
        abrirColumnas={abrirColumnas}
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
