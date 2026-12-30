import { useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Check, CircleHelp, X } from 'lucide-react';
import type { AnalysisRun } from '@/types/analysis';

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
                  <th scope="row" className="px-3 py-2 font-medium text-slate-200">{label}</th>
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

export function FemRunResults({ run, runDate }: { run: AnalysisRun; runDate: string }) {
  const t = useTranslations('editor.fem');
  const format = useFormatter();
  const { summary, results, analytical_model: model } = run;
  const combinations = Object.entries(results?.combinations ?? {}).filter(([, value]) => value != null);
  const [selected, setSelected] = useState('');
  const active = combinations.find(([id]) => id === selected)
    ?? combinations.find(([id]) => id === summary?.governing_combination)
    ?? combinations[0];
  const combo = active?.[1];
  const number = (value?: number | null) => typeof value === 'number' && Number.isFinite(value)
    ? format.number(value, { maximumSignificantDigits: 8 })
    : '—';
  const checks = Object.entries(results?.checks ?? {}).flatMap(([element, entries]) =>
    (entries ?? []).map((check, index) => ({
      key: `${element}:${index}`,
      label: element,
      cells: [check.name ?? '—', check.clause ?? '—', check.combination_id ?? '—', number(check.dcr), <FemVerdict key="verdict" value={check.pass} />],
    })),
  );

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
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('overall')}</dt><dd className="mt-1"><FemVerdict value={summary?.overall_pass} /></dd></div>
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('maxDcr')}</dt><dd className="mt-1 font-semibold tabular-nums">{number(summary?.max_dcr)}</dd></div>
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('governing')}</dt><dd className="mt-1 break-words font-semibold">{summary?.governing_combination ?? '—'}</dd></div>
        <div className="min-w-0 bg-slate-900 p-3"><dt className="text-xs text-slate-400">{t('failingMembers')}</dt><dd className="mt-1 break-words font-semibold">{summary?.failing_members?.join(', ') || (summary?.failing_members ? t('none') : '—')}</dd></div>
      </dl>

      {active && combo ? (
        <>
          <label className="grid w-fit gap-1 text-xs font-semibold text-slate-300">
            {t('resultCombination')}
            <select value={active[0]} onChange={(event) => setSelected(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100">
              {combinations.map(([id]) => <option key={id}>{id}</option>)}
            </select>
          </label>
          <div className="grid gap-4 xl:grid-cols-2">
            <ResultsTable title={t('displacements')} headings={[t('node'), 'ux (m)', 'uy (m)', 'rz (rad)']}
              rows={(combo.nodal_displacements ?? []).map((row) => ({
                key: row.node_id, label: row.node_id, cells: [number(row.ux_m), number(row.uy_m), number(row.rz_rad)],
              }))} />
            <ResultsTable title={t('reactions')} headings={[t('node'), 'Rx (kN)', 'Ry (kN)', 'Mz (kN·m)']}
              rows={(combo.reactions ?? []).map((row) => ({
                key: row.node_id, label: row.node_id, cells: [number(row.Rx_kN), number(row.Ry_kN), number(row.Mz_kNm)],
              }))} />
          </div>
          <ResultsTable title={t('forces')} headings={[t('element'), t('station'), 'N (kN)', 'V (kN)', 'M (kN·m)', t('deflection')]}
            rows={(combo.member_forces ?? []).flatMap((member) => (member.stations ?? []).map((station, index) => ({
              key: `${member.element_id}:${index}`, label: member.element_id,
              cells: [number(station.x_m), number(station.N), number(station.V), number(station.M), number(station.deflection_m)],
            })))} />
          <ResultsTable title={t('maxima')} headings={[t('element'), t('quantity'), t('station'), t('value')]}
            rows={(combo.member_forces ?? []).flatMap((member) =>
              ([
                ['N (kN)', member.interior_maxima?.N],
                ['V (kN)', member.interior_maxima?.V],
                ['M (kN·m)', member.interior_maxima?.M],
                [t('deflection'), member.deflection],
              ] as const).flatMap(([quantity, extremum]) => extremum
                ? [{ key: `${member.element_id}:${quantity}`, label: member.element_id, cells: [quantity, number(extremum.x_m), number(extremum.value)] }]
                : []),
            )} />
        </>
      ) : <p className="text-sm text-slate-400">{t('emptyCombinationResults')}</p>}

      <ResultsTable title={t('checks', { code: run.design_code === 'ACI-318' ? 'ACI 318-19' : 'NSR-10 Título C' })}
        headings={[t('element'), t('check'), t('clause'), t('combination'), 'DCR', t('verdict')]} rows={checks} />
    </section>
  );
}
