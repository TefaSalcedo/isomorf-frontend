import { useTranslations } from 'next-intl';
import { DEFAULT_CONCRETE } from '@/lib/engineering/member-design';
import type { BeamProperties, ColumnProperties, ConcreteCommonProperties, ElementType, FoundationCommonProperties, JoistProperties, ProjectElement, SlabProperties, StairProperties, WallProperties } from '@/types/project';
import { StructuralField, type StructuralFieldSpec } from './structural-inputs';

type Fields<T> = Partial<Record<keyof T, StructuralFieldSpec>>;

const common = {
  cover_mm: { kind: 'number', exclusiveMin: 0 },
  cracked_inertia_factor: { kind: 'number', exclusiveMin: 0, max: 1 },
  fc_mpa: { kind: 'number', exclusiveMin: 0 },
  fy_mpa: { kind: 'number', exclusiveMin: 0 },
} satisfies Fields<ConcreteCommonProperties>;

const foundation = {
  foundation_subtype: { kind: 'enum', options: ['isolated_footing', 'combined_footing', 'strip_footing', 'tie_beam', 'mat_foundation', 'pile_cap'] },
  subgrade_modulus_ks: { kind: 'number', exclusiveMin: 0 },
  q_adm: { kind: 'number', exclusiveMin: 0 },
  depth_df: { kind: 'number', min: 0 },
  soil_unit_weight: { kind: 'number', exclusiveMin: 0 },
  bx: { kind: 'number', exclusiveMin: 0 },
  by: { kind: 'number', exclusiveMin: 0 },
  b1: { kind: 'number', exclusiveMin: 0 },
  b2: { kind: 'number', exclusiveMin: 0 },
  width_b: { kind: 'number', exclusiveMin: 0 },
  length_l: { kind: 'number', exclusiveMin: 0 },
  height_h: { kind: 'number', exclusiveMin: 0 },
  eccentricity: { kind: 'json', shape: 'numbers' },
  pedestal: { kind: 'json', shape: 'numbers' },
  combined_shape: { kind: 'enum', options: ['rectangular', 'trapezoidal'] },
  column_ids: { kind: 'json', shape: 'strings' },
  q_ult: { kind: 'number', exclusiveMin: 0 },
  water_table_depth: { kind: 'number', min: 0 },
  piles: { kind: 'json', shape: 'objects' },
  contour: { kind: 'json', shape: 'object' },
} satisfies Fields<FoundationCommonProperties>;

type ConcreteType = 'slab' | 'joist' | 'beam' | 'column' | 'wall' | 'footing' | 'grade_beam' | 'pile' | 'mat_foundation' | 'stair';

const byType = {
  slab: {
    slab_subtype: { kind: 'enum', options: ['solid_one_way', 'solid_two_way', 'ribbed_one_way', 'waffle_two_way'] },
    thickness_h: { kind: 'number', exclusiveMin: 0 },
    span_direction: { kind: 'enum', options: ['one_way', 'two_way'] },
    span_angle_deg: { kind: 'number' },
    vertical_alignment: { kind: 'enum', options: ['top_flush', 'center', 'bottom_flush', 'z_offset'] },
    z_offset: { kind: 'number' },
    diaphragm_type: { kind: 'enum', options: ['rigid', 'semi_rigid', 'flexible', 'none'] },
    edge_releases: { kind: 'json', shape: 'stringMap', options: ['continuous', 'pinned', 'free'] },
    contour: { kind: 'json', shape: 'object' },
    top_slab_thickness: { kind: 'number', exclusiveMin: 0 },
    bottom_slab_thickness: { kind: 'number', min: 0 },
    filler_type: { kind: 'enum', options: ['eps_polystyrene', 'removable_formwork', 'clay_block', 'void'] },
    filler_unit_weight: { kind: 'number', min: 0 },
    drop_panels: { kind: 'json', shape: 'objects' },
    solid_zones: { kind: 'json', shape: 'objects' },
  } satisfies Fields<SlabProperties>,
  joist: {
    width_bw: { kind: 'number', min: 100 },
    height_h: { kind: 'number', exclusiveMin: 0 },
    clear_spacing_sn: { kind: 'number', exclusiveMin: 0 },
    direction_angle: { kind: 'number' },
    bridging_ribs: { kind: 'json', shape: 'objectOrObjects' },
  } satisfies Fields<JoistProperties>,
  beam: {
    section_type: { kind: 'enum', options: ['rectangular', 'T', 'L'] },
    elevation_type: { kind: 'enum', options: ['dropped', 'embedded', 'inverted'] },
    width_b: { kind: 'number', exclusiveMin: 0 },
    width_bw: { kind: 'number', exclusiveMin: 0 },
    height_h: { kind: 'number', exclusiveMin: 0 },
    flange_width_bf: { kind: 'number', exclusiveMin: 0 },
    flange_thickness_hf: { kind: 'number', exclusiveMin: 0 },
    flange_side: { kind: 'enum', options: ['left', 'right', 'both'] },
    cardinal_point: { kind: 'text' },
    eccentricity: { kind: 'json', shape: 'numbers' },
    effective_flange_width: { kind: 'number', exclusiveMin: 0 },
    rigid_zone_factor: { kind: 'number', min: 0, max: 1 },
    end_releases: { kind: 'json', shape: 'booleans' },
  } satisfies Fields<BeamProperties>,
  column: {
    section_type: { kind: 'enum', options: ['rectangular', 'circular', 'L', 'T', 'polygon'] },
    width_b: { kind: 'number', exclusiveMin: 0 },
    depth_h: { kind: 'number', exclusiveMin: 0 },
    diameter_d: { kind: 'number', exclusiveMin: 0 },
    flange_width_bf: { kind: 'number', exclusiveMin: 0 },
    flange_thickness_hf: { kind: 'number', exclusiveMin: 0 },
    web_thickness_bw: { kind: 'number', exclusiveMin: 0 },
    polygon_points: { kind: 'json', shape: 'numberObjects' },
    base_point: { kind: 'json', shape: 'numbers' },
    top_point: { kind: 'json', shape: 'numbers' },
    rotation_deg: { kind: 'number' },
    insertion_point: { kind: 'text' },
    unbraced_length_lu: { kind: 'number', exclusiveMin: 0 },
    effective_length_k: { kind: 'json', shape: 'numbers' },
    base_fixity: { kind: 'enum', options: ['fixed', 'pinned', 'free'] },
    top_fixity: { kind: 'enum', options: ['fixed', 'pinned', 'free'] },
  } satisfies Fields<ColumnProperties>,
  wall: {
    thickness_tw: { kind: 'number', min: 100 },
    height_hw: { kind: 'number', exclusiveMin: 0 },
    length_lw: { kind: 'number', exclusiveMin: 0 },
    alignment: { kind: 'enum', options: ['center', 'left', 'right'] },
    boundary_elements: { kind: 'json', shape: 'object' },
    coupling_beams: { kind: 'json', shape: 'objects' },
    openings: { kind: 'json', shape: 'objects' },
    pier_label: { kind: 'text' },
    spandrel_label: { kind: 'text' },
  } satisfies Fields<WallProperties>,
  stair: {
    stair_subtype: { kind: 'enum', options: ['straight_single', 'u_shaped_two_flight', 'l_shaped', 'curved_helical'] },
    width: { kind: 'number', exclusiveMin: 0 },
    riser_c: { kind: 'number', exclusiveMin: 0 },
    tread_h: { kind: 'number', exclusiveMin: 0 },
    num_steps: { kind: 'number', min: 1, integer: true },
    throat_thickness_tg: { kind: 'number', min: 120 },
    landings: { kind: 'json', shape: 'objects' },
    flights: { kind: 'json', shape: 'objects' },
    support_condition: { kind: 'enum', options: ['longitudinal_beams', 'transverse_wall', 'isolated_seismic_joint'] },
  } satisfies Fields<StairProperties>,
  footing: foundation,
  grade_beam: foundation,
  pile: foundation,
  mat_foundation: foundation,
} satisfies Record<ConcreteType, Record<string, StructuralFieldSpec>>;

export function concreteFieldsFor(type: ElementType): Record<string, StructuralFieldSpec> | undefined {
  return Object.hasOwn(byType, type) ? byType[type as ConcreteType] : undefined;
}

function concretePatch(element: ProjectElement, key: string, value: unknown): Record<string, unknown> {
  const patch = { [key]: value };
  if (typeof value !== 'number' || (element.element_type !== 'beam' && element.element_type !== 'column' && element.element_type !== 'grade_beam')) {
    return patch;
  }
  const { concrete, fc_mpa, fy_mpa, cover_mm } = element.properties;
  const current = concrete ?? {
    fc: fc_mpa ?? DEFAULT_CONCRETE.fc,
    fy: fy_mpa ?? DEFAULT_CONCRETE.fy,
    cover: cover_mm == null ? DEFAULT_CONCRETE.cover : cover_mm / 1000,
  };
  switch (key) {
    case 'fc_mpa': return { ...patch, concrete: { ...current, fc: value } };
    case 'fy_mpa': return { ...patch, concrete: { ...current, fy: value } };
    case 'cover_mm': return { ...patch, concrete: { ...current, cover: value / 1000 } };
    default: return patch;
  }
}

export function ConcreteFields({ element, onChange }: {
  element: ProjectElement;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const t = useTranslations('editor.panels.properties.concrete');
  const fields = concreteFieldsFor(element.element_type);
  if (!fields) return null;
  const properties = element.properties as Record<string, unknown>;
  const render = (all: Record<string, StructuralFieldSpec>) => Object.entries(all).map(([key, spec]) => (
    <div key={key} className={spec.kind === 'number' ? 'min-w-0' : 'col-span-2'}>
      <StructuralField spec={spec} label={t(`fields.${key}`)} value={properties[key]} onChange={(value) => onChange(concretePatch(element, key, value))} />
    </div>
  ));

  return (
    <>
      <div className="grid grid-cols-2 gap-2">{render(common)}</div>
      <h4 className="border-t border-slate-800 pt-3 text-xs font-semibold text-slate-300">{t('parameters')}</h4>
      <div className="grid grid-cols-2 gap-2">{render(fields)}</div>
    </>
  );
}
