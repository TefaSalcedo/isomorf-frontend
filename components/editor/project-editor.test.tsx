import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { ProjectEditor } from './project-editor';

vi.mock('@/lib/api-client', () => ({
  api: {
    materials: vi.fn().mockResolvedValue([]),
    sections: vi.fn().mockResolvedValue([]),
    catalogPresets: vi.fn().mockResolvedValue({ materials: [], sections: [] }),
    blocks: vi.fn().mockResolvedValue([]),
    analysisCombinations: vi.fn().mockResolvedValue([]),
    analysisModel: vi.fn().mockResolvedValue(null),
    analysisRuns: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock('@/hooks/use-media-query', () => ({ useIsCompact: () => false }));
vi.mock('./canvas-stage', () => ({ CanvasStage: () => null }));
vi.mock('./command-palette', () => ({
  CommandPalette: ({ open }: { open: boolean }) => open ? <div data-testid="command-palette" /> : null,
}));

afterEach(cleanup);

it('lets native FEM selectors handle letter keys without opening the editor palette', async () => {
  render(
    <LocaleProvider>
      <ProjectEditor initialProject={{
        id: 'p1', public_id: 'P1', name: 'Portal', description: '', design_settings: {},
        created_at: '', updated_at: '',
      }} />
    </LocaleProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'FEM', exact: true }));
  await screen.findByText('No load combinations are available for this code.');
  const selector = screen.getByLabelText('Design code');
  selector.focus();
  expect(fireEvent.keyDown(selector, { key: 'a' })).toBe(true);
  expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument();
  selector.blur();
  fireEvent.keyDown(document.body, { key: 'a' });
  expect(screen.getByTestId('command-palette')).toBeInTheDocument();
});
