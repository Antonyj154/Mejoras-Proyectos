import { ArrowLeft, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Credenciales } from '../../../shared/types';
import { useRegistro } from '../../api/auth';
import { TarjetaCredenciales } from '../../components/Credenciales';
import { Boton } from '../../components/ui/Boton';
import { AccesoLayout, MensajeError } from './AccesoLayout';
import { FormNombres, nombresVacios, vistaPreviaUsuario, type Nombres } from './FormNombres';

export function RegistroPage() {
  const [n, setN] = useState<Nombres>(nombresVacios);
  const [cred, setCred] = useState<Credenciales | null>(null);
  const registro = useRegistro();
  const listo = n.primer_nombre.trim() && n.primer_apellido.trim() && n.segundo_apellido.trim();

  if (cred)
    return (
      <AccesoLayout titulo="¡Registro completado!" subtitulo="Estas son tus credenciales. Al ingresar por primera vez deberás cambiar la contraseña.">
        <TarjetaCredenciales c={cred} />
        <p className="mt-4 text-[14px] text-tenue">
          Tu cuenta quedó <strong className="text-azul-oscuro">pendiente de asignación de rol</strong>. Podrás ingresar y cambiar tu contraseña, y verás las mejoras cuando el administrador te asigne un rol.
        </p>
        <Link to="/" className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-magenta font-semibold text-white hover:bg-[#cf1159]">
          Ir a iniciar sesión
        </Link>
      </AccesoLayout>
    );

  return (
    <AccesoLayout titulo="Crear mi usuario" subtitulo="Solo necesitamos tus nombres y apellidos. Generaremos tu usuario y una contraseña temporal.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (listo) registro.mutate(n, { onSuccess: setCred });
        }}
      >
        <MensajeError texto={registro.error?.message ?? ''} />
        <FormNombres valor={n} onCambiar={setN} autoFocus />
        <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-[13.5px] text-tenue">
          Tu usuario será: <strong className="font-mono text-azul-oscuro">{vistaPreviaUsuario(n) || '—'}</strong>
          <span className="block text-[12px]">Si ya existe, se agregará una letra al final (p. ej. {vistaPreviaUsuario(n) ? `${vistaPreviaUsuario(n)}b` : 'afreyle22b'}).</span>
        </p>
        <Boton type="submit" variante="primario" className="h-11 text-[15px]" disabled={!listo || registro.isPending}>
          <UserPlus className="size-4" /> Registrarme
        </Boton>
      </form>
      <Link to="/" className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-semibold text-azul hover:underline">
        <ArrowLeft className="size-4" /> Ya tengo usuario
      </Link>
    </AccesoLayout>
  );
}
