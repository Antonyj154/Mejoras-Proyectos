import clsx from 'clsx';
import { ChevronRight, Columns3, Layers, LayoutTemplate, ListTodo, Printer, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import type { MejoraDetalle } from '../../shared/types';
import { useAccionesMejora, useMejora, type AccionesMejora } from '../api/hooks';
import { ColumnasModal } from '../components/ColumnasModal';
import { FasesModal } from '../components/EditorFases';
import { ChipRol } from '../components/Equipo';
import { EquipoModal } from '../components/MejoraForm';
import { GrupoAvatares } from '../components/ui/Avatar';
import { Boton } from '../components/ui/Boton';

export interface ContextoMejora {
  detalle: MejoraDetalle;
  acciones: AccionesMejora;
  abrirColumnas: () => void;
  abrirFases: () => void;
}
export const useContextoMejora = () => useOutletContext<ContextoMejora>();

export function MejoraLayout() {
  const id = Number(useParams().id);
  const { data, isLoading, error } = useMejora(id);
  const acciones = useAccionesMejora(id);
  const [columnas, setColumnas] = useState(false);
  const [equipo, setEquipo] = useState(false);
  const [fasesAbierto, setFasesAbierto] = useState(false);
  const enClaqueta = /^\/mejoras\/\d+\/?$/.test(useLocation().pathname);

  if (isLoading) return <div className="py-24 text-center text-tenue">Cargando…</div>;
  if (error || !data)
    return (
      <div className="mx-auto max-w-lg py-24 text-center">
        <p className="text-lg font-semibold text-azul-oscuro">No se encontró la mejora o proyecto</p>
        <p className="mt-1 text-tenue">{error?.message}</p>
        <Link to="/" className="mt-4 inline-block font-semibold text-azul hover:underline">Volver a la lista</Link>
      </div>
    );

  const tab = 'flex h-full items-center gap-2 border-b-[3px] px-1 text-[14px] font-semibold transition';
  return (
    <>
      <div className="no-print border-b border-linea bg-white">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-6 gap-y-2 px-4 sm:px-6">
          <nav aria-label="Ruta" className="flex min-w-0 items-center gap-1.5 py-3 text-[14px]">
            <Link to="/" className="shrink-0 text-tenue hover:text-azul">Mejoras y proyectos</Link>
            <ChevronRight className="size-4 shrink-0 text-slate-300" />
            <span className="truncate font-semibold text-azul-oscuro">{data.mejora.nombre}</span>
          </nav>
          <div className="flex h-12 items-stretch gap-6">
            <NavLink end to={`/mejoras/${id}`} className={({ isActive }) => clsx(tab, isActive ? 'border-magenta text-azul-oscuro' : 'border-transparent text-tenue hover:text-azul-oscuro')}>
              <LayoutTemplate className="size-4" /> Claqueta ejecutiva
            </NavLink>
            <NavLink
              to={`/mejoras/${id}/tareas`}
              className={() => clsx(tab, !enClaqueta ? 'border-magenta text-azul-oscuro' : 'border-transparent text-tenue hover:text-azul-oscuro')}
            >
              <ListTodo className="size-4" /> Gestión de tareas
            </NavLink>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 py-2">
            <span className="flex items-center gap-1.5 text-[12.5px] text-tenue" data-testid="mi-rol">
              Tu rol <ChipRol rol={data.mi_rol} />
            </span>
            <Boton tam="sm" onClick={() => setEquipo(true)} title="Equipo">
              <Users className="size-4" /> Equipo
              <GrupoAvatares nombres={data.miembros.map((m) => m.nombre)} tam={22} max={3} />
            </Boton>
            {data.permisos.editar && (
              <Boton tam="sm" onClick={() => setFasesAbierto(true)}>
                <Layers className="size-4" /> Fases
              </Boton>
            )}
            {data.permisos.editar && (
              <Boton tam="sm" onClick={() => setColumnas(true)}>
                <Columns3 className="size-4" /> Configurar columnas
              </Boton>
            )}
            {enClaqueta && (
              <Boton tam="sm" onClick={() => window.print()} title="Imprimir o guardar como PDF">
                <Printer className="size-4" /> Imprimir
              </Boton>
            )}
          </div>
        </div>
      </div>
      <Outlet context={{ detalle: data, acciones, abrirColumnas: () => setColumnas(true), abrirFases: () => setFasesAbierto(true) } satisfies ContextoMejora} />
      <EquipoModal abierto={equipo} onClose={() => setEquipo(false)} detalle={data} acciones={acciones} />
      <FasesModal abierto={fasesAbierto && data.permisos.editar} onClose={() => setFasesAbierto(false)} detalle={data} acciones={acciones} />
      <ColumnasModal abierto={columnas && data.permisos.editar} onClose={() => setColumnas(false)} detalle={data} acciones={acciones} />
    </>
  );
}
