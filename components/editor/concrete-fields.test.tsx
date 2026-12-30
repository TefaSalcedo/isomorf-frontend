import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import type { ElementType, ProjectElement } from '@/types/project';
import { ConcreteFields } from './concrete-fields';

afterEach(cleanup);

function renderFields(type: ElementType, properties: Record<string, unknown> = {}) {
  const element = { id: 'element', element_type: type, properties } as ProjectElement;
  const onChange = vi.fn();
  render(<LocaleProvider><ConcreteFields element={element} onChange={onChange} /></LocaleProvider>);
  return onChange;
}

describe('ConcreteFields', () => {
  it.each([
    ['joist', 'Web width bw (mm)', 'width_bw', 100],
    ['wall', 'Wall thickness tw (mm)', 'thickness_tw', 100],
    ['stair', 'Throat thickness tg (mm)', 'throat_thickness_tg', 120],
  ] as const)('enforces the %s minimum on empty legacy properties', (type, label, key, min) => {
    const onChange = renderFields(type);
    const input = screen.getByRole('spinbutton', { name: label });
    expect(input).toHaveValue(null);
    fireEvent.change(input, { target: { value: String(min - 1) } });
    expect(screen.getByRole('alert')).toHaveTextContent(`Minimum: ${min}`);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: String(min) } });
    expect(onChange).toHaveBeenCalledWith({ [key]: min });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ [key]: undefined });
  });

  it('edits only valid structured geometry and shared concrete fields', () => {
    const onChange = renderFields('mat_foundation');
    const input = screen.getByRole('textbox', { name: 'Contour (JSON)' });
    fireEvent.change(input, { target: { value: '[1,2]' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a JSON object');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '{"points":[{"x":1,"y":2}]}' } });
    expect(onChange).toHaveBeenCalledWith({ contour: { points: [{ x: 1, y: 2 }] } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Cover (mm)' }), { target: { value: '35' } });
    expect(onChange).toHaveBeenLastCalledWith({ cover_mm: 35 });
  });

  it.each([
    ['beam', /Concrete strength/, 'fc_mpa', 30, { fc: 30, fy: 500, cover: 0.025 }],
    ['column', /Steel yield strength/, 'fy_mpa', 450, { fc: 28, fy: 450, cover: 0.025 }],
    ['grade_beam', /Cover/, 'cover_mm', 45, { fc: 28, fy: 500, cover: 0.045 }],
  ] as const)('keeps the %s design parameters in sync', (type, name, key, value, concrete) => {
    const onChange = renderFields(type, { concrete: { fc: 28, fy: 500, cover: 0.025 } });
    const input = screen.getByRole('spinbutton', { name });
    fireEvent.change(input, { target: { value: '0' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: String(value) } });
    expect(onChange).toHaveBeenLastCalledWith({ [key]: value, concrete });
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ [key]: undefined });
  });

  it('uses the design defaults when a legacy beam has no concrete values', () => {
    const onChange = renderFields('beam');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Cover (mm)' }), { target: { value: '35' } });
    expect(onChange).toHaveBeenLastCalledWith({ cover_mm: 35, concrete: { fc: 21, fy: 420, cover: 0.035 } });
  });
});
