import { useState } from 'react';
import { MessageCircle, CheckCircle2, TrendingUp } from 'lucide-react';
import { Deuda, Pago, Cliente } from '../types';
import { formatearMoneda } from '../utils/calculations';
import { generarEnlaceWhatsApp } from '../utils/whatsapp';

interface Props {
  clientes: Cliente[];
  deudas: Deuda[];
  pagos: Pago[];
}

export default function DashboardCharts({ clientes, deudas, pagos }: Props) {
  const [periodo, setPeriodo] = useState<3 | 12>(3);

  const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const hoy = new Date();

  // 1. Comparativa mensual (3 vs 12 meses)
  const mesesData: { label: string; mesIndex: number; anio: number; deudas: number; pagos: number }[] = [];
  const cantidadMeses = periodo;

  for (let i = cantidadMeses - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const mesIndex = d.getMonth();
    const anio = d.getFullYear();
    const label = `${mesesNombres[mesIndex]}`;

    const totalDeudasMes = deudas
      .filter((deuda) => {
        const fecha = new Date(deuda.fecha_registro + 'T00:00:00');
        return fecha.getMonth() === mesIndex && fecha.getFullYear() === anio;
      })
      .reduce((acc, curr) => acc + (curr.monto_total || 0), 0);

    const totalPagosMes = pagos
      .filter((pago) => {
        const fecha = new Date(pago.fecha_pago + 'T00:00:00');
        return fecha.getMonth() === mesIndex && fecha.getFullYear() === anio;
      })
      .reduce((acc, curr) => acc + (curr.monto || 0), 0);

    mesesData.push({ label, mesIndex, anio, deudas: totalDeudasMes, pagos: totalPagosMes });
  }

  const maxMonto = Math.max(1, ...mesesData.map((m) => Math.max(m.deudas, m.pagos)));
  const totalDeudaPeriodo = mesesData.reduce((acc, m) => acc + m.deudas, 0);
  const totalPagosPeriodo = mesesData.reduce((acc, m) => acc + m.pagos, 0);

  // 2. Panel de Eficiencia de Cobranza & Top Deudores (Reemplazo útil del donut)
  const clientesConSaldo = clientes.map((c) => {
    const deudasC = deudas.filter((d) => d.cliente_id === c.id);
    const pagosC = pagos.filter((p) => p.cliente_id === c.id);
    const totalDeuda = deudasC.reduce((acc, d) => acc + (d.monto_total || 0), 0);
    const totalPagado = pagosC.reduce((acc, p) => acc + (p.monto || 0), 0);
    const saldo = Math.max(0, totalDeuda - totalPagado);
    return { ...c, totalDeuda, totalPagado, saldo };
  });

  const totalHistoricoDeuda = deudas.reduce((acc, d) => acc + (d.monto_total || 0), 0);
  const totalHistoricoPagado = pagos.reduce((acc, p) => acc + (p.monto || 0), 0);
  const saldoTotalCobrar = Math.max(0, totalHistoricoDeuda - totalHistoricoPagado);

  const porcentajeRecuperacion =
    totalHistoricoDeuda > 0
      ? Math.min(100, (totalHistoricoPagado / totalHistoricoDeuda) * 100)
      : 100;

  // Top 3 clientes con mayor adeudo pendiente
  const topDeudores = [...clientesConSaldo]
    .filter((c) => c.saldo > 0)
    .sort((a, b) => b.saldo - a.saldo)
    .slice(0, 3);

  const clientesAlCorriente = clientesConSaldo.filter((c) => c.saldo <= 0).length;
  const clientesConDeuda = clientesConSaldo.filter((c) => c.saldo > 0).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Gráfica de Barras Mensual (3 vs 12 meses) */}
      <div className="bg-card p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                Deuda Generada vs. Abonos Recibidos
              </h3>
              <p className="text-[11px] text-muted mt-0.5">
                {periodo === 3 ? 'Vista trimestral (últimos 3 meses)' : 'Historial anual completo (12 meses)'}
              </p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200/60 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setPeriodo(3)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition ${
                  periodo === 3 ? 'bg-white text-primary shadow-2xs' : 'text-muted hover:text-primary'
                }`}
              >
                3 Meses
              </button>
              <button
                type="button"
                onClick={() => setPeriodo(12)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition ${
                  periodo === 12 ? 'bg-white text-primary shadow-2xs' : 'text-muted hover:text-primary'
                }`}
              >
                12 Meses
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 text-[11px] font-medium bg-slate-50 p-2.5 rounded-xl border border-slate-200/50">
            <span className="flex items-center gap-1.5 text-status-danger font-semibold">
              <span className="w-2.5 h-2.5 rounded-sm bg-status-danger" /> Deuda: {formatearMoneda(totalDeudaPeriodo)}
            </span>
            <span className="flex items-center gap-1.5 text-status-success font-semibold">
              <span className="w-2.5 h-2.5 rounded-sm bg-status-success" /> Abonos: {formatearMoneda(totalPagosPeriodo)}
            </span>
            {saldoTotalCobrar <= 0 && totalHistoricoDeuda > 0 && (
              <span className="text-[10px] font-bold text-status-success bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full">
                Al corriente
              </span>
            )}
          </div>

          <div className="relative mt-6 pt-4 border-b border-slate-100">
            {/* Líneas guía sutiles de fondo */}
            <div className="absolute inset-x-0 top-0 h-36 flex flex-col justify-between pointer-events-none opacity-40">
              <div className="border-b border-dashed border-slate-200 w-full" />
              <div className="border-b border-dashed border-slate-200 w-full" />
              <div className="border-b border-dashed border-slate-200 w-full" />
            </div>

            <div className="flex items-end justify-between gap-1 sm:gap-2 h-44 relative z-10">
              {mesesData.map((m, idx) => {
                const altoDeuda = Math.max(m.deudas > 0 ? 6 : 0, (m.deudas / maxMonto) * 100);
                const altoPago = Math.max(m.pagos > 0 ? 6 : 0, (m.pagos / maxMonto) * 100);
                const barWidthClass = periodo === 3 ? 'w-5 sm:w-7 max-w-[32px]' : 'w-2 sm:w-3 max-w-[14px]';

                return (
                  <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end relative group">
                    {/* Tooltip interactivo flotante */}
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 absolute -top-14 z-30 bg-slate-900/95 text-white text-[10px] py-1 px-2 rounded-lg shadow-md whitespace-nowrap text-center">
                      <p className="font-bold">{m.label} {m.anio}</p>
                      <p className="text-red-300">Deuda: {formatearMoneda(m.deudas)}</p>
                      <p className="text-emerald-300">Abono: {formatearMoneda(m.pagos)}</p>
                    </div>

                    <div className={`w-full flex items-end justify-center ${periodo === 3 ? 'gap-1.5 sm:gap-2' : 'gap-0.5 sm:gap-1'} h-36`}>
                      <div
                        style={{ height: `${altoDeuda}%` }}
                        className={`${barWidthClass} bg-red-400 rounded-t-md group-hover:bg-red-500 transition-all duration-300 shadow-2xs`}
                      />
                      <div
                        style={{ height: `${altoPago}%` }}
                        className={`${barWidthClass} bg-emerald-500 rounded-t-md group-hover:bg-emerald-600 transition-all duration-300 shadow-2xs`}
                      />
                    </div>
                    <span className="text-[10px] text-muted mt-2 font-medium truncate max-w-full">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Panel de Eficiencia de Cobranza & Top Deudores (Reemplazo del Donut) */}
      <div className="bg-card p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                Eficiencia de Cobro & Prioridades
              </h3>
              <p className="text-[11px] text-muted mt-0.5">Tasa de recuperación y clientes con mayor saldo</p>
            </div>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-status-success flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          {/* Tasa de recuperación */}
          <div className="mt-4 p-3 bg-slate-50/80 rounded-xl border border-slate-200/60 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-primary">Tasa de Recuperación Global</span>
              <span className="font-extrabold text-status-success">{porcentajeRecuperacion.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-slate-200/70 h-2 rounded-full overflow-hidden">
              <div
                style={{ width: `${porcentajeRecuperacion}%` }}
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-muted pt-0.5">
              <span>Recuperado: {formatearMoneda(totalHistoricoPagado)}</span>
              <span>Por cobrar: {formatearMoneda(saldoTotalCobrar)}</span>
            </div>
          </div>

          {/* Top Deudores para cobro inmediato */}
          <div className="mt-3.5 space-y-2">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider block">
              Prioridad de Cobro ({topDeudores.length})
            </span>

            {topDeudores.length === 0 ? (
              <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-100 text-center">
                <CheckCircle2 className="w-5 h-5 text-status-success mx-auto mb-1" />
                <p className="text-xs font-bold text-emerald-900">¡Cartera al corriente!</p>
                <p className="text-[11px] text-emerald-700">No hay adeudos pendientes por cobrar en este momento.</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {topDeudores.map((c) => {
                  const portalUrl = `${window.location.origin}/portal/${c.token_compartir}`;
                  const waUrl = generarEnlaceWhatsApp(c, c.saldo, portalUrl);

                  return (
                    <div
                      key={c.id}
                      className="p-2.5 bg-white rounded-xl border border-slate-100 shadow-2xs flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-primary truncate leading-tight">{c.nombre}</p>
                        <span className="text-[10px] text-muted block truncate">
                          {c.tipo_deuda || 'Préstamo personal'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-extrabold text-status-danger text-xs">
                          {formatearMoneda(c.saldo)}
                        </span>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Enviar recordatorio por WhatsApp"
                          className="p-1.5 rounded-lg bg-emerald-50 text-status-success hover:bg-emerald-100 transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Resumen rápido de cartera */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-muted">
          <span>{clientesConDeuda} clientes con adeudo</span>
          <span>{clientesAlCorriente} clientes al corriente</span>
        </div>
      </div>
    </div>
  );
}
