import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldCheck, Receipt, Banknote, Calendar, CreditCard } from 'lucide-react';
import { db } from '../db';
import { calcularSaldoCliente, formatearMoneda } from '../utils/calculations';

export default function PortalPublicoView() {
  const { token } = useParams<{ token: string }>();

  const cliente = useLiveQuery(
    () => (token ? db.clientes.where('token_compartir').equals(token).first() : undefined),
    [token]
  );

  const clienteId = cliente?.id;
  const deudas = useLiveQuery(
    () => (clienteId ? db.deudas.where('cliente_id').equals(clienteId).toArray() : []),
    [clienteId]
  ) || [];

  const pagos = useLiveQuery(
    () => (clienteId ? db.pagos.where('cliente_id').equals(clienteId).toArray() : []),
    [clienteId]
  ) || [];

  const categorias = useLiveQuery(() => db.categorias_deuda.toArray(), []) || [];
  const tarjetas = useLiveQuery(() => db.tarjetas.toArray(), []) || [];

  if (!cliente) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card max-w-md w-full p-8 rounded-2xl border border-border text-center shadow-sm">
          <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-muted mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold text-primary">Estado de Cuenta No Encontrado</h1>
          <p className="text-xs text-muted mt-2">
            El enlace de consulta no es válido o la cuenta no existe. Por favor contacta a la persona que te compartió el portal.
          </p>
        </div>
      </div>
    );
  }

  const resumen = calcularSaldoCliente(deudas, pagos);

  const movimientos = [
    ...deudas.map((d) => ({ ...d, tipoMov: 'deuda' as const, fecha: d.fecha_registro })),
    ...pagos.map((p) => ({ ...p, tipoMov: 'pago' as const, fecha: p.fecha_pago })),
  ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  return (
    <div className="min-h-screen bg-background text-primary py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Encabezado Institucional kontia */}
        <header className="bg-card rounded-2xl border border-border p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <img
                src="/logo.svg"
                alt="kontia"
                className="w-7 h-7 rounded-lg object-cover shadow-2xs border border-slate-200/60"
              />
              <span className="text-xs font-extrabold text-primary lowercase tracking-tight">
                kontia
              </span>
              <span className="text-muted text-xs">•</span>
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                Transparencia Financiera
              </span>
            </div>
            <h1 className="text-xl font-bold text-primary mt-2">Estado de Cuenta de {cliente.nombre}</h1>
            <p className="text-xs text-muted mt-0.5">Consulta en tiempo real (solo lectura)</p>
          </div>

          <div className="sm:text-right">
            <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
              resumen.estaSaldada ? 'bg-emerald-50 text-status-success' : 'bg-red-50 text-status-danger'
            }`}>
              {resumen.estaSaldada ? 'Cuenta Saldada' : 'Saldo Pendiente'}
            </span>
          </div>
        </header>

        {/* Resumen Destacado */}
        <section className="bg-card rounded-2xl border border-border p-6 shadow-sm">
          <span className="text-xs font-semibold text-muted uppercase tracking-wider block">Saldo Actual Pendiente</span>
          <p className={`text-3xl sm:text-4xl font-extrabold mt-1 ${
            resumen.estaSaldada ? 'text-status-success' : 'text-status-danger'
          }`}>
            {formatearMoneda(resumen.saldoPendiente)}
          </p>

          <div className="grid grid-cols-2 gap-3 mt-6 pt-4 border-t border-border">
            <div>
              <span className="block text-xs text-muted">Total de Cargos Históricos</span>
              <span className="text-sm font-bold text-primary">{formatearMoneda(resumen.totalDeuda)}</span>
            </div>
            <div>
              <span className="block text-xs text-muted">Total de Abonos Realizados</span>
              <span className="text-sm font-bold text-status-success">{formatearMoneda(resumen.totalPagado)}</span>
            </div>
          </div>
        </section>

        {/* Historial Cronológico */}
        <section className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-primary">Historial de Movimientos ({movimientos.length})</h2>

          {movimientos.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">No hay movimientos registrados en esta cuenta.</p>
          ) : (
            <div className="divide-y divide-border">
              {movimientos.map((m) => {
                const esDeuda = m.tipoMov === 'deuda';
                const categoria = esDeuda ? categorias.find((c) => c.id === (m as any).categoria_id)?.nombre : null;
                const tarjeta = esDeuda ? tarjetas.find((t) => t.id === (m as any).tarjeta_id) : null;
                const metodo = !esDeuda ? (m as any).metodo_pago : null;
                const deudaAsociada = !esDeuda && (m as any).deuda_id
                  ? deudas.find((d) => d.id === (m as any).deuda_id)
                  : null;

                return (
                  <div key={`${m.tipoMov}-${m.id}`} className="py-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        esDeuda ? 'bg-red-50 text-status-danger' : 'bg-emerald-50 text-status-success'
                      }`}>
                        {esDeuda ? <Receipt className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-primary">
                            {esDeuda ? (m as any).descripcion : `Abono (${metodo})`}
                          </p>
                          {deudaAsociada && (
                            <span className="bg-emerald-50 text-status-success font-bold px-1.5 py-0.5 rounded text-[10px] border border-emerald-200/60">
                              Abono a: {deudaAsociada.descripcion}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-muted text-[11px] mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {m.fecha}
                          </span>
                          {categoria && <span className="bg-slate-100 px-1.5 py-0.5 rounded">{categoria}</span>}
                          {tarjeta && (
                            <span className="flex items-center gap-1 bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                              <CreditCard className="w-3 h-3" /> {tarjeta.alias_tarjeta}
                            </span>
                          )}
                          {!esDeuda && (m as any).descripcion && !deudaAsociada && <span>• {(m as any).descripcion}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`font-bold text-sm ${esDeuda ? 'text-status-danger' : 'text-status-success'}`}>
                        {esDeuda ? '+' : '-'}{formatearMoneda(esDeuda ? (m as any).monto_total : (m as any).monto)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="text-center text-[11px] text-muted py-4">
          <p>kontia • Portal Seguro y Transparente</p>
        </footer>
      </div>
    </div>
  );
}
