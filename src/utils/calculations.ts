import {
  Deuda,
  Pago,
  ResumenFinancieroCliente,
  MetricasDashboard,
  ResumenTarjeta,
  DesgloseMetodosPago,
} from '../types';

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

export function calcularResumenTarjeta(
  deudas: Deuda[] = [],
  pagos: Pago[] = [],
  tarjetaId: number
): ResumenTarjeta {
  const deudasTarjeta = deudas.filter((d) => d.tarjeta_id === tarjetaId);
  const totalDeuda = deudasTarjeta.reduce((acc, d) => acc + (Number(d.monto_total) || 0), 0);

  const deudaIds = new Set(deudasTarjeta.map((d) => d.id));
  const pagosTarjeta = pagos.filter((p) => p.deuda_id && deudaIds.has(p.deuda_id));
  const totalPagado = pagosTarjeta.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const saldoPendiente = Math.max(0, Number((totalDeuda - totalPagado).toFixed(2)));

  return {
    totalDeuda: Number(totalDeuda.toFixed(2)),
    totalPagado: Number(totalPagado.toFixed(2)),
    saldoPendiente,
  };
}

export function calcularDesgloseMetodosPago(pagos: Pago[] = []): DesgloseMetodosPago {
  const pagosEfectivo = pagos.filter((p) => p.metodo_pago === 'efectivo');
  const pagosTransferencia = pagos.filter((p) => p.metodo_pago === 'transferencia');

  const totalEfectivo = pagosEfectivo.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const totalTransferencia = pagosTransferencia.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const totalGeneral = Number((totalEfectivo + totalTransferencia).toFixed(2));

  const porcentajeEfectivo = totalGeneral > 0 ? (totalEfectivo / totalGeneral) * 100 : 0;
  const porcentajeTransferencia = totalGeneral > 0 ? (totalTransferencia / totalGeneral) * 100 : 0;

  return {
    efectivo: {
      total: Number(totalEfectivo.toFixed(2)),
      cantidad: pagosEfectivo.length,
      porcentaje: Number(porcentajeEfectivo.toFixed(1)),
    },
    transferencia: {
      total: Number(totalTransferencia.toFixed(2)),
      cantidad: pagosTransferencia.length,
      porcentaje: Number(porcentajeTransferencia.toFixed(1)),
    },
    totalGeneral,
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
