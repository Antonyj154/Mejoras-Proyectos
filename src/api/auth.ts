import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Rol } from '../../shared/constants';
import type { Credenciales, Sesion, Usuario, UsuarioOpcion } from '../../shared/types';
import type { NombresPersona } from '../../shared/usuarios';
import { useToast } from '../components/ui/Toast';
import { ErrorApi, http } from './http';

export const claveSesion = ['sesion'] as const;

/**
 * Cambia de sesión: descarta los datos del usuario anterior y fija la nueva sesión.
 * (No se usa queryClient.clear(): dejaría al observador de la sesión apuntando a una consulta eliminada.)
 */
export function fijarSesion(qc: QueryClient, s: Sesion | null) {
  qc.cancelQueries({ predicate: (q) => q.queryKey[0] !== claveSesion[0] });
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== claveSesion[0] });
  qc.setQueryData(claveSesion, s);
}
const claveUsuarios = ['admin', 'usuarios'] as const;

/** Sesión actual; null si no hay sesión iniciada. */
export const useSesion = () =>
  useQuery({
    queryKey: claveSesion,
    queryFn: async () => {
      try {
        return await http<Sesion>('GET', '/auth/sesion');
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { usuario: string; clave: string }) => http<Sesion>('POST', '/auth/login', v),
    onSuccess: (s) => fijarSesion(qc, s),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => http<void>('POST', '/auth/logout'),
    onSettled: () => fijarSesion(qc, null),
  });
}

export const useRegistro = () => useMutation({ mutationFn: (v: NombresPersona) => http<Credenciales>('POST', '/auth/registro', v) });

export function useCambiarClave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { actual: string; nueva: string }) => http<Sesion>('POST', '/auth/cambiar-clave', v),
    onSuccess: (s) => qc.setQueryData(claveSesion, s),
  });
}

/* ───────────── Administración ───────────── */
export const useUsuarios = (habilitado = true) =>
  useQuery({ queryKey: claveUsuarios, queryFn: () => http<Usuario[]>('GET', '/admin/usuarios'), enabled: habilitado, refetchInterval: 60_000 });

export const useUsuariosOpciones = (habilitado = true) =>
  useQuery({ queryKey: ['usuarios', 'opciones'], queryFn: () => http<UsuarioOpcion[]>('GET', '/usuarios/opciones'), enabled: habilitado, staleTime: 30_000 });

export function useAccionesUsuarios() {
  const qc = useQueryClient();
  const toast = useToast();
  const refrescar = () => {
    qc.invalidateQueries({ queryKey: claveUsuarios });
    qc.invalidateQueries({ queryKey: ['usuarios', 'opciones'] });
    qc.invalidateQueries({ queryKey: ['mejora'] });
    qc.invalidateQueries({ queryKey: ['mejoras'] });
  };
  const onError = (e: Error) => toast.error(e.message);
  return {
    crear: useMutation({
      mutationFn: (v: NombresPersona & { rol: Rol | null }) => http<Credenciales>('POST', '/admin/usuarios', v),
      onSuccess: refrescar,
    }),
    actualizar: useMutation({
      mutationFn: ({ id, ...v }: { id: number; rol?: Rol; activo?: boolean } & Partial<NombresPersona>) =>
        http<Usuario>('PATCH', `/admin/usuarios/${id}`, v),
      onSuccess: refrescar,
      onError,
    }),
    restablecer: useMutation({
      mutationFn: (id: number) => http<Credenciales>('POST', `/admin/usuarios/${id}/restablecer-clave`),
      onSuccess: refrescar,
      onError,
    }),
    eliminar: useMutation({
      mutationFn: (id: number) => http<void>('DELETE', `/admin/usuarios/${id}`),
      onSuccess: () => (refrescar(), toast.ok('Usuario eliminado')),
      onError,
    }),
  };
}
