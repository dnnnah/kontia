import { describe, it, expect } from 'vitest';
import {
  calcularCicloTarjeta,
  ajustarDiaAlMes,
  diasEnMes,
  diferenciaEnDias,
} from '../utils/cardBilling';

describe('Cálculos de Ciclo de Facturación y Pago de Tarjetas', () => {
  it('calcula los días en meses ordinarios y bisiestos correctamente', () => {
    expect(diasEnMes(2026, 0)).toBe(31); // Enero
    expect(diasEnMes(2026, 1)).toBe(28); // Febrero (no bisiesto)
    expect(diasEnMes(2024, 1)).toBe(29); // Febrero bisiesto
    expect(diasEnMes(2026, 3)).toBe(30); // Abril
  });

  it('ajusta el día al límite del mes si el mes no tiene día 31', () => {
    expect(ajustarDiaAlMes(2026, 1, 31)).toBe(28); // Febrero ajusta a 28
    expect(ajustarDiaAlMes(2026, 3, 31)).toBe(30); // Abril ajusta a 30
    expect(ajustarDiaAlMes(2026, 0, 31)).toBe(31); // Enero mantiene 31
  });

  it('calcula el próximo corte cuando hoy es antes del corte', () => {
    const hoy = new Date(2026, 10, 5); // 5 de Noviembre
    const ciclo = calcularCicloTarjeta(15, 5, hoy); // Corte 15, Pago 5

    expect(ciclo.proximoCorte.getDate()).toBe(15);
    expect(ciclo.proximoCorte.getMonth()).toBe(10); // Noviembre
    expect(ciclo.diasParaCorte).toBe(10);
  });

  it('calcula el próximo corte en el mes siguiente cuando hoy es posterior al corte', () => {
    const hoy = new Date(2026, 10, 20); // 20 de Noviembre
    const ciclo = calcularCicloTarjeta(15, 5, hoy); // Corte 15, Pago 5

    expect(ciclo.proximoCorte.getDate()).toBe(15);
    expect(ciclo.proximoCorte.getMonth()).toBe(11); // Diciembre
    expect(ciclo.diasParaCorte).toBe(25);
  });

  it('determina correctamente la fecha límite de pago para corte con límite en el mes siguiente', () => {
    // Si hoy es 2 de Noviembre, corte fue el 15 de Octubre y el pago de ese corte es el 5 de Noviembre
    const hoy = new Date(2026, 10, 2);
    const ciclo = calcularCicloTarjeta(15, 5, hoy);

    expect(ciclo.proximoPago.getDate()).toBe(5);
    expect(ciclo.proximoPago.getMonth()).toBe(10); // 5 de Noviembre
    expect(ciclo.diasParaPago).toBe(3);
    expect(ciclo.alertaPago).toBe(true);
  });

  it('calcula diferencia en días entre dos fechas con precisión de calendario', () => {
    const d1 = new Date(2026, 10, 1);
    const d2 = new Date(2026, 10, 10);
    expect(diferenciaEnDias(d1, d2)).toBe(9);
  });
});
