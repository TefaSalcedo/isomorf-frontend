import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { createBeam, createOpening, createSlab, createWall } from '@/lib/editor/elements';
import { wallOpeningProfile } from '@/lib/editor/plan-geometry';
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

it('anchors a newly linked opening at a fixed distance along its wall', () => {
  const wall = createWall('wall', 'project', { x: 0, y: 0 }, { x: 300, y: 0 });
  const opening = createOpening('opening', 'project', { x: 100, y: 0 }, { x: 150, y: 30 });
  opening.properties.width_bo = 50;
  const change = vi.fn();
  render(<LocaleProvider><PlanGeometryFields element={opening} elements={[wall]} settings={{}} change={change} /></LocaleProvider>);
  fireEvent.change(screen.getByRole('combobox', { name: 'Opening host' }), { target: { value: 'wall' } });
  const patch = change.mock.calls[0][0];
  expect(patch).toMatchObject({ host_id: 'wall', host_type: 'wall', local_s: 100 });
  const moved = { ...wall, x1: 200, x2: 500 };
  expect(wallOpeningProfile({ ...opening, properties: { ...opening.properties, ...patch } }, moved).map((point) => point.x))
    .toEqual([100, 150, 150, 100]);
});
