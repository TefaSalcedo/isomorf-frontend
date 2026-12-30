import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api-client';
import messages from '@/messages/en.json';
import { FemWorkspace } from './fem-workspace';
import { combinations, currentRun, model, previousRun } from './fem-workspace.fixture';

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
  vi.mocked(api.analysisRuns).mockResolvedValue([previousRun]);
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
    expect(await screen.findByText('1.2 × D · 1.6 × L')).toBeInTheDocument();
    expect(api.analysisCombinations).toHaveBeenCalledWith('project-1', 'NSR-10');
    vi.mocked(api.analysisCombinations).mockResolvedValue([{ id: 'ACI-S1', factors: { L: 1 } }]);
    await user.selectOptions(screen.getByLabelText('Design code'), 'ACI-318');
    expect(await screen.findByText('ACI-S1')).toBeInTheDocument();
    expect(screen.queryByText('Gravity strength')).not.toBeInTheDocument();
    expect(api.analysisCombinations).toHaveBeenLastCalledWith('project-1', 'ACI-318');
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
    expect(screen.getByRole('table', { name: 'Support reactions' })).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Member forces and deflection by station' })).getByText('43.8')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Interior maxima and peak deflection' })).getByText('63.4')).toBeInTheDocument();
    const checks = within(screen.getByRole('table', { name: 'NSR-10 Título C design checks' }));
    expect(checks.getByText('Fail')).toBeInTheDocument();
    expect(checks.getAllByText('Pass')).toHaveLength(4);
    expect(screen.getByText('Maximum DCR').nextElementSibling).toHaveTextContent('1.14');
    expect(screen.getByText('Failing members').nextElementSibling).toHaveTextContent('B-01');

    const selector = screen.getByLabelText('Result combination');
    expect(selector).toHaveValue('U2');
    await user.selectOptions(selector, 'S1');
    expect(within(screen.getByRole('table', { name: 'Nodal displacements' })).getByText('0.00028')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Support reactions' })).not.toBeInTheDocument();
  });

  it('reports a save failure without starting analysis', async () => {
    const user = mount({ flushPendingSave: async () => false });
    await user.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The analysis was not started.');
    expect(api.runAnalysis).not.toHaveBeenCalled();
  });

  it('lets viewers open saved run details even without combination results', async () => {
    const user = mount({ readOnly: true });
    expect(screen.getByRole('button', { name: 'Run analysis' })).toBeDisabled();
    await user.click(await screen.findByRole('button', { name: /ACI-318 · Revision 11/ }));
    expect(await screen.findByRole('table', { name: 'ACI 318-19 design checks' })).toBeInTheDocument();
    expect(screen.getByText('No combination results were returned for this run.')).toBeInTheDocument();
    expect(api.analysisRun).toHaveBeenCalledWith('project-1', 'run-11');
  });

  it('shows errors and empty states and retries previews', async () => {
    vi.mocked(api.analysisCombinations).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue(null);
    vi.mocked(api.analysisModel).mockResolvedValue(null);
    vi.mocked(api.analysisRuns).mockResolvedValue([]);
    const user = mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Try refreshing.');
    expect(screen.getByText('No saved analytical model is available.')).toBeInTheDocument();
    expect(screen.getByText('No analysis runs have been saved.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(screen.getByText('No load combinations are available for this code.')).toBeInTheDocument());
  });
});
