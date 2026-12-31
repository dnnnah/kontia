import { test, expect } from '@playwright/test';

test.describe('Pruebas E2E - kontia PWA', () => {
  test('muestra la pantalla de autenticación al iniciar sin sesión', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/kontia/i);
    await expect(page.locator('text=kontia').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /entrar con cuenta de prueba local/i })).toBeVisible();
  });

  test.describe('Flujo autenticado con Cuenta de Prueba Local', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: /entrar con cuenta de prueba local/i }).click();
      await expect(page.locator('text=Total Clientes')).toBeVisible();
    });

    test('carga el dashboard principal con las métricas financieras', async ({ page }) => {
      await expect(page.locator('text=Control de Cobros & Tarjetas').first()).toBeVisible();
      await expect(page.locator('text=Total Clientes')).toBeVisible();
      await expect(page.locator('text=Deuda Total')).toBeVisible();
      await expect(page.locator('text=Total Recuperado')).toBeVisible();
      await expect(page.locator('text=Saldo por Cobrar')).toBeVisible();
    });

    test('permite abrir el modal para registrar un nuevo cliente', async ({ page }) => {
      const btnNuevoCliente = page.locator('button:has-text("Nuevo Cliente")').first();
      await btnNuevoCliente.click();
      await expect(page.locator('text=Registrar Cliente')).toBeVisible();
      await expect(page.locator('input[placeholder="Ej. Carlos Mendoza"]')).toBeVisible();
    });

    test('permite navegar a la sección de gestión de tarjetas', async ({ page }) => {
      await page.locator('a:has-text("Tarjetas")').first().click();
      await expect(page.locator('text=Tarjetas Bancarias').first()).toBeVisible();
      await expect(page.locator('button:has-text("Nueva Tarjeta")')).toBeVisible();
    });
  });
});
