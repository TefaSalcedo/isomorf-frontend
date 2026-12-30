'use client';

import { useEffect, useId, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import {
  ASCE, COLOMBIA_CITIES, DISSIPATION, evaluateSeismicLocal, findColombianCity, FRAME_CLASSES, HEIGHT_FACTORS,
  NSR, PLAN_FACTORS, readSeismicCities, SITE_CLASSES, SOIL_PROFILES, spectrumAt, switchRegulatoryCode, SYSTEMS, USE_GROUPS,
} from '@/lib/engineering/regulatory';
import type { HeightIrregularity, PlanIrregularity, SeismicDesignConfig, SeismicEvaluation, SeismicNotice, SeismicSpectrum } from '@/types/seismic';

const inputClass = 'mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none';
const gridClass = 'grid grid-cols-2 gap-2';
const cardClass = 'min-w-0 space-y-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3';
const headingClass = 'text-sm font-semibold text-slate-100';

export function RegulatoryPanel({ config, onChange }: {
  config: SeismicDesignConfig;
  onChange: (config: SeismicDesignConfig) => void;
}) {
  const t = useTranslations('editor.panels.regulatory');
  const fmt = useFormatter();
  const cityListId = useId();
  const [cities, setCities] = useState(COLOMBIA_CITIES);
  const [cityDraft, setCityDraft] = useState<string | null>(null);
  const [remote, setRemote] = useState<{ config: SeismicDesignConfig; evaluation: SeismicEvaluation }>();
  const nsr = config.design_code === NSR;
  const server = remote?.config === config;
  const evaluation = server ? remote.evaluation : evaluateSeismicLocal(config);
  const update = (patch: Partial<SeismicDesignConfig>) => onChange({ ...config, ...patch });
  const number = (value: number | null, digits = 2) => value === null ? '—' : fmt.number(value, {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });

  useEffect(() => {
    const controller = new AbortController();
    void api.getSeismicCatalog(controller.signal).then((catalog) => {
      const rows = readSeismicCities(catalog);
      if (!rows || controller.signal.aborted) return;
      setCities([...rows, ...COLOMBIA_CITIES.filter(({ city }) => !findColombianCity(city, rows))]);
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void api.evaluateSeismic(config, controller.signal).then((result) => {
        if (!controller.signal.aborted && result?.evaluation?.design_code === config.design_code) {
          setRemote({ config, evaluation: result.evaluation });
        }
      }).catch(() => undefined);
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [config]);

  function applyCity(value: string, manual: boolean) {
    const city = findColombianCity(value, cities);
    if (city) {
      if (city.city !== config.city || city.department !== config.department) {
        update({ ...city, fa_override: null, fv_override: null });
      }
    } else if (manual && value.trim() !== (config.city ?? '')) {
      update({ city: value.trim() || null, department: null });
    }
  }

  function noticeText(notice: SeismicNotice) {
    const key = `notices.${notice.code}`;
    return !server && t.has(key) ? t(key, {
      zone: t(`zones.${evaluation.seismic_zone ?? 'Baja'}`),
      dissipation: config.dissipation_capacity,
      frame: config.asce_frame_class,
      sdc: config.sdc,
      corner: nsr ? 'TC' : 'TS',
    }) : notice.message;
  }

  const issues = (notices: SeismicNotice[], error: boolean) => notices.map((notice) => (
    <li key={notice.code} className={`rounded-md border px-2.5 py-2 text-xs leading-relaxed ${error
      ? 'border-red-900 bg-red-950/50 text-red-200'
      : 'border-amber-900 bg-amber-950/40 text-amber-200'}`}>
      <span className="block font-semibold">{notice.reference}</span>
      {noticeText(notice)}
    </li>
  ));

  return (
    <section aria-label={t('title')} className="@container space-y-3">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-100">{t('title')}</h2>
        <div role="group" aria-label={t('designCode')} className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          {([NSR, ASCE] as const).map((code) => (
            <button key={code} type="button" aria-pressed={config.design_code === code}
              onClick={() => onChange(switchRegulatoryCode(config, code))}
              className="rounded-md px-2 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 aria-pressed:bg-cyan-950 aria-pressed:text-cyan-200">
              {code === NSR ? t('nsr') : code}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-full border border-cyan-900 bg-cyan-950/50 px-2 py-0.5 text-cyan-200">
            {nsr ? t('hazard', { zone: evaluation.seismic_zone ? t(`zones.${evaluation.seismic_zone}`) : '—' }) : `SDC ${evaluation.sdc ?? config.sdc}`}
          </span>
          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-slate-300">{evaluation.edition}</span>
          <span className={`rounded-full border px-2 py-0.5 ${evaluation.guardrails.is_blocked
            ? 'border-red-900 bg-red-950/50 text-red-200' : 'border-emerald-900 bg-emerald-950/50 text-emerald-200'}`}>
            {t(evaluation.guardrails.is_blocked ? 'blocked' : 'ready')}
          </span>
        </div>
      </div>

      <div className="grid items-start gap-3 @min-[560px]:grid-cols-2">
        <div className="space-y-3">
          <section className={cardClass}>
            <h3 className={headingClass}>{t('location')}</h3>
            <div className={gridClass}>
              {nsr ? <>
                <label className="col-span-2 text-xs text-slate-300">
                  {t('city')}
                  <input list={cityListId} autoComplete="off" maxLength={120} className={inputClass} value={cityDraft ?? config.city ?? ''}
                    onChange={(event) => { setCityDraft(event.target.value); applyCity(event.target.value, false); }}
                    onBlur={(event) => { applyCity(event.target.value, true); setCityDraft(null); }} />
                  <datalist id={cityListId}>
                    {cities.map(({ city, department }) => <option key={`${department}/${city}`} value={city} label={department} />)}
                  </datalist>
                </label>
                <label className="col-span-2 text-xs text-slate-300">
                  {t('department')}
                  <input maxLength={120} className={inputClass} value={config.department ?? ''}
                    onChange={(event) => update({ department: event.target.value || null })} />
                </label>
                <NumberField label="Aa" value={config.aa} min={.05} max={.5} onChange={(aa) => { if (aa !== null) update({ aa }); }} />
                <NumberField label="Av" value={config.av} min={.05} max={.5} onChange={(av) => { if (av !== null) update({ av }); }} />
                <SelectField label={t('soil')} options={SOIL_PROFILES} value={config.soil_profile}
                  optionLabel={(profile) => t(`profiles.${profile}`)} onChange={(soil_profile) => update({ soil_profile })} />
                <SelectField label={t('useGroup')} options={USE_GROUPS} value={config.use_group} onChange={(use_group) => update({ use_group })} />
              </> : <>
                <NumberField label="SDS (g)" value={config.sds} min={0} max={5} exclusive onChange={(sds) => update({ sds })} />
                <NumberField label="SD1 (g)" value={config.sd1} min={0} max={5} exclusive onChange={(sd1) => update({ sd1 })} />
                <NumberField label="TL (s)" value={config.tl_asce} min={0} max={30} exclusive onChange={(tl_asce) => update({ tl_asce })} />
                <SelectField label={t('sdc')} options={SOIL_PROFILES} value={config.sdc} onChange={(sdc) => update({ sdc })} />
                <SelectField label={t('siteClass')} options={SITE_CLASSES} value={config.site_class} onChange={(site_class) => update({ site_class })} />
                <SelectField label={t('riskCategory')} options={USE_GROUPS} value={config.risk_category} onChange={(risk_category) => update({ risk_category })} />
                <NumberField label={t('rho')} value={config.redundancy_rho} min={1} max={1.3}
                  onChange={(redundancy_rho) => { if (redundancy_rho !== null) update({ redundancy_rho }); }} />
              </>}
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded bg-slate-950 px-2 py-1.5 text-xs text-cyan-100">
              {nsr && <span>Fa: {number(evaluation.fa)} · Fv: {number(evaluation.fv)}</span>}
              <span>{nsr ? 'I' : 'Ie'} = {number(evaluation.importance_factor)}</span>
            </div>
            {nsr && <details className="space-y-2 text-xs text-slate-300">
              <summary className="cursor-pointer hover:text-cyan-200">{t('microzone')}</summary>
              <div className={gridClass}>
                <NumberField label={t('faOverride')} value={config.fa_override} min={0} max={5} exclusive onChange={(fa_override) => update({ fa_override })} />
                <NumberField label={t('fvOverride')} value={config.fv_override} min={0} max={5} exclusive onChange={(fv_override) => update({ fv_override })} />
              </div>
            </details>}
            <p className="text-[11px] leading-relaxed text-slate-400">{t(nsr ? 'nsrLocationNote' : 'asceLocationNote')}</p>
          </section>

          <section className={cardClass}>
            <h3 className={headingClass}>{t('system')}</h3>
            <div className={gridClass}>
              <SelectField label={t('structuralSystem')} options={SYSTEMS} value={config.structural_system}
                optionLabel={(system) => t(`systems.${system}`)} onChange={(structural_system) => update({ structural_system })} />
              {nsr
                ? <SelectField label={t('dissipation')} options={DISSIPATION} value={config.dissipation_capacity} onChange={(dissipation_capacity) => update({ dissipation_capacity })} />
                : <SelectField label={t('frameClass')} options={FRAME_CLASSES} value={config.asce_frame_class} onChange={(asce_frame_class) => update({ asce_frame_class })} />}
              <NumberField label={t('fc')} value={config.fc_mpa} min={17} max={100}
                onChange={(fc_mpa) => { if (fc_mpa !== null) update({ fc_mpa }); }} />
            </div>
            {nsr && <details className="space-y-2 text-xs text-slate-300">
              <summary className="cursor-pointer hover:text-cyan-200">{t('irregularities')}</summary>
              <Irregularities<PlanIrregularity> title={t('plan')} factors={PLAN_FACTORS} selected={config.plan_irregularities}
                onChange={(plan_irregularities) => update({ plan_irregularities })} />
              <Irregularities<HeightIrregularity> title={t('height')} factors={HEIGHT_FACTORS} selected={config.height_irregularities}
                onChange={(height_irregularities) => update({ height_irregularities })} />
              <label className="flex items-start gap-1.5"><input type="checkbox" className="mt-0.5 accent-cyan-400" checked={config.non_redundant}
                onChange={(event) => update({ non_redundant: event.target.checked })} />{t('nonRedundant')}</label>
            </details>}
            <Metrics entries={[
              [nsr ? 'R₀ → R' : 'R', nsr ? `${number(evaluation.r0)} → ${number(evaluation.r_effective)}` : number(evaluation.r_effective)],
              ['Ω₀', number(evaluation.omega_0)],
              [nsr ? 'φa · φp · φr' : 'Cd', nsr ? [evaluation.phi_a, evaluation.phi_p, evaluation.phi_r].map((value) => number(value)).join(' × ') : number(evaluation.cd)],
            ]} />
            {nsr && <p className="text-[11px] text-slate-400">{t(evaluation.r_floor_applied ? 'rFloor' : 'rEquation')}</p>}
          </section>
        </div>

        <div className="space-y-3">
          <section className={cardClass}>
            <h3 className={headingClass}>{t('spectrum')}</h3>
            <SpectrumChart key={config.design_code} spectrum={evaluation.spectrum} nsr={nsr} />
            <p className="text-[11px] leading-relaxed text-slate-400">{t(nsr ? 'nsrCurve' : 'asceCurve')}</p>
          </section>

          <section className={cardClass}>
            <h3 className={headingClass}>{t('guardrails')}</h3>
            <div aria-live="polite" className="space-y-2">
              {evaluation.guardrails.is_blocked
                ? <ul className="space-y-1.5">{issues(evaluation.guardrails.blocking_errors, true)}</ul>
                : <p className="rounded-md border border-emerald-900 bg-emerald-950/50 px-2.5 py-2 text-xs text-emerald-200">{t('noBlocks')}</p>}
              {!!evaluation.guardrails.warnings.length && <ul className="space-y-1.5">{issues(evaluation.guardrails.warnings, false)}</ul>}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">{t('mapping', {
              code: evaluation.dual_mapping.equivalent_code,
              group: evaluation.dual_mapping.use_group_or_risk_category,
              soil: evaluation.dual_mapping.soil_or_site_class,
              detailing: evaluation.dual_mapping.dissipation_or_frame_class,
            })}</p>
            {!server && <p className="text-[11px] text-slate-400">{t('localPreview')}</p>}
          </section>
        </div>
      </div>
    </section>
  );
}

function NumberField({ label, value, min, max, exclusive, onChange }: {
  label: string; value: number | null; min: number; max?: number; exclusive?: boolean;
  onChange: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const t = useTranslations('editor.panels.regulatory');
  const errorId = useId();
  const invalid = (value: number) => !Number.isFinite(value) || (exclusive ? value <= min : value < min) || (max !== undefined && value > max);
  const hasError = draft !== null && draft !== '' && invalid(Number(draft));
  return (
    <label className="min-w-0 text-xs text-slate-300">
      {label}
      <input type="number" step="any" min={min} max={max} value={draft ?? value ?? ''} className={inputClass}
        aria-invalid={hasError} aria-describedby={hasError ? errorId : undefined}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          if (raw === '' && !event.target.validity.badInput) onChange(null);
          else if (raw !== '' && !invalid(event.target.valueAsNumber)) onChange(event.target.valueAsNumber);
        }}
        onBlur={() => setDraft(null)} />
      {hasError && <span id={errorId} className="text-red-300">{t('invalidNumber')}</span>}
    </label>
  );
}

function SelectField<T extends string>({ label, options, value, optionLabel, onChange }: {
  label: string; options: readonly T[]; value: T; optionLabel?: (option: T) => string; onChange: (value: T) => void;
}) {
  return (
    <label className="min-w-0 text-xs text-slate-300">
      {label}
      <select className={inputClass} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => <option key={option} value={option}>{optionLabel?.(option) ?? option}</option>)}
      </select>
    </label>
  );
}

function Irregularities<T extends string>({ title, factors, selected, onChange }: {
  title: string; factors: Record<T, number>; selected: T[]; onChange: (selected: T[]) => void;
}) {
  const t = useTranslations('editor.panels.regulatory');
  const fmt = useFormatter();
  return (
    <fieldset className="grid gap-1 rounded border border-slate-800 px-2 pb-2">
      <legend className="px-1 font-semibold">{title}</legend>
      {(Object.keys(factors) as T[]).map((key) => (
        <label key={key} className="flex gap-1.5">
          <input type="checkbox" className="accent-cyan-400" checked={selected.includes(key)}
            onChange={(event) => onChange(event.target.checked ? [...selected, key] : selected.filter((value) => value !== key))} />
          {key} · {t(`irregularityNames.${key as PlanIrregularity | HeightIrregularity}`)} · {fmt.number(factors[key], { minimumFractionDigits: 2 })}
        </label>
      ))}
    </fieldset>
  );
}

function Metrics({ entries }: { entries: [string, string][] }) {
  return (
    <dl className="grid grid-cols-3 gap-1">
      {entries.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded border border-slate-800 bg-slate-950 px-1.5 py-1.5">
          <dt className="text-[10px] text-slate-400">{label}</dt>
          <dd className="mt-0.5 text-xs font-semibold break-words text-cyan-100 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SpectrumChart({ spectrum, nsr }: { spectrum: SeismicSpectrum; nsr: boolean }) {
  const t = useTranslations('editor.panels.regulatory');
  const fmt = useFormatter();
  const id = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const { t0, tc_or_ts: corner, tl, sa_max: peak, points } = spectrum;
  if (!spectrum.available || t0 === null || corner === null || tl === null || peak === null || !points.length) {
    return <p className="rounded-md border border-red-900 bg-red-950/40 px-2 py-3 text-xs text-red-200">{t('noSpectrum')}</p>;
  }

  const period = nsr ? 'TC' : 'TS';
  const end = Math.max(1, tl, points[points.length - 1].t);
  const ceiling = Math.max(peak, ...points.map(({ sa }) => sa)) * 1.12 || 1;
  const left = 42, top = 23, width = 340, height = 134, bottom = top + height;
  const x = (p: number) => left + p / end * width;
  const y = (a: number) => bottom - a / ceiling * height;
  const at = Math.min(cursor ?? corner, end);
  const sa = spectrumAt(spectrum, at) ?? 0;
  const path = points.map(({ t, sa }, i) => `${i ? 'L' : 'M'}${x(t)} ${y(sa)}`).join(' ');
  const num = (value: number, digits = 3) => fmt.number(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const markers: [number, string][] = [[t0, 'T₀'], [corner, period], [tl, 'TL']];

  return (
    <>
      <Metrics entries={[[t('peak'), num(peak)], [`${period} (s)`, num(corner)], ['TL (s)', num(tl)]]} />
      <svg viewBox="0 0 400 195" role="img" aria-label={t('curveLabel')} className="w-full rounded bg-slate-950">
        <g fill="#94a3b8" fontSize="11">
          <text x="8" y="12">Sa (g)</text>
          {[0, 1, 2, 3, 4].map((tick) => {
            const value = ceiling * tick / 4;
            return <g key={tick}><path d={`M${left} ${y(value)} H${left + width}`} stroke="#334155" />
              <text x={left - 5} y={y(value) + 3} textAnchor="end">{num(value, 2)}</text></g>;
          })}
          <path d={`${path} L${x(points[points.length - 1].t)} ${bottom} H${x(points[0].t)} Z`} fill="#155e75" fillOpacity=".4" />
          <path d={path} stroke="#67e8f9" fill="none" strokeWidth="2" />
          {markers.map(([marker, label], i) => (
            <g key={label} fill="#cbd5e1">
              <path d={`M${x(marker)} ${y(spectrumAt(spectrum, marker) ?? 0)} V${bottom}`} stroke="#94a3b8" strokeDasharray="3 3" />
              <text x={x(marker)} y={bottom + (i === 1 ? 26 : 13)} textAnchor="middle">{label}</text>
            </g>
          ))}
          <text x={left + width} y={190} textAnchor="end">T (s)</text>
        </g>
        <path d={`M${x(at)} ${y(sa)} V${bottom}`} stroke="#fde68a" strokeDasharray="4 3" />
        <circle cx={x(at)} cy={y(sa)} r="3.5" fill="#fde68a" />
      </svg>
      <label className="block text-xs text-slate-300" htmlFor={id}>{t('period')}</label>
      <input id={id} type="range" min={0} max={end} step={.001} value={at}
        onChange={(event) => setCursor(event.target.valueAsNumber)} className="w-full accent-cyan-400" />
      <output htmlFor={id} className="block text-xs text-cyan-100 tabular-nums">T = {num(at)} s · Sa = {num(sa)} g · T₀ = {num(t0)} s</output>
    </>
  );
}
