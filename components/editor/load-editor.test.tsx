import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBeam } from '@/lib/editor/elements';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { LoadEditor } from './load-editor';

const mocks = vi.hoisted(() => ({
  loadCases: vi.fn(),
  createLoadCase: vi.fn(),
  createLoad: vi.fn(),
}));

vi.mock('@/lib/api-client', () => ({ api: mocks }));

const projectId = 'project-1';
const elements = [
  createBeam('beam-1', projectId, { x: 0, y: 0 }, { x: 200, y: 0 }),
  createBeam('beam-2', projectId, { x: 0, y: 100 }, { x: 200, y: 100 }),
];
const loadCase = { id: 'service-case' };

function renderLoadEditor(selectedIds: string[], projectElements = elements) {
  return render(
    <LocaleProvider>
      <LoadEditor projectId={projectId} state={{ elements: projectElements, selectedIds }} />
    </LocaleProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.loadCases.mockResolvedValue([loadCase]);
  mocks.createLoadCase.mockResolvedValue(loadCase);
  mocks.createLoad.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe('LoadEditor', () => {
  it('saves a load against the selected beam, not the first beam', async () => {
    renderLoadEditor(['beam-2']);
    await screen.findByText('1 load cases · Inputs only');
    fireEvent.click(screen.getByRole('button', { name: 'Point' }));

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

    expect(await screen.findByRole('status')).toHaveTextContent('Point load saved');
    expect(mocks.createLoad).toHaveBeenCalledWith(projectId, expect.objectContaining({ element_id: null }));
  });

  it('reports a save error without claiming the selected beam received the load', async () => {
    mocks.loadCases.mockResolvedValue([]);
    mocks.createLoad.mockRejectedValueOnce(new Error('Load rejected'));
    renderLoadEditor(['beam-2']);
    fireEvent.click(screen.getByRole('button', { name: 'Point' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Load rejected');
    expect(screen.queryByText('Point load saved')).not.toBeInTheDocument();
    expect(mocks.createLoadCase).toHaveBeenCalledWith(projectId, { name: 'Default service case', category: 'service' });
    expect(mocks.createLoad).toHaveBeenCalledWith(projectId, expect.objectContaining({
      load_case_id: loadCase.id,
      element_id: 'beam-2',
    }));
  });
});
