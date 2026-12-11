import type { ReactNode } from 'react';
import { NOMBRE_PORTAL } from '../../../shared/constants';
import { PLANTILLAS } from '../../../shared/plantillas';
import { LogoMGI } from '../../components/Encabezado';
import { colorFase } from '../../lib/fases';

/** Marco de las pantallas de acceso: panel de marca con las plantillas disponibles y el formulario. */
export function AccesoLayout({ titulo, subtitulo, children }: { titulo: string; subtitulo?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-azul-oscuro px-8 py-8 text-white lg:w-[44%] lg:px-14 lg:py-12">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-violeta/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-celeste/25 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <LogoMGI className="size-10" />
          <div className="leading-tight">
            <div className="text-[17px] font-bold">{NOMBRE_PORTAL}</div>
            <div className="text-[12px] tracking-wide text-white/60 uppercase">Transformación y Mejora Continua</div>
          </div>
        </div>
        <div className="relative my-8 hidden lg:block">
          <h2 className="max-w-md text-[34px] leading-[1.1] font-extrabold text-balance">Del objetivo al resultado, con fases a tu medida</h2>
          <p className="mt-3 max-w-md text-[16px] text-white/70">Empieza con una plantilla y ajusta las fases, columnas e indicadores de avance de cada iniciativa.</p>
          <ol className="mt-8 flex flex-col gap-3">
            {PLANTILLAS.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full text-[16px] font-bold ring-2 ring-white/20" style={{ background: colorFase(i + 1).base }}>
                  {i + 1}
                </span>
                <span>
                  <span className="block text-[15px] leading-tight font-semibold">{p.nombre}</span>
                  <span className="block text-[13px] text-white/55">{p.descripcion}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative hidden h-[3px] lg:flex">
          {['#65328B', '#42A9E8', '#E81767', '#2C5DA8', '#7135A0', '#42A9E8'].map((c, i) => (
            <span key={i} className="flex-1" style={{ background: c }} />
          ))}
        </div>
      </aside>
      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[440px]">
          <h1 className="text-[30px] leading-tight font-extrabold text-azul-oscuro">{titulo}</h1>
          {subtitulo && <p className="mt-1.5 text-[15.5px] text-tenue">{subtitulo}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function CampoClave({ id, etiqueta, valor, onCambiar, autoComplete, autoFocus }: { id: string; etiqueta: string; valor: string; onCambiar: (v: string) => void; autoComplete: string; autoFocus?: boolean }) {
  return (
    <div>
      <label className="etiqueta" htmlFor={id}>{etiqueta}</label>
      <input id={id} type="password" className="input h-11 text-base" value={valor} onChange={(e) => onCambiar(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} maxLength={100} />
    </div>
  );
}

export function MensajeError({ texto }: { texto: string }) {
  if (!texto) return null;
  return <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{texto}</div>;
}
