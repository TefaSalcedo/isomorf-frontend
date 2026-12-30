import type { SeismicDesignConfig } from '@/types/seismic';

export type ElementType =
  | 'wall'
  | 'door'
  | 'window'
  | 'column'
  | 'beam'
  | 'slab'
  | 'footing'
  | 'mat_foundation'
  | 'stair'
  | 'ramp'
  | 'opening'
  | 'joist'
  | 'grade_beam'
  | 'brace'
  | 'pile'
  | 'line'
  | 'polyline'
  | 'spline'
  | 'polygon'
  | 'arc'
  | 'circle'
  | 'ellipse'
  | 'rectangle'
  | 'hatch'
  | 'block_ref'
  | 'dimension'
  | 'leader'
  | 'text'
  | 'table';

/** How an element is drawn on the plan: two-point line, single click point,
 *  corner-to-corner rectangle (x1,y1 = min corner, x2,y2 = max corner),
 *  multi-click vertex chain (polyline), three-point arc, or center+radius
 *  (circle). */
export type DrawMode = 'line' | 'point' | 'rect' | 'poly' | 'arc' | 'center' | 'dim';

export type MaterialConstants = {
  compressive_strength?: number;
  density?: number;
  elastic_modulus?: number;
};

/** CAD linetypes (week 10). ``solid`` means a continuous stroke; the rest
 *  map to dash patterns at render time. */
export type Linetype = 'solid' | 'dashed' | 'dotted' | 'dashdot' | 'center' | 'hidden';

export type PlanLayer = {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
  /** Layer-wide linetype applied to elements without their own override
   *  (``null`` = continuous). */
  linetype?: Linetype | null;
  /** Layer-wide stroke weight in millimeters (``null`` = per-type default). */
  lineweight?: number | null;
};

export type DesignSettings = {
  unit?: 'm' | 'ft';
  seismic?: SeismicDesignConfig | null;
  seismic_zone?: string;
  hail_zone?: string;
  wind_zone?: string;
  building_code?: string;
  material?: MaterialConstants;
  layers?: PlanLayer[];
  annotation_scale?: number;
  dim_styles?: DimStyle[];
  active_dim_style_id?: string | null;
  grid_systems?: GridSystem[];
  glue_elements?: boolean;
  stories?: StoryLevel[];
};

export type GridAxisLine = {
  id: string;
  label: string;
  coordinate: number;
  locked: boolean;
  bubble_jog: boolean;
};

export type GridSystem = {
  id: string;
  name: string;
  system_type: 'orthogonal' | 'rotated' | 'radial';
  origin_x: number;
  origin_y: number;
  rotation_deg: number;
  axes_u: GridAxisLine[];
  axes_v: GridAxisLine[];
  locked: boolean;
};

export type GridConfig = { grid_systems: GridSystem[]; glue_elements: boolean };

export type StoryLevel = {
  id: string;
  name: string;
  elevation_z: number;
  height: number;
  is_base: boolean;
  is_roof: boolean;
};

export type LevelsPayload = { stories: StoryLevel[] };

export type DimStyle = {
  id: string;
  name: string;
  text_height: number;
  arrow: 'arrow' | 'tick' | 'dot';
  arrow_size: number;
  ext_offset: number;
  ext_extend: number;
  decimals: number;
  unit: 'm' | 'cm' | 'mm';
  angle_decimals: number;
};

export type DimKind = 'linear' | 'aligned' | 'angular' | 'radial' | 'diameter';

export type DimensionProperties = LayeredProperties & TaggedProperties & {
  kind: DimKind;
  dim_point: PlanPoint;
  vertex?: PlanPoint;
  orientation?: 'horizontal' | 'vertical';
  radius?: number;
  dim_style_id?: string | null;
  text_override?: string;
};

export type DimensionElement = BaseElement & {
  element_type: 'dimension';
  properties: DimensionProperties;
};

export type LeaderProperties = LayeredProperties & TaggedProperties & {
  text: string;
  dim_style_id?: string | null;
};

export type LeaderElement = BaseElement & {
  element_type: 'leader';
  properties: LeaderProperties;
};

export type TextProperties = LayeredProperties & TaggedProperties & {
  text: string;
  height: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
};

export type TextElement = BaseElement & {
  element_type: 'text';
  properties: TextProperties;
};

export type TableProperties = LayeredProperties & TaggedProperties & {
  rows: number;
  cols: number;
  cells: string[][];
  header: boolean;
  text_height: number;
};

export type TableElement = BaseElement & {
  element_type: 'table';
  properties: TableProperties;
};

export type BaseElement = {
  id: string;
  project_id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  rotation: number;
  material_id: string | null;
  section_id: string | null;
  created_at: string;
  updated_at: string;
};

export type LayeredProperties = {
  layer_id?: string | null;
  level_id?: string | null;
  /** Per-element linetype override; ``null``/undefined inherits the layer
   *  (ByLayer, like AutoCAD). */
  linetype?: Linetype | null;
  /** Per-element stroke weight override in millimeters; inherits the layer
   *  when unset. */
  lineweight?: number | null;
};

/** Identity fields common to every element. */
export type TaggedProperties = {
  tag?: string;
};

export type ConcreteCommonProperties = {
  cover_mm?: number | null;
  cracked_inertia_factor?: number | null;
  fc_mpa?: number | null;
  fy_mpa?: number | null;
};

export type FoundationCommonProperties = ConcreteCommonProperties & {
  foundation_subtype?: 'isolated_footing' | 'combined_footing' | 'strip_footing' | 'tie_beam' | 'mat_foundation' | 'pile_cap' | null;
  bx?: number | null;
  by?: number | null;
  b1?: number | null;
  b2?: number | null;
  width_b?: number | null;
  length_l?: number | null;
  height_h?: number | null;
  depth_df?: number | null;
  eccentricity?: Record<string, number> | null;
  pedestal?: Record<string, number> | null;
  combined_shape?: 'rectangular' | 'trapezoidal' | null;
  column_ids?: string[] | null;
  subgrade_modulus_ks?: number | null;
  q_adm?: number | null;
  q_ult?: number | null;
  water_table_depth?: number | null;
  soil_unit_weight?: number | null;
  piles?: Record<string, unknown>[] | null;
  contour?: Record<string, unknown> | null;
};

export type WallProperties = LayeredProperties & TaggedProperties & ConcreteCommonProperties & {
  thickness_tw?: number | null;
  height_hw?: number | null;
  length_lw?: number | null;
  alignment?: 'center' | 'left' | 'right' | null;
  boundary_elements?: Record<string, unknown> | null;
  coupling_beams?: Record<string, unknown>[] | null;
  openings?: Record<string, unknown>[] | null;
  pier_label?: string | null;
  spandrel_label?: string | null;
  height: number;
  thickness: number;
  wall_type?: 'bearing' | 'shear' | 'partition' | 'masonry';
  base_elevation?: number;
  join_mode: 'perpendicular' | '45' | 'free';
  join_angle: number;
  join_target: 'start' | 'end' | null;
  join_host_id: string | null;
};

export type WallElement = BaseElement & {
  element_type: 'wall';
  properties: WallProperties;
};

export type HostedOpeningProperties = {
  host_id?: string | null;
  host_type?: 'wall' | 'slab' | null;
  shape?: 'rectangle' | 'circle' | 'polygon' | null;
  purpose?: 'door' | 'window' | 'stair' | 'elevator' | 'duct' | 'skylight' | 'other' | null;
  width_bo?: number | null;
  height_ho?: number | null;
  sill_z?: number | null;
  local_s?: number | null;
  edge_framing_required?: boolean | null;
  polygon?: PolygonProperties | null;
  level_id?: string | null;
};

export type DoorProperties = LayeredProperties & TaggedProperties & HostedOpeningProperties & {
  width?: number;
  height?: number;
  swing?: 'left' | 'right';
};

export type DoorElement = BaseElement & {
  element_type: 'door';
  properties: DoorProperties;
};

export type WindowProperties = LayeredProperties & TaggedProperties & HostedOpeningProperties & {
  width?: number;
  height?: number;
  sill_height?: number;
};

export type WindowElement = BaseElement & {
  element_type: 'window';
  properties: WindowProperties;
};

export type ConcreteSpec = {
  fc: number;
  fy: number;
  cover: number;
};

export type ReinforcementSpec = {
  bar_count: number;
  bar_diameter: number;
  stirrup_diameter: number;
  stirrup_spacing: number;
};

export type DesignLoads = {
  axial: number;
  distributed: number;
};

export type DesignStep = {
  title: string;
  formula: string;
  substitution: string;
  result: string;
};

export type DesignInputs = {
  geometry: Record<string, number>;
  concrete: ConcreteSpec;
  reinforcement: ReinforcementSpec;
  loads: DesignLoads;
};

export type DesignMemory = {
  calculated_at: string;
  code: string;
  inputs: DesignInputs;
  status: 'ok' | 'review';
  ratio: number;
  summary: { label: string; value: string }[];
  steps: DesignStep[];
  warnings: string[];
};

export type DesignableProperties = {
  concrete?: ConcreteSpec;
  reinforcement?: ReinforcementSpec;
  design_loads?: DesignLoads;
  design_memory?: DesignMemory;
};

export type ColumnProperties = LayeredProperties & TaggedProperties & DesignableProperties & ConcreteCommonProperties & {
  section_type?: 'rectangular' | 'circular' | 'L' | 'T' | 'polygon' | null;
  width_b?: number | null;
  depth_h?: number | null;
  diameter_d?: number | null;
  flange_width_bf?: number | null;
  flange_thickness_hf?: number | null;
  web_thickness_bw?: number | null;
  polygon_points?: Record<string, number>[] | null;
  base_point?: Record<string, number> | null;
  top_point?: Record<string, number> | null;
  rotation_deg?: number | null;
  insertion_point?: string | null;
  unbraced_length_lu?: number | null;
  effective_length_k?: Record<string, number> | null;
  base_fixity?: 'fixed' | 'pinned' | 'free' | null;
  top_fixity?: 'fixed' | 'pinned' | 'free' | null;
  shape?: 'rectangular' | 'circular';
  width: number;
  depth: number;
  /** Circular columns use diameter instead of width/depth. */
  diameter?: number;
  height: number;
  base_elevation?: number;
  /** Legacy free-text material; superseded by element.material_id / material_preset. */
  material?: string;
};

export type ColumnElement = BaseElement & {
  element_type: 'column';
  properties: ColumnProperties;
};

export type BeamProperties = LayeredProperties & TaggedProperties & DesignableProperties & ConcreteCommonProperties & {
  section_type?: 'rectangular' | 'T' | 'L' | null;
  elevation_type?: 'dropped' | 'embedded' | 'inverted' | null;
  width_b?: number | null;
  width_bw?: number | null;
  height_h?: number | null;
  flange_width_bf?: number | null;
  flange_thickness_hf?: number | null;
  flange_side?: 'left' | 'right' | 'both' | null;
  cardinal_point?: string | null;
  eccentricity?: Record<string, number> | null;
  effective_flange_width?: number | null;
  rigid_zone_factor?: number | null;
  end_releases?: Record<string, boolean> | null;
  width: number;
  height: number;
  length: number;
  /** Elevation of the beam top, in meters. */
  top_elevation?: number;
  material?: string;
};

export type BeamElement = BaseElement & {
  element_type: 'beam';
  properties: BeamProperties;
};

export type JoistProperties = LayeredProperties & TaggedProperties & ConcreteCommonProperties & {
  width_bw?: number | null;
  height_h?: number | null;
  clear_spacing_sn?: number | null;
  direction_angle?: number | null;
  bridging_ribs?: Record<string, unknown> | Record<string, unknown>[] | null;
  width: number;
  height: number;
  spacing: number;
  top_elevation?: number;
};

export type JoistElement = BaseElement & {
  element_type: 'joist';
  properties: JoistProperties;
};

export type GradeBeamProperties = LayeredProperties & TaggedProperties & DesignableProperties & FoundationCommonProperties & {
  width: number;
  height: number;
  top_elevation?: number;
};

export type GradeBeamElement = BaseElement & {
  element_type: 'grade_beam';
  properties: GradeBeamProperties;
};

export type BraceProperties = LayeredProperties & TaggedProperties & {
  width: number;
  depth: number;
  bottom_z: number;
  top_z: number;
};

export type BraceElement = BaseElement & {
  element_type: 'brace';
  properties: BraceProperties;
};

export type SlabProperties = LayeredProperties & TaggedProperties & ConcreteCommonProperties & {
  slab_subtype?: 'solid_one_way' | 'solid_two_way' | 'ribbed_one_way' | 'waffle_two_way' | null;
  thickness_h?: number | null;
  span_direction?: 'one_way' | 'two_way' | null;
  span_angle_deg?: number | null;
  vertical_alignment?: 'top_flush' | 'center' | 'bottom_flush' | 'z_offset' | null;
  z_offset?: number | null;
  diaphragm_type?: 'rigid' | 'semi_rigid' | 'flexible' | 'none' | null;
  edge_releases?: ('continuous' | 'pinned' | 'free') | Record<string, string> | null;
  contour?: Record<string, unknown> | null;
  top_slab_thickness?: number | null;
  bottom_slab_thickness?: number | null;
  filler_type?: 'eps_polystyrene' | 'removable_formwork' | 'clay_block' | 'void' | null;
  filler_unit_weight?: number | null;
  drop_panels?: Record<string, unknown>[] | null;
  solid_zones?: Record<string, unknown>[] | null;
  thickness: number;
  slab_type: 'solid' | 'waffle' | 'ribbed' | 'mat';
  /** Elevation of the slab top surface, in meters. */
  top_elevation: number;
  diaphragm?: 'none' | 'rigid' | 'semirigid';
};

export type SlabElement = BaseElement & {
  element_type: 'slab';
  properties: SlabProperties;
};

export type FootingProperties = LayeredProperties & TaggedProperties & FoundationCommonProperties & {
  /** Footing thickness (vertical dimension), in meters. */
  depth: number;
  /** Elevation of the footing top, in meters. */
  top_elevation: number;
  soil_capacity_kpa?: number;
};

export type FootingElement = BaseElement & {
  element_type: 'footing';
  properties: FootingProperties;
};

export type MatFoundationProperties = LayeredProperties & TaggedProperties & FoundationCommonProperties & {
  depth: number;
  top_elevation: number;
};

export type MatFoundationElement = BaseElement & {
  element_type: 'mat_foundation';
  properties: MatFoundationProperties;
};

export type StairProperties = LayeredProperties & TaggedProperties & ConcreteCommonProperties & {
  stair_subtype?: 'straight_single' | 'u_shaped_two_flight' | 'l_shaped' | 'curved_helical' | null;
  width?: number | null;
  riser_c?: number | null;
  tread_h?: number | null;
  num_steps?: number | null;
  throat_thickness_tg?: number | null;
  landings?: Record<string, unknown>[] | null;
  flights?: Record<string, unknown>[] | null;
  support_condition?: 'longitudinal_beams' | 'transverse_wall' | 'isolated_seismic_joint' | null;
  step_count: number;
  tread: number;
  riser: number;
  base_elevation: number;
  /** Plan axis along which the stair ascends. */
  run_axis: 'x' | 'y';
};

export type StairElement = BaseElement & {
  element_type: 'stair';
  properties: StairProperties;
};

export type RampProperties = LayeredProperties & TaggedProperties & {
  slope_percent: number;
  thickness: number;
  base_elevation: number;
};

export type RampElement = BaseElement & {
  element_type: 'ramp';
  properties: RampProperties;
};

export type OpeningProperties = LayeredProperties & TaggedProperties & HostedOpeningProperties & {
  notes?: string;
};

export type OpeningElement = BaseElement & {
  element_type: 'opening';
  properties: OpeningProperties;
};

export type PileProperties = LayeredProperties & TaggedProperties & FoundationCommonProperties & {
  diameter: number;
  /** Pile length below its top elevation, in meters. */
  pile_length: number;
  top_elevation: number;
  capacity_kn?: number;
};

export type PileElement = BaseElement & {
  element_type: 'pile';
  properties: PileProperties;
};

/* ------------------------------------------------------------------ */
/* CAD annotation primitives (roadmap week 8). They carry no structural  */
/* role: skipped by the 3D view and the structural selection summary.    */
/* ------------------------------------------------------------------ */

export type LineProperties = LayeredProperties & TaggedProperties;

export type LineElement = BaseElement & {
  element_type: 'line';
  properties: LineProperties;
};

export type PlanPoint = { x: number; y: number };
export type Point2D = PlanPoint & { bulge?: number | null };
export type Point3D = PlanPoint & { z?: number };
export type Plane3D = { origin: Point3D; normal: Point3D };
export type DiscretizationConfig = {
  max_sagitta_mm?: number;
  max_angle_deg?: number;
  min_segment_length_mm?: number;
};
export type LocatedGeometryProperties = { level_id?: string | null; axis_id?: string | null };

export type PolylineProperties = LayeredProperties & TaggedProperties & LocatedGeometryProperties & {
  /** Ordered vertices in world units (cm). ``x1,y1`` mirrors the first
   *  vertex and ``x2,y2`` the last; a closed polyline repeats the first. */
  points: Point2D[];
  closed?: boolean | null;
};

export type PolylineElement = BaseElement & {
  element_type: 'polyline';
  properties: PolylineProperties;
};

export type ArcProperties = CircleProperties & {
  /** Circle center in world units (cm). */
  cx: number;
  cy: number;
  /** Arc radius in centimeters. */
  radius: number;
  /** Angles of the start/end chord points, radians, atan2 convention. */
  start_angle: number;
  end_angle: number;
  /** Whether the arc sweeps clockwise (canvas y-down coordinates). */
  clockwise: boolean;
  /** The through-point used to define the arc, kept so dragging a chord
   *  endpoint can recompute the circle. */
  mid: PlanPoint;
  start_angle_rad?: number | null;
  sweep_angle_rad?: number | null;
  through_point?: Point2D | null;
  bulge?: number | null;
};

export type ArcElement = BaseElement & {
  element_type: 'arc';
  properties: ArcProperties;
};

export type CircleProperties = LayeredProperties & TaggedProperties & LocatedGeometryProperties & {
  /** Radius in centimeters; ``x1,y1`` is the center. */
  radius: number;
  center?: Point2D | null;
  discretization?: DiscretizationConfig | null;
};

export type CircleElement = BaseElement & {
  element_type: 'circle';
  properties: CircleProperties;
};

export type SplineProperties = LayeredProperties & TaggedProperties & LocatedGeometryProperties & {
  curve_type?: 'bezier' | 'bspline' | 'nurbs' | null;
  degree?: 1 | 2 | 3 | 4 | 5 | null;
  control_points?: Point2D[] | null;
  knots?: number[] | null;
  weights?: number[] | null;
  closed?: boolean;
  discretization?: DiscretizationConfig | null;
};

export type SplineElement = BaseElement & {
  element_type: 'spline';
  properties: SplineProperties;
};

export type PolygonProperties = LayeredProperties & TaggedProperties & LocatedGeometryProperties & {
  outer_ring?: Point2D[] | null;
  inner_rings?: Point2D[][] | null;
  plane_3d?: Plane3D | null;
};

export type PolygonElement = BaseElement & {
  element_type: 'polygon';
  properties: PolygonProperties;
};

export type EllipseProperties = LayeredProperties & TaggedProperties;

export type EllipseElement = BaseElement & {
  element_type: 'ellipse';
  properties: EllipseProperties;
};

export type RectangleProperties = LayeredProperties & TaggedProperties;

export type RectangleElement = BaseElement & {
  element_type: 'rectangle';
  properties: RectangleProperties;
};

export type HatchPattern = 'ansi31' | 'cross' | 'grid';

export type HatchProperties = LayeredProperties & TaggedProperties & {
  pattern: HatchPattern;
  /** Hatch line spacing in centimeters. */
  spacing: number;
  /** Pattern rotation in degrees. */
  angle: number;
};

export type HatchElement = BaseElement & {
  element_type: 'hatch';
  properties: HatchProperties;
};

/* ------------------------------------------------------------------ */
/* Reusable blocks (roadmap week 10). A ``block_ref`` is a single        */
/* element that renders a stored ``BlockDefinition``. Its unrotated     */
/* bbox spans ``x1,y1`` to ``x2,y2``, with ``x1,y1`` as the insertion    */
/* anchor; rect-mode transforms apply rotation around the bbox center.   */
/* ------------------------------------------------------------------ */

export type BlockRefProperties = LayeredProperties & TaggedProperties & {
  /** ``ProjectBlock`` row this reference instantiates. */
  block_id: string;
  /** Denormalized display name kept so the UI survives a stale library. */
  block_name?: string;
  /** Whether the instantiated contents are reflected across the local x-axis. */
  mirrored?: boolean;
};

export type BlockRefElement = BaseElement & {
  element_type: 'block_ref';
  properties: BlockRefProperties;
};

/** Serialized element snapshot stored inside a block definition — a pure
 *  geometry/style copy with no identity (the server drops element ids). */
export type BlockItemData = {
  element_type: ElementType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  rotation: number;
  material_id?: string | null;
  section_id?: string | null;
  properties: Record<string, unknown>;
};

export type BlockDefinition = {
  id: string;
  project_id: string;
  name: string;
  description: string;
  base_x: number;
  base_y: number;
  items: BlockItemData[];
  created_at: string;
  updated_at: string;
};

export type BlockCreatePayload = {
  name: string;
  description: string;
  base_x: number;
  base_y: number;
  items: BlockItemData[];
};

export type ProjectElement =
  | WallElement
  | DoorElement
  | WindowElement
  | ColumnElement
  | BeamElement
  | JoistElement
  | GradeBeamElement
  | BraceElement
  | PileElement
  | SlabElement
  | FootingElement
  | MatFoundationElement
  | StairElement
  | RampElement
  | OpeningElement
  | LineElement
  | PolylineElement
  | SplineElement
  | PolygonElement
  | ArcElement
  | CircleElement
  | EllipseElement
  | RectangleElement
  | HatchElement
  | BlockRefElement
  | DimensionElement
  | LeaderElement
  | TextElement
  | TableElement;

export type MaterialCategory = 'concrete' | 'steel' | 'masonry' | 'timber' | 'aluminum' | 'generic';

export type Material = {
  id: string;
  project_id: string;
  name: string;
  category: MaterialCategory;
  properties: Record<string, number | string | undefined>;
  created_at: string;
  updated_at: string;
};

export type SectionShape = 'rectangular' | 'circular' | 'i_shape' | 't_shape' | 'l_shape' | 'box' | 'pipe' | 'custom';

export type Section = {
  id: string;
  project_id: string;
  name: string;
  shape: SectionShape;
  material_id: string | null;
  dimensions: Record<string, number | undefined>;
  properties: Record<string, number | string | undefined>;
  created_at: string;
  updated_at: string;
};

/** Read-only catalog entry referenced as ``preset:<key>``. */
export type CatalogPreset = {
  key: string;
  name: string;
  category?: string | null;
  shape?: string | null;
  properties?: Record<string, number>;
  dimensions?: Record<string, number>;
};

export type CatalogPresets = {
  materials: CatalogPreset[];
  sections: CatalogPreset[];
};

export type Project = {
  id: string;
  public_id: string;
  folder_id?: string | null;
  name: string;
  description: string;
  design_settings: DesignSettings;
  access_role?: 'owner' | 'editor' | 'viewer';
  created_at: string;
  updated_at: string;
  elements?: ProjectElement[];
  current_revision?: number;
  head_revision?: number;
};

export type DocumentState = {
  revision: number;
  head_revision: number;
  can_undo: boolean;
  can_redo: boolean;
  elements: ProjectElement[];
  design_settings: DesignSettings;
};

export type RevisionChange = {
  element_id: string;
  operation: 'baseline' | 'create' | 'update' | 'delete';
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
};

export type RevisionEntry = {
  revision: number;
  created_at: string;
  changes: RevisionChange[];
};

export type HistoryResponse = {
  current_revision: number;
  head_revision: number;
  revisions: RevisionEntry[];
};
