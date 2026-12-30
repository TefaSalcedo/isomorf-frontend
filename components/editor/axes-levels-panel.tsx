'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { GridAxisLine, GridConfig, GridSystem, LevelsPayload, StoryLevel } from '@/types/project';
import { isStoryId } from '@/lib/editor/plan-geometry';

const input = 'min-w-0 w-full rounded border border-slate-700 bg-slate-950 p-1.5 text-slate-100';
const button = 'rounded border border-slate-600 px-2 py-1 text-slate-200 hover:bg-slate-700 disabled:opacity-50';
const systems = ['orthogonal', 'rotated', 'radial'] as const;

export function AxesLevelsPanel({ grids, stories, readOnly, onSaveGrids, onSaveLevels }: {
  grids: GridConfig;
  stories: StoryLevel[];
  readOnly: boolean;
  onSaveGrids: (payload: GridConfig) => Promise<GridConfig>;
  onSaveLevels: (payload: LevelsPayload) => Promise<LevelsPayload>;
}) {
  const t = useTranslations('editor.axes');
  const [draftGrid, setDraftGrid] = useState<GridConfig | null>(null);
  const [draftLevels, setDraftLevels] = useState<StoryLevel[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const current = draftGrid ?? grids;
  const levels = [...(draftLevels ?? stories)].sort((a, b) => a.elevation_z - b.elevation_z);

  const updateGrid = (id: string, patch: Partial<GridSystem>) => setDraftGrid({ ...current, grid_systems: current.grid_systems.map((grid) => grid.id === id ? { ...grid, ...patch } : grid) });
  const updateStory = (id: string, patch: Partial<StoryLevel>) => setDraftLevels(levels.map((level) => level.id === id ? { ...level, ...patch } : level));

  async function save(resource: 'grids' | 'levels') {
    setError('');
    const cleanStories = levels.map((level) => ({ ...level, name: level.name.trim() }));
    const cleanGrids = current.grid_systems.map((grid) => ({
      ...grid, name: grid.name.trim(),
      axes_u: grid.axes_u.map((axis) => ({ ...axis, label: axis.label.trim() })),
      axes_v: grid.axes_v.map((axis) => ({ ...axis, label: axis.label.trim() })),
    }));
    if (resource === 'levels' && (cleanStories.some((level) => !level.name || level.height <= 0 || !isStoryId(level.id))
      || new Set(cleanStories.map((level) => level.name)).size !== levels.length
      || new Set(cleanStories.map((level) => level.id)).size !== levels.length)) {
      setError(t('invalidLevels'));
      return;
    }
    if (resource === 'grids' && cleanGrids.some((grid) => !grid.name || [...grid.axes_u, ...grid.axes_v].some((axis) => !axis.label))) {
      setError(t('invalidGrids'));
      return;
    }
    setPending(true);
    try {
      if (resource === 'grids') {
        await onSaveGrids({ ...current, grid_systems: cleanGrids });
        setDraftGrid(null);
      } else {
        await onSaveLevels({ stories: cleanStories });
        setDraftLevels(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('saveError'));
    } finally {
      setPending(false);
    }
  }

  return <section className="h-full space-y-3 overflow-y-auto p-4 text-xs text-slate-300" aria-label={t('title')}>
    <h2 className="text-sm font-semibold text-slate-100">{t('title')}</h2>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    <fieldset disabled={readOnly || pending} className="space-y-5">
      <section className="space-y-2">
        <h3 className="font-semibold text-slate-100">{t('grids')}</h3>
        <Check label={t('glue')} checked={current.glue_elements} onChange={(glue_elements) => setDraftGrid({ ...current, glue_elements })} />
        {!current.grid_systems.length && <p>{t('noGrids')}</p>}
        {current.grid_systems.map((grid) => <details key={grid.id} className="space-y-2 rounded border border-slate-700 p-2" open>
          <summary className="cursor-pointer text-slate-100">{grid.name || t('grid')}</summary>
          <fieldset disabled={grid.locked} className="space-y-2">
            <label className="block">{t('gridName')}<input className={input} value={grid.name} maxLength={100} onChange={(e) => updateGrid(grid.id, { name: e.target.value })} /></label>
            <label className="block">{t('systemType')}
              <select className={input} value={grid.system_type} onChange={(e) => updateGrid(grid.id, { system_type: e.target.value as GridSystem['system_type'] })}>
                {systems.map((type) => <option key={type} value={type}>{t(type)}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Numeric label={t('originX')} value={grid.origin_x} onChange={(origin_x) => updateGrid(grid.id, { origin_x })} />
              <Numeric label={t('originY')} value={grid.origin_y} onChange={(origin_y) => updateGrid(grid.id, { origin_y })} />
              {grid.system_type !== 'orthogonal' && <Numeric label={t('rotation')} value={grid.rotation_deg} onChange={(rotation_deg) => updateGrid(grid.id, { rotation_deg })} />}
            </div>
            {(['axes_u', 'axes_v'] as const).map((key) => {
              const axes = grid[key];
              const patch = (id: string, value: Partial<GridAxisLine>) => updateGrid(grid.id, { [key]: axes.map((axis) => axis.id === id ? { ...axis, ...value } : axis) });
              const radial = grid.system_type === 'radial';
              return <fieldset key={key} className="space-y-2 rounded border border-slate-800 p-2">
                <legend>{t(radial ? (key === 'axes_u' ? 'angles' : 'radii') : key)}</legend>
                {axes.map((axis) => <div key={axis.id} className="space-y-1">
                  <div className="grid grid-cols-2 gap-1">
                    <label>{t('axisLabel')}<input className={input} value={axis.label} maxLength={32} disabled={axis.locked} onChange={(e) => patch(axis.id, { label: e.target.value })} /></label>
                    <Numeric label={t(radial && key === 'axes_u' ? 'angle' : 'coordinate')} value={axis.coordinate} disabled={axis.locked} onChange={(coordinate) => patch(axis.id, { coordinate })} />
                  </div>
                  <Check label={t('lockAxis')} checked={axis.locked} onChange={(locked) => patch(axis.id, { locked })} />
                  <Check label={t('bubbleJog')} checked={axis.bubble_jog} disabled={axis.locked} onChange={(bubble_jog) => patch(axis.id, { bubble_jog })} />
                  <button type="button" className={button} disabled={axis.locked} onClick={() => updateGrid(grid.id, { [key]: axes.filter((item) => item.id !== axis.id) })}>{t('deleteAxis')}</button>
                </div>)}
                <button type="button" className={button} onClick={() => updateGrid(grid.id, { [key]: [...axes, {
                  id: crypto.randomUUID(), label: key === 'axes_u' ? String.fromCharCode(65 + axes.length % 26) : String(axes.length + 1),
                  coordinate: radial ? key === 'axes_u' ? axes.length * 30 : (axes.length + 1) * 300 : axes.length * 300,
                  locked: false, bubble_jog: false,
                }] })}>{t(key === 'axes_u' ? 'addU' : 'addV')}</button>
              </fieldset>;
            })}
            <button type="button" className={button} onClick={() => setDraftGrid({ ...current, grid_systems: current.grid_systems.filter((item) => item.id !== grid.id) })}>{t('deleteGrid')}</button>
          </fieldset>
          <Check label={t('lockGrid')} checked={grid.locked} onChange={(locked) => updateGrid(grid.id, { locked })} />
        </details>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => setDraftGrid({ ...current, grid_systems: [...current.grid_systems, {
            id: crypto.randomUUID(), name: t('newGrid', { count: current.grid_systems.length + 1 }), system_type: 'orthogonal',
            origin_x: 0, origin_y: 0, rotation_deg: 0, locked: false, axes_u: [], axes_v: [],
          }] })}>{t('addGrid')}</button>
          <button type="button" className={button} disabled={!draftGrid} onClick={() => void save('grids')}>{t('saveGrids')}</button>
        </div>
      </section>
      <section className="space-y-2">
        <h3 className="font-semibold text-slate-100">{t('levels')}</h3>
        {!levels.length && <p>{t('noLevels')}</p>}
        {levels.map((story) => <details key={story.id} open className="space-y-2 rounded border border-slate-700 p-2">
          <summary className="cursor-pointer text-slate-100">{story.name || t('level')}</summary>
          <label className="block">{t('levelName')}<input className={input} value={story.name} maxLength={100} onChange={(e) => updateStory(story.id, { name: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <Numeric label={t('elevation')} value={story.elevation_z} onChange={(elevation_z) => updateStory(story.id, { elevation_z })} />
            <Numeric label={t('height')} value={story.height} onChange={(height) => updateStory(story.id, { height })} />
          </div>
          <Check label={t('base')} checked={story.is_base} onChange={(is_base) => updateStory(story.id, { is_base })} />
          <Check label={t('roof')} checked={story.is_roof} onChange={(is_roof) => updateStory(story.id, { is_roof })} />
          <button type="button" className={button} onClick={() => setDraftLevels(levels.filter((item) => item.id !== story.id))}>{t('deleteLevel')}</button>
        </details>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => {
            const last = levels.at(-1);
            let count = levels.length + 1;
            while (levels.some((level) => level.name === t('newLevel', { count }))) count += 1;
            setDraftLevels([...levels, { id: `level-${crypto.randomUUID()}`, name: t('newLevel', { count }), elevation_z: last ? last.elevation_z + last.height : 0,
              height: 300, is_base: !last, is_roof: false }]);
          }}>{t('addLevel')}</button>
          <button type="button" className={button} disabled={!draftLevels} onClick={() => void save('levels')}>{t('saveLevels')}</button>
        </div>
      </section>
    </fieldset>
  </section>;
}

function Numeric({ label, value, disabled, onChange }: { label: string; value: number; disabled?: boolean; onChange: (value: number) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  return <label className="block">{label}<input className={input} type="number" step="any" disabled={disabled} value={editing ?? value}
    onBlur={() => setEditing(null)} onChange={(e) => {
    setEditing(e.target.value);
    if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber);
  }} /></label>;
}

function Check({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center gap-2"><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}
