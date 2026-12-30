import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { disposableUser, registerViaUi } from './helpers';

test('coordinates the same model in all disciplines in 2D and 3D', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await registerViaUi(page, disposableUser());
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'ES' }).click();
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await page.locator('input[name="name"]').fill('Estudio de coordinación');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page).toHaveURL(/\/projects\//);

  const plan = page.getByRole('application', { name: 'Lienzo de dibujo 2D' });
  const model = page.getByRole('application', { name: 'Vista 3D del modelo' });
  const switcher = page.getByRole('group', { name: 'Disciplina del modelo' });
  const architecture = switcher.getByRole('button', { name: 'Arquitectura', exact: true });
  const structure = switcher.getByRole('button', { name: 'Estructura', exact: true });
  const unified = switcher.getByRole('button', { name: 'Unificada (Arq + Est)', exact: true });
  await expect(plan.locator('canvas').first()).toBeVisible();
  await expect(unified).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('0 elementos visibles', { exact: true })).toBeVisible();

  async function command(query: string) {
    await page.keyboard.press('Control+k');
    const input = page.getByPlaceholder(/comando o describe/);
    await expect(input).toBeFocused();
    await input.fill(query);
    await input.press('Enter');
    await expect(input).toBeHidden();
  }

  async function draw(tool: string, ...points: string[]) {
    await command(tool);
    for (const point of points) {
      await page.keyboard.type(point);
      await page.keyboard.press('Enter');
    }
  }

  await architecture.click();
  await draw('muro', '1.4,1.4', '1.4,5.5');
  await draw('rampa', '2.1,1.7', '4.1,3.4');
  await draw('hueco', '5.7,3.4', '6.8,4.5');
  await draw('losa', '1.2,1.1', '4.4,1.65');
  await expect(architecture).toHaveAttribute('aria-pressed', 'true');
  await draw('columna', '4.3,4.8');
  await expect(unified).toHaveAttribute('aria-pressed', 'true');
  await draw('columna', '8,4.8');
  await draw('viga', '4.3,4.8', '8,4.8');
  await draw('zapata', '7.45,4.26', '8.55,5.34');
  await page.keyboard.press('Escape');
  await expect(page.getByText('8 elementos visibles', { exact: true })).toBeVisible();

  // Toggling the owning layer checks the defaults without inspecting reducer state.
  await command('capas');
  await page.getByRole('button', { name: 'Ocultar Estructura', exact: true }).click();
  await expect(plan.getByRole('status')).toHaveText(/^3 elementos,/);
  await page.getByRole('button', { name: 'Mostrar Estructura', exact: true }).click();
  await page.getByRole('button', { name: 'Ocultar Vanos', exact: true }).click();
  await expect(plan.getByRole('status')).toHaveText(/^7 elementos,/);
  await page.getByRole('button', { name: 'Mostrar Vanos', exact: true }).click();
  await page.getByRole('button', { name: 'Ocultar Arquitectura', exact: true }).click();
  await expect(plan.getByRole('status')).toHaveText(/^6 elementos,/);
  await page.getByRole('button', { name: 'Mostrar Arquitectura', exact: true }).click();
  await command('clean mode');

  const modes = [
    { id: 'architecture', button: architecture, title: 'Planta arquitectónica', count: 4 },
    { id: 'structure', button: structure, title: 'Planta estructural', count: 7 },
    { id: 'unified', button: unified, title: 'Planta de coordinación', count: 8 },
  ];
  const screenshotDir = process.env.DISCIPLINE_SCREENSHOT_DIR;

  for (const view of ['2d', '3d'] as const) {
    const viewport = view === '2d' ? plan : model;
    if (view === '3d') {
      await page.getByRole('button', { name: '3D', exact: true }).click();
      await expect(model.locator('canvas')).toBeVisible();
    }
    for (const { id, button, title, count } of modes) {
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.getByText(`${count} elementos visibles`, { exact: true })).toBeVisible();
      await expect(viewport.getByRole('status')).toHaveText(
        new RegExp(view === '2d' ? `^${count} elementos,` : `^${count} elementos en el modelo,`),
      );
      if (screenshotDir) {
        await page.screenshot({ path: join(screenshotDir, `${view}-${id}.png`) });
      }
    }
  }

  await page.getByRole('button', { name: '2D', exact: true }).click();
  await draw('texto', '5.1,2.2');
  const annotation = page.getByTestId('annotation-editor');
  await expect(annotation).toBeFocused();
  await annotation.fill('Acceso principal');
  await structure.click();
  await expect(annotation).toBeHidden();
  await expect(plan.getByRole('status')).toHaveText(/^7 elementos,/);
  await expect(page.getByText(/Guardado · v/)).toBeVisible();
  await architecture.click();
  await expect(plan.getByRole('status')).toHaveText(/^5 elementos,/);

  await command('clean mode');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(switcher).toBeVisible();
  await structure.click();
  await expect(structure).toHaveAttribute('aria-pressed', 'true');
  await expect(plan.getByRole('status')).toHaveText(/^7 elementos,/);
  await unified.click();
  await expect(unified).toHaveAttribute('aria-pressed', 'true');
  await expect(plan.getByRole('status')).toHaveText(/^9 elementos,/);
  if (screenshotDir) {
    await page.screenshot({ path: join(screenshotDir, '2d-unified-mobile.png') });
  }
});
