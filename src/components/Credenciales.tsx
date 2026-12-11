import { Check, Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import type { Credenciales } from '../../shared/types';
import { Boton } from './ui/Boton';

/** Muestra el usuario y la clave temporal (se entregan una sola vez). */
export function TarjetaCredenciales({ c, nota }: { c: Credenciales; nota?: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Gestión de Mejoras y Proyectos\nNombre: ${c.nombre}\nUsuario: ${c.usuario}\nContraseña temporal: ${c.clave_temporal}\nIngreso: ${window.location.origin}\nAl ingresar por primera vez deberás cambiar la contraseña.`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <div className="overflow-hidden rounded-xl border border-[#D9D2EA] bg-[#F7F4FC]">
      <div className="flex items-center gap-2 border-b border-[#E5DFF2] px-4 py-2.5 text-[13px] font-semibold text-morado">
        <KeyRound className="size-4" /> Credenciales de acceso · {c.nombre}
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 px-4 py-3">
        <dt className="text-[13px] text-tenue">Usuario</dt>
        <dd className="font-mono text-[20px] font-bold tracking-wide text-azul-oscuro" data-testid="cred-usuario">{c.usuario}</dd>
        <dt className="text-[13px] text-tenue">Contraseña temporal</dt>
        <dd className="font-mono text-[20px] font-bold tracking-wider text-magenta" data-testid="cred-clave">{c.clave_temporal}</dd>
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFF2] bg-white/60 px-4 py-2.5">
        <p className="text-[12.5px] text-tenue">{nota ?? 'Guárdalas ahora: la contraseña no se volverá a mostrar.'}</p>
        <Boton tam="sm" onClick={copiar}>
          {copiado ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />} {copiado ? 'Copiado' : 'Copiar'}
        </Boton>
      </div>
    </div>
  );
}
