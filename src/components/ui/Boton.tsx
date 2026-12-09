import clsx from 'clsx';
import type { ButtonHTMLAttributes } from 'react';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro';
const estilos: Record<Variante, string> = {
  primario: 'bg-magenta text-white shadow-sm hover:bg-[#cf1159] focus-visible:ring-magenta/30',
  secundario: 'border border-linea bg-white text-azul-oscuro hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-celeste/30',
  fantasma: 'text-tenue hover:bg-slate-100 hover:text-azul-oscuro focus-visible:ring-celeste/30',
  peligro: 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-300',
};

export function Boton({
  variante = 'secundario',
  tam = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tam?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50',
        tam === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm',
        estilos[variante],
        className,
      )}
    />
  );
}
