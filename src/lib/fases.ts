import type { EstadoFase, EstadoMejora, EstadoTarea, NumeroFase } from '../../shared/constants';

const PALETA = {
  morado: { base: '#65328B', suave: '#F1EBF6', texto: '#65328B' },
  celeste: { base: '#42A9E8', suave: '#E8F5FD', texto: '#1F86C7' },
  magenta: { base: '#E81767', suave: '#FDE8F0', texto: '#D0145C' },
  azulOscuro: { base: '#102B63', suave: '#E6EBF4', texto: '#102B63' },
} as const;

const CICLO = ['morado', 'celeste', 'magenta', 'azulOscuro'] as const;
/** Color de la fase según su posición (1, 2, 3…): morado, celeste, magenta, azul oscuro y se repite. */
export function colorFase(numero: NumeroFase) {
  return PALETA[CICLO[(Math.max(1, numero) - 1) % CICLO.length]];
}

/** Color semáforo de la desviación (atraso) en puntos porcentuales. */
export const colorDesviacion = (d: number | null) => (d === null ? '#94a3b8' : d <= 0 ? '#10b981' : d <= 10 ? '#F59E0B' : '#E81767');

export const estiloEstadoTarea: Record<EstadoTarea, { punto: string; pill: string }> = {
  pendiente: { punto: 'bg-slate-400', pill: 'bg-slate-100 text-slate-600 ring-slate-200' },
  en_curso: { punto: 'bg-celeste', pill: 'bg-sky-50 text-sky-700 ring-sky-200' },
  bloqueada: { punto: 'bg-magenta', pill: 'bg-rose-50 text-rose-700 ring-rose-200' },
  lista: { punto: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
};

export const estiloEstadoFase: Record<EstadoFase, string> = {
  sin_iniciar: 'bg-white/15 text-white ring-white/30',
  en_curso: 'bg-amber-300 text-amber-950 ring-amber-200',
  completada: 'bg-emerald-400 text-emerald-950 ring-emerald-200',
};

export const estiloEstadoFaseClaro: Record<EstadoFase, string> = {
  sin_iniciar: 'bg-slate-100 text-slate-600 ring-slate-200',
  en_curso: 'bg-amber-50 text-amber-700 ring-amber-200',
  completada: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

/** Colores de las tres alternativas de estado general (como en la referencia). */
export const estiloEstadoMejora: Record<EstadoMejora, { color: string; suave: string; texto: string }> = {
  en_diseno: { color: '#65328B', suave: '#F1EBF6', texto: '#65328B' },
  en_implementacion: { color: '#2C5DA8', suave: '#E8F1FB', texto: '#2C5DA8' },
  estabilizada: { color: '#E81767', suave: '#FDE8F0', texto: '#D0145C' },
};
