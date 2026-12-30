import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBeam } from '@/lib/editor/elements';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import type { ElementLoad, LoadCase } from '@/types/structural-load';
import { LoadEditor } from './load-editor';

const mocks = vi.hoisted(() => ({
  loadCases: vi.fn(),
  createLoadCase: vi.fn(),
  updateLoadCase: vi.fn(),
  deleteLoadCase: vi.fn(),
  loads: vi.fn(),
  createLoad: vi.fn(),
  updateLoad: vi.fn(),
  deleteLoad: vi.fn(),
}));

vi.mock('@/lib/api-client', () => ({ api: mocks }));

const projectId = 'project-1';
const elements = [
  createBeam('beam-1', projectId, { x: 0, y: 0 }, { x: 200, y: 0 }),
  createBeam('beam-2', projectId, { x: 0, y: 100 }, { x: 200, y: 100 }),
];
const loadCase: LoadCase = { id: 'service-case', name: 'Service', category: 'service', project_id: projectId, created_at: '', updated_at: '' };
const existingLoad: ElementLoad = {
  id: 'load-1', load_case_id: loadCase.id, created_at: '', element_id: null,
  load_type: 'earth_pressure', magnitude: 9, unit: 'kN/m²', direction: '-X', position: { custom: 'keep', pressure_state: 'active' },
};

function renderLoadEditor(selectedIds: string[], projectElements = elements, readOnly = false) {
  return render(
    <LocaleProvider>
      <LoadEditor projectId={projectId} state={{ elements: projectElements, selectedIds }} readOnly={readOnly} />
    </LocaleProvider>,
  );
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.loadCases.mockResolvedValue([loadCase]);
  mocks.loads.mockResolvedValue([]);
  mocks.createLoadCase.mockResolvedValue(loadCase);
  mocks.createLoad.mockImplementation(async (_projectId, payload) => ({ id: 'load-1', created_at: '', ...payload }));
});

afterEach(cleanup);

describe('LoadEditor', () => {
  it.each([
    ['Surface', 'kN/m²'], ['Earth pressure', 'kN/m²'], ['Superimposed dead', 'kN/m²'],
    ['Roof live', 'kN/m²'], ['Hail', 'kN/m²'], ['Point', 'kN'], ['Distributed', 'kN/m'],
  ])('uses the default unit for %s', async (type, unit) => {
    renderLoadEditor([]);
    await screen.findByText('1 load cases · Inputs only');
    click(type);
    expect(screen.getByLabelText('Unit')).toHaveValue(unit);
  });

  it('updates standard units with distribution and leaves custom and cleared units alone', async () => {
    renderLoadEditor([]);
    await screen.findByText('1 load cases · Inputs only');
    click('Distributed');
    const unit = screen.getByLabelText('Unit');
    const distribution = screen.getByLabelText('Distribution');
    for (const [value, expected] of [['area', 'kN/m²'], ['point', 'kN'], ['line', 'kN/m'], ['', 'kN/m']]) {
      fireEvent.change(distribution, { target: { value } });
      expect(unit).toHaveValue(expected);
    }
    fireEvent.change(unit, { target: { value: 'Pa' } });
    fireEvent.change(distribution, { target: { value: 'area' } });
    expect(unit).toHaveValue('Pa');
  });

  it('saves a load against the selected beam, not the first beam', async () => {
    renderLoadEditor(['beam-2']);
    await screen.findByText('1 load cases · Inputs only');
    fireEvent.click(screen.getByRole('button', { name: 'Point' }));
    click('Save load');

    expect(await screen.findByRole('status')).toHaveTextContent('Point load saved');
    expect(mocks.createLoad).toHaveBeenCalledWith(projectId, expect.objectContaining({
      load_case_id: loadCase.id,
      element_id: 'beam-2',
      load_type: 'point',
    }));
  });

  it.each([
    { label: 'nothing selected', selectedIds: [], projectElements: elements },
    { label: 'an empty model', selectedIds: [], projectElements: [] },
    { label: 'multiple beams selected', selectedIds: ['beam-1', 'beam-2'], projectElements: elements },
    { label: 'a missing beam selected', selectedIds: ['missing'], projectElements: elements },
  ])('saves an unbound load with $label', async ({ selectedIds, projectElements }) => {
    renderLoadEditor(selectedIds, projectElements);
    await screen.findByText('1 load cases · Inputs only');
    fireEvent.click(screen.getByRole('button', { name: 'Point' }));
    click('Save load');

    expect(await screen.findByRole('status')).toHaveTextContent('Point load saved');
    expect(mocks.createLoad).toHaveBeenCalledWith(projectId, expect.objectContaining({ element_id: null }));
  });

  it('reports a save error without claiming the selected beam received the load', async () => {
    mocks.loadCases.mockResolvedValue([]);
    mocks.createLoad.mockRejectedValueOnce(new Error('Load rejected'));
    renderLoadEditor(['beam-2']);
    await screen.findByText('No load cases');
    fireEvent.click(screen.getByRole('button', { name: 'Point' }));
    click('Save load');

    expect(await screen.findByRole('status')).toHaveTextContent('Load rejected');
    expect(screen.queryByText('Point load saved')).not.toBeInTheDocument();
    expect(mocks.createLoadCase).toHaveBeenCalledWith(projectId, { name: 'Default service case', category: 'service' });
    expect(mocks.createLoad).toHaveBeenCalledWith(projectId, expect.objectContaining({
      load_case_id: loadCase.id,
      element_id: 'beam-2',
    }));
  });

  it('creates, selects, edits and deletes load cases while filtering loads by case', async () => {
    const secondCase = { ...loadCase, id: 'wind-case', name: 'Wind', category: 'wind' };
    const editedCase = { ...secondCase, name: 'Wind on roof', category: 'ultimate' };
    mocks.loads.mockResolvedValue([existingLoad]);
    mocks.createLoadCase.mockResolvedValue(secondCase);
    mocks.updateLoadCase.mockResolvedValue(editedCase);
    mocks.deleteLoadCase.mockResolvedValue(undefined);
    renderLoadEditor([]);
    await screen.findByRole('button', { name: /Earth pressure 9/ });

    click('New load case');
    fireEvent.change(screen.getByLabelText('Case name'), { target: { value: 'Wind' } });
    fireEvent.change(screen.getByLabelText('Case category'), { target: { value: 'wind' } });
    click('Save load case');

    await screen.findByText('Load case saved');
    expect(mocks.createLoadCase).toHaveBeenCalledWith(projectId, { name: 'Wind', category: 'wind' });
    expect(screen.getByLabelText('Active load case')).toHaveValue(secondCase.id);
    expect(screen.queryByRole('button', { name: /Earth pressure 9/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Active load case'), { target: { value: loadCase.id } });
    expect(screen.getByRole('button', { name: /Earth pressure 9/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Active load case'), { target: { value: secondCase.id } });

    click('Edit load case');
    fireEvent.change(screen.getByLabelText('Case name'), { target: { value: editedCase.name } });
    fireEvent.change(screen.getByLabelText('Case category'), { target: { value: editedCase.category } });
    click('Save load case');
    await screen.findByRole('option', { name: editedCase.name });
    expect(mocks.updateLoadCase).toHaveBeenCalledWith(projectId, secondCase.id, { name: editedCase.name, category: editedCase.category });

    click('Delete load case');
    await screen.findByText('Load case deleted');
    expect(mocks.deleteLoadCase).toHaveBeenCalledWith(projectId, secondCase.id);
    expect(screen.getByLabelText('Active load case')).toHaveValue(loadCase.id);
    expect(screen.getByRole('button', { name: /Earth pressure 9/ })).toBeInTheDocument();
  });

  it('edits typed position values, retains unrecognized data, and deletes an existing load', async () => {
    mocks.loads.mockResolvedValue([existingLoad]);
    mocks.updateLoad.mockImplementation(async (_projectId, _id, payload) => ({ ...existingLoad, ...payload }));
    mocks.deleteLoad.mockResolvedValue(undefined);
    renderLoadEditor([]);
    fireEvent.click(await screen.findByRole('button', { name: /Earth pressure 9/ }));
    expect(screen.getByLabelText('Pressure state')).toHaveValue('active');
    fireEvent.change(screen.getByLabelText('Pressure coefficient K'), { target: { value: '0.33' } });
    fireEvent.change(screen.getByLabelText('Distribution'), { target: { value: 'area' } });
    click('Save load');

    await screen.findByText('Earth pressure load saved');
    expect(mocks.updateLoad).toHaveBeenCalledWith(projectId, existingLoad.id, expect.objectContaining({
      position: { custom: 'keep', pressure_state: 'active', distribution: 'area', k_coefficient: 0.33 },
    }));

    click('Remove load');
    await screen.findByText('Load deleted');
    expect(mocks.deleteLoad).toHaveBeenCalledWith(projectId, existingLoad.id);
    expect(screen.queryByRole('button', { name: /Earth pressure 9/ })).not.toBeInTheDocument();
  });

  it('can inspect loads on a read-only project without exposing mutation controls', async () => {
    mocks.loads.mockResolvedValue([existingLoad]);
    renderLoadEditor([], elements, true);
    fireEvent.click(await screen.findByRole('button', { name: /Earth pressure 9/ }));
    expect(screen.getByLabelText('Pressure state')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'New load case' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save load' })).not.toBeInTheDocument();
  });

  it('shows an initial data error without allowing a conflicting write', async () => {
    mocks.loads.mockRejectedValue(new Error('Offline'));
    renderLoadEditor([]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load load cases');
    expect(screen.getByRole('button', { name: 'New load case' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Roof live' })).toBeDisabled();
  });
});
