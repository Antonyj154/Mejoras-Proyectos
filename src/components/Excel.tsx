/** Menú «Excel» de la gestión de tareas: exportar, descargar plantilla e importar con validación previa. */
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileSpreadsheet, FileUp, Info, Loader2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import type { MejoraDetalle, ProblemaImportacion, ResultadoImportacion } from '../../shared/types';
import { claves } from '../api/hooks';
import { descargarPlantilla, exportarExcel, importarExcel, leerBase64, TAMANO_MAXIMO_EXCEL } from '../api/excel';
import { Boton } from './ui/Boton';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

export function MenuExcel({ detalle }: { detalle: MejoraDetalle }) {
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [importar, setImportar] = useState(false);
  const [ocupado, setOcupado] = useState<'plantilla' | 'exportar' | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [posicion, setPosicion] = useState<CSSProperties>({});
  const id = detalle.mejora.id;
  const editar = detalle.permisos.editar;

  useEffect(() => {
    if (!abierto) return;
    // El menú se dibuja fuera de la tarjeta (que recorta su contenido), alineado bajo el botón.
    const r = ref.current!.getBoundingClientRect();
    setPosicion({
      top: r.bottom + 8,
      right: Math.max(8, window.innerWidth - r.right),
    });
    const cerrar = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node) && setAbierto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    const fuera = () => setAbierto(false);
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', fuera);
    window.addEventListener('scroll', fuera, true);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('resize', fuera);
      window.removeEventListener('scroll', fuera, true);
    };
  }, [abierto]);

  const bajar = async (tipo: 'plantilla' | 'exportar') => {
    setAbierto(false);
    setOcupado(tipo);
    try {
      await (tipo === 'plantilla' ? descargarPlantilla(id) : exportarExcel(id));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const item = 'flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <div ref={ref} className="relative">
      <Boton onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-haspopup="menu" disabled={ocupado !== null}>
        {ocupado ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4 text-emerald-600" />} Excel
        <ChevronDown className="size-4 text-slate-400" />
      </Boton>
      {abierto &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            style={posicion}
            className="fixed z-40 w-[300px] overflow-hidden rounded-xl border border-linea bg-white py-1 shadow-flotante"
          >
            <button role="menuitem" className={item} onClick={() => bajar('exportar')}>
              <Download className="mt-0.5 size-4 shrink-0 text-tenue" />
              <span>
                <span className="block text-[14px] font-semibold text-tinta">Exportar tareas</span>
                <span className="block text-[12.5px] text-tenue">Todas las tareas con sus columnas y un resumen.</span>
              </span>
            </button>
            {editar && (
              <>
                <div className="my-1 border-t border-linea" />
                <button role="menuitem" className={item} onClick={() => bajar('plantilla')}>
                  <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-tenue" />
                  <span>
                    <span className="block text-[14px] font-semibold text-tinta">Descargar plantilla</span>
                    <span className="block text-[12.5px] text-tenue">Con las columnas y fases actuales, lista para llenar.</span>
                  </span>
                </button>
                <button role="menuitem" className={item} onClick={() => (setAbierto(false), setImportar(true))}>
                  <Upload className="mt-0.5 size-4 shrink-0 text-tenue" />
                  <span>
                    <span className="block text-[14px] font-semibold text-tinta">Importar tareas</span>
                    <span className="block text-[12.5px] text-tenue">Sube la plantilla llena; primero se valida.</span>
                  </span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
      {importar && <ImportarExcel detalle={detalle} onClose={() => setImportar(false)} onPlantilla={() => bajar('plantilla')} />}
    </div>
  );
}

const tamano = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

function ImportarExcel({ detalle, onClose, onPlantilla }: { detalle: MejoraDetalle; onClose: () => void; onPlantilla: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const id = detalle.mejora.id;
  const [archivo, setArchivo] = useState<File | null>(null);
  const [contenido, setContenido] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paso, setPaso] = useState<'validando' | 'importando' | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reiniciar = () => {
    setArchivo(null);
    setContenido(null);
    setResultado(null);
    setError(null);
    if (input.current) input.current.value = '';
  };

  const elegir = async (f: File | undefined) => {
    if (!f) return;
    reiniciar();
    if (!/\.xlsx$/i.test(f.name)) return setError('El archivo debe ser un Excel .xlsx (si es .xls o .csv, ábrelo en Excel y guárdalo como .xlsx).');
    if (f.size > TAMANO_MAXIMO_EXCEL) return setError(`El archivo pesa ${tamano(f.size)}; el máximo es 3 MB.`);
    setArchivo(f);
    setPaso('validando');
    try {
      const b64 = await leerBase64(f);
      setContenido(b64);
      setResultado(await importarExcel(id, b64, false));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPaso(null);
    }
  };

  const confirmar = async () => {
    if (!contenido) return;
    setPaso('importando');
    try {
      const r = await importarExcel(id, contenido, true);
      if (r.detalle) qc.setQueryData(claves.detalle(id), r.detalle);
      qc.invalidateQueries({ queryKey: claves.lista });
      toast.ok(`Se ${r.importadas === 1 ? 'importó 1 tarea' : `importaron ${r.importadas} tareas`}`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setPaso(null);
    }
  };

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setArrastrando(false);
    void elegir(e.dataTransfer.files[0]);
  };

  const r = resultado;
  const filasConError = r ? new Set(r.errores.filter((x) => x.fila !== null).map((x) => x.fila)).size : 0;
  const puedeImportar = !!r && r.errores.length === 0 && r.validas > 0 && paso === null;

  return (
    <Modal
      abierto
      onClose={() => paso !== 'importando' && onClose()}
      titulo="Importar tareas desde Excel"
      subtitulo={detalle.mejora.nombre}
      ancho="max-w-3xl"
      pie={
        <>
          <Boton variante="fantasma" onClick={onClose} disabled={paso === 'importando'} className="mr-auto">
            Cancelar
          </Boton>
          {r && (
            <Boton onClick={reiniciar} disabled={paso !== null}>
              Elegir otro archivo
            </Boton>
          )}
          <Boton variante="primario" onClick={confirmar} disabled={!puedeImportar} data-testid="confirmar-importacion">
            {paso === 'importando' ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {r && r.validas > 0 ? `Importar ${r.validas} ${r.validas === 1 ? 'tarea' : 'tareas'}` : 'Importar'}
          </Boton>
        </>
      }
    >
      {!r && (
        <>
          <ol className="mb-4 grid gap-2 text-[14px] text-tinta sm:grid-cols-3">
            {[
              <>
                Descarga la{' '}
                <button type="button" onClick={onPlantilla} className="font-semibold text-azul hover:underline">
                  plantilla actual
                </button>
              </>,
              'Llénala: una tarea por fila.',
              'Súbela aquí. Antes de guardar verás si hay errores.',
            ].map((t, i) => (
              <li key={i} className="flex gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-azul-oscuro text-[12px] font-bold text-white">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <label
            onDragOver={(e) => (e.preventDefault(), setArrastrando(true))}
            onDragLeave={() => setArrastrando(false)}
            onDrop={soltar}
            className={clsx(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
              arrastrando ? 'border-azul bg-sky-50' : 'border-slate-300 hover:border-azul hover:bg-slate-50',
              paso && 'pointer-events-none opacity-60',
            )}
          >
            {paso === 'validando' ? <Loader2 className="size-8 animate-spin text-azul" /> : <FileUp className="size-8 text-azul" />}
            <span className="text-[15px] font-semibold text-azul-oscuro">
              {paso === 'validando' ? `Validando ${archivo?.name ?? ''}…` : 'Arrastra tu archivo .xlsx o haz clic para elegirlo'}
            </span>
            <span className="text-[13px] text-tenue">Máximo 3 MB · Solo se agregan tareas nuevas; las existentes no cambian.</span>
            <input
              ref={input}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label="Archivo de Excel"
              onChange={(e) => void elegir(e.target.files?.[0])}
            />
          </label>
        </>
      )}

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[14px] text-rose-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {r && (
        <div className="space-y-4" data-testid="resultado-importacion">
          <div className="flex items-center gap-2 text-[14px] text-tenue">
            <FileSpreadsheet className="size-4 text-emerald-600" />
            <span className="font-semibold text-tinta">{archivo?.name}</span>
            {archivo && <span>· {tamano(archivo.size)}</span>}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Dato titulo="Filas leídas" valor={r.total} />
            <Dato titulo="Listas para importar" valor={r.validas} color="text-emerald-700" />
            <Dato titulo="Filas con errores" valor={filasConError} color={filasConError ? 'text-rose-600' : undefined} />
          </div>
          {r.errores.length === 0 && r.validas > 0 ? (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[14px] text-emerald-800">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                El archivo está correcto. Se agregarán{' '}
                {r.por_fase.map((p, i) => (
                  <span key={p.fase}>
                    {i > 0 && (i === r.por_fase.length - 1 ? ' y ' : ', ')}
                    <strong>{p.tareas}</strong> en «{p.fase}»
                  </span>
                ))}
                .
              </span>
            </div>
          ) : (
            r.errores.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[14px] text-rose-800">
                <X className="mt-0.5 size-4 shrink-0" />
                <span>
                  No se importará nada hasta corregir {r.errores.length === 1 ? 'el error' : `los ${r.errores.length} errores`}. Corrige el archivo y vuelve a
                  subirlo.
                </span>
              </div>
            )
          )}
          {r.errores.length > 0 && <TablaProblemas titulo="Errores" problemas={r.errores} tono="error" />}
          {r.avisos.length > 0 && <TablaProblemas titulo="Avisos (no impiden importar)" problemas={r.avisos} tono="aviso" />}
        </div>
      )}
    </Modal>
  );
}

function Dato({ titulo, valor, color }: { titulo: string; valor: number; color?: string }) {
  return (
    <div className="rounded-xl border border-linea px-4 py-3">
      <div className="text-[12.5px] font-semibold text-tenue">{titulo}</div>
      <div className={clsx('text-[24px] font-extrabold tabular-nums', color ?? 'text-azul-oscuro')}>{valor}</div>
    </div>
  );
}

function TablaProblemas({ titulo, problemas, tono }: { titulo: string; problemas: ProblemaImportacion[]; tono: 'error' | 'aviso' }) {
  return (
    <section>
      <h3 className={clsx('mb-1.5 flex items-center gap-1.5 text-[14px] font-bold', tono === 'error' ? 'text-rose-700' : 'text-amber-700')}>
        {tono === 'error' ? <AlertTriangle className="size-4" /> : <Info className="size-4" />} {titulo} ({problemas.length})
      </h3>
      <div className="scroll-fino max-h-[260px] overflow-y-auto rounded-xl border border-linea">
        <table className="w-full text-[13.5px]" data-testid={`tabla-${tono}`}>
          <thead className="sticky top-0 bg-slate-50 text-left text-[12px] font-semibold text-tenue uppercase">
            <tr>
              <th className="w-16 px-3 py-2">Fila</th>
              <th className="w-44 px-3 py-2">Columna</th>
              <th className="px-3 py-2">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {problemas.map((p, i) => (
              <tr key={i} className="border-t border-linea align-top">
                <td className="px-3 py-1.5 tabular-nums text-tenue">{p.fila ?? '—'}</td>
                <td className="px-3 py-1.5 font-semibold text-tinta">{p.columna ?? '—'}</td>
                <td className="px-3 py-1.5 text-tinta">{p.mensaje}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
