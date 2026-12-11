import clsx from 'clsx';
import { CalendarClock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { proximosPasos } from '../../../shared/logic';
import type { MejoraDetalle } from '../../../shared/types';
import { diasHasta, fechaCorta } from '../../lib/formato';
import { NumeroFaseCirculo, PillEstadoTarea } from '../Indicadores';
import { ModuloTenue } from './Modulos';

function IconoDobleFlecha() {
  return (
    <svg viewBox="0 0 32 24" className="h-7 w-9" aria-hidden>
      <path d="M3 3l9 9-9 9M15 3l9 9-9 9" fill="none" stroke="#65328B" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Se alimenta solo de las tareas: no "Lista" y con fecha de fin, ordenadas por fecha de fin. */
export function ProximosPasos({ detalle, abrirColumnas }: { detalle: MejoraDetalle; abrirColumnas?: () => void }) {
  const navigate = useNavigate();
  const pasos = proximosPasos(detalle);
  const sinColumnaResp = detalle.mejora.columna_responsable_id === null;

  return (
    <ModuloTenue
      icono={<IconoDobleFlecha />}
      titulo="Próximos pasos"
      color="#3B1F78"
      fondo="#F4F1FB"
      borde="#E0D8F2"
      className="min-h-0 flex-1"
      accion={pasos.length > 0 && <span className="text-[13px] font-semibold text-tenue">{pasos.length} pendientes</span>}
    >
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#E3DDF1] bg-white">
          <div className="grid grid-cols-[minmax(0,1.75fr)_44px_minmax(0,1fr)_94px] border-b border-[#E3DDF1] bg-[#ECE8F7] text-[13.5px] font-semibold text-azul-oscuro">
            <div className="px-3 py-2">Tarea</div>
            <div className="py-2 text-center">Fase</div>
            <div className="px-3 py-2">Responsable</div>
            <div className="px-3 py-2">Fecha fin</div>
          </div>
          {pasos.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
              <CalendarClock className="size-7 text-[#B9AEDB]" />
              <p className="text-[14px] font-semibold text-tenue">No hay próximos pasos programados</p>
              <p className="max-w-[260px] text-[12.5px] text-slate-400">Aparecerán aquí las tareas pendientes que tengan fecha de fin.</p>
            </div>
          ) : (
            <ul className="scroll-fino max-h-[340px] flex-1 overflow-y-auto">
              {pasos.map((p) => {
                const dias = diasHasta(p.fecha_fin);
                return (
                  <li key={p.tarea.id}>
                    <button
                      onClick={() => navigate(`/mejoras/${detalle.mejora.id}/fases/${p.fase.id}?tarea=${p.tarea.id}`)}
                      className="grid w-full grid-cols-[minmax(0,1.75fr)_44px_minmax(0,1fr)_94px] items-center border-b border-slate-100 text-left text-[13.5px] transition last:border-0 hover:bg-[#F8F6FD]"
                      title={`${p.tarea.nombre} — ${p.fase.nombre}`}
                    >
                      <span className="min-w-0 px-3 py-2">
                        <span className="line-clamp-2 leading-snug font-medium text-tinta">{p.tarea.nombre}</span>
                        {p.tarea.estado === 'bloqueada' && <PillEstadoTarea estado="bloqueada" />}
                      </span>
                      <span className="flex justify-center">
                        <NumeroFaseCirculo numero={p.fase.numero} tam={24} />
                      </span>
                      <span className="truncate px-3 py-2 text-tenue">{p.responsable || <span className="text-slate-300">—</span>}</span>
                      <span className="px-3 py-2">
                        <span className="block font-semibold text-tinta tabular-nums">{fechaCorta(p.fecha_fin)}</span>
                        <span className={clsx('block text-[11.5px] font-semibold', dias < 0 ? 'text-rose-600' : dias <= 7 ? 'text-amber-600' : 'text-slate-400')}>
                          {dias < 0 ? `Vencida · ${-dias} d` : dias === 0 ? 'Vence hoy' : `En ${dias} d`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {sinColumnaResp && pasos.length > 0 && abrirColumnas && (
          <p className="no-print mt-2 px-1 text-[12px] text-slate-500">
            La columna «Responsable» se toma de las columnas personalizadas.{' '}
            <button className="font-semibold text-violeta hover:underline" onClick={abrirColumnas}>Configurar</button>
          </p>
        )}
      </div>
    </ModuloTenue>
  );
}
