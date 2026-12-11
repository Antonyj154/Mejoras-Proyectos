import { useIsMutating } from '@tanstack/react-query';
import clsx from 'clsx';
import { Check, ChevronDown, KeyRound, Loader2, LogOut, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ROLES, label } from '../../shared/constants';
import { useLogout, useUsuarios } from '../api/auth';
import { useSesionActual } from '../lib/sesion';
import { FormCambioClave } from '../pages/acceso/CambiarClavePage';
import { Avatar } from './ui/Avatar';
import { Modal } from './ui/Modal';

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
  const { usuario } = useSesionActual();
  const esAdmin = usuario.rol === 'administrador';
  const { data: usuarios } = useUsuarios(esAdmin);
  const pendientes = usuarios?.filter((u) => !u.rol && u.activo).length ?? 0;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-linea bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1680px] items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <LogoMGI className="size-8" />
          <div className="leading-tight">
            <div className="text-[15px] font-bold text-azul-oscuro">Gestión de Mejoras y Proyectos</div>
            <div className="hidden text-[11px] font-medium tracking-wide text-tenue uppercase sm:block">Transformación y Mejora Continua</div>
          </div>
        </Link>
        <nav className="ml-4 hidden items-center gap-1 md:flex">
          <NavLink to="/" end className={({ isActive }) => clsx('rounded-md px-3 py-1.5 text-[14px] font-semibold', isActive ? 'bg-slate-100 text-azul-oscuro' : 'text-tenue hover:text-azul-oscuro')}>
            Mejoras y proyectos
          </NavLink>
          {esAdmin && (
            <NavLink to="/admin/usuarios" className={({ isActive }) => clsx('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-semibold', isActive ? 'bg-slate-100 text-azul-oscuro' : 'text-tenue hover:text-azul-oscuro')}>
              <Users className="size-4" /> Usuarios
              {pendientes > 0 && <span className="rounded-full bg-magenta px-1.5 text-[11px] font-bold text-white" title="Usuarios pendientes de rol">{pendientes}</span>}
            </NavLink>
          )}
        </nav>
        <div className="ml-auto hidden items-center gap-2 text-[13px] text-tenue sm:flex" aria-live="polite">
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
        <MenuUsuario />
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

function MenuUsuario() {
  const { usuario } = useSesionActual();
  const [abierto, setAbierto] = useState(false);
  const [clave, setClave] = useState(false);
  const logout = useLogout();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAbierto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', esc);
    return () => (document.removeEventListener('mousedown', cerrar), document.removeEventListener('keydown', esc));
  }, [abierto]);

  return (
    <div ref={ref} className="relative ml-auto sm:ml-3">
      <button onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-haspopup="menu" className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-slate-100">
        <Avatar nombre={`${usuario.primer_nombre} ${usuario.primer_apellido}`} tam={32} />
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-[13.5px] font-semibold text-azul-oscuro">{usuario.primer_nombre} {usuario.primer_apellido}</span>
          <span className="block text-[11.5px] text-tenue">{label(ROLES, usuario.rol)}</span>
        </span>
        <ChevronDown className="size-4 text-slate-400" />
      </button>
      {abierto && (
        <div role="menu" className="absolute top-full right-0 mt-2 w-64 overflow-hidden rounded-xl border border-linea bg-white py-1 shadow-flotante">
          <div className="border-b border-linea px-4 py-3">
            <div className="font-semibold text-azul-oscuro">{usuario.nombre}</div>
            <div className="font-mono text-[13px] text-tenue">{usuario.usuario}</div>
            <div className="mt-1 text-[12px] font-semibold text-morado">{label(ROLES, usuario.rol)}</div>
          </div>
          {usuario.rol === 'administrador' && (
            <Link role="menuitem" to="/admin/usuarios" onClick={() => setAbierto(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-[14px] text-tinta hover:bg-slate-50 md:hidden">
              <Users className="size-4 text-tenue" /> Usuarios
            </Link>
          )}
          <button role="menuitem" onClick={() => (setAbierto(false), setClave(true))} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[14px] text-tinta hover:bg-slate-50">
            <KeyRound className="size-4 text-tenue" /> Cambiar contraseña
          </button>
          <button role="menuitem" onClick={() => logout.mutate()} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[14px] text-tinta hover:bg-slate-50">
            <LogOut className="size-4 text-tenue" /> Cerrar sesión
          </button>
        </div>
      )}
      <Modal abierto={clave} onClose={() => setClave(false)} titulo="Cambiar contraseña" ancho="max-w-md">
        <FormCambioClave onListo={() => setClave(false)} />
      </Modal>
    </div>
  );
}
