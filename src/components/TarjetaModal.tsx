import { useState } from 'react';
import { X, CreditCard } from 'lucide-react';
import { db } from '../db';
import { TipoTarjeta } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function TarjetaModal({ isOpen, onClose, onSuccess }: Props) {
  const [nombreBanco, setNombreBanco] = useState('');
  const [aliasTarjeta, setAliasTarjeta] = useState('');
  const [tipoTarjeta, setTipoTarjeta] = useState<TipoTarjeta>('credito');
  const [diaCorte, setDiaCorte] = useState<string>('15');
  const [diaLimitePago, setDiaLimitePago] = useState<string>('5');
  const [cargando, setCargando] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nombreBanco.trim() || !aliasTarjeta.trim()) return;

    setCargando(true);
    try {
      await db.tarjetas.add({
        nombre_banco: nombreBanco.trim(),
        alias_tarjeta: aliasTarjeta.trim(),
        tipo_tarjeta: tipoTarjeta,
        dia_corte: diaCorte ? parseInt(diaCorte, 10) : undefined,
        dia_limite_pago: diaLimitePago ? parseInt(diaLimitePago, 10) : undefined,
        fecha_creacion: new Date().toISOString(),
      });
      setNombreBanco('');
      setAliasTarjeta('');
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
          <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-primary">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-primary">Configurar Tarjeta Bancaria</h3>
            <p className="text-xs text-muted">Para asociar compras y vigilar fechas de corte</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Banco / Emisor *</label>
              <input
                type="text"
                required
                value={nombreBanco}
                onChange={(e) => setNombreBanco(e.target.value)}
                placeholder="Ej. BBVA, Nu, Citibanamex"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">Alias de Tarjeta *</label>
              <input
                type="text"
                required
                value={aliasTarjeta}
                onChange={(e) => setAliasTarjeta(e.target.value)}
                placeholder="Ej. Azul 4321"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1">Tipo de Tarjeta</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipoTarjeta('credito')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition ${
                  tipoTarjeta === 'credito'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Crédito
              </button>
              <button
                type="button"
                onClick={() => setTipoTarjeta('debito')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition ${
                  tipoTarjeta === 'debito'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-muted hover:bg-slate-50'
                }`}
              >
                Débito
              </button>
            </div>
          </div>

          {tipoTarjeta === 'credito' && (
            <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg border border-border">
              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Día de Corte</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={diaCorte}
                  onChange={(e) => setDiaCorte(e.target.value)}
                  placeholder="Día (1-31)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Día Límite de Pago</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={diaLimitePago}
                  onChange={(e) => setDiaLimitePago(e.target.value)}
                  placeholder="Día (1-31)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-muted hover:text-primary transition">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-white hover:bg-slate-800 transition disabled:opacity-50"
            >
              {cargando ? 'Guardando...' : 'Guardar Tarjeta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
