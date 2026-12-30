'use client';

import { useTranslations } from 'next-intl';
import type { DesignSettings, DiscretizationConfig, HostedOpeningProperties, ProjectElement } from '@/types/project';
import { isHostedOpening, isOpeningHost, isStoryId, openingDimensions, wallOpeningLocalStart } from '@/lib/editor/plan-geometry';

const input = 'w-full min-w-0 rounded border border-slate-700 bg-slate-950 p-1.5 text-xs text-slate-100';

export function PlanGeometryFields({ element, elements, settings, change }: {
  element: ProjectElement;
  elements: ProjectElement[];
  settings: DesignSettings;
  change: (patch: Record<string, unknown>) => void;
}) {
  const t = useTranslations('editor.axes');
  const tools = useTranslations('editor.tools');
  const { element_type: type, properties: p } = element;
  const grids = settings.grid_systems ?? [];
  const openings = isHostedOpening(element);
  const geometry = type === 'circle' || type === 'arc' || type === 'polyline' || type === 'spline' || type === 'polygon';
  const noValue = { id: '', name: t('unassigned') };
  const axes = grids.flatMap((grid) => [...grid.axes_u, ...grid.axes_v].map((axis) => ({ id: axis.id, name: `${grid.name}: ${axis.label}` })));
  const stories = [...(settings.stories ?? [])].filter((story) => isStoryId(story.id)).sort((a, b) => a.elevation_z - b.elevation_z);
  const levelId = p.level_id;
  const levelOptions = [noValue, ...stories];
  if (isStoryId(levelId) && !stories.some((story) => story.id === levelId)) levelOptions.push({ id: levelId, name: levelId });
  const hosts = elements.filter(isOpeningHost).filter((candidate) => candidate.project_id === element.project_id);
  const host = openings ? hosts.find((candidate) => candidate.id === element.properties.host_id) : undefined;

  function setHost(id: string) {
    const chosen = hosts.find((candidate) => candidate.id === id);
    const patch: HostedOpeningProperties = { host_id: chosen?.id ?? null, host_type: chosen?.element_type ?? null };
    if (chosen && openings) {
      patch.shape = element.properties.shape ?? 'rectangle';
      patch.purpose = element.properties.purpose ?? (element.element_type === 'opening' ? 'other' : element.element_type);
      patch.level_id = chosen.properties.level_id ?? element.properties.level_id;
      patch.local_s = chosen.element_type === 'wall' ? wallOpeningLocalStart(element, chosen) : null;
    }
    change(patch);
  }

  const discretization = 'discretization' in p ? p.discretization : undefined;
  const resolution: { key: keyof DiscretizationConfig; value: number; min: number; max?: number }[] = [
    { key: 'max_sagitta_mm', value: 5, min: 0.001 },
    { key: 'max_angle_deg', value: 5, min: 0.001, max: 45 },
    { key: 'min_segment_length_mm', value: 50, min: 50 },
  ];

  return <>
    {(stories.length > 0 || openings || geometry) && <Select label={t('level')} value={p.level_id ?? ''} options={levelOptions} onChange={(id) => {
      if (!id || isStoryId(id)) change({ level_id: id || null });
    }} />}
    {geometry && <Select label={t('axis')} value={'axis_id' in p ? p.axis_id ?? '' : ''} options={[noValue, ...axes]} onChange={(id) => change({ axis_id: id || null })} />}
    {type === 'arc' && <>
      <NumberField label={t('radius')} value={p.radius} min={0.001} onChange={(radius) => change({ radius })} />
      <NumberField label={t('startAngle')} value={p.start_angle_rad ?? p.start_angle} onChange={(start_angle_rad) => change({ start_angle_rad })} />
      <NumberField label={t('sweepAngle')} value={p.sweep_angle_rad ?? 0} onChange={(sweep_angle_rad) => {
        if (Math.abs(sweep_angle_rad) > 1e-6 && Math.abs(sweep_angle_rad) < 2 * Math.PI) change({ sweep_angle_rad });
      }} />
    </>}
    {type === 'spline' && <>
      <Select label={t('curveType')} value={p.curve_type ?? 'bspline'} options={['bezier', 'bspline', 'nurbs'].map((id) => ({ id, name: t(id) }))}
        onChange={(curve_type) => change({ curve_type })} />
      <Select label={t('degree')} value={String(p.degree ?? 3)} options={['1', '2', '3', '4', '5'].map((id) => ({ id, name: id }))}
        onChange={(value) => change({ degree: Number(value) })} />
      <p className="text-xs text-slate-400">{t('controlPoints', { count: p.control_points?.length ?? 0 })}</p>
      <Check label={t('closed')} checked={Boolean(p.closed)} onChange={(closed) => change({ closed })} />
    </>}
    {type === 'polygon' && <p className="text-xs text-slate-400">{t('rings', { vertices: p.outer_ring?.length ?? 0, holes: p.inner_rings?.length ?? 0 })}</p>}
    {(type === 'circle' || type === 'arc' || type === 'spline') && <details className="space-y-1">
      <summary className="cursor-pointer text-xs text-slate-300">{t('discretization')}</summary>
      {resolution.map(({ key, value, min, max }) => <NumberField key={key} label={t(key)} value={discretization?.[key] ?? value} min={min} max={max}
        onChange={(next) => change({ discretization: { ...discretization, [key]: next } })} />)}
    </details>}
    {openings && (() => {
      const { width, height, sill } = openingDimensions(element, host);
      const shapes = ['rectangle', 'circle', 'polygon'] as const;
      const purposes = ['door', 'window', 'stair', 'elevator', 'duct', 'skylight', 'other'] as const;
      return <>
        <Select label={t('host')} value={element.properties.host_id ?? ''}
          options={[noValue, ...hosts.map((candidate) => ({ id: candidate.id, name: `${tools(candidate.element_type)} · ${candidate.properties.tag || candidate.id.slice(0, 8)}` }))]} onChange={setHost} />
        <Select label={t('shape')} value={element.properties.shape ?? 'rectangle'} options={shapes.map((id) => ({ id, name: tools(id) }))} onChange={(shape) => change({ shape })} />
        <Select label={t('purpose')} value={element.properties.purpose ?? (type === 'opening' ? 'other' : type)}
          options={purposes.map((id) => ({ id, name: t(id) }))} onChange={(purpose) => change({ purpose })} />
        {element.properties.shape === 'polygon' && <Select label={t('openingPolygon')} value="" options={[
          { id: '', name: element.properties.polygon ? t('polygonAssigned') : t('unassigned') },
          ...elements.filter((candidate) => candidate.element_type === 'polygon').map((candidate) =>
            ({ id: candidate.id, name: candidate.properties.tag || candidate.id.slice(0, 8) })),
        ]} onChange={(id) => {
          const source = elements.find((candidate) => candidate.id === id);
          if (source?.element_type === 'polygon') change({ polygon: source.properties });
        }} />}
        <NumberField label={t('openingWidth')} value={width} min={0.01} onChange={(width_bo) => change({ width_bo })} />
        <NumberField label={t('openingHeight')} value={height} min={0.01} onChange={(height_ho) => change({ height_ho })} />
        <NumberField label={t('sill')} value={sill} min={0} onChange={(sill_z) => change({ sill_z })} />
        <NumberField label={t('localS')} value={element.properties.local_s ?? undefined} min={0} onChange={(local_s) => change({ local_s })} />
        <Check label={t('framing')} checked={Boolean(element.properties.edge_framing_required)} onChange={(edge_framing_required) => change({ edge_framing_required })} />
      </>;
    })()}
  </>;
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: { id: string; name: string }[]; onChange: (value: string) => void }) {
  return <label className="block text-xs text-slate-300">{label}<select className={input} value={value} onChange={(event) => onChange(event.target.value)}>
    {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
  </select></label>;
}

function NumberField({ label, value, min, max, onChange }: { label: string; value?: number; min?: number; max?: number; onChange: (value: number) => void }) {
  return <label className="block text-xs text-slate-300">{label}<input key={value} className={input} type="number" defaultValue={value} step="any" min={min} max={max}
    onBlur={(event) => {
      const next = event.target.valueAsNumber;
      if (Number.isFinite(next) && event.target.validity.valid) onChange(next);
      else event.target.value = value == null ? '' : String(value);
    }}
    onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>;
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>;
}
