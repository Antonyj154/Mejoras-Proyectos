import clsx from 'clsx';
import { Lock, Search, UserPlus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ROLES, ROLES_MEJORA, label, nivelRol, rolesMejoraPermitidos, type Rol, type RolMejora } from '../../shared/constants';
import type { Miembro, UsuarioOpcion } from '../../shared/types';
import { normalizar } from '../../shared/usuarios';
import { useUsuariosOpciones } from '../api/auth';
import type { MiembroEntrada } from '../api/hooks';
import { Avatar } from './ui/Avatar';

/** Miembro tal como se edita en el formulario. */
export interface MiembroEditable {
  usuario_id: number;
  usuario: string;
  nombre: string;
  rol: RolMejora;
  rol_global: Rol | null;
}

export const aEditable = (m: Miembro): MiembroEditable => ({ usuario_id: m.usuario_id, usuario: m.usuario, nombre: m.nombre, rol: m.rol, rol_global: m.rol_global });
export const aEntrada = (m: MiembroEditable): MiembroEntrada => ({ usuario_id: m.usuario_id, rol: m.rol });

/** Problema de validación del equipo (o null si es válido). */
export function problemaEquipo(miembros: MiembroEditable[], conFijo = false): string | null {
  if (!conFijo && !miembros.some((m) => m.rol === 'responsable')) return 'La mejora debe tener al menos un Responsable.';
  const excedido = miembros.find((m) => nivelRol(m.rol) > nivelRol(m.rol_global === 'administrador' ? 'responsable' : m.rol_global));
  if (excedido) return `${excedido.nombre} no puede tener el rol ${label(ROLES_MEJORA, excedido.rol)} (su rol máximo es ${label(ROLES, excedido.rol_global) || 'pendiente'}).`;
  return null;
}

const COLOR_ROL: Record<RolMejora, string> = {
  responsable: 'bg-[#EEF2FA] text-azul-oscuro',
  colaborador: 'bg-[#E9F5FD] text-[#1F6FA8]',
  observador: 'bg-slate-100 text-slate-600',
};

export function ChipRol({ rol, className }: { rol: string; className?: string }) {
  const color = rol === 'administrador' ? 'bg-[#F3ECF9] text-morado' : (COLOR_ROL[rol as RolMejora] ?? 'bg-slate-100 text-slate-600');
  return <span className={clsx('inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold', color, className)}>{label(ROLES, rol)}</span>;
}

/**
 * Editor del equipo de una mejora: lista desplegable con los usuarios existentes y
 * selección del rol dentro de la mejora (limitada por el rol máximo de cada usuario).
 */
export function EditorEquipo({
  valor,
  onCambiar,
  fijo,
  soloLectura,
}: {
  valor: MiembroEditable[];
  onCambiar: (v: MiembroEditable[]) => void;
  /** Usuario que se muestra fijo como Responsable (quien crea la mejora). */
  fijo?: { id: number; nombre: string; usuario: string };
  soloLectura?: boolean;
}) {
  const { data: opciones = [], isLoading } = useUsuariosOpciones(!soloLectura);
  const usados = new Set(valor.map((m) => m.usuario_id));
  if (fijo) usados.add(fijo.id);

  const agregar = (u: UsuarioOpcion) => {
    const permitidos = rolesMejoraPermitidos(u.rol);
    const rol: RolMejora = permitidos.includes('colaborador') ? 'colaborador' : 'observador';
    onCambiar([...valor, { usuario_id: u.id, usuario: u.usuario, nombre: u.nombre, rol, rol_global: u.rol }]);
  };
  const cambiarRol = (id: number, rol: RolMejora) => onCambiar(valor.map((m) => (m.usuario_id === id ? { ...m, rol } : m)));
  const quitar = (id: number) => onCambiar(valor.filter((m) => m.usuario_id !== id));

  return (
    <div>
      {!soloLectura && (
        <SelectorUsuario opciones={opciones.filter((o) => !usados.has(o.id))} cargando={isLoading} onElegir={agregar} totalExistentes={opciones.length} />
      )}
      <ul className={clsx('divide-y divide-linea overflow-hidden rounded-xl border border-linea', !soloLectura && 'mt-3')} data-testid="lista-equipo">
        {fijo && (
          <li className="flex items-center gap-3 bg-slate-50/60 px-3 py-2.5">
            <Avatar nombre={fijo.nombre} tam={32} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold text-tinta">{fijo.nombre} <span className="font-normal text-tenue">(tú)</span></div>
              <div className="font-mono text-[12px] text-tenue">{fijo.usuario}</div>
            </div>
            <span className="flex items-center gap-1.5 text-[12.5px] text-tenue">
              <Lock className="size-3.5" /> <ChipRol rol="responsable" />
            </span>
          </li>
        )}
        {valor.map((m) => {
          const permitidos = rolesMejoraPermitidos(m.rol_global);
          return (
            <li key={m.usuario_id} className="flex items-center gap-3 px-3 py-2.5" data-testid={`miembro-${m.usuario}`}>
              <Avatar nombre={m.nombre} tam={32} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold text-tinta">{m.nombre}</div>
                <div className="font-mono text-[12px] text-tenue">
                  {m.usuario}
                  {!m.rol_global && <span className="ml-2 font-sans text-amber-600">· sin rol vigente</span>}
                </div>
              </div>
              {soloLectura ? (
                <ChipRol rol={m.rol} />
              ) : (
                <>
                  <select
                    className="input h-9 w-[150px] text-[13.5px]"
                    aria-label={`Rol de ${m.nombre}`}
                    value={m.rol}
                    onChange={(e) => cambiarRol(m.usuario_id, e.target.value as RolMejora)}
                  >
                    {ROLES_MEJORA.map((r) => (
                      <option key={r.value} value={r.value} disabled={!permitidos.includes(r.value)}>
                        {r.label}
                        {!permitidos.includes(r.value) ? ' (no permitido)' : ''}
                      </option>
                    ))}
                  </select>
                  <button className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => quitar(m.usuario_id)} aria-label={`Quitar a ${m.nombre}`} title="Quitar del equipo">
                    <X className="size-4" />
                  </button>
                </>
              )}
            </li>
          );
        })}
        {!fijo && valor.length === 0 && <li className="px-3 py-6 text-center text-[14px] text-tenue">Sin personas en el equipo.</li>}
      </ul>
    </div>
  );
}

/** Lista desplegable con búsqueda de los usuarios existentes. */
function SelectorUsuario({ opciones, cargando, onElegir, totalExistentes }: { opciones: UsuarioOpcion[]; cargando: boolean; onElegir: (u: UsuarioOpcion) => void; totalExistentes: number }) {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const filtradas = useMemo(() => {
    const q = normalizar(texto.trim());
    return q ? opciones.filter((o) => normalizar(o.nombre).includes(q) || o.usuario.includes(q)) : opciones;
  }, [opciones, texto]);

  const elegir = (u: UsuarioOpcion) => {
    onElegir(u);
    setTexto('');
    setActivo(0);
  };

  return (
    <div
      ref={ref}
      className="relative"
      onBlur={(e) => {
        if (!ref.current?.contains(e.relatedTarget as Node)) setAbierto(false);
      }}
    >
      <label className="etiqueta" htmlFor="buscar-usuario">Agregar persona al equipo</label>
      <div className="relative">
        <UserPlus className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input
          id="buscar-usuario"
          role="combobox"
          aria-expanded={abierto}
          aria-controls="lista-usuarios"
          autoComplete="off"
          className="input h-10 pr-9 pl-9"
          placeholder={cargando ? 'Cargando usuarios…' : 'Busca por nombre o usuario y elige de la lista'}
          value={texto}
          onFocus={() => setAbierto(true)}
          onClick={() => setAbierto(true)}
          onChange={(e) => (setTexto(e.target.value), setAbierto(true), setActivo(0))}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setAbierto(true), setActivo((i) => Math.min(i + 1, filtradas.length - 1)));
            else if (e.key === 'ArrowUp') (e.preventDefault(), setActivo((i) => Math.max(i - 1, 0)));
            else if (e.key === 'Enter') {
              e.preventDefault();
              if (abierto && filtradas[activo]) elegir(filtradas[activo]);
            } else if (e.key === 'Escape' && abierto) (e.stopPropagation(), setAbierto(false));
          }}
        />
        <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-300" />
      </div>
      {abierto && (
        <ul id="lista-usuarios" role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-linea bg-white py-1 shadow-flotante">
          {filtradas.length === 0 ? (
            <li className="px-3 py-3 text-[13.5px] text-tenue">
              {totalExistentes === 0 ? 'No hay usuarios con rol asignado.' : texto ? 'Ningún usuario coincide con la búsqueda.' : 'Todos los usuarios ya están en el equipo.'}
            </li>
          ) : (
            filtradas.map((u, i) => (
              <li key={u.id} role="option" aria-selected={i === activo}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActivo(i)}
                  onClick={() => elegir(u)}
                  className={clsx('flex w-full items-center gap-3 px-3 py-2 text-left', i === activo && 'bg-slate-50')}
                >
                  <Avatar nombre={u.nombre} tam={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-tinta">{u.nombre}</span>
                    <span className="block font-mono text-[12px] text-tenue">{u.usuario}</span>
                  </span>
                  <ChipRol rol={u.rol} />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
