import { usuarioBase } from '../../../shared/usuarios';

export interface Nombres {
  primer_nombre: string;
  segundo_nombre: string;
  primer_apellido: string;
  segundo_apellido: string;
}
export const nombresVacios: Nombres = { primer_nombre: '', segundo_nombre: '', primer_apellido: '', segundo_apellido: '' };
export const vistaPreviaUsuario = (n: Nombres) => (n.primer_nombre.trim() && n.primer_apellido.trim() ? usuarioBase(n) : '');

const CAMPOS: [keyof Nombres, string, boolean][] = [
  ['primer_nombre', 'Primer nombre', true],
  ['segundo_nombre', 'Segundo nombre (opcional)', false],
  ['primer_apellido', 'Primer apellido', true],
  ['segundo_apellido', 'Segundo apellido', true],
];

export function FormNombres({ valor, onCambiar, autoFocus }: { valor: Nombres; onCambiar: (n: Nombres) => void; autoFocus?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {CAMPOS.map(([k, etiqueta, obligatorio], i) => (
        <div key={k}>
          <label className="etiqueta" htmlFor={`n-${k}`}>
            {etiqueta}
            {obligatorio && ' *'}
          </label>
          <input
            id={`n-${k}`}
            className="input h-11 text-base"
            autoFocus={autoFocus && i === 0}
            maxLength={60}
            autoComplete={k === 'primer_nombre' ? 'given-name' : k === 'primer_apellido' ? 'family-name' : 'off'}
            value={valor[k]}
            onChange={(e) => onCambiar({ ...valor, [k]: e.target.value })}
          />
        </div>
      ))}
    </div>
  );
}
