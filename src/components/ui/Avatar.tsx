import clsx from 'clsx';

const COLORES = ['#65328B', '#2C5DA8', '#E81767', '#102B63', '#1F86C7', '#7135A0', '#0F766E', '#B45309'];

export function Avatar({ nombre, tam = 32, className, titulo }: { nombre: string; tam?: number; className?: string; titulo?: string }) {
  const partes = nombre.trim().split(/\s+/);
  const ini = ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length > 2 ? 2 : 1][0] : '')).toUpperCase();
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span
      title={titulo ?? nombre}
      className={clsx('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white', className)}
      style={{ width: tam, height: tam, fontSize: Math.round(tam * 0.38), background: COLORES[h % COLORES.length] }}
    >
      {ini}
    </span>
  );
}

/** Grupo de avatares superpuestos (equipo de una mejora). */
export function GrupoAvatares({ nombres, max = 4, tam = 26 }: { nombres: string[]; max?: number; tam?: number }) {
  const visibles = nombres.slice(0, max);
  return (
    <span className="flex items-center">
      {visibles.map((n, i) => (
        <Avatar key={n + i} nombre={n} tam={tam} className={i ? '-ml-2' : ''} />
      ))}
      {nombres.length > max && (
        <span className="-ml-2 inline-flex items-center justify-center rounded-full bg-slate-200 font-bold text-slate-600 ring-2 ring-white" style={{ width: tam, height: tam, fontSize: tam * 0.36 }}>
          +{nombres.length - max}
        </span>
      )}
    </span>
  );
}
