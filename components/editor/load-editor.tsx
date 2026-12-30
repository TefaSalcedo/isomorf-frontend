'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowDown, ArrowLeftRight, CircleDot, CloudRain, Layers3, Loader2, MoveDown, Snowflake, Trash2, Wind, Zap } from 'lucide-react';
import type { EditorState } from '@/hooks/use-editor-state';
import { api } from '@/lib/api-client';
import { LOAD_TYPES, type ElementLoad, type LoadCase, type LoadPosition, type LoadType } from '@/types/structural-load';
import { StructuralField, structuralInputClass, type StructuralFieldSpec } from './structural-inputs';

const icons = {
  dead: MoveDown, superimposed_dead: Layers3, live: ArrowDown, roof_live: ArrowDown,
  point: CircleDot, distributed: ArrowLeftRight, surface: Layers3, wind: Wind, snow: Snowflake,
  hail: CloudRain, seismic: Zap, self_weight: MoveDown, earth_pressure: ArrowLeftRight,
} satisfies Record<LoadType, typeof ArrowDown>;

type LoadDraft = Omit<ElementLoad, 'id' | 'created_at' | 'load_case_id'> & { id?: string };
type CaseDraft = Pick<LoadCase, 'name' | 'category'> & { id?: string };
const positionFields = {
  distribution: { kind: 'enum', options: ['point', 'line', 'area'] },
  patch_polygon: { kind: 'json', shape: 'numberObjects' },
  gradient: { kind: 'json', shape: 'numbers' },
  direction_mode: { kind: 'enum', options: ['gravity', 'normal', 'global'] },
  method: { kind: 'enum', options: ['equivalent_lateral_force', 'modal_spectral'] },
  direction_axis: { kind: 'enum', options: ['X', 'Y', 'X+0.3Y', 'Y+0.3X'] },
  accidental_eccentricity: { kind: 'number', min: 0, max: 0.5 },
  basic_wind_speed_ms: { kind: 'number', exclusiveMin: 0 },
  exposure_category: { kind: 'enum', options: ['B', 'C', 'D'] },
  pressure_zone: { kind: 'enum', options: ['windward', 'leeward', 'sidewall', 'roof_suction'] },
  cp: { kind: 'number' },
  pressure_state: { kind: 'enum', options: ['active', 'at_rest', 'passive'] },
  k_coefficient: { kind: 'number', exclusiveMin: 0 },
  soil_unit_weight: { kind: 'number', exclusiveMin: 0 },
  surcharge_qs: { kind: 'number', min: 0 },
  water_table_depth: { kind: 'number', min: 0 },
  retained_height: { kind: 'number', exclusiveMin: 0 },
  w_start: { kind: 'number' },
  w_end: { kind: 'number' },
  projection: { kind: 'enum', options: ['true_length', 'projected'] },
  fx: { kind: 'number' },
  fy: { kind: 'number' },
  fz: { kind: 'number' },
  mx: { kind: 'number' },
  my: { kind: 'number' },
  mz: { kind: 'number' },
  coord_system: { kind: 'enum', options: ['global', 'local'] },
} satisfies Record<string, StructuralFieldSpec>;

type PositionKey = keyof typeof positionFields;
const commonFields = ['distribution', 'direction_mode', 'coord_system'] as const;
const spatialFields = ['patch_polygon', 'gradient'] as const;
const typeFields: Partial<Record<LoadType, readonly PositionKey[]>> = {
  earth_pressure: ['pressure_state', 'k_coefficient', 'soil_unit_weight', 'surcharge_qs', 'water_table_depth', 'retained_height'],
  wind: ['basic_wind_speed_ms', 'exposure_category', 'pressure_zone', 'cp'],
  seismic: ['method', 'direction_axis', 'accidental_eccentricity'],
};
const lineFields = ['w_start', 'w_end', 'projection'] as const;
const pointFields = ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const;
const areaLoadTypes: ReadonlySet<LoadType> = new Set(['surface', 'earth_pressure', 'superimposed_dead', 'roof_live', 'hail']);
const standardUnits = new Set(['kN', 'kN/m', 'kN/m²']);

function unitForDistribution(distribution: unknown): string | undefined {
  switch (distribution) {
    case 'area': return 'kN/m²';
    case 'point': return 'kN';
    case 'line':
    case 'uniform':
    case 'trapezoidal': return 'kN/m';
  }
}

function fieldsForLoad({ load_type: type, position }: LoadDraft): PositionKey[] {
  return [
    ...commonFields,
    ...(typeFields[type] ?? []),
    ...(type === 'distributed' || position.distribution === 'line' ? lineFields : []),
    ...(type === 'point' || position.distribution === 'point' ? pointFields : []),
    ...spatialFields,
  ];
}

const button = 'rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-600 disabled:opacity-50';
const primary = `${button} border-cyan-800 bg-cyan-950 text-cyan-200`;
const danger = `${button} border-red-900 bg-red-950/50 text-red-300`;
const field = 'block space-y-1 text-xs text-slate-400';

type Props = Readonly<{ projectId: string; state: Pick<EditorState, 'elements' | 'selectedIds'>; readOnly?: boolean }>;

export function LoadEditor(props: Props) {
  return <LoadWorkspace key={props.projectId} {...props} />;
}

function LoadWorkspace({ projectId, state, readOnly }: Props) {
  const t = useTranslations('editor.panels.loads');
  const tl = useTranslations('editor.loadTypes');
  const [cases, setCases] = useState<LoadCase[]>([]);
  const [loads, setLoads] = useState<ElementLoad[]>([]);
  const [caseId, setCaseId] = useState('');
  const [caseDraft, setCaseDraft] = useState<CaseDraft>();
  const [loadDraft, setLoadDraft] = useState<LoadDraft>();
  const [magnitude, setMagnitude] = useState('1');
  const [loading, setLoading] = useState(true);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const activeCase = cases.find(({ id }) => id === caseId);
  const activeLoads = loads.filter(({ load_case_id }) => load_case_id === caseId);
  const disabled = Boolean(readOnly || loading || pending || fetchFailed);

  useEffect(() => {
    let active = true;
    Promise.all([api.loadCases(projectId), api.loads(projectId)]).then(([loadedCases, loadedLoads]) => {
      if (!active) return;
      setCases(loadedCases);
      setLoads(loadedLoads);
      setCaseId(loadedCases[0]?.id ?? '');
    }).catch(() => {
      if (!active) return;
      setFetchFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [projectId]);

  function selectCase(id: string) {
    setCaseId(id);
    setCaseDraft(undefined);
    setLoadDraft(undefined);
    setMessage('');
  }

  async function mutate(action: () => Promise<string>, fallback: string) {
    setPending(true);
    setMessage('');
    setIsError(false);
    try {
      setMessage(await action());
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : fallback);
    } finally {
      setPending(false);
    }
  }

  function saveCase(event: FormEvent) {
    event.preventDefault();
    if (!caseDraft || !caseDraft.name.trim() || disabled) return;
    const payload = { name: caseDraft.name.trim(), category: caseDraft.category };
    void mutate(async () => {
      const saved = caseDraft.id ? await api.updateLoadCase(projectId, caseDraft.id, payload) : await api.createLoadCase(projectId, payload);
      setCases(caseDraft.id ? cases.map((item) => item.id === saved.id ? saved : item) : [...cases, saved]);
      if (saved.id !== caseId) selectCase(saved.id);
      setCaseDraft(undefined);
      return t('caseSaved');
    }, t('caseSaveError'));
  }

  function removeCase() {
    if (!activeCase || disabled) return;
    void mutate(async () => {
      await api.deleteLoadCase(projectId, activeCase.id);
      const remaining = cases.filter(({ id }) => id !== activeCase.id);
      setCases(remaining);
      setLoads(loads.filter(({ load_case_id }) => load_case_id !== activeCase.id));
      selectCase(remaining[0]?.id ?? '');
      return t('caseRemoved');
    }, t('caseRemoveError'));
  }

  function startLoad(type: LoadType) {
    const elementId = state.selectedIds.length === 1
      ? state.elements.find(({ id }) => id === state.selectedIds[0])?.id ?? null
      : null;
    const unit = type === 'point' ? 'kN' : areaLoadTypes.has(type) ? 'kN/m²' : 'kN/m';
    setMagnitude('1');
    setLoadDraft({ element_id: elementId, load_type: type, magnitude: 1, unit, direction: '-Y', position: {} });
    setMessage('');
  }

  function editLoad(load: ElementLoad) {
    const { id, element_id, load_type, magnitude, unit, direction, position } = load;
    setLoadDraft({ id, element_id, load_type, magnitude, unit, direction, position });
    setMagnitude(String(magnitude));
    setMessage('');
  }

  function changePosition(key: PositionKey, value: unknown) {
    setLoadDraft((draft) => {
      if (!draft) return draft;
      const position: LoadPosition = { ...draft.position };
      if (value === undefined) delete position[key];
      else Object.assign(position, { [key]: value });
      const unit = key === 'distribution' && standardUnits.has(draft.unit)
        ? unitForDistribution(value) ?? draft.unit
        : draft.unit;
      return { ...draft, position, unit };
    });
  }

  function saveLoad(event: FormEvent) {
    event.preventDefault();
    if (!loadDraft || magnitude === '' || !Number.isFinite(Number(magnitude)) || disabled) return;
    const { id, ...values } = loadDraft;
    const payload = { ...values, magnitude: Number(magnitude) };
    void mutate(async () => {
      let saved: ElementLoad;
      if (id) {
        saved = await api.updateLoad(projectId, id, payload);
        setLoads(loads.map((item) => item.id === saved.id ? saved : item));
      } else {
        let target = activeCase;
        if (!target) {
          target = await api.createLoadCase(projectId, { name: t('defaultCase'), category: 'service' });
          setCases([...cases, target]);
          setCaseId(target.id);
        }
        saved = await api.createLoad(projectId, { ...payload, load_case_id: target.id });
        setLoads([...loads, saved]);
      }
      editLoad(saved);
      return t('saved', { type: tl(saved.load_type) });
    }, t('saveError'));
  }

  function removeLoad() {
    const id = loadDraft?.id;
    if (!id || disabled) return;
    void mutate(async () => {
      await api.deleteLoad(projectId, id);
      setLoads(loads.filter((load) => load.id !== id));
      setLoadDraft(undefined);
      return t('loadRemoved');
    }, t('removeError'));
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <aside className="w-full shrink-0 border-b border-slate-800 bg-slate-950 p-4 lg:w-64 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <p className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs leading-5 text-slate-400">{t('intro')}</p>
        <h2 className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">{t('explore')}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {LOAD_TYPES.map((type) => {
            const Icon = icons[type];
            return <button key={type} type="button" onClick={() => startLoad(type)} disabled={disabled}
              aria-pressed={loadDraft?.load_type === type && !loadDraft.id}
              className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-2 text-center text-[11px] font-semibold text-slate-300 hover:border-cyan-600 aria-pressed:border-cyan-600 aria-pressed:text-cyan-300 disabled:opacity-50">
              <Icon className="h-4 w-4 text-cyan-400" />{tl(type)}
            </button>;
          })}
        </div>
      </aside>

      <main className="dot-grid min-w-0 flex-1 p-4 lg:overflow-y-auto sm:p-6">
        <div className="mx-auto max-w-2xl space-y-4">
          <header>
            <h2 className="text-xl font-bold">{t('title')}</h2>
            <p className="mt-1 text-xs text-slate-400">{t('loadCasesBadge', { count: cases.length })}</p>
          </header>
          {message && <p role="status" className={`rounded-md px-3 py-2 text-sm ${isError ? 'bg-red-950/70 text-red-300' : 'bg-cyan-950/60 text-cyan-300'}`}>{message}</p>}
          {fetchFailed && <p role="alert" className="rounded-md bg-red-950/70 px-3 py-2 text-sm text-red-300">{t('loadCasesError')}</p>}
          {loading && <p role="status" className="flex items-center gap-2 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />{t('loading')}</p>}
          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/95 p-4">
            <label className={field}>
              <span>{t('activeCase')}</span>
              <select value={caseId} disabled={loading || pending || fetchFailed || !cases.length} onChange={(event) => selectCase(event.target.value)} className={structuralInputClass}>
                {!cases.length && <option value="">{t('noCases')}</option>}
                {cases.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={disabled} className={primary} onClick={() => setCaseDraft({ name: '', category: 'service' })}>{t('newCase')}</button>
              {activeCase && <>
                <button type="button" disabled={disabled} className={button} onClick={() => setCaseDraft({ id: activeCase.id, name: activeCase.name, category: activeCase.category })}>{t('editCase')}</button>
                <button type="button" disabled={disabled} className={danger} onClick={removeCase}>{t('removeCase')}</button>
              </>}
            </div>
            {caseDraft && <form onSubmit={saveCase} className="border-t border-slate-800 pt-3">
              <fieldset disabled={disabled} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={field}><span>{t('caseName')}</span><input required maxLength={200} value={caseDraft.name} onChange={(event) => setCaseDraft({ ...caseDraft, name: event.target.value })} className={structuralInputClass} /></label>
                  <label className={field}><span>{t('caseCategory')}</span><input maxLength={50} value={caseDraft.category} onChange={(event) => setCaseDraft({ ...caseDraft, category: event.target.value })} className={structuralInputClass} /></label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className={primary} type="submit">{t('saveCase')}</button>
                  <button className={button} type="button" onClick={() => setCaseDraft(undefined)}>{t('cancel')}</button>
                </div>
              </fieldset>
            </form>}
          </section>
          <section className="rounded-xl border border-slate-800 bg-slate-950/95 p-4">
            <h3 className="text-sm font-semibold">{t('caseLoads')}</h3>
            {!activeLoads.length && <p className="mt-2 text-xs text-slate-400">{t('noLoads')}</p>}
            {!!activeLoads.length && <ul className="mt-3 space-y-2">
              {activeLoads.map((load) => (
                <li key={load.id}><button type="button" disabled={pending} onClick={() => editLoad(load)} aria-pressed={loadDraft?.id === load.id}
                  className={`${button} flex w-full justify-between gap-3 text-left aria-pressed:border-cyan-500`}>
                  <span>{tl(load.load_type)}</span><span className="text-slate-400">{load.magnitude} {load.unit} · {load.direction}</span>
                </button></li>
              ))}
            </ul>}
          </section>
        </div>
      </main>

      <aside className="w-full shrink-0 border-t border-slate-800 bg-slate-950 p-4 lg:w-72 lg:overflow-y-auto lg:border-l lg:border-t-0 xl:w-80">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">{t('inspector')}</h2>
        {!loadDraft && <p className="mt-4 text-xs leading-5 text-slate-400">{t('selectToInspect')}</p>}
        {loadDraft && <form key={loadDraft.id ?? loadDraft.load_type} onSubmit={saveLoad} className="mt-4">
          <h3 className="mb-3 text-sm font-semibold text-cyan-300">{tl(loadDraft.load_type)}</h3>
          <div className={field}>
            <span>{t('element')}</span>
            <span className="block pb-3 text-slate-200">{loadDraft.element_id
              ? state.elements.find(({ id }) => id === loadDraft.element_id)?.properties.tag || loadDraft.element_id
              : t('unbound')}</span>
          </div>
          <fieldset disabled={disabled} className="space-y-3">
            <label className={field}><span>{t('magnitude')}</span><input type="number" step="any" required value={magnitude} onChange={(event) => setMagnitude(event.target.value)} className={structuralInputClass} /></label>
            <label className={field}><span>{t('unit')}</span><input maxLength={30} value={loadDraft.unit} onChange={(event) => setLoadDraft({ ...loadDraft, unit: event.target.value })} className={structuralInputClass} /></label>
            <label className={field}><span>{t('direction')}</span><input maxLength={20} value={loadDraft.direction} onChange={(event) => setLoadDraft({ ...loadDraft, direction: event.target.value })} className={structuralInputClass} /></label>
            <div className="grid grid-cols-2 gap-2">
              {fieldsForLoad(loadDraft).map((key) => {
                const spec = positionFields[key];
                return <div key={key} className={spec.kind === 'json' ? 'col-span-2' : 'min-w-0'}>
                  <StructuralField spec={spec} label={t(`fields.${key}`)} value={loadDraft.position[key]} onChange={(next) => changePosition(key, next)} />
                </div>;
              })}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {!readOnly && <button className={primary} type="submit">{t('saveLoad')}</button>}
              {!readOnly && loadDraft.id && <button className={danger} type="button" onClick={removeLoad}><Trash2 className="mr-1 inline h-3 w-3" />{t('remove')}</button>}
            </div>
          </fieldset>
        </form>}
      </aside>
    </div>
  );
}
