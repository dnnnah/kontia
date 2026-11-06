import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CreditCard, Plus, Trash2, Calendar, AlertCircle } from 'lucide-react';
import { db } from '../db';
import { formatearMoneda } from '../utils/calculations';
import TarjetaModal from '../components/TarjetaModal';

export default function TarjetasView() {
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const deudas = useLiveQuery(() => db.deudas.toArray(), []) || [];
  const [modalOpen, setModalOpen] = useState(false);

  const hoyDia = new Date().getDate();

  async function handleEliminar(id?: number) {
    if (!id || !confirm('¿Deseas eliminar esta tarjeta? Las deudas asociadas permanecerán sin tarjeta.')) return;
    await db.tarjetas.delete(id);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-primary">Gestión de Tarjetas Bancarias</h1>
          <p className="text-xs text-muted">Supervisa compras prestadas y controla fechas de corte y límites de pago</p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-slate-800 transition"
        >
          <Plus className="w-4 h-4" /> Nueva Tarjeta
        </button>
      </div>

      {tarjetas.length === 0 ? (
        <div className="bg-card rounded-xl border border-border p-8 text-center text-muted">
          <CreditCard className="w-8 h-8 mx-auto text-muted mb-2" />
          <p className="text-sm">No tienes tarjetas registradas aún.</p>
          <button
            onClick={() => setModalOpen(true)}
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
          >
            + Registrar mi primera tarjeta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tarjetas.map((t) => {
            const deudasTarjeta = deudas.filter((d) => d.tarjeta_id === t.id);
            const totalCargado = deudasTarjeta.reduce((acc, d) => acc + (d.monto_total || 0), 0);

            const esCredito = t.tipo_tarjeta === 'credito';
            const corte = t.dia_corte || 0;
            const limite = t.dia_limite_pago || 0;

            const diasCorte = corte >= hoyDia ? corte - hoyDia : 30 - (hoyDia - corte);
            const diasLimite = limite >= hoyDia ? limite - hoyDia : 30 - (hoyDia - limite);

            return (
              <div key={t.id} className="bg-card rounded-xl border border-border p-5 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-muted block">
                        {t.nombre_banco}
                      </span>
                      <h3 className="text-base font-bold text-primary">{t.alias_tarjeta}</h3>
                    </div>

                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      esCredito ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700'
                    }`}>
                      {t.tipo_tarjeta}
                    </span>
                  </div>

                  {esCredito && (
                    <div className="grid grid-cols-2 gap-2 mt-4 p-3 bg-slate-50 rounded-lg border border-border text-xs">
                      <div>
                        <span className="text-muted block text-[10px]">Día de Corte</span>
                        <span className="font-bold text-primary">Día {corte}</span>
                        <span className={`block text-[10px] mt-0.5 ${diasCorte <= 3 ? 'text-status-warning font-semibold' : 'text-muted'}`}>
                          ({diasCorte} días)
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[10px]">Límite de Pago</span>
                        <span className="font-bold text-primary">Día {limite}</span>
                        <span className={`block text-[10px] mt-0.5 ${diasLimite <= 3 ? 'text-status-danger font-semibold' : 'text-muted'}`}>
                          ({diasLimite} días)
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                    <span className="text-muted">Cargos vinculados:</span>
                    <span className="font-bold text-primary">{formatearMoneda(totalCargado)}</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleEliminar(t.id)}
                    className="inline-flex items-center gap-1 text-xs text-muted hover:text-status-danger transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Eliminar
                  </button>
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
