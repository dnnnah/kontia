import { useState } from 'react';
import { X, Receipt } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clienteId: number;
  onSuccess?: () => void;
}

export default function DeudaModal({ isOpen, onClose, clienteId, onSuccess }: Props) {
  const categorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];

  const [monto, setMonto] = useState('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [tarjetaId, setTarjetaId] = useState<string>('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaRegistro, setFechaRegistro] = useState(new Date().toISOString().split('T')[0]);
  const [fechaLimite, setFechaLimite] = useState('');
  const [cargando, setCargando] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) return;

    setCargando(true);
    try {
      await db.deudas.add({
        cliente_id: clienteId,
        monto_total: montoNum,
        categoria_id: categoriaId ? Number(categoriaId) : undefined,
        tarjeta_id: tarjetaId ? Number(tarjetaId) : undefined,
        descripcion: descripcion.trim(),
        fecha_registro: fechaRegistro,
        fecha_limite_pago: fechaLimite || undefined,
        fecha_creacion: new Date().toISOString(),
      });
      setMonto('');
      setDescripcion('');
      setFechaLimite('');
      onClose();
      if (onSuccess) onSuccess();
      import('../services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-card w-full max-w-md rounded-2xl border border-border shadow-xl p-6 relative">
        <button onClick={onClose} type="button" className="absolute right-4 top-4 text-muted hover:text-primary transition">
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center text-status-danger">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">Registrar Deuda / Cargo</h3>
            <p className="text-xs text-muted">Añade un nuevo concepto de cobro al cliente</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Monto Total ($) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary font-semibold text-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Descripción / Concepto *</label>
            <input
              type="text"
              required
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Compra de boletos de avión"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Categoría</label>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-white focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Sin categoría</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Tarjeta Asociada</label>
              <select
                value={tarjetaId}
                onChange={(e) => setTarjetaId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-white focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Ninguna</option>
                {tarjetas.map((t) => (
                  <option key={t.id} value={t.id}>{t.nombre_banco} - {t.alias_tarjeta}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Fecha Registro</label>
              <input
                type="date"
                required
                value={fechaRegistro}
                onChange={(e) => setFechaRegistro(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Fecha Límite Pago</label>
              <input
                type="date"
                value={fechaLimite}
                onChange={(e) => setFechaLimite(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-muted hover:text-primary transition">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-status-danger text-white hover:bg-red-700 transition disabled:opacity-50"
            >
              {cargando ? 'Guardando...' : 'Guardar Deuda'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
