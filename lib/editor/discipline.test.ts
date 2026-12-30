import { describe, expect, it } from 'vitest';
import { disciplineForType, disciplineIncludes } from './discipline';
import { defaultLayerFor } from './layers';

describe('mat foundation discipline', () => {
  it('includes mats in the Structure and Unified views on the default structure layer', () => {
    const discipline = disciplineForType('mat_foundation');
    expect(discipline).toBe('structure');
    expect(defaultLayerFor('mat_foundation')).toBe('structure');
    expect(disciplineIncludes('architecture', discipline)).toBe(false);
    expect(disciplineIncludes('unified', discipline)).toBe(true);
    expect(disciplineIncludes('structure', discipline)).toBe(true);
  });
});
