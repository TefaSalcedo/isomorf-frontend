import { useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Check, CircleHelp, X } from 'lucide-react';
import type { AnalysisRun, ConcreteCheck } from '@/types/analysis';

export function FemVerdict({ value }: { value?: boolean | null }) {
  const t = useTranslations('editor.fem');
  const verdict = value === true
    ? { label: t('pass'), style: 'bg-emerald-950 text-emerald-300', Icon: Check }
    : value === false
      ? { label: t('fail'), style: 'bg-rose-950 text-rose-300', Icon: X }
      : { label: t('notEvaluated'), style: 'bg-slate-800 text-slate-300', Icon: CircleHelp };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${verdict.style}`}>
      <verdict.Icon aria-hidden="true" className="h-3.5 w-3.5" /> {verdict.label}
    </span>
  );
}

function ResultsTable({ title, headings, rows }: {
  title: string;
  headings: string[];
  rows: { key: string; label: ReactNode; cells: ReactNode[] }[];
}) {
  const t = useTranslations('editor.fem');
  return (
    <section className="min-w-0">
      <h4 className="mb-2 text-sm font-semibold text-slate-200">{title}</h4>
      {rows.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table aria-label={title} className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-xs font-semibold text-slate-300">
              <tr>
                {headings.map((heading) => <th key={heading} scope="col" className="px-3 py-2 whitespace-nowrap">{heading}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {rows.map(({ key, label, cells }) => (
                <tr key={key}>
                  <th scope="row" className="px-3 py-2 font-medium break-all text-slate-200">{label}</th>
                  {cells.map((cell, index) => <td key={index} className="px-3 py-2 tabular-nums">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-slate-400">{t('emptyTable')}</p>}
    </section>
  );
}

function governingCombinations(check: ConcreteCheck, resultIds: ReadonlySet<string>) {
  const details = check.details;
  const candidates = [{ ratio: details?.shear?.shear_dcr, combination: details?.shear?.combination }];
  if (details && 'flexure' in details) {
    for (const flexure of [details.flexure?.positive, details.flexure?.negative]) {
      candidates.push({ ratio: flexure?.flexure_dcr, combination: flexure?.combination });
    }
    if (resultIds.has('S-L') || (details.service_deflection?.live_dcr ?? 0) > 0) {
      candidates.push({ ratio: details.service_deflection?.live_dcr, combination: 'S-L' });
    }
  }
  if (details && 'pm_interaction' in details && details.pm_interaction?.verified) {
    candidates.push({ ratio: details.pm_interaction.pm_dcr, combination: details.pm_interaction.combination });
  }
  return candidates.flatMap(({ ratio, combination }) =>
    combination && ratio === check.governing_dcr ? [combination] : []);
}

export function FemRunResults({ run, runDate }: { run: AnalysisRun; runDate: string }) {
  const t = useTranslations('editor.fem');
  const format = useFormatter();
  const { summary, results, analytical_model: model } = run;
  const combinations = results?.combinations ?? [];
  const checks = results?.concrete_checks ?? [];
  const resultIds = new Set(combinations.flatMap(({ combination }) => combination ? [combination.id] : []));
  const checkCombinations = checks.map((check) => [...new Set(governingCombinations(check, resultIds))]);
  const governing = [...new Set(checks.flatMap((check, index) =>
    check.governing_dcr === summary?.governing_dcr ? checkCombinations[index] : []))];
  const options = [...new Set([...resultIds, ...checkCombinations.flat()])];
  const failing = checks.filter((check) => check.passed === false).map((check) => check.element_id);
  const [selected, setSelected] = useState('');
  const [selectedMember, setSelectedMember] = useState('');
  const selectedCombination = options.includes(selected) ? selected
    : governing.find((id) => resultIds.has(id)) ?? options[0];
  const combo = combinations.find(({ combination }) => combination?.id === selectedCombination);
  const members = combo?.members ?? [];
  const member = members.find((entry) => entry.element_id === selectedMember) ?? members[0];
  const number = (value?: number | null) => typeof value === 'number' && Number.isFinite(value)
    ? format.number(value, { maximumSignificantDigits: 8 })
    : '—';
  const memberLabel = (id: string) => {
    const analyticalMember = model?.members?.find((entry) => entry.element_id === id);
    return analyticalMember ? t('memberLabel', { type: t(`memberTypes.${analyticalMember.element_type}`), id: id.slice(0, 8) }) : id;
  };
  const checkRows = checks.map((check, index) => ({
    key: check.element_id,
    label: (
      <details className="min-w-28">
        <summary className="cursor-pointer text-cyan-200" title={check.element_id}>{memberLabel(check.element_id)}</summary>
        <p className="mt-1 text-xs text-slate-400">{check.element_id}</p>
        {!!check.notes?.length && <ul className="mt-1 list-disc space-y-1 pl-3 text-xs font-normal break-normal">{check.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>}
      </details>
    ),
    cells: [
      check.code_references?.join(' · ') || '—',
      checkCombinations[index].join(', ') || '—',
      number(check.governing_dcr),
      <FemVerdict key="verdict" value={check.passed} />,
    ],
  }));
  const extrema = member?.extrema;

  return (
    <section className="grid min-w-0 gap-5 rounded-xl border border-slate-800 bg-slate-950 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">{t('results')}</h3>
          <p className="mt-1 text-xs text-slate-400">
            {run.design_code} · {t('revision', { revision: run.document_revision ?? '—' })} · {runDate}
          </p>
          {model && <p className="mt-1 text-xs text-slate-400">{t('runModel', { nodes: model.nodes?.length ?? 0, members: model.members?.length ?? 0 })}</p>}
        </div>
        {run.status && <p className="text-xs text-slate-400">{t('status', { status: run.status })}</p>}
      </header>

      <dl className="grid gap-px overflow-hidden rounded-lg border border-slate-800 bg-slate-800 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('overall')}</dt><dd className="mt-1"><FemVerdict value={summary?.passed} /></dd></div>
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('maxDcr')}</dt><dd className="mt-1 font-semibold tabular-nums">{number(summary?.governing_dcr)}</dd></div>
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('governing')}</dt><dd className="mt-1 break-words font-semibold">{governing.join(', ') || '—'}</dd></div>
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('failingMembers')}</dt><dd className="mt-1 break-words font-semibold">{failing.map(memberLabel).join(', ') || (summary?.passed === true ? t('none') : '—')}</dd></div>
      </dl>
      {!!summary?.notes?.length && (
        <ul className="list-disc space-y-1 pl-4 text-xs text-slate-400">{summary.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
      )}

      {selectedCombination && (
        <label className="grid w-fit gap-1 text-xs font-semibold text-slate-300">
          {t('resultCombination')}
          <select value={selectedCombination} onChange={(event) => setSelected(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100">
            {options.map((id) => <option key={id}>{id}</option>)}
          </select>
        </label>
      )}
      {combo ? (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <ResultsTable title={t('displacements')} headings={[t('node'), 'ux (m)', 'uy (m)', 'rz (rad)']}
              rows={Object.entries(combo.displacements ?? {}).map(([node, row]) => ({
                key: node, label: node, cells: [number(row.ux_m), number(row.uy_m), number(row.rz_rad)],
              }))} />
            <ResultsTable title={t('reactions')} headings={[t('node'), 'Rx (kN)', 'Ry (kN)', 'Mz (kN·m)']}
              rows={Object.entries(combo.reactions ?? {}).map(([node, row]) => ({
                key: node, label: node, cells: [number(row.fx_kn), number(row.fy_kn), number(row.mz_knm)],
              }))} />
          </div>
          {member && (
            <label className="grid w-fit gap-1 text-xs font-semibold text-slate-300">
              {t('resultMember')}
              <select value={member.element_id} onChange={(event) => setSelectedMember(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100">
                {members.map((entry) => <option key={entry.element_id} value={entry.element_id}>{memberLabel(entry.element_id)}</option>)}
              </select>
            </label>
          )}
          <ResultsTable title={t('forces')} headings={[t('station'), t('stationSide'), 'N (kN)', 'V (kN)', 'M (kN·m)', t('deflection'), t('chordDeflection')]}
            rows={(member?.critical_stations ?? []).map((station, index) => ({
              key: String(index), label: number(station.x_m),
              cells: [station.side, number(station.axial_kn), number(station.shear_kn), number(station.moment_knm), number(station.transverse_deflection_mm), number(station.chord_relative_deflection_mm)],
            }))} />
          <ResultsTable title={t('maxima')} headings={[t('quantity'), t('station'), t('value')]}
            rows={([
              ['maxMoment', extrema?.max_moment, extrema?.max_moment?.moment_knm],
              ['minMoment', extrema?.min_moment, extrema?.min_moment?.moment_knm],
              ['maxShear', extrema?.max_shear, extrema?.max_shear?.shear_kn],
              ['maxAxial', extrema?.max_axial, extrema?.max_axial?.axial_kn],
              ['deflection', extrema?.max_transverse_deflection, extrema?.max_transverse_deflection?.transverse_deflection_mm],
              ['chordDeflection', extrema?.max_chord_relative_deflection, extrema?.max_chord_relative_deflection?.chord_relative_deflection_mm],
            ] as const).flatMap(([quantity, extremum, value]) => extremum
              ? [{ key: quantity, label: t(quantity), cells: [number(extremum.x_m), number(value)] }]
              : [])} />
        </>
      ) : <p className="text-sm text-slate-400">{t('emptyCombinationResults')}</p>}

      <ResultsTable title={t('checks', { code: run.design_code === 'ACI-318' ? 'ACI 318-19' : 'NSR-10 Título C' })}
        headings={[t('element'), t('clause'), t('combination'), 'DCR', t('verdict')]} rows={checkRows} />
    </section>
  );
}
