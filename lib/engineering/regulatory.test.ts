import { describe, expect, it } from 'vitest';
import { defaultDesignSettings } from '@/lib/editor/elements';
import type { SeismicDesignConfig } from '@/types/seismic';
import {
  ASCE, COLOMBIA_CITIES, NSR, applyRegulatoryToDesignSettings, defaultRegulatorySettings, effectiveR,
  evaluateSeismicLocal, findColombianCity, readSeismicCities, resolveRegulatorySettings, seismicZone, soilFactors,
  spectrumAt, switchRegulatoryCode,
} from './regulatory';

const evaluate = (patch: Partial<SeismicDesignConfig> = {}) => evaluateSeismicLocal({ ...defaultRegulatorySettings(), ...patch });
const asce = { design_code: ASCE, sds: .75, sd1: .36, tl_asce: 8 } as const;
const blocks = (patch: Partial<SeismicDesignConfig>) => evaluate(patch).guardrails.blocking_errors.map(({ code }) => code);

describe('city and soil inputs', () => {
  it('looks up Appendix A-4 presets by name without requiring accents or case', () => {
    expect(COLOMBIA_CITIES).toHaveLength(18);
    expect(findColombianCity(' cucuta ')).toEqual({ city: 'Cúcuta', department: 'Norte de Santander', aa: .35, av: .25 });
    expect(findColombianCity('')).toBeUndefined();
    expect(findColombianCity('Unknown')).toBeUndefined();
    expect(evaluate({ city: 'Cúcuta' }).guardrails.warnings).toContainEqual(expect.objectContaining({ code: 'cucuta_av' }));
  });

  it('accepts valid catalog rows and falls back for absent or malformed data', () => {
    const [bogota] = COLOMBIA_CITIES;
    expect(readSeismicCities({ cities: [{ ...bogota, seismic_zone: 'Intermedia', note: null }, { ...bogota, aa: .8 }, null] })).toEqual([bogota]);
    expect(readSeismicCities({ cities: [] })).toBeUndefined();
    expect(readSeismicCities(null)).toBeUndefined();
    expect(readSeismicCities({ cities: 'invalid' })).toBeUndefined();
  });

  it('interpolates Fa/Fv, clamps to tabulated extremes, and accepts microzonation factors', () => {
    const { fa, fv } = soilFactors('D', .15, .25);
    expect(fa).toBeCloseTo(1.5);
    expect(fv).toBeCloseTo(1.9);
    expect(soilFactors('E', .05, .5)).toEqual({ fa: 2.5, fv: 2.4 });
    expect(soilFactors('F', .2, .2)).toEqual({ fa: null, fv: null });
    expect(evaluate({ fa_override: 1.25, fv_override: 2.2 })).toMatchObject({ fa: 1.25, fv: 2.2 });
    expect(blocks({ fa_override: 0 })).toContain('nsr_invalid_site_factors');
  });

  it('uses the larger of Aa and Av to classify threat, including thresholds', () => {
    expect(seismicZone(.05, .1)).toBe('Baja');
    expect(seismicZone(.2, .1)).toBe('Intermedia');
    expect(seismicZone(.2, .21)).toBe('Alta');
  });
});

describe('elastic spectrum and structural factors', () => {
  it('uses the NSR-10 design plateau and both decay branches', () => {
    const { spectrum } = evaluate({ soil_profile: 'B', aa: .2, av: .25, use_group: 'II' });
    expect(spectrum.t0).toBeCloseTo(.125);
    expect(spectrum.tc_or_ts).toBeCloseTo(.6);
    expect(spectrum.tl).toBeCloseTo(2.4);
    expect(spectrumAt(spectrum, 0)).toBeCloseTo(.55);
    expect(spectrumAt(spectrum, .6)).toBeCloseTo(.55);
    expect(spectrumAt(spectrum, 1.2)).toBeCloseTo(.275, 4);
    expect(spectrumAt(spectrum, 2.7)).toBeCloseTo(.33 * 2.4 / 2.7 ** 2, 4);
  });

  it('uses the ASCE ramp, plateau and independent spectrum inputs', () => {
    const { spectrum, importance_factor, r0, r_effective, cd, omega_0, phi_p, phi_a, phi_r } = evaluate({ ...asce, risk_category: 'IV', redundancy_rho: 1.3 });
    expect(spectrum.t0).toBeCloseTo(.096);
    expect(spectrum.tc_or_ts).toBeCloseTo(.48);
    expect(spectrumAt(spectrum, 0)).toBeCloseTo(.3);
    expect(spectrumAt(spectrum, .048)).toBeCloseTo(.525);
    expect(spectrumAt(spectrum, .48)).toBeCloseTo(.75);
    expect(spectrumAt(spectrum, 1)).toBeCloseTo(.36, 3);
    expect(spectrumAt(spectrum, 8.5)).toBeCloseTo(.36 * 8 / 8.5 ** 2, 4);
    expect([importance_factor, r0, r_effective, cd, omega_0]).toEqual([1.5, 8, 8, 5.5, 3]);
    expect([phi_p, phi_a, phi_r]).toEqual([null, null, null]);
  });

  it('takes the governing irregularity in each direction and applies the R floor', () => {
    const evaluated = evaluate({ plan_irregularities: ['1aP', '1bP'], height_irregularities: ['1aA', '4A'], non_redundant: true });
    expect(evaluated).toMatchObject({ r0: 7, phi_p: .8, phi_a: .8, phi_r: .75, r_floor_applied: false });
    expect(evaluated.r_effective).toBeCloseTo(3.36);
    expect(evaluate({ aa: .1, av: .1, non_redundant: true }).phi_r).toBe(1);
    expect(evaluate({ dissipation_capacity: 'DMI', non_redundant: true }).phi_r).toBe(1);
    expect(effectiveR(1.5, .8, .8, .75)).toEqual({ r_effective: 1, r_floor_applied: true });
    expect(effectiveR(null, .8, .8, .75)).toEqual({ r_effective: null, r_floor_applied: false });
  });
});

describe('guardrails', () => {
  it.each<Partial<SeismicDesignConfig>>([
    { aa: .25, dissipation_capacity: 'DMI' }, { av: .25, dissipation_capacity: 'DMO' }, { dissipation_capacity: 'DMI' },
  ])('blocks disallowed NSR-10 hazard/detailing combinations %o', (patch) => {
    expect(blocks(patch)).toContain('nsr_zone_dissipation');
  });

  it.each([['C', 'OMF'], ['D', 'OMF'], ['E', 'IMF'], ['F', 'IMF']] as const)('blocks unsupported SDC %s / %s', (sdc, asce_frame_class) => {
    expect(blocks({ ...asce, sdc, asce_frame_class })).toContain('asce_sdc_frame');
  });

  it('permits ordinary bearing walls only in SDC A through C', () => {
    const wall = { ...asce, structural_system: 'bearing_wall', asce_frame_class: 'OMF' } as const;
    for (const sdc of ['A', 'B', 'C'] as const) expect(blocks({ ...wall, sdc })).toEqual([]);
    for (const sdc of ['D', 'E', 'F'] as const) expect(blocks({ ...wall, sdc })).toContain('asce_sdc_frame');
    expect(blocks({ ...wall, sdc: 'F', asce_frame_class: 'SMF' })).toEqual([]);
  });

  it('requires a site study instead of producing a spectrum for F', () => {
    const nsr = evaluate({ soil_profile: 'F', fa_override: 1.25 });
    const us = evaluate({ ...asce, site_class: 'F' });
    expect(nsr.fa).toBeNull();
    expect(nsr.fv).toBeNull();
    expect(nsr.guardrails.blocking_errors[0].code).toBe('nsr_soil_f');
    expect(us.guardrails.blocking_errors[0].code).toBe('asce_site_f');
    for (const { spectrum } of [nsr, us]) {
      expect(spectrum).toEqual({ available: false, t0: null, tc_or_ts: null, tl: null, sa_max: null, points: [] });
      expect(spectrumAt(spectrum, .5)).toBeNull();
    }
  });

  it('enforces the applicable concrete minimum and system combinations', () => {
    expect(blocks({ fc_mpa: 20, dissipation_capacity: 'DMO' })).toContain('nsr_fc_minimum');
    expect(blocks({ fc_mpa: 20, dissipation_capacity: 'DES' })).toContain('nsr_fc_minimum');
    expect(blocks({ ...asce, fc_mpa: 20 })).toContain('asce_fc_minimum');
    expect(blocks({ fc_mpa: 21 })).toEqual([]);
    expect(blocks({ ...asce, sdc: 'C', asce_frame_class: 'IMF', fc_mpa: 20 })).toEqual([]);
    expect(blocks({ structural_system: 'dual', dissipation_capacity: 'DMI' })).toContain('unsupported_system');
    expect(blocks({ ...asce, structural_system: 'combined' })).toContain('unsupported_system');
  });

  it('prevents spectra with missing or inconsistent inputs', () => {
    expect(blocks({ design_code: ASCE })).toContain('asce_missing_spectrum_inputs');
    expect(blocks({ ...asce, tl_asce: .1 })).toContain('spectrum_tl');
    expect(blocks({ aa: .05, av: .5, fa_override: .5 })).toContain('spectrum_tl');
    expect(evaluate({ ...asce, tl_asce: .48 }).spectrum.available).toBe(true);
  });
});

describe('wire configuration and backward compatibility', () => {
  it('hydrates legacy labels without changing other defaults or saved fields', () => {
    const legacy = { ...defaultDesignSettings(), building_code: 'ASCE 7-16', seismic_zone: 'SDC C', hail_zone: 'test', material: { density: 2400, compressive_strength: 28 } };
    const config = resolveRegulatorySettings(legacy);
    expect(config).toMatchObject({ design_code: ASCE, fc_mpa: 28, sdc: 'C', sds: null });
    expect(legacy.building_code).toBe('ASCE 7-16');
    expect(resolveRegulatorySettings({ seismic_zone: 'Alta' })).toMatchObject({ city: null, aa: .25, av: .25 });
    expect(resolveRegulatorySettings({})).toMatchObject({ design_code: NSR, fc_mpa: 21 });
    const saved = applyRegulatoryToDesignSettings(legacy, { ...config, fc_mpa: 35 });
    expect(saved).toMatchObject({ building_code: ASCE, seismic_zone: 'C', hail_zone: 'test', material: { compressive_strength: 35, density: 2400 } });
    expect(saved.seismic).toBe(resolveRegulatorySettings(saved));
    expect(saved).not.toHaveProperty('regulatory');
  });

  it('maps occupancy, soil and detailing both ways without inventing hazard parameters', () => {
    const nsr = { ...defaultRegulatorySettings(), use_group: 'II', soil_profile: 'C', dissipation_capacity: 'DMO', site_class: 'BC' } as const;
    const mapped = switchRegulatoryCode(nsr, ASCE);
    expect(mapped).toMatchObject({ risk_category: 'II', site_class: 'BC', asce_frame_class: 'IMF', sds: null, aa: nsr.aa });
    expect(switchRegulatoryCode(mapped, NSR)).toEqual({ ...nsr, risk_category: 'II', asce_frame_class: 'IMF' });
    expect(switchRegulatoryCode(nsr, NSR)).toBe(nsr);
    expect(evaluateSeismicLocal(nsr).dual_mapping).toEqual({
      equivalent_code: ASCE, use_group_or_risk_category: 'II', soil_or_site_class: 'BC',
      dissipation_or_frame_class: 'IMF', importance_factor_delta: -.1,
    });
    expect(evaluateSeismicLocal(mapped).dual_mapping.importance_factor_delta).toBe(.1);
    expect(evaluateSeismicLocal(mapped).guardrails.warnings.map(({ code }) => code)).toContain('group_ii_importance');
  });
});
