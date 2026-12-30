import type { DesignSettings } from '@/types/project';
import type {
  AsceFrameClass, AsceSdc, AsceSiteClass, DissipationCapacity, HeightIrregularity, PlanIrregularity,
  RegulatoryCode, SeismicCity, SeismicDesignConfig, SeismicEvaluation, SeismicNotice, SeismicSpectrum,
  SeismicZone, SoilProfile, StructuralSystem, UseGroup,
} from '@/types/seismic';

export const NSR = 'NSR-10';
export const ASCE = 'ASCE 7 / ACI 318';
export const SOIL_PROFILES = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const SITE_CLASSES = ['A', 'B', 'BC', 'C', 'CD', 'D', 'DE', 'E', 'F'] as const;
export const USE_GROUPS = ['I', 'II', 'III', 'IV'] as const;
export const SYSTEMS = ['moment_frame', 'bearing_wall', 'combined', 'dual'] as const;
export const DISSIPATION = ['DMI', 'DMO', 'DES'] as const;
export const FRAME_CLASSES = ['OMF', 'IMF', 'SMF'] as const;

const cityRows: readonly (readonly [string, string, number, number])[] = [
  ['Bogotá D.C.', 'Bogotá D.C.', .15, .20],
  ['Medellín', 'Antioquia', .15, .20],
  ['Cali', 'Valle del Cauca', .25, .25],
  ['Barranquilla', 'Atlántico', .10, .10],
  ['Cartagena', 'Bolívar', .10, .10],
  ['Santa Marta', 'Magdalena', .15, .10],
  ['Bucaramanga', 'Santander', .25, .25],
  ['Cúcuta', 'Norte de Santander', .35, .25],
  ['Pereira', 'Risaralda', .25, .25],
  ['Manizales', 'Caldas', .25, .25],
  ['Armenia', 'Quindío', .25, .25],
  ['Pasto', 'Nariño', .25, .25],
  ['Popayán', 'Cauca', .25, .20],
  ['Ibagué', 'Tolima', .20, .20],
  ['Neiva', 'Huila', .25, .25],
  ['Villavicencio', 'Meta', .35, .30],
  ['Tunja', 'Boyacá', .20, .20],
  ['Montería', 'Córdoba', .10, .15],
];
export const COLOMBIA_CITIES = cityRows.map(([city, department, aa, av]) => ({ city, department, aa, av }));

type CityPreset = Pick<SeismicCity, 'city' | 'department' | 'aa' | 'av'>;

export function findColombianCity(value: string, cities: readonly CityPreset[] = COLOMBIA_CITIES) {
  return cities.find(({ city }) => city.localeCompare(value.trim(), 'es', { sensitivity: 'base' }) === 0);
}

export function readSeismicCities(catalog: unknown): CityPreset[] | undefined {
  if (!catalog || typeof catalog !== 'object' || !('cities' in catalog) || !Array.isArray(catalog.cities)) return;
  const cities = catalog.cities.filter((row): row is CityPreset => (
    row && typeof row.city === 'string' && typeof row.department === 'string' &&
    Number.isFinite(row.aa) && row.aa >= .05 && row.aa <= .5 &&
    Number.isFinite(row.av) && row.av >= .05 && row.av <= .5
  ));
  return cities.length ? cities.map(({ city, department, aa, av }) => ({ city, department, aa, av })) : undefined;
}

export function seismicZone(aa: number, av: number): SeismicZone {
  const max = Math.max(aa, av);
  return max <= .1 ? 'Baja' : max <= .2 ? 'Intermedia' : 'Alta';
}

const faRows = {
  A: [.8, .8, .8, .8, .8], B: [1, 1, 1, 1, 1], C: [1.2, 1.2, 1.1, 1, 1],
  D: [1.6, 1.4, 1.2, 1.1, 1], E: [2.5, 1.7, 1.2, .9, .9],
};
const fvRows = {
  A: [.8, .8, .8, .8, .8], B: [1, 1, 1, 1, 1], C: [1.7, 1.6, 1.5, 1.4, 1.3],
  D: [2.4, 2, 1.8, 1.6, 1.5], E: [3.5, 3.2, 2.8, 2.4, 2.4],
};
const bands = [.1, .2, .3, .4, .5];

function interpolate(row: number[], amplitude: number) {
  if (amplitude <= bands[0]) return row[0];
  if (amplitude >= bands[4]) return row[4];
  const i = bands.findIndex((limit) => amplitude <= limit);
  return row[i - 1] + (row[i] - row[i - 1]) * (amplitude - bands[i - 1]) / (bands[i] - bands[i - 1]);
}

export function soilFactors(profile: SoilProfile, aa: number, av: number) {
  return profile === 'F'
    ? { fa: null, fv: null }
    : { fa: interpolate(faRows[profile], aa), fv: interpolate(fvRows[profile], av) };
}

export const PLAN_FACTORS: Record<PlanIrregularity, number> = {
  '1aP': .9, '1bP': .8, '2P': .9, '3P': .9, '4P': .8, '5P': .9,
};
export const HEIGHT_FACTORS: Record<HeightIrregularity, number> = {
  '1aA': .9, '1bA': .8, '2A': .9, '3A': .9, '4A': .8, '5aA': .9, '5bA': .8,
};
const nsrSystems: Record<StructuralSystem, { r: readonly (number | null)[]; omega: number }> = {
  moment_frame: { r: [2.5, 5, 7], omega: 3 },
  bearing_wall: { r: [2.5, 4, 5], omega: 2.5 },
  combined: { r: [3, 5, 6], omega: 2.5 },
  dual: { r: [null, 5, 7], omega: 2.5 },
};
const asceSystems: Record<StructuralSystem, { r: readonly (number | null)[]; cd: readonly (number | null)[]; omega: number | null }> = {
  moment_frame: { r: [3, 5, 8], cd: [2.5, 4.5, 5.5], omega: 3 },
  bearing_wall: { r: [4, null, 5], cd: [4, null, 5], omega: 2.5 },
  combined: { r: [null, null, null], cd: [null, null, null], omega: null },
  dual: { r: [null, null, 7], cd: [null, null, 5.5], omega: 2.5 },
};

const nsrImportance: Record<UseGroup, number> = { I: 1, II: 1.1, III: 1.25, IV: 1.5 };
const asceImportance = { ...nsrImportance, II: 1 };
const siteToSoil = (site: AsceSiteClass): SoilProfile => site === 'BC' ? 'C' : site === 'CD' ? 'D' : site === 'DE' ? 'E' : site;

export function effectiveR(r0: number | null, phiA: number, phiP: number, phiR: number) {
  if (r0 === null) return { r_effective: null, r_floor_applied: false };
  const raw = r0 * phiA * phiP * phiR;
  return { r_effective: Math.max(1, raw), r_floor_applied: raw < 1 };
}

const emptySpectrum: SeismicSpectrum = { available: false, t0: null, tc_or_ts: null, tl: null, sa_max: null, points: [] };

function makeSpectrum(nsr: boolean, peak: number, decay: number, t0: number, tl: number): SeismicSpectrum {
  const tc = decay / peak;
  if (tl < tc) return emptySpectrum;
  const end = Math.max(tl * 1.16, tc * 1.3, 1);
  const periods = [...new Set([...Array.from({ length: 141 }, (_, i) => end * i / 140), t0, tc, tl])].sort((a, b) => a - b);
  return { available: true, sa_max: peak, t0, tc_or_ts: tc, tl, points: periods.map((t) => ({
    t,
    sa: !nsr && t < t0 ? peak * (.4 + .6 * t / t0) : t <= tc ? peak : t <= tl ? decay / t : decay * tl / (t * t),
  })) };
}

export function spectrumAt(spectrum: SeismicSpectrum, t: number): number | null {
  const { points } = spectrum;
  if (!spectrum.available || !points.length) return null;
  const i = points.findIndex((point) => point.t >= t);
  if (i === -1) return points[points.length - 1].sa;
  if (i === 0) return points[0].sa;
  const [left, right] = [points[i - 1], points[i]];
  return right.t === left.t ? right.sa : left.sa + (right.sa - left.sa) * (t - left.t) / (right.t - left.t);
}

export function defaultRegulatorySettings(): SeismicDesignConfig {
  return {
    design_code: NSR, structural_system: 'moment_frame', fc_mpa: 21,
    ...COLOMBIA_CITIES[0], soil_profile: 'D', fa_override: null, fv_override: null, use_group: 'I',
    dissipation_capacity: 'DES', plan_irregularities: [], height_irregularities: [], non_redundant: false,
    sds: null, sd1: null, tl_asce: null, sdc: 'D', site_class: 'D', risk_category: 'I',
    asce_frame_class: 'SMF', redundancy_rho: 1,
  };
}

export function resolveRegulatorySettings(settings: DesignSettings): SeismicDesignConfig {
  if (settings.seismic) return settings.seismic;
  const defaults = defaultRegulatorySettings();
  const asce = /asce|aci/i.test(settings.building_code ?? '');
  const zone = settings.seismic_zone?.trim().toLowerCase();
  const legacyHazard = zone === 'alta' || zone === 'high' ? .25 : zone === 'baja' || zone === 'low' ? .1 : null;
  const legacySdc = zone?.match(/^(?:sdc\s+)?([a-f])$/i)?.[1].toUpperCase() as AsceSdc | undefined;
  const fc = settings.material?.compressive_strength;
  return {
    ...defaults,
    ...(legacyHazard === null || asce ? {} : { city: null, department: null, aa: legacyHazard, av: legacyHazard }),
    design_code: asce ? ASCE : NSR,
    fc_mpa: fc != null && fc >= 17 && fc <= 100 ? fc : defaults.fc_mpa,
    sdc: asce && legacySdc ? legacySdc : defaults.sdc,
  };
}

export function applyRegulatoryToDesignSettings(
  settings: DesignSettings, config: SeismicDesignConfig, evaluation = evaluateSeismicLocal(config),
): DesignSettings {
  return {
    ...settings,
    seismic: config,
    building_code: config.design_code,
    seismic_zone: evaluation.seismic_zone ?? evaluation.sdc ?? '',
    material: { ...settings.material, compressive_strength: config.fc_mpa },
  };
}

export function switchRegulatoryCode(config: SeismicDesignConfig, nextCode: RegulatoryCode): SeismicDesignConfig {
  if (config.design_code === nextCode) return config;
  return nextCode === NSR
    ? { ...config, design_code: NSR, use_group: config.risk_category, soil_profile: siteToSoil(config.site_class),
      dissipation_capacity: DISSIPATION[FRAME_CLASSES.indexOf(config.asce_frame_class)] }
    : { ...config, design_code: ASCE, risk_category: config.use_group,
      site_class: siteToSoil(config.site_class) === config.soil_profile ? config.site_class : config.soil_profile,
      asce_frame_class: FRAME_CLASSES[DISSIPATION.indexOf(config.dissipation_capacity)] };
}

export function evaluateSeismicLocal(config: SeismicDesignConfig): SeismicEvaluation {
  const nsr = config.design_code === NSR;
  const zone = seismicZone(config.aa, config.av);
  const group = nsr ? config.use_group : config.risk_category;
  const importance = (nsr ? nsrImportance : asceImportance)[group];
  const level = nsr ? DISSIPATION.indexOf(config.dissipation_capacity) : FRAME_CLASSES.indexOf(config.asce_frame_class);
  const nsrSystem = nsrSystems[config.structural_system];
  const asceSystem = asceSystems[config.structural_system];
  const r0 = (nsr ? nsrSystem : asceSystem).r[level];
  const pp = nsr ? Math.min(1, ...config.plan_irregularities.map((key) => PLAN_FACTORS[key])) : 1;
  const pa = nsr ? Math.min(1, ...config.height_irregularities.map((key) => HEIGHT_FACTORS[key])) : 1;
  const pr = nsr && zone !== 'Baja' && level > 0 && config.non_redundant ? .75 : 1;
  const { r_effective, r_floor_applied } = effectiveR(r0, pa, pp, pr);
  const blocking_errors: SeismicNotice[] = [];
  const warnings: SeismicNotice[] = [];
  const block = (code: string, reference: string, message: string) => blocking_errors.push({ code, reference, message });
  const warn = (code: string, reference: string, message: string) => warnings.push({ code, reference, message });

  if (nsr && ((zone === 'Alta' && level < 2) || (zone === 'Intermedia' && level === 0))) {
    block('nsr_zone_dissipation', 'NSR-10 A.3', `${zone} seismic hazard does not permit ${config.dissipation_capacity} for the selected concrete system.`);
  }
  const siteStudy = nsr ? config.soil_profile === 'F' : config.site_class === 'F';
  if (siteStudy) block(nsr ? 'nsr_soil_f' : 'asce_site_f', nsr ? 'NSR-10 A.2.10' : 'ASCE 7 §11.4.8',
    'Class F requires a site response study. Automatic spectrum calculation is unavailable.');
  if (config.fc_mpa < 21 && (nsr ? level >= 1 : level === 2)) {
    block(nsr ? 'nsr_fc_minimum' : 'asce_fc_minimum', nsr ? 'NSR-10 C.21.1.4.2' : 'ACI 318-19 §18.2.5',
      `${nsr ? 'DMO/DES' : 'Special systems'} require f′c ≥ 21 MPa.`);
  }
  if (r0 === null) block('unsupported_system', nsr ? 'NSR-10 A.3' : 'ASCE 7 Table 12.2-1',
    'No factors are available for this system and detailing combination.');
  const highSdc = ['D', 'E', 'F'].includes(config.sdc);
  const frameRestricted = config.structural_system === 'moment_frame' && ((config.sdc === 'C' && level === 0) || (highSdc && level < 2));
  const wallRestricted = config.structural_system === 'bearing_wall' && highSdc && level === 0;
  if (!nsr && (frameRestricted || wallRestricted)) block('asce_sdc_frame', 'ASCE 7 Table 12.2-1',
    `${config.asce_frame_class} detailing is not permitted for this system in SDC ${config.sdc} in this workflow.`);

  if (group === 'II') warn('group_ii_importance', 'NSR-10 A.2.5 / ASCE 7 Table 1.5-2',
    'Group II: I = 1.10 in NSR-10 vs. Ie = 1.00 in ASCE 7 Risk Category II.');
  warn(nsr ? 'nsr_drift' : 'asce_drift', nsr ? 'NSR-10 A.6' : 'ASCE 7 §12.12', nsr
    ? 'Check elastic drift with R = 1, without Cd; the reference limit for concrete is 1.0%.'
    : 'Amplify displacements by Cd/Ie; the drift limit depends on the system and risk category.');
  if (nsr && config.city && findColombianCity(config.city)?.city === 'Cúcuta') {
    warn('cucuta_av', 'NSR-10 A.2.3-2 / A-4', 'Cúcuta: Av is 0.25 in Appendix A-4 and 0.30 in Table A.2.3-2. Verify the applicable source.');
  }
  if (!nsr) warn('asce_manual_source', 'ASCE 7 §11.4',
    'Enter spectrum inputs and SDC from an ASCE source. They are not inferred from Aa/Av or the mapped soil profile.');

  const factors = soilFactors(config.soil_profile, config.aa, config.av);
  const fa = nsr && !siteStudy ? config.fa_override ?? factors.fa : null;
  const fv = nsr && !siteStudy ? config.fv_override ?? factors.fv : null;
  const peak = nsr && fa !== null ? 2.5 * config.aa * fa * importance : nsr ? null : config.sds;
  const decay = nsr && fv !== null ? 1.2 * config.av * fv * importance : nsr ? null : config.sd1;
  const tl = nsr && fv !== null ? 2.4 * fv : nsr ? null : config.tl_asce;
  let spectrum = emptySpectrum;
  if (!siteStudy) {
    if (peak === null || decay === null || tl === null || peak <= 0 || decay <= 0 || tl <= 0) {
      block(nsr ? 'nsr_invalid_site_factors' : 'asce_missing_spectrum_inputs', nsr ? 'NSR-10 A.2.6' : 'ASCE 7 §11.4.5',
        nsr ? 'Enter positive site factors to calculate the spectrum.' : 'Enter positive SDS, SD1 and TL from an ASCE source.');
    } else if (tl < decay / peak) {
      block('spectrum_tl', nsr ? 'NSR-10 A.2.6' : 'ASCE 7 §11.4.5', `TL must be at least ${nsr ? 'TC' : 'TS'} to calculate the spectrum.`);
    } else {
      spectrum = makeSpectrum(nsr, peak, decay, (nsr ? .1 / .48 : .2) * decay / peak, tl);
    }
  }

  const equivalent = switchRegulatoryCode(config, nsr ? ASCE : NSR);
  return {
    design_code: config.design_code,
    edition: nsr ? 'NSR-10 · Decreto 926/2010' : 'ASCE 7-22 / ACI 318-19',
    seismic_zone: nsr ? zone : null, sdc: nsr ? null : config.sdc,
    importance_factor: importance, fa, fv, r0, phi_p: nsr ? pp : null, phi_a: nsr ? pa : null, phi_r: nsr ? pr : null,
    r_effective, r_floor_applied, omega_0: nsr ? nsrSystem.omega : asceSystem.omega, cd: nsr ? null : asceSystem.cd[level],
    spectrum,
    guardrails: { is_blocked: blocking_errors.length > 0, blocking_errors, warnings },
    dual_mapping: {
      equivalent_code: equivalent.design_code,
      use_group_or_risk_category: group,
      soil_or_site_class: nsr ? equivalent.site_class : equivalent.soil_profile,
      dissipation_or_frame_class: nsr ? equivalent.asce_frame_class : equivalent.dissipation_capacity,
      importance_factor_delta: Number(((nsr ? asceImportance : nsrImportance)[group] - importance).toFixed(2)),
    },
  };
}
