import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type Tipo = 'ok' | 'error';
interface Aviso { id: number; tipo: Tipo; texto: string }
interface Ctx { ok: (t: string) => void; error: (t: string) => void }

const ToastCtx = createContext<Ctx>({ ok: () => {}, error: () => {} });
export const useToast = () => useContext(ToastCtx);

let sec = 0;
export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const quitar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), []);
  const agregar = useCallback(
    (tipo: Tipo, texto: string) => {
      const id = ++sec;
      setAvisos((a) => [...a.slice(-3), { id, tipo, texto }]);
      setTimeout(() => quitar(id), tipo === 'error' ? 6000 : 3000);
    },
    [quitar],
  );
  const valor = useMemo(() => ({ ok: (t: string) => agregar('ok', t), error: (t: string) => agregar('error', t) }), [agregar]);
  return (
    <ToastCtx.Provider value={valor}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-5 right-5 z-[100] flex flex-col gap-2" aria-live="polite">
        {avisos.map((a) => (
          <div
            key={a.id}
            role={a.tipo === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-lg border border-linea bg-white px-4 py-3 text-sm shadow-flotante"
          >
            {a.tipo === 'ok' ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-magenta" />
            )}
            <span className="flex-1 text-tinta">{a.texto}</span>
            <button onClick={() => quitar(a.id)} className="text-slate-400 hover:text-slate-600" aria-label="Cerrar aviso">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
