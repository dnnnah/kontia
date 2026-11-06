import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Share2,
  Phone,
  Plus,
  Trash2,
  Receipt,
  CreditCard,
  Banknote,
  Building,
} from 'lucide-react';
import { db } from '../db';
import { calcularSaldoCliente, formatearMoneda } from '../utils/calculations';
import DeudaModal from '../components/DeudaModal';
import PagoModal from '../components/PagoModal';

export default function ClienteDetalleView() {
  const { id } = useParams<{ id: string }>();
  const clienteId = parseInt(id || '0', 10);

  const cliente = useLiveQuery(() => db.clientes.get(clienteId), [clienteId]);
  const deudas = useLiveQuery(() => db.deudas.where('cliente_id').equals(clienteId).toArray(), [clienteId]) || [];
  const pagos = useLiveQuery(() => db.pagos.where('cliente_id').equals(clienteId).toArray(), [clienteId]) || [];
  const categorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];

  const [modalDeudaOpen, setModalDeudaOpen] = useState(false);
  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [copiado, setCopiado] = useState(false);

  if (!cliente) {
    return (
      <div className="bg-card p-8 rounded-xl border border-border text-center text-muted">
        <p className="text-sm">Cliente no encontrado o cargando...</p>
        <Link to="/" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Volver al Dashboard
        </Link>
      </div>
    );
  }

  const resumen = calcularSaldoCliente(deudas, pagos);

  function handleCopiarLink() {
    const url = `${window.location.origin}/portal/${cliente?.token_compartir}`;
    navigator.clipboard.writeText(url);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  }

  async function handleEliminarDeuda(deudaId?: number) {
    if (!deudaId || !confirm('¿Estás seguro de eliminar este cargo?')) return;
    await db.deudas.delete(deudaId);
  }

  async function handleEliminarPago(pagoId?: number) {
    if (!pagoId || !confirm('¿Estás seguro de eliminar este abono?')) return;
    await db.pagos.delete(pagoId);
  }

  // Movimientos combinados cronológicos
  const movimientos = [
    ...deudas.map((d) => ({ ...d, tipoMov: 'deuda' as const, fecha: d.fecha_registro })),
    ...pagos.map((p) => ({ ...p, tipoMov: 'pago' as const, fecha: p.fecha_pago })),
  ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  return (
    <div className="space-y-6">
      {/* Botón Volver */}
      <div className="flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-primary transition">
          <ArrowLeft className="w-4 h-4" /> Volver al Dashboard
        </Link>
        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
          resumen.estaSaldada ? 'bg-emerald-50 text-status-success' : 'bg-red-50 text-status-danger'
        }`}>
          {resumen.estaSaldada ? 'Cuenta Saldada' : 'Adeudo Activo'}
        </span>
      </div>

      {/* Tarjeta de Información del Cliente */}
      <section className="bg-card rounded-xl border border-border p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-primary">{cliente.nombre}</h1>
            <div className="flex items-center gap-3 text-xs text-muted mt-1">
              <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">{cliente.tipo_cliente}</span>
              {cliente.telefono && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> {cliente.telefono}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopiarLink}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-primary hover:bg-slate-50 transition"
          >
            <Share2 className="w-4 h-4 text-primary" />
            <span>{copiado ? '¡Enlace Copiado!' : 'Copiar Enlace Público'}</span>
          </button>
        </div>

        {/* Resumen Financiero */}
        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-border text-center">
          <div className="bg-slate-50 p-3 rounded-lg border border-border">
            <span className="block text-[11px] text-muted">Deuda Histórica</span>
            <span className="text-base font-bold text-primary">{formatearMoneda(resumen.totalDeuda)}</span>
          </div>
          <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100">
            <span className="block text-[11px] text-emerald-800">Total Abonado</span>
            <span className="text-base font-bold text-status-success">{formatearMoneda(resumen.totalPagado)}</span>
          </div>
          <div className="bg-red-50 p-3 rounded-lg border border-red-100">
            <span className="block text-[11px] text-red-800">Saldo Pendiente</span>
            <span className="text-base font-bold text-status-danger">{formatearMoneda(resumen.saldoPendiente)}</span>
          </div>
        </div>

        {/* Acciones */}
        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setModalDeudaOpen(true)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-status-danger text-white text-xs font-semibold hover:bg-red-700 transition"
          >
            <Plus className="w-4 h-4" /> Registrar Cargo / Deuda
          </button>
          <button
            type="button"
            onClick={() => setModalPagoOpen(true)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-status-success text-white text-xs font-semibold hover:bg-emerald-700 transition"
          >
            <Plus className="w-4 h-4" /> Registrar Abono
          </button>
        </div>
      </section>

      {/* Historial de Movimientos */}
      <section className="bg-card rounded-xl border border-border p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-primary">Historial de Movimientos ({movimientos.length})</h2>

        {movimientos.length === 0 ? (
          <p className="text-xs text-muted text-center py-6">No hay cargos ni abonos registrados para este cliente.</p>
        ) : (
          <div className="divide-y divide-border">
            {movimientos.map((m) => {
              const esDeuda = m.tipoMov === 'deuda';
              const categoria = esDeuda ? categorias.find((c) => c.id === (m as any).categoria_id)?.nombre : null;
              const tarjeta = esDeuda ? tarjetas.find((t) => t.id === (m as any).tarjeta_id) : null;
              const metodo = !esDeuda ? (m as any).metodo_pago : null;

              return (
                <div key={`${m.tipoMov}-${m.id}`} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      esDeuda ? 'bg-red-50 text-status-danger' : 'bg-emerald-50 text-status-success'
                    }`}>
                      {esDeuda ? <Receipt className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                    </div>

                    <div>
                      <p className="font-bold text-primary">
                        {esDeuda ? (m as any).descripcion : `Abono recibido (${metodo})`}
                      </p>
                      <div className="flex items-center gap-2 text-muted text-[11px] mt-0.5">
                        <span>{m.fecha}</span>
                        {categoria && <span className="bg-slate-100 px-1.5 py-0.5 rounded">{categoria}</span>}
                        {tarjeta && (
                          <span className="flex items-center gap-1 bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                            <CreditCard className="w-3 h-3" /> {tarjeta.alias_tarjeta}
                          </span>
                        )}
                        {!esDeuda && (m as any).descripcion && <span>• {(m as any).descripcion}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`font-bold ${esDeuda ? 'text-status-danger' : 'text-status-success'}`}>
                      {esDeuda ? '+' : '-'}{formatearMoneda(esDeuda ? (m as any).monto_total : (m as any).monto)}
                    </span>
                    <button
                      type="button"
                      onClick={() => esDeuda ? handleEliminarDeuda(m.id) : handleEliminarPago(m.id)}
                      className="text-muted hover:text-status-danger transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modales */}
      <DeudaModal isOpen={modalDeudaOpen} onClose={() => setModalDeudaOpen(false)} clienteId={clienteId} />
      <PagoModal isOpen={modalPagoOpen} onClose={() => setModalPagoOpen(false)} clienteId={clienteId} saldoPendiente={resumen.saldoPendiente} />
    </div>
  );
}
