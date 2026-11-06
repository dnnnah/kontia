import { useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { MetodoPago } from '../types';
import { formatearMoneda } from '../utils/calculations';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clienteId: number;
  saldoPendiente?: number;
  onSuccess?: () => void;
}

export default function PagoModal({ isOpen, onClose, clienteId, saldoPendiente = 0, onSuccess }: Props) {
  const deudas = useLiveQuery(
    () => (clienteId ? db.deudas.where('cliente_id').equals(clienteId).toArray() : []),
    [clienteId]
  ) || [];

  const [monto, setMonto] = useState('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('transferencia');
  const [deudaId, setDeudaId] = useState<string>('');
  const [fechaPago, setFechaPago] = useState(new Date().toISOString().split('T')[0]);
  const [descripcion, setDescripcion] = useState('');
  const [cargando, setCargando] = useState(false);

  if (!isOpen) return null;

  function handleDeudaChange(idSeleccionada: string) {
    setDeudaId(idSeleccionada);
    if (idSeleccionada && !descripcion.trim()) {
      const deudaObj = deudas.find((d) => d.id === Number(idSeleccionada));
      if (deudaObj) {
        setDescripcion(`Abono a: ${deudaObj.descripcion}`);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) return;

    setCargando(true);
    try {
      await db.pagos.add({
        cliente_id: clienteId,
        deuda_id: deudaId ? Number(deudaId) : undefined,
        monto: montoNum,
        metodo_pago: metodoPago,
        fecha_pago: fechaPago,
        descripcion: descripcion.trim() || undefined,
        fecha_creacion: new Date().toISOString(),
      });
      setMonto('');
      setDeudaId('');
      setDescripcion('');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-card w-full max-w-md rounded-3xl border border-slate-200/80 shadow-2xl p-6 relative my-auto">
        <button
          onClick={onClose}
          type="button"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-muted hover:text-primary flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-status-success flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">Registrar Abono / Pago</h3>
            <p className="text-xs text-muted">Abona al saldo pendiente o a una deuda específica</p>
          </div>
        </div>

        {saldoPendiente > 0 && (
          <div className="mb-4 p-3 bg-slate-50 border border-slate-200/60 rounded-xl flex items-center justify-between text-xs">
            <span className="text-muted font-medium">Saldo actual por cobrar:</span>
            <span className="font-bold text-status-danger text-sm">{formatearMoneda(saldoPendiente)}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Monto a Abonar ($) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-bold text-status-success"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">
              Asociar a una Deuda Específica (Opcional)
            </label>
            <select
              value={deudaId}
              onChange={(e) => handleDeudaChange(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-primary focus:outline-none focus:ring-2 focus:ring-primary font-medium"
            >
              <option value="">Abono general (sin vincular a una deuda concreta)</option>
              {deudas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.descripcion} ({formatearMoneda(d.monto_total)} - {d.fecha_registro})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Método de Pago *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMetodoPago('transferencia')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition ${
                  metodoPago === 'transferencia'
                    ? 'border-primary bg-primary text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Transferencia
              </button>
              <button
                type="button"
                onClick={() => setMetodoPago('efectivo')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition ${
                  metodoPago === 'efectivo'
                    ? 'border-primary bg-primary text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-muted hover:bg-slate-50'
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
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Nota o Comprobante (Opcional)</label>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Transferencia SPEI folio 8912"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-muted hover:text-primary transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-status-success text-white hover:bg-emerald-700 transition disabled:opacity-50 shadow-xs"
            >
              {cargando ? 'Guardando...' : 'Registrar Abono'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
