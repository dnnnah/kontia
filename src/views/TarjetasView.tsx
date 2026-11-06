import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CreditCard, Plus, Trash2, Calendar, AlertTriangle } from 'lucide-react';
import { db } from '../db';
import { formatearMoneda } from '../utils/calculations';
import TarjetaModal from '../components/TarjetaModal';
import VisualCreditCard from '../components/VisualCreditCard';

export default function TarjetasView() {
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const deudas = useLiveQuery(() => db.deudas.toArray(), []) || [];
  const [modalOpen, setModalOpen] = useState(false);

  const hoyDia = new Date().getDate();

  async function handleEliminar(id?: number) {
    if (!id || !confirm('¿Deseas eliminar esta tarjeta? Las deudas asociadas permanecerán registradas.')) return;
    await db.tarjetas.delete(id);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-primary">Tarjetas Bancarias</h1>
          <p className="text-xs text-muted">Control de cortes, fechas límite de pago y compras asignadas a terceros</p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-slate-800 transition shadow-xs"
        >
          <Plus className="w-4 h-4" /> Nueva Tarjeta
        </button>
      </div>

      {tarjetas.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-10 text-center text-muted shadow-xs">
          <CreditCard className="w-10 h-10 mx-auto text-muted mb-2 stroke-1" />
          <p className="text-sm font-semibold text-primary">No tienes tarjetas registradas</p>
          <p className="text-xs text-muted mt-1">Registra tus tarjetas de BBVA, Nu, Santander, Citibanamex u otros bancos para asociar deudas.</p>
          <button
            onClick={() => setModalOpen(true)}
            className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition"
          >
            + Registrar mi primera tarjeta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {tarjetas.map((t) => {
            const deudasTarjeta = deudas.filter((d) => d.tarjeta_id === t.id);
            const totalCargado = deudasTarjeta.reduce((acc, d) => acc + (d.monto_total || 0), 0);

            const esCredito = t.tipo_tarjeta === 'credito';
            const corte = t.dia_corte || 0;
            const limite = t.dia_limite_pago || 0;

            const diasCorte = corte >= hoyDia ? corte - hoyDia : 30 - (hoyDia - corte);
            const diasLimite = limite >= hoyDia ? limite - hoyDia : 30 - (hoyDia - limite);

            return (
              <div key={t.id} className="space-y-2">
                <VisualCreditCard tarjeta={t} />

                <div className="bg-card rounded-xl border border-border p-3.5 shadow-xs space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Total cargos asignados:</span>
                    <span className="font-bold text-primary">{formatearMoneda(totalCargado)}</span>
                  </div>

                  {esCredito && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
                        <div>
                          <span className="text-muted block text-[10px]">Corte en:</span>
                          <span className={`font-bold ${diasCorte <= 3 ? 'text-status-warning' : 'text-primary'}`}>
                            {diasCorte} días (día {corte})
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5 text-muted shrink-0" />
                        <div>
                          <span className="text-muted block text-[10px]">Pagar en:</span>
                          <span className={`font-bold ${diasLimite <= 3 ? 'text-status-danger' : 'text-primary'}`}>
                            {diasLimite} días (día {limite})
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-border flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleEliminar(t.id)}
                      className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-status-danger transition"
                    >
                      <Trash2 className="w-3 h-3" /> Eliminar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TarjetaModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
