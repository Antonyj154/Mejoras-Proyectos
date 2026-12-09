import clsx from 'clsx';
import { CheckCircle2, CircleDashed, Clock3 } from 'lucide-react';
import { ESTADOS_FASE, ESTADOS_MEJORA, ESTADOS_TAREA, label, type EstadoFase, type EstadoMejora, type EstadoTarea, type NumeroFase } from '../../shared/constants';
import { colorFase, estiloEstadoFaseClaro, estiloEstadoMejora, estiloEstadoTarea } from '../lib/fases';

export function NumeroFaseCirculo({ numero, tam = 40, className }: { numero: NumeroFase; tam?: number; className?: string }) {
  const c = colorFase(numero);
  return (
    <span
      className={clsx('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.12)]', className)}
      style={{ background: c.base, width: tam, height: tam, fontSize: tam * 0.46 }}
    >
      {numero}
    </span>
  );
}

export function PillEstadoMejora({ estado, className }: { estado: EstadoMejora; className?: string }) {
  const e = estiloEstadoMejora[estado];
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold', className)} style={{ background: e.suave, color: e.texto }}>
      <span className="size-1.5 rounded-full" style={{ background: e.color }} />
      {label(ESTADOS_MEJORA, estado)}
    </span>
  );
}

export function PillEstadoTarea({ estado }: { estado: EstadoTarea }) {
  const e = estiloEstadoTarea[estado];
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1', e.pill)}>
      <span className={clsx('size-1.5 rounded-full', e.punto)} />
      {label(ESTADOS_TAREA, estado)}
    </span>
  );
}

export function IconoEstadoFase({ estado, className }: { estado: EstadoFase; className?: string }) {
  if (estado === 'completada') return <CheckCircle2 className={clsx('text-emerald-500', className)} />;
  if (estado === 'en_curso') return <Clock3 className={clsx('text-amber-500', className)} />;
  return <CircleDashed className={clsx('text-slate-400', className)} />;
}

export function PillEstadoFase({ estado, className }: { estado: EstadoFase; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1', estiloEstadoFaseClaro[estado], className)}>
      <IconoEstadoFase estado={estado} className="size-3.5" />
      {label(ESTADOS_FASE, estado)}
    </span>
  );
}

export function BarraAvance({ pct, color = '#42A9E8', className }: { pct: number; color?: string; className?: string }) {
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-gris', className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
