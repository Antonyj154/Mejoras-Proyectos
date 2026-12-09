import { Navigate, Route, Routes } from 'react-router-dom';
import { Encabezado } from './components/Encabezado';
import { ClaquetaPage } from './pages/ClaquetaPage';
import { MejoraLayout } from './pages/MejoraLayout';
import { MejorasPage } from './pages/MejorasPage';
import { TareasPage } from './pages/TareasPage';

export default function App() {
  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <Encabezado />
      <Routes>
        <Route path="/" element={<MejorasPage />} />
        <Route path="/mejoras/:id" element={<MejoraLayout />}>
          <Route index element={<ClaquetaPage />} />
          <Route path="tareas" element={<TareasPage />} />
          <Route path="fases/:numero" element={<TareasPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
