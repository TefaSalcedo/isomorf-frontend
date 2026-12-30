import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { disposableUser, registerViaUi } from './helpers';

test('draws curves and polygons, hosts an opening, and persists axes and levels', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  await registerViaUi(page, disposableUser());
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('input[name="name"]').fill('Non-orthogonal concrete plan');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(/\/projects\//);
  const plan = page.getByRole('application', { name: '2D drawing canvas' });
  await expect(plan.locator('canvas').first()).toBeVisible();

  const openAxes = () => page.getByRole('button', { name: 'Axes & Levels', exact: true }).click();
  await openAxes();
  await page.getByRole('button', { name: 'Add grid', exact: true }).click();
  await page.getByLabel('Grid name').fill('Rotated structural grid');
  await page.getByLabel('Grid type').selectOption('rotated');
  await page.getByLabel('Origin X (cm)').fill('90');
  await page.getByLabel('Origin Y (cm)').fill('120');
  await page.getByLabel('Rotation (°)').fill('15');
  await page.getByRole('button', { name: 'Add U axis' }).click();
  await page.getByRole('button', { name: 'Add U axis' }).click();
  await page.getByRole('button', { name: 'Add V axis' }).click();
  await page.getByRole('button', { name: 'Add V axis' }).click();
  const saveGrids = page.getByRole('button', { name: 'Save grids' });
  await saveGrids.click();
  await expect(saveGrids).toBeDisabled();
  await page.getByRole('button', { name: 'Add story' }).click();
  await page.getByLabel('Story name').fill('Ground floor');
  await page.getByRole('button', { name: 'Add story' }).click();
  await page.getByLabel('Story name').last().fill('Upper floor');
  await page.getByRole('button', { name: 'Save levels' }).click();
  await expect(page.getByRole('option', { name: /Upper floor · 300 cm/ })).toHaveCount(1);
  await page.getByLabel('Active level').selectOption({ label: 'Ground floor · 0 cm' });
  await page.getByRole('button', { name: 'Draw', exact: true }).click();

  const command = async (name: string) => {
    await page.keyboard.press('Control+k');
    const input = page.locator('input[placeholder*="command or describe"]');
    await expect(input).toBeFocused();
    await input.fill(name);
    await page.keyboard.press('Enter');
    await expect(input).toBeHidden();
  };
  const draw = async (name: string, points: string[], finish = false) => {
    await command(name);
    for (const point of points) {
      await page.keyboard.type(point);
      await page.keyboard.press('Enter');
    }
    if (finish) await page.keyboard.press('Enter');
  };
  await draw('wall', ['1.1,1.8', '7.1,1.8']);
  await draw('circle', ['2,3.8', '0.65']);
  await draw('arc', ['3.25,4.6', '4,3.5', '4.75,4.6']);
  await draw('spline', ['1.25,6', '2.2,4.9', '3.5,6.7', '4.6,5.35'], true);
  await draw('polygon', ['5.5,3.4', '7.4,3', '8.1,4.25', '7.25,5.9', '5.8,5.2'], true);
  await draw('opening', ['3,1.3', '4.1,2.3']);
  const host = page.getByLabel('Opening host');
  const wallOption = host.locator('option').filter({ hasText: /Wall ·/ });
  await expect(wallOption).toHaveCount(1);
  await host.selectOption(await wallOption.getAttribute('value') ?? '');
  await page.getByLabel('Opening width (cm)').fill('110');
  await page.getByLabel('Opening width (cm)').press('Tab');
  await expect(page.getByText(/Saved · v/)).toBeVisible();

  const shots = process.env.GEOMETRY_SCREENSHOT_DIR;
  if (shots) await page.screenshot({ path: join(shots, 'non-orthogonal-geometries-hosted-opening.png') });
  await page.reload();
  await expect(plan.locator('canvas').first()).toBeVisible();
  await plan.click({ position: { x: 355, y: 180 } });
  await expect(host.locator('option:checked')).toHaveText(/Wall ·/);
  await expect(page.getByLabel('Opening width (cm)')).toHaveValue('110');
  await openAxes();
  await expect(page.getByLabel('Grid type')).toHaveValue('rotated');
  await expect(page.getByLabel('Story name').last()).toHaveValue('Upper floor');
  await page.getByLabel('Active level').selectOption({ label: 'Upper floor · 300 cm' });
  await expect(plan.getByRole('status')).toHaveText(/0 elements/);
  await page.getByLabel('Active level').selectOption({ label: 'Ground floor · 0 cm' });
  await expect(plan.getByRole('status')).toHaveText(/6 elements/);
  if (shots) await page.screenshot({ path: join(shots, 'persistent-axes-and-levels.png') });
  if (shots) {
    await page.getByLabel('Story name').last().scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, 'persistent-story-levels.png') });
  }
  await command('elements');
  for (const label of ['Wall', 'Circle', 'Arc', 'Spline', 'Polygon', 'Opening']) {
    await expect(page.getByRole('cell', { name: label, exact: true })).toBeVisible();
  }
  await command('3d');
  const preview = page.getByRole('application', { name: '3D model view' });
  await expect(preview.locator('canvas')).toBeVisible();
  if (shots) await page.screenshot({ path: join(shots, 'geometry-and-hosted-opening-3d.png') });
});
