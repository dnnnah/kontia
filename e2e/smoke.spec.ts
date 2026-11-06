import { test, expect } from '@playwright/test';

test.describe('Pruebas E2E - FinanzasControl PWA', () => {
  test('carga el dashboard principal con la marca institucional', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/FinanzasControl PWA/i);
    await expect(page.locator('text=FinanzasControl').first()).toBeVisible();
    await expect(page.locator('text=Control de Cobros & Tarjetas').first()).toBeVisible();
  });

  test('muestra las tarjetas de métricas financieras principales', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('text=Total Clientes')).toBeVisible();
    await expect(page.locator('text=Deuda Total')).toBeVisible();
    await expect(page.locator('text=Total Recuperado')).toBeVisible();
    await expect(page.locator('text=Saldo por Cobrar')).toBeVisible();
  });

  test('permite abrir el modal para registrar un nuevo cliente con tipo de deuda', async ({ page }) => {
    await page.goto('/');
    const btnNuevoCliente = page.locator('button:has-text("Nuevo Cliente")').first();
    await btnNuevoCliente.click();
    await expect(page.locator('text=Registrar Cliente')).toBeVisible();
    await expect(page.locator('text=Tipo de Deuda')).toBeVisible();
    await expect(page.locator('input[placeholder="Ej. Carlos Mendoza"]')).toBeVisible();
  });

  test('permite navegar a la sección de gestión de tarjetas', async ({ page }) => {
    await page.goto('/');
    await page.locator('a:has-text("Tarjetas")').first().click();
    await expect(page.locator('text=Tarjetas Bancarias').first()).toBeVisible();
    await expect(page.locator('button:has-text("Nueva Tarjeta")')).toBeVisible();
  });
});
