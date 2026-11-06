import { describe, it, expect } from 'vitest';
import {
  calcularSaldoCliente,
  calcularMetricasDashboard,
  formatearMoneda,
  obtenerEstadoVencimiento,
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

  it('calcula métricas generales del dashboard correctamente', () => {
    const deudas: Deuda[] = [
      { id: 1, cliente_id: 1, monto_total: 3000, descripcion: 'Deuda A', fecha_registro: '2026-11-01', fecha_creacion: '' },
      { id: 2, cliente_id: 2, monto_total: 2000, descripcion: 'Deuda B', fecha_registro: '2026-11-01', fecha_creacion: '' },
    ];
    const pagos: Pago[] = [
      { id: 1, cliente_id: 1, monto: 1000, metodo_pago: 'transferencia', fecha_pago: '2026-11-02', fecha_creacion: '' },
    ];

    const metricas = calcularMetricasDashboard(2, deudas, pagos);
    expect(metricas.totalClientes).toBe(2);
    expect(metricas.deudaTotalHistorica).toBe(5000);
    expect(metricas.totalPagadoGeneral).toBe(1000);
    expect(metricas.adeudoPendienteGeneral).toBe(4000);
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
