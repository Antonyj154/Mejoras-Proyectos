import clsx from 'clsx';
import { CheckCircle2, ChevronDown, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Riesgo } from '../../../shared/types';
import type { AccionesMejora } from '../../api/hooks';
import { CampoAuto } from '../ui/CampoAuto';
import { Confirmar } from '../ui/Confirmar';
import { ModuloTenue } from './Modulos';

function IconoAlerta({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M10.3 3.9 1.9 18.2A2 2 0 0 0 3.6 21h16.8a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" fill="#E81767" />
      <path d="M12 9v4.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="12" cy="17" r="1.35" fill="#fff" />
    </svg>
  );
}

export function RiesgosAlertas({ riesgos, acciones, editable = true }: { riesgos: Riesgo[]; acciones: AccionesMejora; editable?: boolean }) {
  const [nuevo, setNuevo] = useState('');
  const [verResueltos, setVerResueltos] = useState(false);
  const [borrar, setBorrar] = useState<Riesgo | null>(null);
  const activos = riesgos.filter((r) => !r.resuelto);
  const resueltos = riesgos.filter((r) => r.resuelto);

  const agregar = () => {
    const d = nuevo.trim();
    if (!d) return;
    acciones.crearRiesgo.mutate(d, { onSuccess: () => setNuevo('') });
  };

  const fila = (r: Riesgo) => (
    <li key={r.id} className={clsx('group flex items-center gap-3 rounded-lg px-3 py-1.5', r.resuelto ? 'bg-white/60' : 'bg-[#FCE4EC]')}>
      {r.resuelto ? <CheckCircle2 className="size-[22px] shrink-0 text-emerald-500" /> : <IconoAlerta className="size-[24px] shrink-0" />}
      <CampoAuto
        valor={r.descripcion}
        obligatorio
        multilinea
        filas={1}
        ariaLabel="Descripción del riesgo o alerta"
        soloLectura={!editable}
        onGuardar={(v) => acciones.actualizarRiesgo.mutate({ riesgoId: r.id, descripcion: v })}
        className={clsx('field-sizing-content !border-transparent !bg-transparent !px-1 !py-1 text-[14.5px] focus:!bg-white', r.resuelto && 'text-slate-500 line-through decoration-slate-300')}
      />
      {editable && (
      <div className="no-print flex shrink-0 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
        <button
          className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-emerald-600"
          title={r.resuelto ? 'Marcar como activo' : 'Marcar como resuelto'}
          aria-label={r.resuelto ? 'Marcar como activo' : 'Marcar como resuelto'}
          onClick={() => acciones.actualizarRiesgo.mutate({ riesgoId: r.id, resuelto: !r.resuelto })}
        >
          {r.resuelto ? <RotateCcw className="size-4" /> : <CheckCircle2 className="size-4" />}
        </button>
        <button className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-rose-600" title="Eliminar" aria-label="Eliminar riesgo" onClick={() => setBorrar(r)}>
          <Trash2 className="size-4" />
        </button>
      </div>
      )}
    </li>
  );

  return (
    <ModuloTenue
      icono={<IconoAlerta className="size-9" />}
      titulo="Riesgos y alertas"
      color="#E81767"
      fondo="#FFF5F8"
      borde="#F8C9D9"
      accion={
        activos.length > 0 && (
          <span className="rounded-full bg-magenta px-2 py-0.5 text-[12px] font-bold text-white">{activos.length} {activos.length === 1 ? 'activo' : 'activos'}</span>
        )
      }
    >
      <div className="border-t border-[#F8D5E1] bg-white/40 px-3 py-3">
        {activos.length === 0 && (
          <p className="px-2 py-2 text-[14px] text-slate-500">Sin riesgos ni alertas activas.</p>
        )}
        <ul className="flex flex-col gap-1.5">{activos.map(fila)}</ul>

        {resueltos.length > 0 && (
          <div className="mt-2">
            <button className="no-print flex items-center gap-1 px-2 py-1 text-[13px] font-semibold text-slate-500 hover:text-slate-700" onClick={() => setVerResueltos((v) => !v)} aria-expanded={verResueltos}>
              <ChevronDown className={clsx('size-4 transition', verResueltos && 'rotate-180')} /> Resueltos ({resueltos.length})
            </button>
            {verResueltos && <ul className="mt-1 flex flex-col gap-1">{resueltos.map(fila)}</ul>}
          </div>
        )}

        {editable && (
        <form
          className="no-print mt-2 flex items-center gap-2 rounded-lg border border-dashed border-[#F3B5CA] bg-white/70 px-2 py-1 focus-within:border-magenta"
          onSubmit={(e) => (e.preventDefault(), agregar())}
        >
          <Plus className="size-4 shrink-0 text-magenta" />
          <input
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            placeholder="Añadir riesgo o alerta y presionar Enter…"
            aria-label="Nuevo riesgo o alerta"
            maxLength={4000}
            className="h-8 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-400"
          />
          {nuevo.trim() && (
            <button type="submit" className="rounded-md bg-magenta px-2.5 py-1 text-[12px] font-semibold text-white">Añadir</button>
          )}
        </form>
        )}
      </div>
      <Confirmar
        abierto={!!borrar}
        titulo="Eliminar riesgo o alerta"
        onCancelar={() => setBorrar(null)}
        onConfirmar={() => borrar && (acciones.eliminarRiesgo.mutate(borrar.id), setBorrar(null))}
      >
        ¿Eliminar «{borrar?.descripcion}»?
      </Confirmar>
    </ModuloTenue>
  );
}
