import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

function useEscape(abierto: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!abierto) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && ref.current();
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', h);
      document.body.style.overflow = prev;
    };
  }, [abierto]);
}

interface Props {
  abierto: boolean;
  onClose: () => void;
  titulo: ReactNode;
  subtitulo?: ReactNode;
  children: ReactNode;
  pie?: ReactNode;
  ancho?: string;
}

export function Modal({ abierto, onClose, titulo, subtitulo, children, pie, ancho = 'max-w-lg' }: Props) {
  useEscape(abierto, onClose);
  if (!abierto) return null;
  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-azul-oscuro/40 p-4 pt-[8vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={typeof titulo === 'string' ? titulo : undefined} className={clsx('w-full rounded-2xl bg-white shadow-flotante', ancho)}>
        <div className="flex items-start justify-between gap-4 border-b border-linea px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-azul-oscuro">{titulo}</h2>
            {subtitulo && <p className="mt-0.5 text-sm text-tenue">{subtitulo}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {pie && <div className="flex justify-end gap-2 rounded-b-2xl border-t border-linea bg-slate-50/70 px-6 py-3">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Panel({ abierto, onClose, titulo, subtitulo, children, pie, ancho = 'max-w-md' }: Props) {
  useEscape(abierto, onClose);
  if (!abierto) return null;
  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-azul-oscuro/25" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label={typeof titulo === 'string' ? titulo : undefined} className={clsx('flex h-full w-full flex-col bg-white shadow-flotante animate-[entrar_.18s_ease-out]', ancho)}>
        <div className="flex items-start justify-between gap-4 border-b border-linea px-6 py-4">
          <div className="min-w-0">
            {subtitulo && <div className="mb-1 text-[13px] text-tenue">{subtitulo}</div>}
            <h2 className="text-lg font-bold text-azul-oscuro">{titulo}</h2>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {pie && <div className="flex justify-end gap-2 border-t border-linea bg-slate-50/70 px-6 py-3">{pie}</div>}
      </aside>
      <style>{`@keyframes entrar{from{transform:translateX(24px);opacity:.4}to{transform:none;opacity:1}}`}</style>
    </div>,
    document.body,
  );
}
