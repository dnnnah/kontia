import { describe, it, expect } from 'vitest';
import {
  calcularSaldoCliente,
  calcularMetricasDashboard,
  formatearMoneda,
  obtenerEstadoVencimiento,
  calcularResumenTarjeta,
  calcularDesgloseMetodosPago,
} from '../utils/calculations';
import { Deuda, Pago } from '../types';

describe('Reglas de Negocio y Cálculos Financieros', () => {
  it('calcula el saldo pendiente automáticamente como sumatoria de deudas menos pagos', () => {
    const deudas: Deuda[] = [
      { id: 1, cliente_id: 1, monto_total: 1500, descripcion: 'Préstamo', fecha_registro: '2026-11-01', fecha_creacion: '' },
      { id: 2, cliente_id: 1, monto_total: 500, descripcion: 'Compra', fecha_registro: '2026-11-02', fecha_creacion: '' },
    ];
    const pagos: Pago[] = [
      { id: 1, cliente_id: 1, monto: 800, metodo_pago: 'efectivo', fecha_pago: '2026-11-03', fecha_creacion: '' },
    ];

    const resultado = calcularSaldoCliente(deudas, pagos);
    expect(resultado.totalDeuda).toBe(2000);
    expect(resultado.totalPagado).toBe(800);
    expect(resultado.saldoPendiente).toBe(1200);
    expect(resultado.estaSaldada).toBe(false);
  });

  it('calcula la deuda total, pagado y pendiente por tarjeta bancaria', () => {
    const deudas: Deuda[] = [
      { id: 10, cliente_id: 1, tarjeta_id: 1, monto_total: 3000, descripcion: 'Laptop Nu', fecha_registro: '2026-11-01', fecha_creacion: '' },
      { id: 11, cliente_id: 1, tarjeta_id: 1, monto_total: 2000, descripcion: 'Vuelo Nu', fecha_registro: '2026-11-02', fecha_creacion: '' },
      { id: 12, cliente_id: 2, tarjeta_id: 2, monto_total: 1500, descripcion: 'Compra BBVA', fecha_registro: '2026-11-02', fecha_creacion: '' },
    ];
    const pagos: Pago[] = [
      { id: 1, cliente_id: 1, deuda_id: 10, monto: 1500, metodo_pago: 'transferencia', fecha_pago: '2026-11-03', fecha_creacion: '' },
      { id: 2, cliente_id: 1, deuda_id: 11, monto: 500, metodo_pago: 'efectivo', fecha_pago: '2026-11-04', fecha_creacion: '' },
    ];

    const resumenNu = calcularResumenTarjeta(deudas, pagos, 1);
    expect(resumenNu.totalDeuda).toBe(5000);
    expect(resumenNu.totalPagado).toBe(2000);
    expect(resumenNu.saldoPendiente).toBe(3000);

    const resumenBBVA = calcularResumenTarjeta(deudas, pagos, 2);
    expect(resumenBBVA.totalDeuda).toBe(1500);
    expect(resumenBBVA.totalPagado).toBe(0);
    expect(resumenBBVA.saldoPendiente).toBe(1500);
  });

  it('calcula el desglose financiero por método de pago (efectivo vs transferencia)', () => {
    const pagos: Pago[] = [
      { id: 1, cliente_id: 1, monto: 1000, metodo_pago: 'efectivo', fecha_pago: '2026-11-01', fecha_creacion: '' },
      { id: 2, cliente_id: 2, monto: 3000, metodo_pago: 'transferencia', fecha_pago: '2026-11-02', fecha_creacion: '' },
      { id: 3, cliente_id: 3, monto: 1000, metodo_pago: 'transferencia', fecha_pago: '2026-11-03', fecha_creacion: '' },
    ];

    const desglose = calcularDesgloseMetodosPago(pagos);
    expect(desglose.efectivo.total).toBe(1000);
    expect(desglose.efectivo.cantidad).toBe(1);
    expect(desglose.efectivo.porcentaje).toBe(20);

    expect(desglose.transferencia.total).toBe(4000);
    expect(desglose.transferencia.cantidad).toBe(2);
    expect(desglose.transferencia.porcentaje).toBe(80);

    expect(desglose.totalGeneral).toBe(5000);
  });

  it('calcula métricas globales del dashboard correctamente', () => {
    const deudas: Deuda[] = [
      { id: 1, cliente_id: 1, monto_total: 1000, descripcion: 'D1', fecha_registro: '2026-11-01', fecha_creacion: '' },
      { id: 2, cliente_id: 2, monto_total: 2000, descripcion: 'D2', fecha_registro: '2026-11-01', fecha_creacion: '' },
    ];
    const pagos: Pago[] = [
      { id: 1, cliente_id: 1, monto: 500, metodo_pago: 'efectivo', fecha_pago: '2026-11-02', fecha_creacion: '' },
    ];
    const metricas = calcularMetricasDashboard(2, deudas, pagos);
    expect(metricas.totalClientes).toBe(2);
    expect(metricas.deudaTotalHistorica).toBe(3000);
    expect(metricas.totalPagadoGeneral).toBe(500);
    expect(metricas.adeudoPendienteGeneral).toBe(2500);
  });

  it('marca una cuenta como saldada cuando el saldo pendiente llega a 0', () => {
    const deudas: Deuda[] = [
      { id: 1, cliente_id: 1, monto_total: 1000, descripcion: 'Préstamo', fecha_registro: '2026-11-01', fecha_creacion: '' },
    ];
    const pagos: Pago[] = [
      { id: 1, cliente_id: 1, monto: 1000, metodo_pago: 'transferencia', fecha_pago: '2026-11-04', fecha_creacion: '' },
    ];

    const resultado = calcularSaldoCliente(deudas, pagos);
    expect(resultado.saldoPendiente).toBe(0);
    expect(resultado.estaSaldada).toBe(true);
  });

  it('formatea moneda correctamente en formato mexicano MXN', () => {
    expect(formatearMoneda(1250.5)).toContain('1,250.50');
  });

  it('evalúa correctamente los estados de vencimiento de fechas límite', () => {
    expect(obtenerEstadoVencimiento(undefined)).toBe('sin_fecha');
    expect(obtenerEstadoVencimiento('2020-01-01')).toBe('vencido');
    expect(obtenerEstadoVencimiento('2030-12-31')).toBe('vigente');
  });
});
