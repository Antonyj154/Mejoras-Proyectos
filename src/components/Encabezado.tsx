import { useIsMutating } from '@tanstack/react-query';
import { Check, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export function LogoMGI({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#102B63" />
      <path d="M7 22V10l5 7 5-7v12" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="12" r="3" fill="#E81767" />
      <circle cx="24" cy="21" r="3" fill="#42A9E8" />
    </svg>
  );
}

export function Encabezado() {
  const guardando = useIsMutating() > 0;
  return (
    <header className="no-print sticky top-0 z-40 border-b border-linea bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1680px] items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <LogoMGI className="size-8" />
          <div className="leading-tight">
            <div className="text-[15px] font-bold text-azul-oscuro">Portal de Gestión de Mejoras</div>
            <div className="hidden text-[11px] font-medium tracking-wide text-tenue uppercase sm:block">
              Transformación y Mejora Continua
            </div>
          </div>
        </Link>
        <div className="ml-auto flex items-center gap-2 text-[13px] text-tenue" aria-live="polite">
          {guardando ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Guardando…
            </>
          ) : (
            <>
              <Check className="size-3.5 text-emerald-500" /> Cambios guardados
            </>
          )}
        </div>
      </div>
      <div className="flex h-[3px]">
        <div className="flex-1 bg-morado" />
        <div className="flex-1 bg-celeste" />
        <div className="flex-1 bg-magenta" />
        <div className="flex-1 bg-azul-oscuro" />
        <div className="flex-1 bg-violeta" />
        <div className="flex-1 bg-celeste" />
      </div>
    </header>
  );
}
