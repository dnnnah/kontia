import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CreditCard, Plus, Trash2, Calendar, AlertTriangle, Pencil, Wallet, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { db } from '../db';
import { Tarjeta } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatearMoneda, calcularResumenTarjeta } from '../utils/calculations';
import { calcularCicloTarjeta } from '../utils/cardBilling';
import TarjetaModal from '../components/TarjetaModal';
import VisualCreditCard from '../components/VisualCreditCard';
import { eliminarTarjetaLocal } from '../services/syncService';
import ConfirmModal from '../components/ConfirmModal';

export default function TarjetasView() {
  const { usuarioActual } = useAuth();
  const todasTarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];
  const tarjetas = todasTarjetas.filter((t) => t.usuario_id === usuarioActual?.id || !t.usuario_id);

  const todosClientes = useLiveQuery(() => db.clientes.toArray(), []) || [];
  const clientes = todosClientes.filter((c) => c.usuario_id === usuarioActual?.id || !c.usuario_id);
  const clienteIdsSet = new Set(clientes.map((c) => c.id).filter(Boolean));

  const todasDeudas = useLiveQuery(() => db.deudas.toArray(), []) || [];
  const deudas = todasDeudas.filter((d) => clienteIdsSet.has(d.cliente_id));

  const todosPagos = useLiveQuery(() => db.pagos.toArray(), []) || [];
  const pagos = todosPagos.filter((p) => clienteIdsSet.has(p.cliente_id));
  const [modalOpen, setModalOpen] = useState(false);
  const [tarjetaParaEditar, setTarjetaParaEditar] = useState<Tarjeta | null>(null);

  // Modal confirmación eliminar tarjeta
  const [tarjetaAEliminarId, setTarjetaAEliminarId] = useState<number | null>(null);
  const [eliminandoTarjeta, setEliminandoTarjeta] = useState(false);

  // Resumen global de todas las tarjetas
  const deudasEnTarjetas = deudas.filter((d) => Boolean(d.tarjeta_id));
  const idsDeudasEnTarjetas = new Set(deudasEnTarjetas.map((d) => d.id));
  const pagosEnTarjetas = pagos.filter((p) => p.deuda_id && idsDeudasEnTarjetas.has(p.deuda_id));

  const totalDeudaTarjetas = deudasEnTarjetas.reduce((acc, d) => acc + (d.monto_total || 0), 0);
  const totalPagadoTarjetas = pagosEnTarjetas.reduce((acc, p) => acc + (p.monto || 0), 0);
  const saldoPendienteTarjetas = Math.max(0, totalDeudaTarjetas - totalPagadoTarjetas);

  async function confirmarEliminarTarjeta() {
    if (!tarjetaAEliminarId) return;
    setEliminandoTarjeta(true);
    try {
      await eliminarTarjetaLocal(tarjetaAEliminarId);
      setTarjetaAEliminarId(null);
    } finally {
      setEliminandoTarjeta(false);
    }
  }

  function handleEliminar(id?: number) {
    if (!id) return;
    setTarjetaAEliminarId(id);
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
          <p className="text-xs text-muted">Control de cortes, fechas límite de pago y registro financiero por tarjeta</p>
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

      {/* Resumen Global por Tarjeta */}
      {tarjetas.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-card p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-muted block">Total Cargos en Tarjetas</span>
              <p className="text-xl font-extrabold text-primary mt-1">{formatearMoneda(totalDeudaTarjetas)}</p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-red-50 text-status-danger flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-card p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-muted block">Total Pagado a Tarjetas</span>
              <p className="text-xl font-extrabold text-status-success mt-1">{formatearMoneda(totalPagadoTarjetas)}</p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-status-success flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-card p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-muted block">Saldo Pendiente en Tarjetas</span>
              <p className="text-xl font-extrabold text-status-danger mt-1">{formatearMoneda(saldoPendienteTarjetas)}</p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-status-warning flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
        </section>
      )}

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
            const resumenTarjeta = calcularResumenTarjeta(deudas, pagos, t.id!);
            const esCredito = t.tipo_tarjeta === 'credito';
            const ciclo = esCredito && t.dia_corte ? calcularCicloTarjeta(t.dia_corte, t.dia_limite_pago) : null;

            return (
              <div
                key={t.id}
                onClick={() => handleAbrirEditar(t)}
                className="space-y-2.5 cursor-pointer group"
              >
                <VisualCreditCard tarjeta={t} className="group-hover:scale-[1.01] transition duration-200" />

                <div className="bg-card rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3 text-xs group-hover:border-slate-300 transition">
                  {/* Desglose Financiero por Tarjeta: Total Deuda, Pagado y Pendiente */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200/60 text-center">
                    <div>
                      <span className="block text-[10px] text-muted font-medium">Deuda Total</span>
                      <span className="text-xs font-bold text-primary block mt-0.5">
                        {formatearMoneda(resumenTarjeta.totalDeuda)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-muted font-medium">Pagado</span>
                      <span className="text-xs font-bold text-status-success block mt-0.5">
                        {formatearMoneda(resumenTarjeta.totalPagado)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-muted font-medium">Pendiente</span>
                      <span className="text-xs font-bold text-status-danger block mt-0.5">
                        {formatearMoneda(resumenTarjeta.saldoPendiente)}
                      </span>
                    </div>
                  </div>

                  {ciclo && (
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                      <div className="flex items-start gap-1.5 text-[11px] bg-slate-50/80 p-2 rounded-xl border border-slate-200/50">
                        <Calendar className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                        <div>
                          <span className="text-muted block text-[10px] font-medium">Próximo Corte:</span>
                          <span className={`font-bold block ${ciclo.alertaCorte ? 'text-status-warning' : 'text-primary'}`}>
                            {ciclo.textoCorte}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-1.5 text-[11px] bg-slate-50/80 p-2 rounded-xl border border-slate-200/50">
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
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAbrirEditar(t);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-primary hover:text-slate-800 transition font-bold"
                    >
                      <Pencil className="w-3 h-3" /> Editar
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEliminar(t.id);
                      }}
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
        usuarioId={usuarioActual?.id}
        onClose={() => {
          setModalOpen(false);
          setTarjetaParaEditar(null);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(tarjetaAEliminarId)}
        onClose={() => setTarjetaAEliminarId(null)}
        onConfirm={confirmarEliminarTarjeta}
        cargando={eliminandoTarjeta}
        titulo="Eliminar Tarjeta"
        mensaje="¿Deseas eliminar esta tarjeta? Las deudas asociadas permanecerán registradas."
        textoConfirmar="Eliminar Tarjeta"
        variante="peligro"
      />
    </div>
  );
}
