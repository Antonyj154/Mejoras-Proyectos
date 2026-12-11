import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import type { MetricasGestion } from '../../shared/types';
import { colorDesviacion } from '../lib/fases';

export const COLOR_REAL = '#2C5DA8';
export const COLOR_ESPERADO = '#94A3B8';

/** Barra horizontal 0–100 % con el número a la derecha. */
export function BarraGestion({ pct, color, vacio = '—', className }: { pct: number | null; color: string; vacio?: string; className?: string }) {
  return (
    <div className={clsx('flex items-center gap-2', className)}>
      <div className="h-2 w-full min-w-[56px] overflow-hidden rounded-full bg-gris" role="progressbar" aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
        {pct !== null && <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: color }} />}
      </div>
      <span className="w-10 shrink-0 text-right text-[13px] font-semibold text-tinta tabular-nums">{pct === null ? vacio : `${pct}%`}</span>
    </div>
  );
}

/** Desviación (atraso) con color semáforo: verde al día, ámbar ≤ 10 %, magenta > 10 %. */
export function PillDesviacion({ valor, className }: { valor: number | null; className?: string }) {
  const color = colorDesviacion(valor);
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12.5px] font-bold tabular-nums', className)} style={{ background: `${color}1f`, color: valor === null ? '#64748b' : color }}>
      <span className="size-1.5 rounded-full" style={{ background: color }} />
      {valor === null ? 'Sin fechas' : `${valor}%`}
    </span>
  );
}

/**
 * Celda editable del avance real (0–100 %). Muestra la barra; al hacer clic se convierte en un
 * campo numérico que se guarda con Enter o al salir.
 */
export function CeldaAvanceReal({ valor, onGuardar, etiqueta }: { valor: number | null; onGuardar?: (v: number | null) => void; etiqueta: string }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editando) ref.current?.select();
  }, [editando]);
  if (!onGuardar) return <BarraGestion pct={valor ?? 0} color={COLOR_REAL} />;
  const terminar = (guardar: boolean) => {
    setEditando(false);
    if (!guardar) return;
    const t = texto.trim();
    const n = t === '' ? null : Math.max(0, Math.min(100, Math.round(Number(t))));
    if (t !== '' && Number.isNaN(n)) return;
    if (n !== valor) onGuardar(n);
  };
  if (editando)
    return (
      <div className="relative w-[92px]">
        <input
          ref={ref}
          type="number"
          min={0}
          max={100}
          value={texto}
          aria-label={etiqueta}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={() => terminar(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') terminar(true);
            if (e.key === 'Escape') (e.stopPropagation(), terminar(false));
          }}
          className="h-8 w-full rounded-md border border-celeste bg-white pr-6 pl-2 text-right text-[13.5px] tabular-nums outline-none"
        />
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[12px] text-tenue">%</span>
      </div>
    );
  return (
    <button
      type="button"
      className="-mx-1 w-[calc(100%+8px)] rounded-md px-1 py-1 hover:bg-slate-100"
      onClick={(e) => (e.stopPropagation(), setTexto(valor === null ? '' : String(valor)), setEditando(true))}
      aria-label={`${etiqueta}: ${valor ?? 0}%. Editar`}
      title="Clic para editar el avance real"
    >
      <BarraGestion pct={valor ?? 0} color={COLOR_REAL} />
    </button>
  );
}

/** Las tres métricas promedio (real, esperado y desviación) en formato compacto. */
export function ResumenGestion({ m, variante = 'claro', className }: { m: MetricasGestion; variante?: 'claro' | 'oscuro' | 'tarjeta'; className?: string }) {
  const items = [
    { titulo: 'Avance real', valor: m.real, color: COLOR_REAL },
    { titulo: 'Avance esperado', valor: m.esperado, color: COLOR_ESPERADO },
    { titulo: 'Desviación', valor: m.desviacion, color: colorDesviacion(m.desviacion) },
  ];
  if (variante === 'tarjeta')
    return (
      <div className={clsx('grid grid-cols-3 gap-2', className)} data-testid="resumen-gestion">
        {items.map((i) => (
          <div key={i.titulo} className="rounded-lg bg-slate-50 px-2 py-1.5">
            <div className="truncate text-[10.5px] font-semibold tracking-wide text-tenue uppercase">{i.titulo}</div>
            <div className="text-[16px] font-extrabold tabular-nums" style={{ color: i.titulo === 'Avance esperado' ? '#475569' : i.color }}>
              {i.valor === null ? '—' : `${i.valor}%`}
            </div>
            <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-gris">
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, i.valor ?? 0)}%`, background: i.color }} />
            </div>
          </div>
        ))}
      </div>
    );
  const oscuro = variante === 'oscuro';
  return (
    <div className={clsx('flex flex-wrap gap-x-5 gap-y-1', className)} data-testid="resumen-gestion">
      {items.map((i) => (
        <div key={i.titulo} className="min-w-[92px]">
          <div className={clsx('text-[11px] font-semibold tracking-wide uppercase', oscuro ? 'opacity-75' : 'text-tenue')}>{i.titulo}</div>
          <div className="text-[15px] font-bold tabular-nums">
            {i.titulo === 'Desviación' && !oscuro ? <PillDesviacion valor={i.valor} className="!px-1.5" /> : i.valor === null ? <span className="font-medium opacity-70">—</span> : `${i.valor}%`}
          </div>
        </div>
      ))}
    </div>
  );
}
