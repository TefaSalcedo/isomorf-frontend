import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api-client';
import messages from '@/messages/en.json';
import { FemWorkspace } from './fem-workspace';
import { aciCombinations, combinations, currentRun, model, previousRun, previousSummary } from './fem-workspace.fixture';

vi.mock('@/lib/api-client', () => ({
  api: {
    analysisCombinations: vi.fn(),
    analysisModel: vi.fn(),
    analysisRuns: vi.fn(),
    analysisRun: vi.fn(),
    runAnalysis: vi.fn(),
  },
}));

function mount(options: { readOnly?: boolean; flushPendingSave?: () => Promise<boolean>; buildingCode?: string } = {}) {
  const flushPendingSave = options.flushPendingSave ?? vi.fn().mockResolvedValue(true);
  const workspace = (buildingCode?: string) => (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <FemWorkspace projectId="project-1" revision={12} buildingCode={buildingCode} readOnly={options.readOnly ?? false} flushPendingSave={flushPendingSave} />
    </NextIntlClientProvider>
  );
  const view = render(workspace(options.buildingCode));
  return Object.assign(userEvent.setup(), { setBuildingCode: (code: string) => view.rerender(workspace(code)) });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.analysisCombinations).mockResolvedValue(combinations);
  vi.mocked(api.analysisModel).mockResolvedValue(model);
  vi.mocked(api.analysisRuns).mockResolvedValue([previousSummary]);
  vi.mocked(api.analysisRun).mockResolvedValue(previousRun);
  vi.mocked(api.runAnalysis).mockResolvedValue(currentRun);
});

afterEach(cleanup);

describe('FEM workspace', () => {
  it('tracks the project design code until the user explicitly selects one', async () => {
    const user = mount({ buildingCode: 'NSR-10' });
    const selector = screen.getByLabelText('Design code');
    expect(selector).toHaveValue('NSR-10');
    user.setBuildingCode('ACI-318');
    expect(selector).toHaveValue('ACI-318');
    expect(api.analysisCombinations).toHaveBeenLastCalledWith('project-1', 'ACI-318');
    await user.selectOptions(selector, 'NSR-10');
    user.setBuildingCode('NSR-10');
    user.setBuildingCode('ACI-318');
    expect(selector).toHaveValue('NSR-10');
    await user.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(api.runAnalysis).toHaveBeenCalledWith('project-1', { design_code: 'NSR-10' });
  });

  it('loads the saved model and updates combinations when the code changes', async () => {
    const user = mount();
    expect(await screen.findByText('4 nodes · 3 frame members')).toBeInTheDocument();
    expect(await screen.findByText('1.2 × D · 1.6 × L · 0.5 × S')).toBeInTheDocument();
    expect(api.analysisCombinations).toHaveBeenCalledWith('project-1', 'NSR-10');
    vi.mocked(api.analysisCombinations).mockResolvedValue(aciCombinations);
    await user.selectOptions(screen.getByLabelText('Design code'), 'ACI-318');
    expect(await screen.findByText('1.2 × D · 1.6 × L · 0.3 × S')).toBeInTheDocument();
    expect(screen.queryByText('NSR-10 B.2.4-2')).not.toBeInTheDocument();
    expect(api.analysisCombinations).toHaveBeenLastCalledWith('project-1', 'ACI-318');
    expect(api.analysisModel).toHaveBeenLastCalledWith('project-1', { design_code: 'ACI-318' });
  });

  it('flushes project changes before displaying a run and switches result combinations', async () => {
    let finishSave!: (saved: boolean) => void;
    const user = mount({ flushPendingSave: () => new Promise((resolve) => { finishSave = resolve; }) });
    await user.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(api.runAnalysis).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Running…' })).toBeDisabled();
    finishSave(true);
    expect(await screen.findByRole('table', { name: 'Nodal displacements' })).toBeInTheDocument();
    expect(api.runAnalysis).toHaveBeenCalledWith('project-1', { design_code: 'NSR-10' });
    const reactions = within(screen.getByRole('table', { name: 'Support reactions' }));
    expect(reactions.getAllByText('338.68978')).toHaveLength(2);
    const beam = model.members.find(({ element_type }) => element_type === 'beam')!;
    await user.selectOptions(screen.getByLabelText('Result member'), beam.element_id);
    const forces = within(screen.getByRole('table', { name: 'Member forces and deflection by station' }));
    expect(forces.getByText('324.70942')).toBeInTheDocument();
    expect(forces.getByRole('columnheader', { name: 'Chord-relative deflection (mm)' })).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Member extrema and peak deflections' })).getByText('233.24253')).toBeInTheDocument();
    const checks = within(screen.getByRole('table', { name: 'NSR-10 Título C design checks' }));
    expect(checks.getAllByText('Fail')).toHaveLength(2);
    expect(checks.getByText('Pass')).toBeInTheDocument();
    expect(screen.getByText('Maximum DCR').nextElementSibling).toHaveTextContent('1.1782661');
    expect(screen.getByText('Failing members').nextElementSibling).toHaveTextContent('4b940eb1');
    expect(screen.getByText('Governing combination').nextElementSibling).toHaveTextContent('U2');

    const selector = screen.getByLabelText('Result combination');
    expect(selector).toHaveValue('U2');
    await user.selectOptions(selector, 'S-L');
    expect(within(screen.getByRole('table', { name: 'Nodal displacements' })).getByText('0.000055429352')).toBeInTheDocument();
    expect(reactions.getAllByText('195')).toHaveLength(2);
  });

  it('reports a save failure without starting analysis', async () => {
    const user = mount({ flushPendingSave: async () => false });
    await user.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The analysis was not started.');
    expect(api.runAnalysis).not.toHaveBeenCalled();
  });

  it('lets viewers open saved run details even without combination results', async () => {
    vi.mocked(api.analysisRun).mockResolvedValue({ ...previousRun, results: { ...previousRun.results, combinations: [] } });
    const user = mount({ readOnly: true });
    expect(screen.getByRole('button', { name: 'Run analysis' })).toBeDisabled();
    await user.click(await screen.findByRole('button', { name: /ACI-318 · Revision 1/ }));
    expect(await screen.findByRole('table', { name: 'ACI 318-19 design checks' })).toBeInTheDocument();
    const checks = within(screen.getByRole('table', { name: 'ACI 318-19 design checks' }));
    expect(checks.getByRole('cell', { name: 'U2' })).toBeInTheDocument();
    expect(screen.getByLabelText('Result combination')).toHaveValue('U2');
    expect(screen.getByText('No combination results were returned for this run.')).toBeInTheDocument();
    expect(api.analysisRun).toHaveBeenCalledWith('project-1', previousSummary.id);
  });

  it('keeps the saved run governing combination when only other solver results are available', async () => {
    const { id, project_id, document_revision, design_code, status, summary, created_at } = currentRun;
    vi.mocked(api.analysisRuns).mockResolvedValue([{ id, project_id, document_revision, design_code, status, summary, created_at }]);
    vi.mocked(api.analysisRun).mockResolvedValue({
      ...currentRun,
      results: {
        ...currentRun.results,
        combinations: currentRun.results.combinations.filter(({ combination }) => combination.id === 'S-L'),
      },
    });
    const user = mount();
    await user.click(await screen.findByRole('button', { name: /NSR-10 · Revision 1/ }));
    expect(screen.getByText('Governing combination').nextElementSibling).toHaveTextContent('U2');
    const selector = screen.getByLabelText('Result combination');
    expect(within(selector).getAllByRole('option').map((option) => option.textContent)).toEqual(['S-L', 'U2']);
    expect(selector).toHaveValue('S-L');
    expect(screen.getByRole('table', { name: 'Nodal displacements' })).toBeInTheDocument();
    await user.selectOptions(selector, 'U2');
    expect(screen.getByText('No combination results were returned for this run.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Nodal displacements' })).not.toBeInTheDocument();
  });

  it('shows errors and empty states and retries previews', async () => {
    vi.mocked(api.analysisCombinations).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue([]);
    vi.mocked(api.analysisModel).mockRejectedValue(new Error('Unavailable'));
    vi.mocked(api.analysisRuns).mockResolvedValue([]);
    const user = mount();
    expect(await screen.findAllByRole('alert')).toHaveLength(2);
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('Try refreshing.');
    expect(screen.getByText('No analysis runs have been saved.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(screen.getByText('No load combinations are available for this code.')).toBeInTheDocument());
  });
});
