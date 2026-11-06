import { useState } from 'react';
import { Deuda, Pago, Cliente } from '../types';
import { formatearMoneda } from '../utils/calculations';

interface Props {
  clientes: Cliente[];
  deudas: Deuda[];
  pagos: Pago[];
}

const COLORES_DONUT = [
  '#0F172A', // Slate 900
  '#059669', // Emerald
  '#2563EB', // Blue
  '#D97706', // Amber
  '#820AD1', // Purple (Nu)
  '#DC2626', // Red
  '#475569', // Slate 600
];

export default function DashboardCharts({ clientes, deudas, pagos }: Props) {
  const [periodo, setPeriodo] = useState<3 | 12>(3);

  const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const hoy = new Date();

  // Calcular meses según el período (3 meses o 12 meses)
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

  // 2. Datos para la gráfica Donut por Tipo de Deuda
  const mapaTipos: Record<string, number> = {};
  clientes.forEach((c) => {
    const tipo = c.tipo_deuda || c.tipo_cliente || 'Otro';
    const deudasCliente = deudas.filter((d) => d.cliente_id === c.id);
    const pagosCliente = pagos.filter((p) => p.cliente_id === c.id);
    const totalDeuda = deudasCliente.reduce((acc, d) => acc + (d.monto_total || 0), 0);
    const totalPagado = pagosCliente.reduce((acc, p) => acc + (p.monto || 0), 0);
    const saldo = Math.max(0, totalDeuda - totalPagado);
    mapaTipos[tipo] = (mapaTipos[tipo] || 0) + saldo;
  });

  const totalSaldoDistribucion = Object.values(mapaTipos).reduce((acc, val) => acc + val, 0);
  const segmentosDonut = Object.entries(mapaTipos)
    .filter(([_, val]) => val > 0)
    .map(([tipo, monto], index) => {
      const porcentaje = totalSaldoDistribucion > 0 ? (monto / totalSaldoDistribucion) * 100 : 0;
      return {
        tipo,
        monto,
        porcentaje,
        color: COLORES_DONUT[index % COLORES_DONUT.length],
      };
    });

  let acumulado = 0;
  const radio = 38;
  const circunferencia = 2 * Math.PI * radio;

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

            {/* Toggle de Periodo */}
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
          </div>

          <div className="mt-5 flex items-end justify-between gap-2 h-44 pt-4 border-b border-slate-100">
            {mesesData.map((m, idx) => {
              const altoDeuda = Math.max(m.deudas > 0 ? 6 : 0, (m.deudas / maxMonto) * 100);
              const altoPago = Math.max(m.pagos > 0 ? 6 : 0, (m.pagos / maxMonto) * 100);

              return (
                <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div className="w-full flex items-end justify-center gap-1 h-32">
                    <div
                      style={{ height: `${altoDeuda}%` }}
                      title={`Deuda en ${m.label}: ${formatearMoneda(m.deudas)}`}
                      className="w-1/2 max-w-[14px] bg-red-400 rounded-t-sm group-hover:bg-red-500 transition"
                    />
                    <div
                      style={{ height: `${altoPago}%` }}
                      title={`Abono en ${m.label}: ${formatearMoneda(m.pagos)}`}
                      className="w-1/2 max-w-[14px] bg-emerald-500 rounded-t-sm group-hover:bg-emerald-600 transition"
                    />
                  </div>
                  <span className="text-[10px] text-muted mt-2 font-medium truncate max-w-full">{m.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gráfica Donut por Tipo de Deuda */}
      <div className="bg-card p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
        <div>
          <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
            Distribución del Saldo por Tipo de Deuda
          </h3>
          <p className="text-[11px] text-muted mt-0.5">Porcentaje del saldo total por cobrar</p>

          {segmentosDonut.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-muted">
              No hay saldos pendientes para graficar
            </div>
          ) : (
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="relative w-32 h-32 shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r={radio} fill="transparent" stroke="#F1F5F9" strokeWidth="14" />
                  {segmentosDonut.map((seg, idx) => {
                    const strokeDasharray = `${(seg.porcentaje * circunferencia) / 100} ${circunferencia}`;
                    const strokeDashoffset = -((acumulado * circunferencia) / 100);
                    acumulado += seg.porcentaje;

                    return (
                      <circle
                        key={idx}
                        cx="50"
                        cy="50"
                        r={radio}
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth="14"
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                        className="transition-all duration-300 hover:opacity-85"
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-[10px] text-muted font-bold uppercase">Total</span>
                  <span className="text-xs font-extrabold text-primary">
                    {formatearMoneda(totalSaldoDistribucion)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-1.5 text-xs">
                {segmentosDonut.map((seg, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                      <span className="text-primary font-medium">{seg.tipo}</span>
                    </div>
                    <span className="font-bold text-muted">{seg.porcentaje.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
