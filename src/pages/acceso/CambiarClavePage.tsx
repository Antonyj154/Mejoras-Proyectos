import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { REGLA_CLAVE, problemaClave } from '../../../shared/usuarios';
import { useCambiarClave, useLogout } from '../../api/auth';
import { Boton } from '../../components/ui/Boton';
import { useToast } from '../../components/ui/Toast';
import { AccesoLayout, CampoClave, MensajeError } from './AccesoLayout';

/** Formulario de cambio de contraseña (obligatorio con clave temporal o desde el menú de usuario). */
export function FormCambioClave({ onListo, temporal }: { onListo?: () => void; temporal?: boolean }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState('');
  const cambiar = useCambiarClave();
  const toast = useToast();
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const p = problemaClave(nueva);
    if (p) return setError(p);
    if (nueva !== repetir) return setError('Las contraseñas nuevas no coinciden');
    if (nueva === actual) return setError('La nueva contraseña debe ser distinta de la actual');
    setError('');
    cambiar.mutate(
      { actual, nueva },
      { onSuccess: () => (toast.ok('Contraseña actualizada'), onListo?.()), onError: (e) => setError(e.message) },
    );
  };
  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <MensajeError texto={error} />
      <CampoClave id="clave-actual" etiqueta={temporal ? 'Contraseña temporal' : 'Contraseña actual'} valor={actual} onCambiar={setActual} autoComplete="current-password" autoFocus />
      <CampoClave id="clave-nueva" etiqueta="Nueva contraseña" valor={nueva} onCambiar={setNueva} autoComplete="new-password" />
      <CampoClave id="clave-repetir" etiqueta="Repite la nueva contraseña" valor={repetir} onCambiar={setRepetir} autoComplete="new-password" />
      <p className="text-[13px] text-tenue">{REGLA_CLAVE}</p>
      <Boton type="submit" variante="primario" className="h-11 text-[15px]" disabled={cambiar.isPending || !actual || !nueva || !repetir}>
        <ShieldCheck className="size-4" /> Guardar nueva contraseña
      </Boton>
    </form>
  );
}

export function CambiarClavePage({ nombre }: { nombre: string }) {
  const logout = useLogout();
  return (
    <AccesoLayout titulo={`Hola, ${nombre}`} subtitulo="Por seguridad, cambia tu contraseña temporal antes de continuar.">
      <FormCambioClave temporal />
      <button className="mt-6 text-[14px] font-semibold text-tenue hover:text-azul-oscuro" onClick={() => logout.mutate()}>
        Cerrar sesión
      </button>
    </AccesoLayout>
  );
}
