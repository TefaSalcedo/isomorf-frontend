import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { disposableUser, registerViaUi } from './helpers';

test('persists a mat foundation and manages a case with typed earth pressure', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerViaUi(page, disposableUser());
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('input[name="name"]').fill('Concrete foundation and loads');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(/\/projects\//);

  const plan = page.getByRole('application', { name: '2D drawing canvas' });
  await expect(plan.locator('canvas').first()).toBeVisible();
  const bounds = await plan.locator('canvas').first().boundingBox();
  if (!bounds) throw new Error('Canvas not visible');
  const clickPlan = async (x: number, y: number) => {
    await page.mouse.move(bounds.x + x, bounds.y + y);
    await page.mouse.click(bounds.x + x, bounds.y + y);
  };
  const matTool = page.getByRole('button', { name: 'Mat foundation', exact: true });
  await matTool.click();
  await clickPlan(160, 170);
  await clickPlan(680, 550);
  await page.keyboard.press('Escape');
  await clickPlan(420, 350);

  await expect(page.getByRole('button', { name: 'Concrete & Structural Properties' })).toBeVisible();
  await page.getByRole('button', { name: 'Position', exact: true }).click();
  await page.getByRole('button', { name: 'Geometry', exact: true }).click();
  await expect(page.getByLabel('Foundation subtype')).toHaveValue('mat_foundation');
  await expect(page.getByLabel('Subgrade modulus ks')).toHaveValue('25000');
  await expect(page.getByLabel('Allowable bearing pressure q adm')).toHaveValue('200');
  await page.getByLabel('Cover (mm)').fill('50');
  await page.getByLabel(/Concrete strength/).fill('28');
  await page.getByLabel(/Steel yield strength/).fill('420');
  await expect(page.getByText(/Saved · v/)).toBeVisible();

  const screenshots = process.env.CONCRETE_SCREENSHOT_DIR;
  if (screenshots) await page.screenshot({ path: join(screenshots, 'concrete-inspector-mat-foundation.png') });

  const openLoads = () => page.getByRole('button', { name: 'Loads', exact: true }).click();
  await openLoads();
  for (const name of ['Earth pressure', 'Superimposed dead', 'Roof live', 'Hail']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect(page.getByText(/No loads in this case/)).toBeVisible();
  await page.getByRole('button', { name: 'New load case' }).click();
  await page.getByLabel('Case name').fill('Retaining wall');
  await page.getByLabel('Case category').fill('service');
  await page.getByRole('button', { name: 'Save load case' }).click();
  await expect(page.getByRole('status')).toHaveText('Load case saved');

  await page.getByRole('button', { name: 'Edit load case' }).click();
  await page.getByLabel('Case name').fill('Retaining wall · service');
  await page.getByRole('button', { name: 'Save load case' }).click();
  await expect(page.getByRole('option', { name: 'Retaining wall · service' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Earth pressure', exact: true }).click();
  await page.getByLabel('Magnitude').fill('18');
  await page.getByLabel('Direction', { exact: true }).fill('-X');
  await page.getByLabel('Distribution').selectOption('area');
  await page.getByLabel('Direction mode').selectOption('normal');
  await page.getByLabel('Coordinate system').selectOption('global');
  await page.getByLabel('Pressure state').selectOption('active');
  await page.getByLabel('Pressure coefficient K').fill('0.33');
  await page.getByLabel('Soil unit weight').fill('18');
  await page.getByLabel('Retained height').fill('3');
  await page.getByRole('button', { name: 'Save load', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Earth pressure load saved');
  await page.getByLabel('Retained height').fill('3.5');
  await page.getByRole('button', { name: 'Save load', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Earth pressure load saved');

  await page.reload();
  await expect(plan.locator('canvas').first()).toBeVisible();
  await clickPlan(420, 350);
  await expect(page.getByLabel('Cover (mm)')).toHaveValue('50');
  await openLoads();
  const loadRow = page.getByRole('button', { name: /Earth pressure 18/ });
  await loadRow.click();
  await expect(page.getByLabel('Pressure state')).toHaveValue('active');
  await expect(page.getByLabel('Retained height')).toHaveValue('3.5');
  await expect(page.getByRole('button', { name: 'Delete load case' })).toBeVisible();

  if (screenshots) await page.screenshot({ path: join(screenshots, 'load-editor-crud.png') });

  await page.getByRole('button', { name: 'Remove load' }).click();
  await expect(loadRow).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete load case' }).click();
  await expect(page.getByRole('status')).toHaveText('Load case deleted');
  await expect(page.getByRole('option', { name: 'No load cases' })).toHaveCount(1);
});
