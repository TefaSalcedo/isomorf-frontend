export const LOAD_TYPES = [
  'dead', 'superimposed_dead', 'live', 'roof_live', 'point', 'distributed', 'surface',
  'wind', 'snow', 'hail', 'seismic', 'self_weight', 'earth_pressure',
] as const;

export type LoadType = (typeof LOAD_TYPES)[number];

export interface LoadPosition {
  distribution?: 'point' | 'line' | 'area' | null;
  patch_polygon?: Record<string, number>[] | null;
  gradient?: Record<string, number> | null;
  direction_mode?: 'gravity' | 'normal' | 'global' | null;
  method?: 'equivalent_lateral_force' | 'modal_spectral' | null;
  direction_axis?: 'X' | 'Y' | 'X+0.3Y' | 'Y+0.3X' | null;
  accidental_eccentricity?: number | null;
  basic_wind_speed_ms?: number | null;
  exposure_category?: 'B' | 'C' | 'D' | null;
  pressure_zone?: 'windward' | 'leeward' | 'sidewall' | 'roof_suction' | null;
  cp?: number | null;
  pressure_state?: 'active' | 'at_rest' | 'passive' | null;
  k_coefficient?: number | null;
  soil_unit_weight?: number | null;
  surcharge_qs?: number | null;
  water_table_depth?: number | null;
  retained_height?: number | null;
  w_start?: number | null;
  w_end?: number | null;
  projection?: 'true_length' | 'projected' | null;
  fx?: number | null;
  fy?: number | null;
  fz?: number | null;
  mx?: number | null;
  my?: number | null;
  mz?: number | null;
  coord_system?: 'global' | 'local' | null;
  [key: string]: unknown;
}

export type LoadCase = {
  id: string;
  project_id: string;
  name: string;
  category: string;
  created_at: string;
  updated_at: string;
};

export type ElementLoad = {
  id: string;
  load_case_id: string;
  element_id: string | null;
  load_type: LoadType;
  magnitude: number;
  unit: string;
  direction: string;
  position: LoadPosition;
  created_at: string;
};

export type LoadCaseCreate = Pick<LoadCase, 'name'> & Partial<Pick<LoadCase, 'category'>>;
export type LoadCaseUpdate = { name?: string | null; category?: string | null };
export type ElementLoadCreate = Pick<ElementLoad, 'load_case_id' | 'load_type' | 'magnitude'>
  & Partial<Pick<ElementLoad, 'element_id' | 'unit' | 'direction' | 'position'>>;
export type ElementLoadUpdate = Partial<Omit<ElementLoadCreate, 'load_case_id'>>;
