import { BarChart3, CalendarDays, FileText, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ESTADOS_FASE, label } from '../../shared/constants';
import { estadoFase, metricasGestion, progreso } from '../../shared/logic';
import { plantilla } from '../../shared/plantillas';
import type { Fase } from '../../shared/types';
import { LineaFases } from '../components/claqueta/LineaFases';
import { ModuloSolido } from '../components/claqueta/Modulos';
import { ProximosPasos } from '../components/claqueta/ProximosPasos';
import { RiesgosAlertas } from '../components/claqueta/Riesgos';
import { BarraGestion, COLOR_ESPERADO, COLOR_REAL, PillDesviacion } from '../components/Gestion';
import { BarraAvance, IconoEstadoFase, NumeroFaseCirculo } from '../components/Indicadores';
import { SelectorEstado } from '../components/MejoraForm';
import { CampoAuto } from '../components/ui/CampoAuto';
import { colorFase } from '../lib/fases';
import { hoyISO } from '../lib/formato';
import { useContextoMejora } from './MejoraLayout';

export function ClaquetaPage() {
  const { detalle, acciones, abrirColumnas, abrirFases } = useContextoMejora();
  const { mejora, fases, riesgos, permisos } = detalle;
  const lectura = !permisos.editar;
  const guardar = (campo: Parameters<typeof acciones.actualizarMejora.mutate>[0]) => acciones.actualizarMejora.mutate(campo);
  const total = progreso(fases.flatMap((f) => f.tareas));
  const gestion = mejora.columnas_gestion ? metricasGestion(fases.flatMap((f) => f.tareas), hoyISO()) : null;

  return (
    <main className="mx-auto max-w-[1680px] px-3 py-5 sm:px-6">
      <div className="claqueta rounded-2xl border border-linea bg-white px-5 pt-5 pb-4 shadow-suave sm:px-7">
        {/* ───── Encabezado ───── */}
        <header className="grid grid-cols-1 items-center gap-4 border-b-2 border-gris pb-4 lg:grid-cols-[260px_minmax(0,1fr)_260px]">
          <div className="order-2 flex items-center gap-3 lg:order-1">
            <AnilloAvance pct={total.pct} />
            <div className="leading-tight">
              <div className="text-[12px] font-semibold tracking-wide text-tenue uppercase">Avance general</div>
              <div className="text-[13px] text-tenue">
                {total.total ? `${total.listas} de ${total.total} tareas listas` : 'Sin tareas registradas'}
              </div>
            </div>
          </div>
          <div className="order-1 text-center lg:order-2">
            <h1 className="text-[28px] leading-[1.05] font-extrabold tracking-[-0.01em] break-words text-azul-oscuro uppercase sm:text-[36px] 2xl:text-[42px]">
              {mejora.nombre}
            </h1>
            <p className="mt-1.5 text-[17px] text-tenue sm:text-[19px]">{plantilla(mejora.tipo).subtitulo}</p>
          </div>
          <div className="order-3 flex lg:justify-end">
            <div className="flex items-center gap-2.5 rounded-full border border-linea bg-white px-4 py-2 shadow-suave">
              <span className="text-[18px] font-extrabold text-azul-oscuro">MGI</span>
              <span className="h-5 w-[2px] bg-azul-oscuro/70" />
              <span className="text-[12.5px] leading-tight text-tinta">Transformación y<br />Mejora Continua</span>
            </div>
          </div>
        </header>

        {/* ───── Columnas de gestión (promedios de la mejora o proyecto) ───── */}
        {gestion && (
          <section aria-label="Columnas de gestión" className="mt-4 grid gap-3 rounded-xl border border-azul/20 bg-[#F5F8FD] px-4 py-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-center sm:gap-6" data-testid="gestion-claqueta">
            <div className="text-[12px] font-bold tracking-wide text-azul-oscuro uppercase">Columnas de gestión</div>
            <div>
              <div className="text-[12px] font-semibold text-tenue">Avance real (promedio)</div>
              <BarraGestion pct={gestion.real} color={COLOR_REAL} />
            </div>
            <div>
              <div className="text-[12px] font-semibold text-tenue">Avance esperado a hoy</div>
              <BarraGestion pct={gestion.esperado} color={COLOR_ESPERADO} />
            </div>
            <div>
              <div className="text-[12px] font-semibold text-tenue">Desviación</div>
              <PillDesviacion valor={gestion.desviacion} className="text-[14px]" />
            </div>
          </section>
        )}

        {/* ───── Fases ───── */}
        <div className="py-4">
          <LineaFases mejoraId={mejora.id} fases={fases} gestion={mejora.columnas_gestion} onConfigurar={permisos.editar ? abrirFases : undefined} />
        </div>

        {/* ───── Cuerpo en tres columnas ───── */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-[1.06fr_1fr_0.98fr]">
          {/* Resumen ejecutivo */}
          <ModuloSolido icono={FileText} titulo="Resumen ejecutivo" fondo="linear-gradient(90deg,#5B2D82,#7135A0)">
            <div className="flex flex-1 flex-col gap-3 px-5 py-5">
              <Fila etiqueta="Iniciativa:">
                <CampoAuto valor={mejora.nombre} obligatorio maxLength={200} ariaLabel="Iniciativa" soloLectura={lectura} onGuardar={(v) => guardar({ nombre: v })} />
              </Fila>
              <Fila etiqueta="Responsable:">
                <CampoAuto valor={mejora.responsable} maxLength={200} ariaLabel="Responsable" soloLectura={lectura} placeholder="Sin asignar" onGuardar={(v) => guardar({ responsable: v })} />
              </Fila>
              <Fila etiqueta="Dueño del proceso:">
                <CampoAuto valor={mejora.dueno_proceso} maxLength={200} ariaLabel="Dueño del proceso" soloLectura={lectura} placeholder="Sin asignar" onGuardar={(v) => guardar({ dueno_proceso: v })} />
              </Fila>
              <Fila etiqueta="Fecha de corte:">
                <div className="relative">
                  <CampoAuto tipo="date" valor={mejora.fecha_corte ?? ''} ariaLabel="Fecha de corte" soloLectura={lectura} onGuardar={(v) => guardar({ fecha_corte: v || null })} className="fecha-icono pr-10" />
                  <CalendarDays className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-azul-oscuro/70" />
                </div>
              </Fila>
              <Fila etiqueta="Objetivo:" arriba crece>
                <CampoAuto multilinea filas={3} className="h-full min-h-[84px]" valor={mejora.objetivo} ariaLabel="Objetivo" soloLectura={lectura} placeholder="¿Qué problema resuelve esta mejora?" onGuardar={(v) => guardar({ objetivo: v })} />
              </Fila>
              <Fila etiqueta="Indicador de éxito / KPI:" arriba crece>
                <CampoAuto multilinea filas={3} className="h-full min-h-[84px]" valor={mejora.indicador_exito} ariaLabel="Indicador de éxito / KPI" soloLectura={lectura} placeholder="¿Cómo medimos el éxito?" onGuardar={(v) => guardar({ indicador_exito: v })} />
              </Fila>
              <div className="flex flex-col gap-2 pt-2 min-[1700px]:flex-row min-[1700px]:items-center min-[1700px]:gap-3">
                <span className="shrink-0 text-[15px] font-bold text-azul-oscuro">Estado general:</span>
                <SelectorEstado valor={mejora.estado} onCambiar={(estado) => guardar({ estado })} compacto deshabilitado={lectura} />
              </div>
            </div>
          </ModuloSolido>

          {/* Evidencias clave por fase */}
          <ModuloSolido icono={BarChart3} titulo="Evidencias clave por fase" fondo="linear-gradient(90deg,#102B63,#163B82)">
            <ul className={`flex flex-1 flex-col px-5 py-2 ${fases.length > 6 ? 'scroll-fino max-h-[640px] overflow-y-auto print:max-h-none' : ''}`}>
              {fases.map((f) => (
                <FilaEvidencia key={f.id} fase={f} mejoraId={mejora.id} soloLectura={!permisos.avance} onGuardar={(v) => acciones.actualizarFase.mutate({ faseId: f.id, evidencia_avance: v })} />
              ))}
              {fases.length === 0 && <li className="py-6 text-center text-[14px] text-tenue">Sin fases configuradas.</li>}
            </ul>
          </ModuloSolido>

          {/* Riesgos + Próximos pasos */}
          <div className="flex flex-col gap-4 lg:col-span-2 xl:col-span-1">
            <RiesgosAlertas riesgos={riesgos} acciones={acciones} editable={permisos.avance} />
            <ProximosPasos detalle={detalle} abrirColumnas={permisos.editar ? abrirColumnas : undefined} />
          </div>
        </div>

        {/* ───── Criterio de éxito ───── */}
        <section className="mt-4 flex flex-col overflow-hidden rounded-xl bg-[#F1EEF8] sm:flex-row sm:items-stretch">
          <div className="flex items-center gap-0 sm:w-[46%] xl:w-[40%] 2xl:w-[37%]">
            <div
              className="flex h-full min-h-[76px] w-[110px] shrink-0 items-center justify-center bg-gradient-to-br from-[#5B2D82] to-[#7135A0]"
              style={{ clipPath: 'polygon(0 0, 100% 0, 84% 100%, 0 100%)' }}
            >
              <Trophy className="size-9 -translate-x-1 text-white" strokeWidth={1.8} />
            </div>
            <h2 className="px-4 text-[20px] leading-tight font-bold text-violeta lg:text-[24px]">Criterio de éxito de la implementación</h2>
          </div>
          <div className="my-3 hidden w-[2px] bg-[#D9D2EA] sm:block" />
          <div className="flex flex-1 items-center px-4 py-3">
            <CampoAuto
              multilinea
              filas={2}
              valor={mejora.criterio_exito}
              ariaLabel="Criterio de éxito de la implementación" soloLectura={lectura}
              placeholder={
                lectura
                  ? 'Sin definir'
                  : 'Describe qué condiciones deben cumplirse para considerar exitosa la implementación (p. ej.: funciona, es adoptada por el negocio y genera el resultado para el cual fue diseñada).'
              }
              onGuardar={(v) => guardar({ criterio_exito: v })}
              className="!border-transparent !bg-transparent text-[16.5px] leading-relaxed text-[#1E2C5A] hover:!border-[#D9D2EA] focus:!bg-white"
            />
          </div>
        </section>

        <footer className="mt-2.5 flex flex-wrap justify-between gap-2 text-[12.5px] text-tinta">
          <span>
            <strong>Uso sugerido:</strong> iniciativas tecnológicas, procesos de negocio o soluciones híbridas.
          </span>
          <span className="text-tenue">
            <span className="mr-2 font-bold tracking-tighter text-slate-400 italic">//</span>Transformación y Mejora Continua
          </span>
        </footer>
      </div>
    </main>
  );
}

function Fila({ etiqueta, children, arriba, crece }: { etiqueta: string; children: React.ReactNode; arriba?: boolean; crece?: boolean }) {
  return (
    <div className={`flex flex-col gap-1 sm:flex-row sm:gap-3 ${arriba ? 'sm:items-stretch' : 'sm:items-center'} ${crece ? 'flex-1' : ''}`}>
      <span className={`w-[150px] shrink-0 text-[15px] leading-tight font-bold text-azul-oscuro ${arriba ? 'sm:pt-2.5' : ''}`}>{etiqueta}</span>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

function FilaEvidencia({ fase, mejoraId, onGuardar, soloLectura }: { fase: Fase; mejoraId: number; onGuardar: (v: string) => void; soloLectura?: boolean }) {
  const estado = estadoFase(fase.tareas);
  const p = progreso(fase.tareas);
  const c = colorFase(fase.numero);
  return (
    <li className="grid grid-cols-[minmax(0,0.9fr)_2px_minmax(0,1.15fr)] items-center gap-4 border-b border-gris py-2.5 last:border-0">
      <Link to={`/mejoras/${mejoraId}/fases/${fase.id}`} className="group flex items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-celeste/40" title="Ver tareas de la fase">
        <NumeroFaseCirculo numero={fase.numero} tam={44} className="transition-transform group-hover:scale-105" />
        <span className="min-w-0">
          <span className="block text-[15.5px] leading-tight font-bold text-azul-oscuro group-hover:underline">{fase.nombre}</span>
          <span className="mt-1 flex items-center gap-1 text-[12px] font-semibold" style={{ color: estado === 'sin_iniciar' ? '#94a3b8' : c.texto }}>
            <IconoEstadoFase estado={estado} className="size-3.5" />
            {label(ESTADOS_FASE, estado)}
            {p.total > 0 && <span className="font-medium text-tenue">· {p.listas}/{p.total}</span>}
          </span>
        </span>
      </Link>
      <span className="h-[70%] w-[2px] bg-gris" />
      <div className="min-w-0">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-[12.5px] text-tenue">Evidencia / avance</span>
          {p.total > 0 && <BarraAvance pct={p.pct} color={c.base} className="!h-1 max-w-[70px]" />}
        </div>
        <CampoAuto multilinea filas={1} valor={fase.evidencia_avance} ariaLabel={`Evidencia / avance de ${fase.nombre}`} soloLectura={soloLectura} placeholder={soloLectura ? '—' : undefined} onGuardar={onGuardar} className="min-h-[38px] py-1.5 text-[14px] field-sizing-content max-h-28" />
      </div>
    </li>
  );
}

function AnilloAvance({ pct }: { pct: number }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  return (
    <div className="relative size-[56px] shrink-0">
      <svg viewBox="0 0 56 56" className="size-full -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" stroke="#E9EDF3" strokeWidth="6" />
        <circle cx="28" cy="28" r={r} fill="none" stroke="url(#g-av)" strokeWidth="6" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-700" />
        <defs>
          <linearGradient id="g-av" x1="0" x2="1">
            <stop offset="0" stopColor="#42A9E8" />
            <stop offset="1" stopColor="#2C5DA8" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[14px] font-extrabold text-azul-oscuro">{pct}%</span>
    </div>
  );
}
