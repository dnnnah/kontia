import { useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { db } from '../db';
import { MetodoPago } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clienteId: number;
  saldoPendiente?: number;
  onSuccess?: () => void;
}

export default function PagoModal({ isOpen, onClose, clienteId, saldoPendiente = 0, onSuccess }: Props) {
  const [monto, setMonto] = useState('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('transferencia');
  const [fechaPago, setFechaPago] = useState(new Date().toISOString().split('T')[0]);
  const [descripcion, setDescripcion] = useState('');
  const [cargando, setCargando] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) return;

    setCargando(true);
    try {
      await db.pagos.add({
        cliente_id: clienteId,
        monto: montoNum,
        metodo_pago: metodoPago,
        fecha_pago: fechaPago,
        descripcion: descripcion.trim() || undefined,
        fecha_creacion: new Date().toISOString(),
      });
      setMonto('');
      setDescripcion('');
      onClose();
      if (onSuccess) onSuccess();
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
          <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center text-status-success">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">Registrar Abono / Pago</h3>
            <p className="text-xs text-muted">Abona al saldo pendiente del cliente</p>
          </div>
        </div>

        {saldoPendiente > 0 && (
          <div className="mb-4 p-3 bg-slate-50 border border-border rounded-lg flex items-center justify-between text-xs">
            <span className="text-muted">Saldo actual adeudado:</span>
            <span className="font-bold text-status-danger">${saldoPendiente.toFixed(2)}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Monto a Abonar ($) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary font-semibold text-status-success"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Método de Pago *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMetodoPago('transferencia')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition ${
                  metodoPago === 'transferencia'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Transferencia
              </button>
              <button
                type="button"
                onClick={() => setMetodoPago('efectivo')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition ${
                  metodoPago === 'efectivo'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Efectivo
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Fecha de Pago *</label>
            <input
              type="date"
              required
              value={fechaPago}
              onChange={(e) => setFechaPago(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Nota o Comprobante (Opcional)</label>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Transferencia SPEI folio 8912"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-muted hover:text-primary transition">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-status-success text-white hover:bg-emerald-700 transition disabled:opacity-50"
            >
              {cargando ? 'Guardando...' : 'Registrar Abono'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
