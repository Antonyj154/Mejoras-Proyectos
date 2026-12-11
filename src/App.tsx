import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { claveSesion, fijarSesion, useSesion } from './api/auth';
import { alPerderSesion } from './api/http';
import { Encabezado } from './components/Encabezado';
import { SesionContexto } from './lib/sesion';
import { CambiarClavePage } from './pages/acceso/CambiarClavePage';
import { LoginPage } from './pages/acceso/LoginPage';
import { PendientePage } from './pages/acceso/PendientePage';
import { RegistroPage } from './pages/acceso/RegistroPage';
import { ClaquetaPage } from './pages/ClaquetaPage';
import { MejoraLayout } from './pages/MejoraLayout';
import { MejorasPage } from './pages/MejorasPage';
import { TareasPage } from './pages/TareasPage';
import { UsuariosPage } from './pages/UsuariosPage';

export default function App() {
  const { data: sesion, isLoading, error, refetch } = useSesion();
  const qc = useQueryClient();
  const [aviso, setAviso] = useState('');

  // Si el servidor indica que la sesión expiró (o cambió su estado), se vuelve a consultar.
  useEffect(() => {
    alPerderSesion((e) => {
      if (e.status === 401) {
        fijarSesion(qc, null);
        setAviso('Tu sesión expiró. Inicia sesión nuevamente.');
      } else qc.invalidateQueries({ queryKey: claveSesion });
    });
  }, [qc]);

  if (isLoading) return <div className="flex min-h-screen items-center justify-center text-tenue">Cargando…</div>;
  if (error)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
        <p className="font-semibold text-azul-oscuro">No se pudo conectar con el servidor</p>
        <button className="font-semibold text-azul hover:underline" onClick={() => refetch()}>Reintentar</button>
      </div>
    );

  if (!sesion)
    return (
      <Routes>
        <Route path="/registro" element={<RegistroPage />} />
        <Route path="*" element={<LoginPage aviso={aviso} />} />
      </Routes>
    );
  if (sesion.usuario.debe_cambiar_clave) return <CambiarClavePage nombre={sesion.usuario.primer_nombre} />;
  if (!sesion.usuario.rol) return <PendientePage usuario={sesion.usuario} />;

  return (
    <SesionContexto.Provider value={sesion}>
      <div className="min-h-screen bg-[#f6f8fb]">
        <Encabezado />
        <Routes>
          <Route path="/" element={<MejorasPage />} />
          <Route path="/mejoras/:id" element={<MejoraLayout />}>
            <Route index element={<ClaquetaPage />} />
            <Route path="tareas" element={<TareasPage />} />
            <Route path="fases/:faseId" element={<TareasPage />} />
          </Route>
          {sesion.usuario.rol === 'administrador' && <Route path="/admin/usuarios" element={<UsuariosPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </SesionContexto.Provider>
  );
}
