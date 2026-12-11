import clsx from 'clsx';
import { ChevronRight, Layers, Settings2 } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ESTADOS_FASE, label } from '../../../shared/constants';
import { estadoFase, metricasGestion, progreso } from '../../../shared/logic';
import type { Fase } from '../../../shared/types';
import { colorDesviacion, colorFase } from '../../lib/fases';
import { hoyISO } from '../../lib/formato';
import { IconoEstadoFase } from '../Indicadores';

/**
 * Línea horizontal de las fases. Cada fase navega a su grupo de tareas. Con más de seis fases
 * la línea se desplaza horizontalmente para no comprimir los nombres.
 */
export function LineaFases({ mejoraId, fases, gestion, onConfigurar }: { mejoraId: number; fases: Fase[]; gestion?: boolean; onConfigurar?: () => void }) {
  if (fases.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-linea px-6 py-8 text-center">
        <Layers className="size-8 text-slate-300" />
        <p className="font-semibold text-azul-oscuro">Aún no hay fases</p>
        {onConfigurar && (
          <button type="button" onClick={onConfigurar} className="no-print flex items-center gap-1.5 text-[14px] font-semibold text-azul hover:underline">
            <Settings2 className="size-4" /> Configurar fases
          </button>
        )}
      </div>
    );
  const muchas = fases.length > 6;
  const hoy = hoyISO();
  return (
    <nav
      aria-label="Fases"
      className={clsx(
        muchas ? 'scroll-fino flex items-stretch gap-0 overflow-x-auto pb-2' : 'grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:flex xl:items-stretch xl:gap-0',
      )}
    >
      {fases.map((f, i) => {
        const c = colorFase(f.numero);
        const estado = estadoFase(f.tareas);
        const p = progreso(f.tareas);
        const m = gestion ? metricasGestion(f.tareas, hoy) : null;
        return (
          <Fragment key={f.id}>
            <Link
              to={`/mejoras/${mejoraId}/fases/${f.id}`}
              className={clsx(
                'group relative flex min-w-0 flex-1 items-start gap-3 rounded-xl py-2 pr-4 pl-1 outline-none focus-visible:ring-3 focus-visible:ring-celeste/40',
                muchas && 'min-w-[210px] shrink-0',
              )}
              title={`Ver tareas de la fase ${f.numero}: ${f.nombre}`}
            >
              {/* Fondo en forma de flecha, como en la lámina de referencia */}
              <span
                aria-hidden
                className="absolute inset-y-0 right-0 left-6 transition-colors duration-200"
                style={{
                  clipPath: 'polygon(0 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 0 100%)',
                  background: `linear-gradient(90deg, ${c.suave} 0%, #F5F7FB 100%)`,
                }}
              />
              <span
                aria-hidden
                className="absolute inset-y-0 right-0 left-6 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                style={{
                  clipPath: 'polygon(0 0, calc(100% - 16px) 0, 100% 50%, calc(100% - 16px) 100%, 0 100%)',
                  background: `linear-gradient(90deg, ${c.base}26 0%, ${c.suave} 100%)`,
                }}
              />
              <span
                className={clsx(
                  'relative z-10 mt-0.5 flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-[0_4px_10px_-4px_rgb(0_0_0/0.35),inset_0_-3px_0_rgb(0_0_0/0.12)] transition-transform duration-200 group-hover:scale-105',
                  muchas ? 'size-[42px] text-[19px]' : 'size-[52px] text-[24px]',
                )}
                style={{ background: c.base }}
              >
                {f.numero}
              </span>
              <span className="relative z-10 min-w-0 pt-0.5">
                <span className={clsx('block leading-[1.15] font-bold text-azul-oscuro', muchas ? 'text-[15px]' : 'text-[16px] 2xl:text-[17px]')}>{f.nombre}</span>
                {f.descripcion && <span className="mt-1 block text-[13px] leading-snug text-tenue 2xl:text-[13.5px]">{f.descripcion}</span>}
                <span className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold" style={{ color: estado === 'sin_iniciar' ? '#94a3b8' : c.texto }}>
                  <IconoEstadoFase estado={estado} className="size-3.5" />
                  {label(ESTADOS_FASE, estado)}
                  {p.total > 0 && <span className="font-medium text-tenue">· {p.listas}/{p.total}</span>}
                </span>
                {m && m.tareas > 0 && (
                  <span className="mt-1 flex flex-wrap gap-x-2 text-[11.5px] font-semibold text-slate-600 tabular-nums" data-testid="gestion-fase">
                    <span title="Avance real promedio">Real {m.real}%</span>
                    <span title="Avance esperado promedio">Esp. {m.esperado ?? '—'}{m.esperado !== null && '%'}</span>
                    <span title="Desviación promedio" style={{ color: colorDesviacion(m.desviacion) }}>
                      Desv. {m.desviacion ?? '—'}
                      {m.desviacion !== null && '%'}
                    </span>
                  </span>
                )}
              </span>
            </Link>
            {i < fases.length - 1 && (
              <ChevronRight aria-hidden className={clsx('shrink-0 self-center text-slate-300', muchas ? 'block' : 'hidden xl:block')} strokeWidth={1.5} size={muchas ? 24 : 30} />
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
