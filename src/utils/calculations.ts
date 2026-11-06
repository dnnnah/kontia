import { Deuda, Pago, ResumenFinancieroCliente, MetricasDashboard } from '../types';

export function calcularSaldoCliente(deudas: Deuda[] = [], pagos: Pago[] = []): ResumenFinancieroCliente {
  const totalDeuda = deudas.reduce((acc, d) => acc + (Number(d.monto_total) || 0), 0);
  const totalPagado = pagos.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const saldoPendiente = Math.max(0, Number((totalDeuda - totalPagado).toFixed(2)));

  return {
    totalDeuda: Number(totalDeuda.toFixed(2)),
    totalPagado: Number(totalPagado.toFixed(2)),
    saldoPendiente,
    estaSaldada: saldoPendiente <= 0,
  };
}

export function calcularMetricasDashboard(
  totalClientes: number,
  deudas: Deuda[] = [],
  pagos: Pago[] = []
): MetricasDashboard {
  const deudaTotalHistorica = deudas.reduce((acc, d) => acc + (Number(d.monto_total) || 0), 0);
  const totalPagadoGeneral = pagos.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const adeudoPendienteGeneral = Math.max(0, Number((deudaTotalHistorica - totalPagadoGeneral).toFixed(2)));

  return {
    totalClientes,
    deudaTotalHistorica: Number(deudaTotalHistorica.toFixed(2)),
    totalPagadoGeneral: Number(totalPagadoGeneral.toFixed(2)),
    adeudoPendienteGeneral,
  };
}

export function formatearMoneda(monto: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
  }).format(monto || 0);
}

export function obtenerEstadoVencimiento(fechaLimite?: string): 'vigente' | 'proximo' | 'vencido' | 'sin_fecha' {
  if (!fechaLimite) return 'sin_fecha';
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const limite = new Date(fechaLimite + 'T00:00:00');

  const diffDias = Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDias < 0) return 'vencido';
  if (diffDias <= 3) return 'proximo';
  return 'vigente';
}
