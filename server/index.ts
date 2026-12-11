import path from 'node:path';
import { abrirDB } from './abrir';
import { anunciarAdministrador } from './arranque';
import { crearApp } from './app';
import { crearRepoUsuarios } from './usuarios';

const db = await abrirDB();
const admin = await crearRepoUsuarios(db).asegurarAdministrador();
if (admin) anunciarAdministrador(admin);

const puerto = Number(process.env.PORT ?? 3001);
const app = crearApp(db, { estaticos: path.resolve(process.cwd(), 'dist') });
const servidor = app.listen(puerto, () => console.log(`Gestión de Mejoras y Proyectos → http://localhost:${puerto}`));

const cerrar = async () => {
  servidor.close();
  await db.cerrar();
  process.exit(0);
};
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
