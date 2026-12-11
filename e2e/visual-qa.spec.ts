import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** V13 defect checks: no horizontal overflow, single Needs-you,
 *  Review & Quick-Repair reachable, axe serious/critical = 0. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('proofcut.mode', 'personal'));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /What do you want to make/ })).toBeVisible();
});

test('home: no overflow, single needs-you, review panel, axe clean', async ({ page }, info) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(await page.getByText(/Needs you first/).count()).toBeLessThanOrEqual(1);
  await expect(page.getByRole('heading', { name: 'Review & Quick-Repair' })).toBeVisible();
  await expect(page.getByText(/Personal mode — rights not verified/).first()).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.screenshot({ path: `snapshots/playwright-home-${info.project.name}.png`, fullPage: true });
});

test('create: provider and cost shown before generating', async ({ page }) => {
  await page.getByRole('button', { name: /Create from a topic|^Create$/ }).first().click({ force: true });
  await expect(page.getByText(/Provider: free seat first/)).toBeVisible();
  await expect(page.getByText(/Estimated cost:/)).toBeVisible();
});
