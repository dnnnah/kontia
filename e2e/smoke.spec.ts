import { test, expect } from '@playwright/test';

test.describe('PWA Smoke Tests', () => {
  test('loads home dashboard with brand title and offline badge', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/FinanzasControl PWA/i);
    await expect(page.locator('text=FinanzasControl')).toBeVisible();
    await expect(page.locator('text=Offline Ready')).toBeVisible();
  });

  test('shows primary financial dashboard metric cards', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('text=Total Clientes')).toBeVisible();
    await expect(page.locator('text=Deuda Total')).toBeVisible();
    await expect(page.locator('text=Total Pagado')).toBeVisible();
    await expect(page.locator('text=Adeudo Pendiente')).toBeVisible();
  });
});
