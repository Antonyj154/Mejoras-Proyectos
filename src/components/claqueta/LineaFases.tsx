import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ESTADOS_FASE, label } from '../../../shared/constants';
import { estadoFase, progreso } from '../../../shared/logic';
import type { Fase } from '../../../shared/types';
import { colorFase } from '../../lib/fases';
import { IconoEstadoFase } from '../Indicadores';

/** Línea horizontal de las seis fases. Cada fase navega a su grupo de tareas. */
export function LineaFases({ mejoraId, fases }: { mejoraId: number; fases: Fase[] }) {
  return (
    <nav aria-label="Fases de implementación" className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:flex xl:items-stretch xl:gap-0">
      {fases.map((f, i) => {
        const c = colorFase(f.numero);
        const estado = estadoFase(f.tareas);
        const p = progreso(f.tareas);
        return (
          <Fragment key={f.numero}>
            <Link
              to={`/mejoras/${mejoraId}/fases/${f.numero}`}
              className="group relative flex min-w-0 flex-1 items-start gap-3 rounded-xl py-2 pr-4 pl-1 outline-none focus-visible:ring-3 focus-visible:ring-celeste/40"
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
                className="relative z-10 mt-0.5 flex size-[52px] shrink-0 items-center justify-center rounded-full text-[24px] font-bold text-white shadow-[0_4px_10px_-4px_rgb(0_0_0/0.35),inset_0_-3px_0_rgb(0_0_0/0.12)] transition-transform duration-200 group-hover:scale-105"
                style={{ background: c.base }}
              >
                {f.numero}
              </span>
              <span className="relative z-10 min-w-0 pt-0.5">
                <span className="block text-[16px] leading-[1.15] font-bold text-azul-oscuro 2xl:text-[17px]">{f.nombre}</span>
                <span className="mt-1 block text-[13px] leading-snug text-tenue 2xl:text-[13.5px]">{f.descripcion}</span>
                <span className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold" style={{ color: estado === 'sin_iniciar' ? '#94a3b8' : c.texto }}>
                  <IconoEstadoFase estado={estado} className="size-3.5" />
                  {label(ESTADOS_FASE, estado)}
                  {p.total > 0 && <span className="font-medium text-tenue">· {p.listas}/{p.total}</span>}
                </span>
              </span>
            </Link>
            {i < fases.length - 1 && (
              <ChevronRight aria-hidden className={clsx('hidden shrink-0 self-center text-slate-300 xl:block')} strokeWidth={1.5} size={30} />
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
