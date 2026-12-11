import { Hourglass, RefreshCw } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import type { Usuario } from '../../../shared/types';
import { claveSesion, useLogout } from '../../api/auth';
import { Boton } from '../../components/ui/Boton';
import { AccesoLayout } from './AccesoLayout';

export function PendientePage({ usuario }: { usuario: Usuario }) {
  const logout = useLogout();
  const qc = useQueryClient();
  return (
    <AccesoLayout titulo="Cuenta pendiente de aprobación" subtitulo={`Usuario: ${usuario.usuario}`}>
      <div className="flex gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
        <Hourglass className="mt-0.5 size-6 shrink-0 text-amber-600" />
        <p className="text-[15px] text-amber-900">
          Tu contraseña ya está configurada. El administrador debe asignarte un rol para que puedas ver las mejoras en las que participas.
        </p>
      </div>
      <div className="mt-6 flex gap-2">
        <Boton onClick={() => qc.invalidateQueries({ queryKey: claveSesion })}>
          <RefreshCw className="size-4" /> Volver a comprobar
        </Boton>
        <Boton variante="fantasma" onClick={() => logout.mutate()}>Cerrar sesión</Boton>
      </div>
    </AccesoLayout>
  );
}
