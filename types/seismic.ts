export type RegulatoryCode = 'NSR-10' | 'ASCE 7 / ACI 318';
export type SeismicZone = 'Baja' | 'Intermedia' | 'Alta';
export type SoilProfile = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type AsceSdc = SoilProfile;
export type AsceSiteClass = SoilProfile | 'BC' | 'CD' | 'DE';
export type UseGroup = 'I' | 'II' | 'III' | 'IV';
export type StructuralSystem = 'moment_frame' | 'bearing_wall' | 'combined' | 'dual';
export type DissipationCapacity = 'DMI' | 'DMO' | 'DES';
export type AsceFrameClass = 'OMF' | 'IMF' | 'SMF';
export type PlanIrregularity = '1aP' | '1bP' | '2P' | '3P' | '4P' | '5P';
export type HeightIrregularity = '1aA' | '1bA' | '2A' | '3A' | '4A' | '5aA' | '5bA';

export type SeismicDesignConfig = {
  design_code: RegulatoryCode;
  structural_system: StructuralSystem;
  fc_mpa: number;
  city: string | null;
  department: string | null;
  aa: number;
  av: number;
  soil_profile: SoilProfile;
  fa_override: number | null;
  fv_override: number | null;
  use_group: UseGroup;
  dissipation_capacity: DissipationCapacity;
  plan_irregularities: PlanIrregularity[];
  height_irregularities: HeightIrregularity[];
  non_redundant: boolean;
  sds: number | null;
  sd1: number | null;
  tl_asce: number | null;
  sdc: AsceSdc;
  site_class: AsceSiteClass;
  risk_category: UseGroup;
  asce_frame_class: AsceFrameClass;
  redundancy_rho: number;
};

export type SeismicCity = {
  city: string;
  department: string;
  aa: number;
  av: number;
};

export type SeismicNotice = { code: string; reference: string; message: string };
export type SpectrumPoint = { t: number; sa: number };
export type SeismicSpectrum = {
  available: boolean;
  t0: number | null;
  tc_or_ts: number | null;
  tl: number | null;
  sa_max: number | null;
  points: SpectrumPoint[];
};

export type SeismicEvaluation = {
  design_code: RegulatoryCode;
  edition: string;
  seismic_zone: SeismicZone | null;
  sdc: AsceSdc | null;
  importance_factor: number;
  fa: number | null;
  fv: number | null;
  r0: number | null;
  phi_p: number;
  phi_a: number;
  phi_r: number;
  r_effective: number | null;
  r_floor_applied: boolean;
  omega_0: number | null;
  cd: number | null;
  spectrum: SeismicSpectrum;
  guardrails: { is_blocked: boolean; blocking_errors: SeismicNotice[]; warnings: SeismicNotice[] };
  dual_mapping: {
    equivalent_code: RegulatoryCode;
    use_group_or_risk_category: UseGroup;
    soil_or_site_class: string;
    dissipation_or_frame_class: string;
    importance_factor_delta: number;
  };
};

export type ProjectSeismic = { config: SeismicDesignConfig; evaluation: SeismicEvaluation };
