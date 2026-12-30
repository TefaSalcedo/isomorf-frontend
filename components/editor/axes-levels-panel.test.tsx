import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { AxesLevelsPanel } from './axes-levels-panel';
import type { GridConfig, LevelsPayload } from '@/types/project';

afterEach(cleanup);

function setup() {
  const onSaveGrids = vi.fn(async (payload: GridConfig) => payload);
  const onSaveLevels = vi.fn(async (payload: LevelsPayload) => payload);
  render(<LocaleProvider>
    <AxesLevelsPanel grids={{ grid_systems: [], glue_elements: true }} stories={[]} readOnly={false}
      onSaveGrids={onSaveGrids} onSaveLevels={onSaveLevels} />
  </LocaleProvider>);
  return { onSaveGrids, onSaveLevels };
}

it('creates and saves grids and axes using the API shape', async () => {
  const { onSaveGrids } = setup();
  expect(screen.getByText('No grid systems')).toBeVisible();
  expect(screen.getByText('No stories')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Add grid' }));
  fireEvent.change(screen.getByLabelText('Grid type'), { target: { value: 'radial' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add V axis' }));
  fireEvent.click(screen.getByLabelText('Offset bubble'));
  fireEvent.click(screen.getByRole('button', { name: 'Save grids' }));
  await waitFor(() => expect(onSaveGrids).toHaveBeenCalledWith({
    glue_elements: true, grid_systems: [expect.objectContaining({ system_type: 'radial', axes_v: [expect.objectContaining({ coordinate: 300, bubble_jog: true })] })],
  }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save grids' })).toBeDisabled());
});

it('rejects duplicate story names and invalid heights, then saves in elevation order', async () => {
  const { onSaveLevels } = setup();
  const add = screen.getByRole('button', { name: 'Add story' });
  const save = screen.getByRole('button', { name: 'Save levels' });
  fireEvent.click(add);
  fireEvent.click(add);
  fireEvent.change(screen.getAllByLabelText('Story name')[1], { target: { value: 'Level 1' } });
  fireEvent.click(save);
  expect(screen.getByRole('alert')).toHaveTextContent(/unique names/);
  expect(onSaveLevels).not.toHaveBeenCalled();
  fireEvent.change(screen.getAllByLabelText('Story name')[1], { target: { value: 'Basement' } });
  fireEvent.change(screen.getAllByLabelText('Story height (cm)')[1], { target: { value: '0' } });
  fireEvent.click(save);
  expect(onSaveLevels).not.toHaveBeenCalled();
  fireEvent.change(screen.getAllByLabelText('Story height (cm)')[1], { target: { value: '280' } });
  fireEvent.change(screen.getAllByLabelText('Elevation (cm)')[1], { target: { value: '-280' } });
  fireEvent.click(save);
  await waitFor(() => expect(onSaveLevels).toHaveBeenCalledWith({
    stories: [expect.objectContaining({ name: 'Basement', elevation_z: -280, height: 280 }),
      expect.objectContaining({ name: 'Level 1', elevation_z: 0 })],
  }));
  await waitFor(() => expect(save).toBeDisabled());
});
