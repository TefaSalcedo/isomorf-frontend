'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Activity, History, Network, Play, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api-client';
import type { AnalysisDesignCode, AnalysisRun, AnalysisRunSummary } from '@/types/analysis';
import { FemRunResults, FemVerdict } from './fem-run-results';

const selectClass = 'rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100';
const cardClass = 'min-w-0 rounded-xl border border-slate-800 bg-slate-950 p-4';

function useKeyedPreview<T>(key: string, load: () => Promise<T>) {
  const [outcome, setOutcome] = useState<
    { key: string; data: T } | { key: string; error: true }
  >();

  useEffect(() => {
    let current = true;
    load().then(
      (data) => { if (current) setOutcome({ key, data }); },
      () => { if (current) setOutcome({ key, error: true }); },
    );
    return () => { current = false; };
  }, [key, load]);

  return outcome?.key === key ? outcome : undefined;
}

function PanelState({ pending, error, empty, children }: {
  pending: boolean;
  error: boolean;
  empty: string;
  children?: ReactNode;
}) {
  const t = useTranslations('editor.fem');
  if (pending) return <p className="text-sm text-slate-400" role="status">{t('loading')}</p>;
  if (error) return <p className="text-sm text-rose-300" role="alert">{t('previewError')}</p>;
  return children ?? <p className="text-sm text-slate-400">{empty}</p>;
}

export function FemWorkspace({ projectId, revision, buildingCode, readOnly, flushPendingSave }: {
  projectId: string;
  revision: number;
  buildingCode?: string;
  readOnly: boolean;
  flushPendingSave: () => Promise<boolean>;
}) {
  const t = useTranslations('editor.fem');
  const format = useFormatter();
  const [selectedCode, setSelectedCode] = useState<AnalysisDesignCode>();
  const code = selectedCode ?? (buildingCode === 'ACI-318' ? 'ACI-318' : 'NSR-10');
  const [refresh, setRefresh] = useState(0);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [run, setRun] = useState<AnalysisRun>();
  const [pending, setPending] = useState<'run' | 'history' | null>(null);
  const [error, setError] = useState<{ message: string; detail?: string }>();
  const [justRun, setJustRun] = useState<AnalysisRunSummary>();

  const combinationsKey = `${projectId}/${code}/${refresh}`;
  const historyKey = `${projectId}/${refresh}/${historyRefresh}`;
  const modelKey = `${projectId}/${code}/${revision}/${refresh}`;
  const combinations = useKeyedPreview(combinationsKey, useCallback(() => api.analysisCombinations(projectId, code), [projectId, code]));
  const model = useKeyedPreview(modelKey, useCallback(() => api.analysisModel(projectId, { design_code: code }), [projectId, code]));
  const history = useKeyedPreview(historyKey, useCallback(() => api.analysisRuns(projectId), [projectId]));
  const comboRows = combinations && 'data' in combinations ? combinations.data ?? [] : [];
  const savedModel = model && 'data' in model ? model.data : null;
  const historyRows = history && 'data' in history ? history.data ?? [] : [];
  const runs = justRun && !historyRows.some((entry) => entry.id === justRun.id) ? [justRun, ...historyRows] : historyRows;

  async function runAnalysis() {
    if (readOnly || pending) return;
    setPending('run');
    setError(undefined);
    try {
      if (!await flushPendingSave()) {
        setError({ message: t('saveError') });
        return;
      }
      const result = await api.runAnalysis(projectId, { design_code: code });
      setRun(result);
      setJustRun(result);
      setHistoryRefresh((value) => value + 1);
    } catch (cause) {
      setError({ message: t('runError'), detail: cause instanceof Error ? cause.message : undefined });
    } finally {
      setPending(null);
    }
  }

  async function openRun(id: string) {
    if (pending) return;
    setPending('history');
    setError(undefined);
    try {
      setRun(await api.analysisRun(projectId, id));
    } catch (cause) {
      setError({ message: t('historyError'), detail: cause instanceof Error ? cause.message : undefined });
    } finally {
      setPending(null);
    }
  }

  function runDate(value?: string | null) {
    const date = new Date(value ?? '');
    return Number.isNaN(date.getTime()) ? '—' : format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' });
  }

  return (
    <div className="dot-grid h-full overflow-auto">
      <div className="mx-auto grid max-w-6xl gap-4 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-cyan-900/60 bg-slate-950 p-5">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold tracking-wider text-cyan-300 uppercase">
              <Activity aria-hidden="true" className="h-4 w-4" /> {t('eyebrow')}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">{t('title')}</h2>
            <p className="mt-1 max-w-xl text-sm text-slate-400">{t('subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs font-semibold text-slate-300">
              {t('designCode')}
              <select className={selectClass} value={code} disabled={pending !== null} onChange={(event) => setSelectedCode(event.target.value === 'ACI-318' ? 'ACI-318' : 'NSR-10')}>
                <option value="NSR-10">NSR-10</option>
                <option value="ACI-318">ACI-318</option>
              </select>
            </label>
            <button type="button" disabled={readOnly || pending !== null} onClick={() => void runAnalysis()} className="flex items-center gap-2 rounded-lg bg-cyan-300 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-55">
              <Play aria-hidden="true" className="h-4 w-4" /> {pending === 'run' ? t('running') : t('run')}
            </button>
          </div>
          {readOnly && <p className="w-full text-xs text-slate-400">{t('readOnly')}</p>}
        </header>
        {pending && <p className="text-sm font-semibold text-cyan-200" role="status">{pending === 'run' ? t('runningStatus') : t('loadingRun')}</p>}
        {error && <p className="rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-200" role="alert">{error.message} {error.detail}</p>}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className={cardClass}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">{t('combinations')}</h3>
              <button type="button" onClick={() => setRefresh((value) => value + 1)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-cyan-200 hover:bg-slate-800">
                <RefreshCw aria-hidden="true" className="h-3 w-3" /> {t('refresh')}
              </button>
            </div>
            <PanelState pending={!combinations} error={!!combinations && 'error' in combinations} empty={t('emptyCombinations')}>
              {comboRows.length > 0 ? (
                <ul className="max-h-48 divide-y divide-slate-800 overflow-y-auto">
                  {comboRows.map((combo) => (
                    <li key={combo.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2 text-sm">
                      <span className="min-w-12 font-mono text-xs font-bold text-cyan-200">{combo.id}</span>
                      <span className="font-medium text-slate-200">{t(combo.kind === 'service' ? 'service' : 'ultimate')}</span>
                      <span className="text-xs text-slate-400">
                        {Object.entries(combo.factors ?? {}).map(([loadCase, factor]) => `${format.number(factor)} × ${loadCase}`).join(' · ') || '—'}
                      </span>
                      <span className="text-xs text-slate-400">{combo.reference}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </PanelState>
            <div className="mt-3 border-t border-slate-800 pt-3">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Network aria-hidden="true" className="h-4 w-4 text-cyan-300" /> {t('model')}
              </h4>
              <PanelState pending={!model} error={!!model && 'error' in model} empty={t('emptyModel')}>
                {savedModel && (
                  <>
                    <p className="text-sm text-slate-400">{t('modelCounts', { nodes: savedModel.nodes?.length ?? 0, members: savedModel.members?.length ?? 0 })}</p>
                    {!!savedModel.notes?.length && (
                      <details className="mt-2 text-xs text-slate-300">
                        <summary className="cursor-pointer text-cyan-200">{t('notes')}</summary>
                        <ul className="mt-2 list-disc space-y-1 pl-4">{savedModel.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
                      </details>
                    )}
                  </>
                )}
              </PanelState>
            </div>
          </section>

          <section className={cardClass}>
            <h3 className="mb-3 flex items-center gap-2 text-base font-semibold">
              <History aria-hidden="true" className="h-4 w-4 text-cyan-300" /> {t('history')}
            </h3>
            {runs.length > 0 && (
              <ul className="mb-2 max-h-64 space-y-2 overflow-y-auto">
                {runs.map((entry) => (
                  <li key={entry.id}>
                    <button type="button" aria-pressed={entry.id === run?.id} disabled={pending !== null} onClick={() => void openRun(entry.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-left hover:border-cyan-700 aria-pressed:border-cyan-600 aria-pressed:bg-cyan-950/40 disabled:cursor-not-allowed">
                      <span>
                        <span className="block text-sm font-semibold text-slate-100">{runDate(entry.created_at)}</span>
                        <span className="block text-xs text-slate-400">{entry.design_code} · {t('revision', { revision: entry.document_revision ?? '—' })}</span>
                      </span>
                      <FemVerdict value={entry.summary?.passed} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <PanelState pending={!history && runs.length === 0} error={!!history && 'error' in history} empty={t('emptyHistory')}>
              {runs.length > 0 ? <span /> : null}
            </PanelState>
          </section>
        </div>

        {run ? <FemRunResults key={run.id} run={run} runDate={runDate(run.created_at)} /> : (
          <section className={cardClass}>
            <h3 className="text-base font-semibold">{t('results')}</h3>
            <p className="mt-2 text-sm text-slate-400">{t('emptyRun')}</p>
          </section>
        )}
      </div>
    </div>
  );
}
