import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CreditCard, Plus, Trash2, Calendar, AlertTriangle, Pencil } from 'lucide-react';
import { db } from '../db';
import { Tarjeta } from '../types';
import { formatearMoneda } from '../utils/calculations';
import { calcularCicloTarjeta } from '../utils/cardBilling';
import TarjetaModal from '../components/TarjetaModal';
import VisualCreditCard from '../components/VisualCreditCard';

export default function TarjetasView() {
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const deudas = useLiveQuery(() => db.deudas.toArray(), []) || [];
  const [modalOpen, setModalOpen] = useState(false);
  const [tarjetaParaEditar, setTarjetaParaEditar] = useState<Tarjeta | null>(null);

  async function handleEliminar(id?: number) {
    if (!id || !confirm('¿Deseas eliminar esta tarjeta? Las deudas asociadas permanecerán registradas.')) return;
    await db.tarjetas.delete(id);
  }

  function handleAbrirEditar(t: Tarjeta) {
    setTarjetaParaEditar(t);
    setModalOpen(true);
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
          onClick={() => {
            setTarjetaParaEditar(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-slate-800 transition shadow-xs"
        >
          <Plus className="w-4 h-4" /> Nueva Tarjeta
        </button>
      </div>

      {tarjetas.length === 0 ? (
        <div className="bg-card rounded-2xl border border-slate-200/80 p-10 text-center text-muted shadow-xs">
          <CreditCard className="w-10 h-10 mx-auto text-muted mb-2 stroke-1" />
          <p className="text-sm font-semibold text-primary">No tienes tarjetas registradas</p>
          <p className="text-xs text-muted mt-1">Registra tus tarjetas de BBVA, Nu, Santander, Citibanamex u otros bancos para asociar deudas.</p>
          <button
            onClick={() => {
              setTarjetaParaEditar(null);
              setModalOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary bg-slate-100 hover:bg-slate-200 px-3.5 py-2 rounded-xl transition"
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
            const ciclo = esCredito && t.dia_corte ? calcularCicloTarjeta(t.dia_corte, t.dia_limite_pago) : null;

            return (
              <div key={t.id} className="space-y-2.5">
                <VisualCreditCard tarjeta={t} />

                <div className="bg-card rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted font-medium">Total compras asociadas:</span>
                    <span className="font-bold text-primary text-sm">{formatearMoneda(totalCargado)}</span>
                  </div>

                  {ciclo && (
                    <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100">
                      <div className="flex items-start gap-1.5 text-[11px] bg-slate-50 p-2 rounded-xl border border-slate-200/50">
                        <Calendar className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                        <div>
                          <span className="text-muted block text-[10px] font-medium">Próximo Corte:</span>
                          <span className={`font-bold block ${ciclo.alertaCorte ? 'text-status-warning' : 'text-primary'}`}>
                            {ciclo.textoCorte}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-1.5 text-[11px] bg-slate-50 p-2 rounded-xl border border-slate-200/50">
                        <AlertTriangle className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                        <div>
                          <span className="text-muted block text-[10px] font-medium">Límite Pago:</span>
                          <span className={`font-bold block ${ciclo.alertaPago ? 'text-status-danger' : 'text-primary'}`}>
                            {ciclo.textoPago}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleAbrirEditar(t)}
                      className="inline-flex items-center gap-1 text-[11px] text-primary hover:text-slate-800 transition font-bold"
                    >
                      <Pencil className="w-3 h-3" /> Editar
                    </button>

                    <button
                      type="button"
                      onClick={() => handleEliminar(t.id)}
                      className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-status-danger transition font-medium"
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

      <TarjetaModal
        isOpen={modalOpen}
        tarjetaParaEditar={tarjetaParaEditar}
        onClose={() => {
          setModalOpen(false);
          setTarjetaParaEditar(null);
        }}
      />
    </div>
  );
}
