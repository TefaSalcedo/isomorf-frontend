import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { createBeam, createOpening, createSlab, createWall } from '@/lib/editor/elements';
import { PlanGeometryFields } from './plan-geometry-fields';

afterEach(cleanup);

it('lists only local walls and slabs and updates both host fields', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 100, y: 200 };
  const opening = createOpening('opening', 'project', a, b);
  const elements = [opening, createWall('wall', 'project', a, b), createSlab('slab', 'project', a, b), createBeam('beam', 'project', a, b)];
  const change = vi.fn();
  const settings = { stories: [{ id: 'ground-floor', name: 'Ground', elevation_z: 0, height: 300, is_base: true, is_roof: false }] };
  render(<LocaleProvider><PlanGeometryFields element={opening} elements={elements} settings={settings} change={change} /></LocaleProvider>);
  const select = screen.getByRole('combobox', { name: 'Opening host' });
  expect(select).toHaveValue('');
  expect(screen.getByRole('option', { name: /Wall ·/ })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: /Slab ·/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Beam/ })).not.toBeInTheDocument();
  fireEvent.change(select, { target: { value: 'slab' } });
  expect(change).toHaveBeenCalledWith(expect.objectContaining({ host_id: 'slab', host_type: 'slab', shape: 'rectangle' }));
  const width = screen.getByRole('spinbutton', { name: 'Opening width (cm)' });
  fireEvent.change(width, { target: { value: '0' } });
  fireEvent.blur(width);
  expect(change).toHaveBeenCalledTimes(1);
  fireEvent.change(width, { target: { value: '90' } });
  fireEvent.blur(width);
  expect(change).toHaveBeenLastCalledWith({ width_bo: 90 });
  fireEvent.change(screen.getByRole('combobox', { name: 'Story level' }), { target: { value: 'ground-floor' } });
  expect(change).toHaveBeenLastCalledWith({ level_id: 'ground-floor' });
});
