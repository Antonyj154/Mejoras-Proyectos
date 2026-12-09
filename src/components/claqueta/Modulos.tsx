import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Tarjeta con barra de título de color sólido (Resumen ejecutivo / Evidencias). */
export function ModuloSolido({ icono: Icono, titulo, fondo, children, className }: { icono: LucideIcon; titulo: string; fondo: string; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('flex flex-col overflow-hidden rounded-xl border border-linea bg-white shadow-suave', className)}>
      <header className="flex h-[58px] items-center gap-4 px-6 text-white" style={{ background: fondo }}>
        <Icono className="size-7" strokeWidth={1.8} />
        <h2 className="text-[22px] font-bold tracking-tight">{titulo}</h2>
      </header>
      {children}
    </section>
  );
}

/** Tarjeta con fondo tenue y título de color (Riesgos / Próximos pasos). */
export function ModuloTenue({ icono, titulo, color, fondo, borde, children, accion, className }: { icono: ReactNode; titulo: string; color: string; fondo: string; borde: string; children: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <section className={clsx('flex flex-col overflow-hidden rounded-xl border shadow-suave', className)} style={{ background: fondo, borderColor: borde }}>
      <header className="flex h-[54px] items-center gap-3 px-5">
        {icono}
        <h2 className="text-[22px] font-bold tracking-tight" style={{ color }}>{titulo}</h2>
        <div className="ml-auto">{accion}</div>
      </header>
      {children}
    </section>
  );
}
