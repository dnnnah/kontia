import { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { db } from '../db';
import { TipoDeuda } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (clienteId: number) => void;
}

const TIPOS_DEUDA: TipoDeuda[] = [
  'Préstamo personal',
  'Compra con tarjeta',
  'Servicio compartido',
  'Venta / Negocio',
  'Familiar',
  'Otro',
];

export default function ClienteModal({ isOpen, onClose, onCreated }: Props) {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [tipoDeuda, setTipoDeuda] = useState<TipoDeuda>('Préstamo personal');
  const [cargando, setCargando] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;

    setCargando(true);
    try {
      const id = await db.clientes.add({
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        tipo_deuda: tipoDeuda,
        tipo_cliente: tipoDeuda,
        token_compartir: crypto.randomUUID(),
        fecha_creacion: new Date().toISOString(),
      });
      setNombre('');
      setTelefono('');
      onClose();
      if (onCreated) onCreated(Number(id));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-card w-full max-w-md rounded-2xl border border-border shadow-xl p-6 relative">
        <button
          onClick={onClose}
          type="button"
          className="absolute right-4 top-4 text-muted hover:text-primary transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-primary">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">Registrar Cliente</h3>
            <p className="text-xs text-muted">Generará automáticamente su enlace público seguro</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Nombre Completo *</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Carlos Mendoza"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Teléfono</label>
            <input
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej. 55 1234 5678"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Tipo de Deuda *</label>
            <select
              value={tipoDeuda}
              onChange={(e) => setTipoDeuda(e.target.value as TipoDeuda)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-white focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {TIPOS_DEUDA.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-muted hover:text-primary transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-white hover:bg-slate-800 transition disabled:opacity-50"
            >
              {cargando ? 'Guardando...' : 'Guardar Cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
