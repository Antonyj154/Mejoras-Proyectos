import clsx from 'clsx';
import { KeyRound, MoreHorizontal, Power, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ROLES, label, type Rol } from '../../shared/constants';
import type { Credenciales, Usuario } from '../../shared/types';
import { normalizar } from '../../shared/usuarios';
import { useAccionesUsuarios, useUsuarios } from '../api/auth';
import { TarjetaCredenciales } from '../components/Credenciales';
import { ChipRol } from '../components/Equipo';
import { Avatar } from '../components/ui/Avatar';
import { Boton } from '../components/ui/Boton';
import { Confirmar } from '../components/ui/Confirmar';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { fechaDeMarca } from '../lib/formato';
import { useSesionActual } from '../lib/sesion';
import { FormNombres, nombresVacios, vistaPreviaUsuario, type Nombres } from './acceso/FormNombres';

type Filtro = 'todos' | 'pendientes' | 'activos' | 'inactivos';
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'pendientes', label: 'Pendientes de rol' },
  { value: 'activos', label: 'Activos' },
  { value: 'inactivos', label: 'Inactivos' },
];
const cumple = (u: Usuario, f: Filtro) =>
  f === 'todos' || (f === 'pendientes' ? u.activo && !u.rol : f === 'activos' ? u.activo && !!u.rol : !u.activo);

export function UsuariosPage() {
  const { data: usuarios = [], isLoading, error } = useUsuarios();
  const { usuario: yo } = useSesionActual();
  const acciones = useAccionesUsuarios();
  const toast = useToast();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);
  const [credenciales, setCredenciales] = useState<Credenciales | null>(null);
  const [restablecer, setRestablecer] = useState<Usuario | null>(null);
  const [borrar, setBorrar] = useState<Usuario | null>(null);

  const pendientes = usuarios.filter((u) => cumple(u, 'pendientes')).length;
  const visibles = useMemo(() => {
    const q = normalizar(busqueda);
    return usuarios.filter((u) => cumple(u, filtro) && (!q || normalizar(u.nombre).includes(q) || u.usuario.includes(busqueda.trim().toLowerCase())));
  }, [usuarios, filtro, busqueda]);

  const cambiarRol = (u: Usuario, rol: Rol) =>
    acciones.actualizar.mutate({ id: u.id, rol }, { onSuccess: () => toast.ok(`${u.primer_nombre} ${u.primer_apellido} ahora es ${label(ROLES, rol)}`) });
  const cambiarActivo = (u: Usuario) =>
    acciones.actualizar.mutate({ id: u.id, activo: !u.activo }, { onSuccess: () => toast.ok(u.activo ? 'Usuario desactivado' : 'Usuario activado') });

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-6">
      <section className="flex flex-wrap items-end justify-between gap-4 pt-8 pb-6">
        <div>
          <p className="text-[12px] font-semibold tracking-[0.14em] text-magenta uppercase">Administración</p>
          <h1 className="mt-1 text-[32px] leading-tight font-extrabold tracking-tight text-azul-oscuro">Usuarios y roles</h1>
          <p className="mt-1 text-[15px] text-tenue">Crea usuarios, asigna roles y restablece contraseñas. Solo el Administrador puede asignar roles.</p>
        </div>
        <Boton variante="primario" className="h-11 px-5 text-[15px]" onClick={() => setCreando(true)}>
          <UserPlus className="size-5" /> Nuevo usuario
        </Boton>
      </section>

      {pendientes > 0 && filtro !== 'pendientes' && (
        <button
          onClick={() => setFiltro('pendientes')}
          className="mb-4 flex w-full items-center gap-3 rounded-xl border border-[#F8C9D9] bg-[#FFF5F8] px-4 py-3 text-left text-[14px] text-[#9F1239] hover:bg-[#FFEFF4]"
        >
          <span className="rounded-full bg-magenta px-2 py-0.5 text-[12px] font-bold text-white">{pendientes}</span>
          {pendientes === 1 ? 'Hay 1 usuario registrado pendiente de asignación de rol.' : `Hay ${pendientes} usuarios registrados pendientes de asignación de rol.`}
          <span className="ml-auto font-semibold">Revisar →</span>
        </button>
      )}

      <section className="tarjeta mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input h-10 pl-9" placeholder="Buscar por nombre o usuario…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar usuarios" />
          {busqueda && (
            <button className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600" onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar usuarios">
          {FILTROS.map((f) => {
            const n = usuarios.filter((u) => cumple(u, f.value)).length;
            const activo = filtro === f.value;
            return (
              <button
                key={f.value}
                role="tab"
                aria-selected={activo}
                onClick={() => setFiltro(f.value)}
                className={clsx('flex h-10 items-center gap-2 rounded-lg px-3.5 text-[14px] font-semibold transition', activo ? 'bg-azul-oscuro text-white shadow-sm' : 'bg-slate-50 text-tenue hover:bg-slate-100')}
              >
                {f.label}
                <span className={clsx('rounded-full px-1.5 text-[12px]', activo ? 'bg-white/25' : f.value === 'pendientes' && n ? 'bg-magenta text-white' : 'bg-white text-slate-500')}>{n}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="tarjeta overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center text-tenue">Cargando usuarios…</div>
        ) : error ? (
          <div className="py-16 text-center text-rose-600">{error.message}</div>
        ) : (
          <div className="scroll-fino overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-linea bg-slate-50 text-left text-[12.5px] font-semibold tracking-wide text-tenue uppercase">
                  <th className="px-4 py-3">Persona</th>
                  <th className="w-[130px] px-3 py-3">Usuario</th>
                  <th className="w-[190px] px-3 py-3">Rol</th>
                  <th className="w-[150px] px-3 py-3">Estado</th>
                  <th className="w-[140px] px-3 py-3">Último acceso</th>
                  <th className="w-[60px]" aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {visibles.map((u) => {
                  const soyYo = u.id === yo.id;
                  return (
                    <tr key={u.id} className={clsx('border-b border-slate-100 last:border-0', !u.activo && 'bg-slate-50/70 text-slate-500')} data-testid={`fila-${u.usuario}`}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar nombre={`${u.primer_nombre} ${u.primer_apellido}`} tam={34} className={!u.activo ? 'opacity-50' : ''} />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-tinta">
                              {u.nombre} {soyYo && <span className="font-normal text-tenue">(tú)</span>}
                            </div>
                            <div className="text-[12.5px] text-tenue">Creado {fechaDeMarca(u.created_at)}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[13.5px] text-azul-oscuro">{u.usuario}</td>
                      <td className="px-3 py-2.5">
                        {soyYo ? (
                          <ChipRol rol={u.rol ?? ''} />
                        ) : (
                          <select
                            aria-label={`Rol de ${u.nombre}`}
                            className={clsx('input h-9 text-[13.5px]', !u.rol && 'border-magenta/60 bg-[#FFF5F8] font-semibold text-magenta')}
                            value={u.rol ?? ''}
                            onChange={(e) => e.target.value && cambiarRol(u, e.target.value as Rol)}
                            disabled={acciones.actualizar.isPending}
                          >
                            {!u.rol && <option value="">Asignar rol…</option>}
                            {ROLES.map((r) => (
                              <option key={r.value} value={r.value}>{r.label}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <EstadoUsuario u={u} />
                      </td>
                      <td className="px-3 py-2.5 text-[13px] text-tenue">{u.ultimo_acceso ? fechaDeMarca(u.ultimo_acceso) : 'Nunca'}</td>
                      <td className="pr-3 text-right">
                        <MenuAcciones
                          u={u}
                          soyYo={soyYo}
                          onRestablecer={() => setRestablecer(u)}
                          onActivar={() => cambiarActivo(u)}
                          onEliminar={() => setBorrar(u)}
                        />
                      </td>
                    </tr>
                  );
                })}
                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-tenue">
                      {filtro === 'pendientes' && !busqueda ? 'No hay usuarios pendientes de rol.' : 'No hay usuarios que coincidan.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => (
          <div key={r.value} className="rounded-xl border border-linea bg-white px-4 py-3">
            <dt><ChipRol rol={r.value} /></dt>
            <dd className="mt-1.5 text-[13px] leading-snug text-tenue">{r.descripcion}</dd>
          </div>
        ))}
      </dl>

      <NuevoUsuarioModal abierto={creando} onClose={() => setCreando(false)} />
      <Modal abierto={!!credenciales} onClose={() => setCredenciales(null)} titulo="Contraseña restablecida" ancho="max-w-lg" pie={<Boton variante="primario" onClick={() => setCredenciales(null)}>Listo</Boton>}>
        {credenciales && <TarjetaCredenciales c={credenciales} nota="Comparte estas credenciales; la persona deberá cambiar la contraseña al ingresar." />}
      </Modal>
      <Confirmar
        abierto={!!restablecer}
        titulo="Restablecer contraseña"
        textoConfirmar="Generar contraseña temporal"
        ocupado={acciones.restablecer.isPending}
        onCancelar={() => setRestablecer(null)}
        onConfirmar={() =>
          restablecer &&
          acciones.restablecer.mutate(restablecer.id, {
            onSuccess: (c) => (setRestablecer(null), setCredenciales(c)),
          })
        }
      >
        Se generará una nueva contraseña temporal para <strong>{restablecer?.nombre}</strong> y se cerrarán sus sesiones abiertas. Deberá cambiarla al ingresar.
      </Confirmar>
      <Confirmar
        abierto={!!borrar}
        titulo="Eliminar usuario"
        textoConfirmar="Eliminar definitivamente"
        ocupado={acciones.eliminar.isPending}
        onCancelar={() => setBorrar(null)}
        onConfirmar={() => borrar && acciones.eliminar.mutate(borrar.id, { onSuccess: () => setBorrar(null) })}
      >
        <p>
          ¿Eliminar a <strong>{borrar?.nombre}</strong> ({borrar?.usuario})?
        </p>
        <p className="mt-2 text-sm text-tenue">Se quitará de los equipos de todas las mejoras. Si solo quieres impedir su acceso, es preferible desactivarlo.</p>
      </Confirmar>
    </main>
  );
}

function EstadoUsuario({ u }: { u: Usuario }) {
  if (!u.activo) return <span className="inline-flex h-6 items-center rounded-full bg-slate-200 px-2.5 text-[12px] font-semibold text-slate-600">Inactivo</span>;
  if (!u.rol) return <span className="inline-flex h-6 items-center rounded-full bg-[#FCE4EC] px-2.5 text-[12px] font-semibold text-[#9F1239]">Pendiente de rol</span>;
  if (u.debe_cambiar_clave) return <span className="inline-flex h-6 items-center rounded-full bg-amber-50 px-2.5 text-[12px] font-semibold text-amber-700 ring-1 ring-amber-200">Clave temporal</span>;
  return <span className="inline-flex h-6 items-center rounded-full bg-emerald-50 px-2.5 text-[12px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Activo</span>;
}

function MenuAcciones({ u, soyYo, onRestablecer, onActivar, onEliminar }: { u: Usuario; soyYo: boolean; onRestablecer: () => void; onActivar: () => void; onEliminar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAbierto(false);
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto]);
  const item = 'flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13.5px] hover:bg-slate-50';
  return (
    <div ref={ref} className="relative inline-block">
      <button className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setAbierto((v) => !v)} aria-label={`Acciones para ${u.nombre}`} aria-haspopup="menu" aria-expanded={abierto}>
        <MoreHorizontal className="size-5" />
      </button>
      {abierto && (
        <div role="menu" className="absolute top-full right-0 z-20 mt-1 w-60 overflow-hidden rounded-xl border border-linea bg-white py-1 text-tinta shadow-flotante">
          <button role="menuitem" className={item} onClick={() => (setAbierto(false), onRestablecer())}>
            <KeyRound className="size-4 text-tenue" /> Restablecer contraseña
          </button>
          {!soyYo && (
            <>
              <button role="menuitem" className={item} onClick={() => (setAbierto(false), onActivar())}>
                <Power className="size-4 text-tenue" /> {u.activo ? 'Desactivar acceso' : 'Activar acceso'}
              </button>
              <button role="menuitem" className={clsx(item, 'text-rose-600 hover:bg-rose-50')} onClick={() => (setAbierto(false), onEliminar())}>
                <Trash2 className="size-4" /> Eliminar usuario
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function NuevoUsuarioModal({ abierto, onClose }: { abierto: boolean; onClose: () => void }) {
  const { crear } = useAccionesUsuarios();
  const [n, setN] = useState<Nombres>(nombresVacios);
  const [rol, setRol] = useState<Rol | ''>('colaborador');
  const [creado, setCreado] = useState<Credenciales | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (abierto) (setN(nombresVacios), setRol('colaborador'), setCreado(null), setError(''));
  }, [abierto]);

  const completo = n.primer_nombre.trim() && n.primer_apellido.trim() && n.segundo_apellido.trim();
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!completo) return setError('Completa primer nombre, primer apellido y segundo apellido.');
    setError('');
    crear.mutate(
      { ...n, segundo_nombre: n.segundo_nombre.trim(), rol: rol || null },
      { onSuccess: setCreado, onError: (e) => setError(e.message) },
    );
  };
  const previa = vistaPreviaUsuario(n);

  return (
    <Modal abierto={abierto} onClose={onClose} titulo={creado ? 'Usuario creado' : 'Nuevo usuario'} subtitulo={creado ? undefined : 'Se generará el usuario y una contraseña temporal para compartir.'} ancho="max-w-xl">
      {creado ? (
        <div className="flex flex-col gap-4">
          <TarjetaCredenciales c={creado} nota="Compártelas por el medio que prefieras: la contraseña no se volverá a mostrar." />
          <div className="flex justify-end gap-2">
            <Boton onClick={() => (setN(nombresVacios), setCreado(null))}>Crear otro</Boton>
            <Boton variante="primario" onClick={onClose}>Listo</Boton>
          </div>
        </div>
      ) : (
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
          <FormNombres valor={n} onCambiar={setN} autoFocus />
          <div>
            <label className="etiqueta" htmlFor="nuevo-rol">Rol</label>
            <select id="nuevo-rol" className="input h-11" value={rol} onChange={(e) => setRol(e.target.value as Rol | '')}>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label} — {r.descripcion}</option>
              ))}
              <option value="">Sin rol (pendiente)</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5 text-[13.5px]">
            <span className="text-tenue">Usuario que se generará</span>
            <span className="font-mono text-[16px] font-bold text-azul-oscuro">{previa || '—'}</span>
          </div>
          <div className="flex justify-end gap-2">
            <Boton onClick={onClose}>Cancelar</Boton>
            <Boton type="submit" variante="primario" disabled={crear.isPending}>
              Crear usuario
            </Boton>
          </div>
        </form>
      )}
    </Modal>
  );
}
