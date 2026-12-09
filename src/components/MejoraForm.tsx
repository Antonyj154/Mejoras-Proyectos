import { useEffect, useState } from 'react';
import { ESTADOS_MEJORA, LIMITES, type EstadoMejora } from '../../shared/constants';
import type { Mejora } from '../../shared/types';
import { useAccionesMejora, useCrearMejora, useMejora } from '../api/hooks';
import { estiloEstadoMejora } from '../lib/fases';
import { Boton } from './ui/Boton';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

/** Crear una mejora: solo se pide el nombre. */
export function CrearMejoraModal({ abierto, onClose, onCreada }: { abierto: boolean; onClose: () => void; onCreada: (id: number) => void }) {
  const [nombre, setNombre] = useState('');
  const crear = useCrearMejora();
  useEffect(() => {
    if (abierto) setNombre('');
  }, [abierto]);
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    crear.mutate(nombre.trim(), { onSuccess: (d) => onCreada(d.mejora.id) });
  };
  return (
    <Modal abierto={abierto} onClose={onClose} titulo="Nueva mejora" subtitulo="Solo necesitas el nombre. El resto lo completas cuando quieras.">
      <form onSubmit={enviar}>
        <label className="etiqueta" htmlFor="nombre-mejora">Nombre de la mejora</label>
        <input
          id="nombre-mejora"
          autoFocus
          className="input text-base"
          maxLength={LIMITES.nombre}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. Automatización de conciliaciones bancarias"
        />
        <p className="mt-2 text-[13px] text-tenue">Se crearán automáticamente sus seis fases de implementación.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Boton onClick={onClose}>Cancelar</Boton>
          <Boton type="submit" variante="primario" disabled={!nombre.trim() || crear.isPending}>
            Crear mejora
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

type Borrador = Pick<Mejora, 'nombre' | 'responsable' | 'dueno_proceso' | 'fecha_corte' | 'objetivo' | 'indicador_exito' | 'estado' | 'criterio_exito'>;

/** Editar la información general de una mejora (misma fuente de datos que la claqueta). */
export function EditarMejoraModal({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data } = useMejora(id ?? 0);
  const acciones = useAccionesMejora(id ?? 0);
  const toast = useToast();
  const [b, setB] = useState<Borrador | null>(null);

  useEffect(() => {
    if (id && data) {
      const { nombre, responsable, dueno_proceso, fecha_corte, objetivo, indicador_exito, estado, criterio_exito } = data.mejora;
      setB({ nombre, responsable, dueno_proceso, fecha_corte, objetivo, indicador_exito, estado, criterio_exito });
    }
    if (!id) setB(null);
  }, [id, data?.mejora.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB((x) => (x ? { ...x, [k]: v } : x));
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!b || !b.nombre.trim()) return;
    acciones.actualizarMejora.mutate(
      { ...b, nombre: b.nombre.trim(), fecha_corte: b.fecha_corte || null },
      { onSuccess: () => (toast.ok('Mejora actualizada'), onClose()) },
    );
  };

  return (
    <Modal abierto={id !== null} onClose={onClose} titulo="Editar mejora" subtitulo="Información general que alimenta la claqueta ejecutiva" ancho="max-w-2xl">
      {!b ? (
        <div className="py-10 text-center text-tenue">Cargando…</div>
      ) : (
        <form onSubmit={guardar} className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-nombre">Nombre de la mejora *</label>
            <input id="e-nombre" className="input" maxLength={LIMITES.nombre} value={b.nombre} onChange={(e) => set('nombre', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="e-resp">Responsable</label>
            <input id="e-resp" className="input" value={b.responsable} onChange={(e) => set('responsable', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="e-dueno">Dueño del proceso</label>
            <input id="e-dueno" className="input" value={b.dueno_proceso} onChange={(e) => set('dueno_proceso', e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="e-fecha">Fecha de corte</label>
            <input id="e-fecha" type="date" className="input" value={b.fecha_corte ?? ''} onChange={(e) => set('fecha_corte', e.target.value || null)} />
          </div>
          <div>
            <span className="etiqueta">Estado general</span>
            <SelectorEstado valor={b.estado} onCambiar={(v) => set('estado', v)} compacto />
          </div>
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-obj">Objetivo</label>
            <textarea id="e-obj" rows={2} className="input resize-none" value={b.objetivo} onChange={(e) => set('objetivo', e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-kpi">Indicador de éxito / KPI</label>
            <textarea id="e-kpi" rows={2} className="input resize-none" value={b.indicador_exito} onChange={(e) => set('indicador_exito', e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="etiqueta" htmlFor="e-crit">Criterio de éxito de la implementación</label>
            <textarea
              id="e-crit"
              rows={3}
              className="input resize-none"
              placeholder="¿Qué condiciones deben cumplirse para considerar exitosa la implementación?"
              value={b.criterio_exito}
              onChange={(e) => set('criterio_exito', e.target.value)}
            />
          </div>
          <div className="col-span-2 mt-2 flex justify-end gap-2">
            <Boton onClick={onClose}>Cancelar</Boton>
            <Boton type="submit" variante="primario" disabled={!b.nombre.trim() || acciones.actualizarMejora.isPending}>
              Guardar cambios
            </Boton>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Tres alternativas visuales del estado general (como en la lámina de referencia). */
export function SelectorEstado({ valor, onCambiar, compacto }: { valor: EstadoMejora; onCambiar: (v: EstadoMejora) => void; compacto?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Estado general" className="flex flex-wrap gap-2">
      {ESTADOS_MEJORA.map((e) => {
        const est = estiloEstadoMejora[e.value];
        const activo = valor === e.value;
        return (
          <button
            key={e.value}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onCambiar(e.value)}
            className={`flex items-center gap-2 rounded-lg px-3 font-medium transition ${compacto ? 'h-9 text-[13px]' : 'h-10 text-[13.5px]'} ${activo ? 'shadow-sm ring-2' : 'opacity-80 hover:opacity-100'}`}
            style={{ background: est.suave, color: est.texto, ['--tw-ring-color' as string]: est.color }}
          >
            <span className="flex size-[18px] items-center justify-center rounded-full border-2 bg-white" style={{ borderColor: est.color }}>
              {activo && <span className="size-2 rounded-full" style={{ background: est.color }} />}
            </span>
            {e.label}
          </button>
        );
      })}
    </div>
  );
}
