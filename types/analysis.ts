/**
 * v1 wire assumptions where the backend note does not specify JSON shape:
 * - Combinations and run history are arrays. Combinations have an id, optional
 *   name, and factors keyed by load case. Model nodes and members are arrays.
 * - Results are grouped in a combinations map keyed by combination ID.
 *   Each entry has arrays of nodal displacements, reactions, and member forces.
 *   Stations use x_m; maxima pair a signed value with its position. Deflection
 *   is in metres. Code checks are grouped in a map keyed by element_id.
 * - failing_members is a list of element IDs; summaries/results may be absent
 *   on unsuccessful runs. POST uses combination_ids and support_overrides arrays.
 */
export type AnalysisDesignCode = 'NSR-10' | 'ACI-318';

export type AnalysisCombination = {
  id: string;
  name?: string;
  factors?: Record<string, number> | null;
};

export type AnalysisRunRequest = {
  design_code: AnalysisDesignCode;
  combination_ids?: string[];
  coordinate_unit?: 'm' | 'cm' | 'mm';
  support_overrides?: ({
    support: string;
  } & ({ node_id: string } | { element_id: string; end: 'start' | 'end' }))[];
};

export type AnalyticalModel = {
  nodes?: { id: string; x_m?: number; y_m?: number; support?: string | null }[] | null;
  members?: { id: string; element_id?: string; start_node_id?: string; end_node_id?: string }[] | null;
  warnings?: string[] | null;
};

export type AnalysisSummary = {
  overall_pass?: boolean | null;
  max_dcr?: number | null;
  governing_combination?: string | null;
  failing_members?: string[] | null;
};

type NodalDisplacement = {
  node_id: string;
  ux_m?: number | null;
  uy_m?: number | null;
  rz_rad?: number | null;
};

type NodalReaction = {
  node_id: string;
  Rx_kN?: number | null;
  Ry_kN?: number | null;
  Mz_kNm?: number | null;
};

type MemberStation = {
  x_m?: number | null;
  N?: number | null;
  V?: number | null;
  M?: number | null;
  deflection_m?: number | null;
};

type MemberExtremum = { x_m?: number | null; value?: number | null };

type MemberForces = {
  element_id: string;
  stations?: MemberStation[] | null;
  interior_maxima?: Partial<Record<'N' | 'V' | 'M', MemberExtremum | null>> | null;
  deflection?: MemberExtremum | null;
};

type CombinationResults = {
  nodal_displacements?: NodalDisplacement[] | null;
  reactions?: NodalReaction[] | null;
  member_forces?: MemberForces[] | null;
};

type DesignCheck = {
  name?: string | null;
  clause?: string | null;
  combination_id?: string | null;
  dcr?: number | null;
  pass?: boolean | null;
};

export type AnalysisResults = {
  combinations?: Record<string, CombinationResults | null> | null;
  checks?: Record<string, DesignCheck[] | null> | null;
};

export type AnalysisRun = {
  id: string;
  document_revision?: number | null;
  design_code: AnalysisDesignCode;
  status?: string | null;
  summary?: AnalysisSummary | null;
  analytical_model?: AnalyticalModel | null;
  results?: AnalysisResults | null;
  created_at?: string | null;
};
