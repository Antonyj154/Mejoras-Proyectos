import clsx from 'clsx';
import { Check } from 'lucide-react';
import { formatoMoneda, formatoNumero } from '../../shared/logic';
import type { Columna, Miembro, ValorColumna } from '../../shared/types';
import { fechaCorta } from '../lib/formato';
import { Avatar } from './ui/Avatar';

const COLORES_OPCION = [
  ['#E8F1FB', '#2C5DA8'],
  ['#F1EBF6', '#65328B'],
  ['#FDE8F0', '#C3134F'],
  ['#E6F6EE', '#1B7A4B'],
  ['#FFF4E0', '#A35F00'],
  ['#E8F5FD', '#1F86C7'],
  ['#EEF0F4', '#475569'],
];
export const colorOpcion = (i: number) => COLORES_OPCION[i % COLORES_OPCION.length];

export function Casilla({ marcado, onCambiar, etiqueta }: { marcado: boolean; onCambiar?: (v: boolean) => void; etiqueta: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={marcado}
      aria-label={etiqueta}
      disabled={!onCambiar}
      onClick={(e) => (e.stopPropagation(), onCambiar?.(!marcado))}
      className={clsx(
        'flex size-[20px] items-center justify-center rounded-[5px] border-2 transition disabled:cursor-default',
        marcado ? 'border-azul bg-azul text-white' : 'border-slate-300 bg-white enabled:hover:border-azul',
      )}
    >
      {marcado && <Check className="size-3.5" strokeWidth={3} />}
    </button>
  );
}

export function BarraPorcentaje({ valor }: { valor: number }) {
  const color = valor >= 100 ? '#10b981' : valor >= 50 ? '#2C5DA8' : '#42A9E8';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full min-w-[60px] overflow-hidden rounded-full bg-gris">
        <div className="h-full rounded-full" style={{ width: `${valor}%`, background: color }} />
      </div>
      <span className="w-10 shrink-0 text-right text-[13px] font-semibold text-tinta tabular-nums">{valor}%</span>
    </div>
  );
}

/** Representación de solo lectura de un valor en la tabla de tareas. */
export function ValorCelda({ col, valor, onCheck, personas }: { col: Columna; valor: ValorColumna | undefined; onCheck?: (v: boolean) => void; personas?: Record<number, string> }) {
  const vacio = valor === null || valor === undefined || valor === '';
  if (col.tipo === 'check') return <Casilla marcado={valor === true} onCambiar={onCheck} etiqueta={col.nombre} />;
  if (vacio) return <span className="text-slate-300">—</span>;
  switch (col.tipo) {
    case 'fecha':
      return <span className="tabular-nums">{fechaCorta(String(valor))}</span>;
    case 'duracion':
      return <span className="tabular-nums">{valor} {Number(valor) === 1 ? 'día' : 'días'}</span>;
    case 'porcentaje':
      return <BarraPorcentaje valor={Number(valor)} />;
    case 'moneda':
      return <span className="block text-right font-medium tabular-nums">{formatoMoneda(Number(valor))}</span>;
    case 'numero':
      return <span className="block text-right tabular-nums">{formatoNumero(Number(valor), col.decimales)}</span>;
    case 'usuario': {
      const nombre = personas?.[Number(valor)] ?? 'Usuario eliminado';
      return (
        <span className="flex min-w-0 items-center gap-1.5">
          <Avatar nombre={nombre} tam={22} />
          <span className="truncate">{nombre}</span>
        </span>
      );
    }
    case 'lista': {
      const i = col.opciones.findIndex((o) => o.id === valor);
      if (i < 0) return <span className="text-slate-300">—</span>;
      const [bg, fg] = colorOpcion(i);
      return <span className="inline-block max-w-full truncate rounded-md px-2 py-0.5 text-[12.5px] font-semibold" style={{ background: bg, color: fg }}>{col.opciones[i].label}</span>;
    }
    default:
      return <span className="line-clamp-2">{String(valor)}</span>;
  }
}

/** Editor de un valor personalizado (formulario de tarea). */
export function EditorValor({
  col,
  valor,
  onCambiar,
  id,
  miembros = [],
  personas = {},
}: {
  col: Columna;
  valor: ValorColumna | undefined;
  onCambiar: (v: ValorColumna) => void;
  id: string;
  miembros?: Miembro[];
  personas?: Record<number, string>;
}) {
  const numeroTexto = valor === null || valor === undefined ? '' : String(valor);
  switch (col.tipo) {
    case 'moneda':
      return (
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-semibold text-tenue">$</span>
          <input
            id={id}
            type="number"
            step={0.01}
            inputMode="decimal"
            className="input pr-14 pl-7 text-right tabular-nums"
            value={numeroTexto}
            onChange={(e) => onCambiar(e.target.value === '' ? null : Number(e.target.value))}
            onBlur={(e) => e.target.value !== '' && onCambiar(Math.round(Number(e.target.value) * 100) / 100)}
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-tenue">USD</span>
        </div>
      );
    case 'numero': {
      const dec = col.decimales ?? 0;
      return (
        <input
          id={id}
          type="number"
          step={dec ? 1 / 10 ** dec : 1}
          inputMode={dec ? 'decimal' : 'numeric'}
          className="input text-right tabular-nums"
          value={numeroTexto}
          onChange={(e) => onCambiar(e.target.value === '' ? null : Number(e.target.value))}
          onBlur={(e) => e.target.value !== '' && onCambiar(Math.round(Number(e.target.value) * 10 ** dec) / 10 ** dec)}
        />
      );
    }
    case 'usuario': {
      const actual = valor === null || valor === undefined ? null : Number(valor);
      const fuera = actual !== null && !miembros.some((m) => m.usuario_id === actual);
      return (
        <select id={id} className="input" value={actual ?? ''} onChange={(e) => onCambiar(e.target.value ? Number(e.target.value) : null)}>
          <option value="">— Sin asignar —</option>
          {fuera && <option value={actual!}>{personas[actual!] ?? 'Usuario eliminado'} (ya no está en el equipo)</option>}
          {miembros.map((m) => (
            <option key={m.usuario_id} value={m.usuario_id}>
              {m.nombre} · {m.usuario}
            </option>
          ))}
        </select>
      );
    }
    case 'texto':
      return <input id={id} className="input" maxLength={4000} value={(valor as string) ?? ''} onChange={(e) => onCambiar(e.target.value || null)} />;
    case 'fecha':
      return <input id={id} type="date" className="input" value={(valor as string) ?? ''} onChange={(e) => onCambiar(e.target.value || null)} />;
    case 'duracion':
      return (
        <div className="relative">
          <input
            id={id}
            type="number"
            min={0}
            step={0.5}
            inputMode="decimal"
            className="input pr-14"
            value={valor === null || valor === undefined ? '' : String(valor)}
            onChange={(e) => onCambiar(e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-tenue">días</span>
        </div>
      );
    case 'lista':
      return (
        <select id={id} className="input" value={(valor as string) ?? ''} onChange={(e) => onCambiar(e.target.value || null)}>
          <option value="">— Sin seleccionar —</option>
          {col.opciones.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      );
    case 'check':
      return (
        <label className="flex h-10 cursor-pointer items-center gap-2.5">
          <Casilla marcado={valor === true} onCambiar={(v) => onCambiar(v)} etiqueta={col.nombre} />
          <span className="text-sm text-tinta">{valor === true ? 'Sí' : 'No'}</span>
        </label>
      );
    case 'porcentaje': {
      const n = valor === null || valor === undefined ? null : Number(valor);
      return (
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={n ?? 0}
            onChange={(e) => onCambiar(Number(e.target.value))}
            className={clsx('flex-1 accent-azul', n === null && 'opacity-40')}
            aria-label={col.nombre}
          />
          <div className="relative w-24">
            <input
              id={id}
              type="number"
              min={0}
              max={100}
              className="input pr-7 text-right"
              value={n ?? ''}
              onChange={(e) => onCambiar(e.target.value === '' ? null : Math.min(100, Math.max(0, Math.round(Number(e.target.value)))))}
            />
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-tenue">%</span>
          </div>
        </div>
      );
    }
  }
}
