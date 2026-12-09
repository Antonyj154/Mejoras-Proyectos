import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** GitHub Pages sirve el sitio en https://<usuario>.github.io/Mejoras-Proyectos/ */
export default defineConfig({
  base: '/Mejoras-Proyectos/',
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
});
