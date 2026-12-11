/**
 * Carga usuarios y mejoras de ejemplo para explorar el portal (opcional, solo para pruebas).
 * Uso: npm run seed:demo   (usa la misma base que el servidor: DATABASE_URL o ./data/pglite)
 */
import { abrirDB } from '../server/abrir';
import { crearRepositorio, type Actor } from '../server/repo';
import { crearRepoUsuarios } from '../server/usuarios';

const db = await abrirDB();
const repo = crearRepositorio(db);
const usuarios = crearRepoUsuarios(db);
await usuarios.asegurarAdministrador();

const persona = async (n1: string, n2: string, a1: string, a2: string, rol: Actor['rol']) => {
  const c = await usuarios.crear({ primer_nombre: n1, segundo_nombre: n2, primer_apellido: a1, segundo_apellido: a2, rol }, null);
  console.log(`  ${c.usuario.padEnd(16)} ${String(rol ?? 'pendiente').padEnd(13)} clave temporal: ${c.clave_temporal}`);
  return { id: c.id, rol } as Actor;
};
console.log('Usuarios de ejemplo (deben cambiar la clave al ingresar):');
const maria = await persona('María', 'Fernanda', 'Torres', 'Vélez', 'responsable');
const andrea = await persona('Andrea', '', 'Paz', 'Mora', 'colaborador');
const carlos = await persona('Carlos', 'Andrés', 'Ruiz', 'León', 'observador');
await persona('Anthony', 'Joel', 'Freyle', 'Aroca', null);

const hoy = new Date();
const d = (dias: number) => new Date(hoy.getTime() + dias * 86400000).toISOString().slice(0, 10);

const id = await repo.crearMejora(
  {
    nombre: 'Automatización de conciliaciones bancarias',
    tipo: 'mejora',
    miembros: [
      { usuario_id: andrea.id, rol: 'colaborador' },
      { usuario_id: carlos.id, rol: 'observador' },
    ],
  },
  maria,
);
await repo.actualizarMejora(id, {
  responsable: 'María Fernanda Torres',
  dueno_proceso: 'Gerencia de Tesorería',
  fecha_corte: d(0),
  objetivo: 'Reducir el tiempo de conciliación bancaria diaria y eliminar errores de digitación manual.',
  indicador_exito: 'Tiempo de conciliación < 2 h/día · Partidas conciliadas automáticamente ≥ 90 %',
  estado: 'en_implementacion',
  criterio_exito:
    'Una implementación no se considera exitosa porque el proceso esté documentado o la solución esté disponible, sino porque funciona, es adoptada por el negocio y genera el resultado para el cual fue diseñada.',
});
const resp = await repo.crearColumna(id, { nombre: 'Responsable', tipo: 'usuario' });
const sist = await repo.crearColumna(id, { nombre: 'Sistema involucrado', tipo: 'lista', opciones: [{ id: 'nueva-1', label: 'ERP' }, { id: 'nueva-2', label: 'Banca web' }, { id: 'nueva-3', label: 'RPA' }] });
const costo = await repo.crearColumna(id, { nombre: 'Costo estimado', tipo: 'moneda' });
const dur = await repo.crearColumna(id, { nombre: 'Duración estimada', tipo: 'duracion' });
const cap = await repo.crearColumna(id, { nombre: 'Requiere capacitación', tipo: 'check' });
const det = await repo.obtenerDetalle(id, maria);
const opSist = det.columnas.find((c) => c.id === sist)!.opciones;
const fase = det.fases.map((f) => f.id);
const gente = [maria.id, andrea.id, carlos.id];

type T = [number, string, 'pendiente' | 'en_curso' | 'bloqueada' | 'lista', number, number, number, number, number, number, boolean, number];
const tareas: T[] = [
  [0, 'Levantar línea base de tiempos de conciliación', 'lista', -40, -33, 2, 0, 350, 5, false, 100],
  [0, 'Definir KPI y metas con Tesorería', 'lista', -32, -28, 0, 0, 0, 3, false, 100],
  [1, 'Diseñar flujo TO-BE de conciliación', 'lista', -27, -18, 1, 0, 1200, 7, false, 100],
  [1, 'Estandarizar reglas de emparejamiento', 'en_curso', -17, -3, 1, 0, 800, 10, false, 70],
  [2, 'Documentar procedimiento operativo', 'en_curso', -10, 4, 1, 0, 0, 8, true, 40],
  [2, 'Configurar conexión con extractos bancarios', 'bloqueada', -8, 2, 2, 1, 2500.5, 6, false, 20],
  [3, 'Pruebas integrales con datos reales', 'pendiente', 5, 15, 2, 2, 0, 10, false, 0],
  [3, 'Acta de aceptación de usuarios', 'pendiente', 16, 20, 0, 0, 0, 2, false, 0],
  [4, 'Capacitar a analistas de Tesorería', 'pendiente', 21, 26, 1, 0, 450, 4, true, 0],
];
for (const [f, nombre, estado, ini, fin, r, s, c$, du, c, real] of tareas) {
  await repo.crearTarea(id, {
    fase_id: fase[f],
    nombre,
    estado,
    fecha_inicio: d(ini),
    fecha_fin: d(fin),
    avance_real: real,
    valores: { [resp]: gente[r], [sist]: opSist[s].id, [costo]: c$ || null, [dur]: du, [cap]: c },
  });
}
await repo.actualizarFase(id, fase[0], { evidencia_avance: 'Línea base levantada: 6,5 h/día. KPI aprobados por Tesorería.', factor_clave_exito: 'Ficha de la iniciativa aprobada por el dueño del proceso' });
await repo.actualizarFase(id, fase[1], { evidencia_avance: 'Flujo TO-BE aprobado; reglas de emparejamiento al 70 %.', factor_clave_exito: 'Procedimiento aprobado y publicado' });
await repo.actualizarFase(id, fase[2], { evidencia_avance: 'Procedimiento en borrador; conexión bancaria pendiente de credenciales.' });
await repo.crearRiesgo(id, 'Credenciales de acceso a la banca web aún no entregadas por el banco');
await repo.crearRiesgo(id, 'Disponibilidad limitada de analistas durante el cierre de mes');

// Proyecto con la plantilla «Proyecto».
const id2 = await repo.crearMejora(
  {
    nombre: 'Implementación del nuevo ERP de compras',
    tipo: 'proyecto',
    columnas: [
      { nombre: 'Responsable', tipo: 'usuario' },
      { nombre: 'Presupuesto', tipo: 'moneda' },
    ],
    miembros: [{ usuario_id: andrea.id, rol: 'colaborador' }],
  },
  maria,
);
const det2 = await repo.obtenerDetalle(id2, maria);
const [cResp2, cPres2] = det2.columnas.map((c) => c.id);
const f2 = det2.fases.map((f) => f.id);
const t2: [number, string, 'pendiente' | 'en_curso' | 'lista', number, number, number, number][] = [
  [0, 'Acta de constitución del proyecto', 'lista', -30, -25, 100, 0],
  [1, 'Cronograma y presupuesto aprobados', 'lista', -24, -15, 100, 15000],
  [2, 'Parametrización de módulos de compras', 'en_curso', -14, 10, 35, 42000],
  [2, 'Migración de proveedores', 'en_curso', -7, 7, 30, 8000],
  [3, 'Comité de seguimiento quincenal', 'en_curso', -14, 30, 50, 0],
  [4, 'Cierre y lecciones aprendidas', 'pendiente', 31, 35, 0, 0],
];
for (const [f, nombre, estado, ini, fin, real, pres] of t2)
  await repo.crearTarea(id2, { fase_id: f2[f], nombre, estado, fecha_inicio: d(ini), fecha_fin: d(fin), avance_real: real, valores: { [cResp2]: maria.id, [cPres2]: pres || null } });

// Seguimiento de actividades (12 meses).
await repo.crearMejora({ nombre: 'Seguimiento de actividades del área 2027', tipo: 'seguimiento', miembros: [{ usuario_id: carlos.id, rol: 'observador' }] }, maria);
await db.cerrar();
console.log('Datos de ejemplo creados.');
