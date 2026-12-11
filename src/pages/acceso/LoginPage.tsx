import { LogIn } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLogin } from '../../api/auth';
import { Boton } from '../../components/ui/Boton';
import { AccesoLayout, CampoClave, MensajeError } from './AccesoLayout';

export function LoginPage({ aviso }: { aviso?: string }) {
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const login = useLogin();
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (usuario.trim() && clave) login.mutate({ usuario: usuario.trim().toLowerCase(), clave });
  };
  return (
    <AccesoLayout titulo="Iniciar sesión" subtitulo="Ingresa con el usuario y la contraseña que te entregaron.">
      <form onSubmit={enviar} className="flex flex-col gap-4">
        {aviso && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">{aviso}</div>}
        <MensajeError texto={login.error?.message ?? ''} />
        <div>
          <label className="etiqueta" htmlFor="login-usuario">Usuario</label>
          <input id="login-usuario" className="input h-11 text-base lowercase" autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={80} value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="Ej. afreyle22" />
        </div>
        <CampoClave id="login-clave" etiqueta="Contraseña" valor={clave} onCambiar={setClave} autoComplete="current-password" />
        <Boton type="submit" variante="primario" className="mt-2 h-11 text-[15px]" disabled={login.isPending || !usuario.trim() || !clave}>
          <LogIn className="size-4" /> {login.isPending ? 'Ingresando…' : 'Ingresar'}
        </Boton>
      </form>
      <div className="mt-8 rounded-xl border border-linea bg-slate-50 px-4 py-3.5 text-[14px] text-tenue">
        ¿Aún no tienes usuario?{' '}
        <Link to="/registro" className="font-semibold text-azul hover:underline">Regístrate aquí</Link>. El administrador te asignará un rol.
      </div>
    </AccesoLayout>
  );
}
