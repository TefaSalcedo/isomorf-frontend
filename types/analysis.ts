/** Wire contract from backend app/schemas/analysis.py, analysis_service.py, and structural solver/checks. */
export type AnalysisDesignCode = 'NSR-10' | 'ACI-318';
type CoordinateUnit = 'm' | 'cm' | 'mm';
type Support = 'fixed' | 'pinned' | 'roller' | 'roller_x' | 'free';
type MemberType = 'beam' | 'column' | 'grade_beam' | 'joist' | 'brace';
type LoadCategory = 'D' | 'L' | 'S' | 'W' | 'E' | 'Ev';

export type AnalysisCombination = {
  id: string;
  kind: 'ultimate' | 'service';
  factors: Partial<Record<LoadCategory, number>>;
  reference: string;
};

export type AnalysisModelQuery = {
  design_code?: AnalysisDesignCode;
  coordinate_unit?: CoordinateUnit;
  node_merge_tolerance_m?: number;
  use_cracked_sections?: boolean;
  include_self_weight?: boolean;
};

export type AnalysisRunRequest = Omit<AnalysisModelQuery, 'coordinate_unit'> & {
  coordinate_unit?: CoordinateUnit | null;
  support_overrides?: { node_id: string; support: Support }[];
};

type AnalyticalMember = {
  element_id: string;
  element_type: MemberType;
  start_node_id: string;
  end_node_id: string;
  length_m: number;
  material_ref: string;
  section_ref: string;
  shape: 'rectangular' | 'circular';
  b_m: number;
  h_m: number;
  area_m2: number;
  gross_inertia_m4: number;
  inertia_m4: number;
  fc_mpa: number;
  ec_mpa: number;
  density_kg_m3: number;
  fy_mpa: number;
  fyt_mpa: number;
  effective_depth_mm: number;
  reinforcement_layers: { depth_mm: number; area_mm2: number }[];
};

type AnalyticalLoad = {
  load_id: string | null;
  load_case_id: string | null;
  category: LoadCategory;
  kind: 'distributed' | 'point' | 'nodal';
  element_id: string | null;
  node_id: string | null;
  x: number;
  y: number;
  moment_knm: number;
  position_m: number | null;
};

export type AnalyticalModel = {
  project_id: string;
  document_revision: number;
  coordinate_unit: CoordinateUnit;
  nodes: { id: string; x_m: number; y_m: number; support: Support }[];
  members: AnalyticalMember[];
  loads: AnalyticalLoad[];
  notes: string[];
};

type NodalDisplacement = { ux_m: number; uy_m: number; rz_rad: number };
type Reaction = { fx_kn: number; fy_kn: number; mz_knm: number };

type MemberStation = {
  x_m: number;
  side: string;
  axial_kn: number;
  shear_kn: number;
  moment_knm: number;
  transverse_deflection_mm: number;
  chord_relative_deflection_mm: number;
};

type MemberExtremum = 'max_moment' | 'min_moment' | 'max_shear' | 'max_axial' | 'max_tension' | 'max_compression'
  | 'max_transverse_deflection' | 'max_chord_relative_deflection';

type CombinationResults = {
  combination: AnalysisCombination;
  displacements: Record<string, NodalDisplacement>;
  reactions: Record<string, Reaction>;
  equilibrium_residual: Reaction;
  members: {
    element_id: string;
    end_forces: Record<'N1' | 'V1' | 'M1' | 'N2' | 'V2' | 'M2', number>;
    extrema: Record<MemberExtremum, MemberStation>;
    critical_stations: MemberStation[];
  }[];
};

type FlexureCheck = {
  combination: string | null;
  phi: number;
  mu_knm: number;
  as_req_mm2: number | null;
  as_min_mm2: number;
  as_design_mm2: number | null;
  as_max_mm2: number;
  as_tension_controlled_max_mm2: number;
  phi_mn_max_knm: number;
  flexure_dcr: number;
};

type ShearCheck = {
  combination: string | null;
  phi: number;
  vu_kn: number;
  nu_kn: number;
  vc_kn: number;
  vs_max_kn: number;
  phi_vn_max_kn: number;
  vs_req_kn: number;
  av_over_s_req_mm2_per_mm: number;
  av_over_s_min_mm2_per_mm: number;
  shear_dcr: number;
  concrete_branch: string;
};

type PmCheck = { verified: false } | {
  verified: true;
  combination: string | null;
  phi: number;
  alpha: number;
  pu_kn: number;
  mu_knm: number;
  rho_g: number;
  phi_pn_max_kn: number;
  phi_pn_tension_kn: number;
  phi_mn_at_pu_knm: number;
  rho_dcr: number;
  pm_dcr: number;
};

export type ConcreteCheck = {
  element_id: string;
  code_references: string[];
  passed: boolean;
  governing_dcr: number;
  notes: string[];
  details: {
    fc_mpa: number;
    ec_mpa: number;
    beta1: number;
    shear: ShearCheck;
  } & ({
    flexure: { positive: FlexureCheck; negative: FlexureCheck };
    service_deflection: {
      immediate_live_mm: number;
      live_limit_mm: number;
      live_dcr: number;
      immediate_total_mm: number;
      total_limit_checked: false;
      note: string;
    };
  } | { pm_interaction: PmCheck });
};

type AnalysisResults = {
  combinations: CombinationResults[];
  concrete_checks: ConcreteCheck[];
  sign_conventions: { end_forces: string; stations: string };
};

export type AnalysisRunSummary = {
  id: string;
  project_id: string;
  document_revision: number;
  design_code: AnalysisDesignCode;
  status: string;
  summary: {
    node_count: number;
    member_count: number;
    combination_count: number;
    passed: boolean;
    governing_dcr: number;
    notes: string[];
  };
  created_at: string;
};

export type AnalysisRun = AnalysisRunSummary & {
  analytical_model: AnalyticalModel;
  results: AnalysisResults;
};
