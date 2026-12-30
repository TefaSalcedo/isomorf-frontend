import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { evaluateSeismicLocal } from '../lib/engineering/regulatory';
import type { SeismicDesignConfig } from '../types/seismic';
import { disposableUser, registerViaUi } from './helpers';

test('previews NSR-10 and ASCE 7 spectra, shows guardrails and reloads saved seismic settings', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 1140 });
  const screenshotDir = process.env.REGULATORY_SCREENSHOT_DIR;
  const cors = { 'access-control-allow-origin': new URL(baseURL!).origin, 'access-control-allow-credentials': 'true' };
  let saved: SeismicDesignConfig | undefined;
  await page.route(/\/api\/projects\/[^/]+\/document$/, async (route) => {
    if (route.request().method() !== 'PUT') return route.continue();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const doc = await response.json();
    return route.fulfill({ response, json: { ...doc, design_settings: { ...doc.design_settings, seismic: null } } });
  });
  await page.route('**/api/seismic/catalog', (route) => route.fulfill({ status: 404, headers: cors }));
  await page.route('**/api/seismic/evaluate', (route) => {
    const config = route.request().postDataJSON() as SeismicDesignConfig;
    if (config.design_code === 'ASCE 7 / ACI 318' && config.sds !== null && config.sd1 !== null && config.tl_asce !== null) {
      return route.fulfill({ headers: cors, json: {
        config, evaluation: { ...evaluateSeismicLocal(config), edition: 'ASCE 7-22 / ACI 318-19 (API)' },
      } });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  await page.route(/\/api\/projects\/[^/]+\/seismic$/, (route) => {
    if (route.request().method() === 'PUT') saved = route.request().postDataJSON() as SeismicDesignConfig;
    return saved
      ? route.fulfill({ headers: cors, json: { config: saved, evaluation: evaluateSeismicLocal(saved) } })
      : route.fulfill({ status: 404, headers: cors });
  });
  await page.route(/\/api\/projects\/[^/?]+$/, async (route) => {
    if (route.request().method() !== 'GET' || !saved) return route.continue();
    const response = await route.fetch();
    const project = await response.json();
    return route.fulfill({ response, json: { ...project, design_settings: { ...project.design_settings, seismic: saved } } });
  });
  await registerViaUi(page, disposableUser());
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'ES' }).click();
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await page.locator('input[name="name"]').fill('Diseño sísmico · NSR-10 y ASCE 7');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page).toHaveURL(/\/projects\//);
  const settings = page.getByRole('button', { name: 'Configuración', exact: true });
  await settings.click();
  const panel = page.getByRole('region', { name: 'Diseño normativo' });
  const chart = panel.getByRole('img', { name: 'Espectro elástico Sa(T)' });

  await expect(panel.getByRole('button', { name: 'NSR-10 (Colombia)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(chart).toBeVisible();
  await expect(panel.getByText('Vista previa local', { exact: false })).toBeVisible();
  const cityOverrides = panel.getByText('Factores de microzonificación', { exact: true });
  await cityOverrides.click();
  await panel.getByRole('spinbutton', { name: 'Fa manual' }).fill('1.2');
  await panel.getByRole('spinbutton', { name: 'Fv manual' }).fill('1.5');
  await panel.getByLabel('Municipio').fill('Cali');
  await panel.getByLabel('Municipio').press('Tab');
  await expect(panel.getByRole('textbox', { name: 'Departamento' })).toHaveValue('Valle del Cauca');
  await expect(panel.getByRole('spinbutton', { name: 'Aa', exact: true })).toHaveValue('0.25');
  await expect(panel.getByRole('spinbutton', { name: 'Fa manual' })).toHaveValue('');
  await expect(panel.getByRole('spinbutton', { name: 'Fv manual' })).toHaveValue('');
  await cityOverrides.click();
  await expect(panel.getByText('Amenaza Alta')).toBeVisible();
  await panel.getByLabel('Grupo de uso').selectOption('II');
  await panel.getByLabel('Perfil de suelo').selectOption('F');
  await expect(panel.getByText('El perfil F requiere estudio', { exact: false })).toBeVisible();
  await expect(chart).toHaveCount(0);
  await panel.getByLabel('Perfil de suelo').selectOption('D');
  await panel.getByLabel('Capacidad de disipación').selectOption('DMO');
  await expect(chart).toBeVisible();
  await expect(panel.getByText('La amenaza Alta no admite DMO', { exact: false })).toBeVisible();
  await expect(panel.getByText('Bloqueado', { exact: true })).toBeVisible();
  const period = panel.getByRole('slider', { name: 'Período T (s)' });
  const previous = await panel.locator('output').textContent();
  await period.press('End');
  await expect(panel.locator('output')).not.toHaveText(previous ?? '');
  if (screenshotDir) await panel.screenshot({ path: join(screenshotDir, 'nsr-10-colombia.png') });

  await panel.getByRole('button', { name: 'ASCE 7 / ACI 318' }).click();
  await expect(panel.getByLabel('Categoría de riesgo')).toHaveValue('II');
  await expect(panel.getByLabel('Clase de detallado')).toHaveValue('IMF');
  await expect(panel.getByText('Ingresa valores positivos de SDS', { exact: false })).toBeVisible();
  await panel.getByRole('spinbutton', { name: 'SDS (g)' }).fill('0.75');
  await panel.getByRole('spinbutton', { name: 'SD1 (g)' }).fill('0.36');
  await panel.getByRole('spinbutton', { name: 'TL (s)' }).fill('8');
  await panel.getByLabel('Clase de detallado').selectOption('SMF');
  await expect(chart).toBeVisible();
  await expect(panel.getByText('ASCE 7-22 / ACI 318-19 (API)', { exact: true })).toBeVisible();
  await expect(panel.getByText('Listo', { exact: true })).toBeVisible();
  if (screenshotDir) await panel.screenshot({ path: join(screenshotDir, 'asce-7-aci-318.png') });
  await expect.poll(() => saved).toMatchObject({
    design_code: 'ASCE 7 / ACI 318', city: 'Cali', department: 'Valle del Cauca',
    sds: .75, sd1: .36, tl_asce: 8, asce_frame_class: 'SMF', risk_category: 'II',
  });
  await page.reload();
  await settings.click();
  await expect(panel.getByRole('button', { name: 'ASCE 7 / ACI 318' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('spinbutton', { name: 'SDS (g)' })).toHaveValue('0.75');
  await expect(chart).toBeVisible();
});
