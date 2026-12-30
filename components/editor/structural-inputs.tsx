import { useState, type ChangeEvent } from 'react';
import { useTranslations } from 'next-intl';

export const structuralInputClass = 'w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const isNumberRecord = (value: unknown) => isRecord(value) && Object.values(value).every(isFiniteNumber);
const isObjectArray = (value: unknown) => Array.isArray(value) && value.every(isRecord);

const validators = {
  object: isRecord,
  objects: isObjectArray,
  objectOrObjects: (value: unknown) => isRecord(value) || isObjectArray(value),
  strings: (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string'),
  numbers: isNumberRecord,
  numberObjects: (value: unknown) => Array.isArray(value) && value.every(isNumberRecord),
  booleans: (value: unknown) => isRecord(value) && Object.values(value).every((item) => typeof item === 'boolean'),
  stringMap: (value: unknown) => isRecord(value) && Object.values(value).every((item) => typeof item === 'string'),
};

export type JsonShape = keyof typeof validators;

export type StructuralFieldSpec =
  | { kind: 'text' }
  | { kind: 'enum'; options: readonly string[] }
  | { kind: 'number'; min?: number; max?: number; exclusiveMin?: number; integer?: true }
  | { kind: 'json'; shape: JsonShape; options?: readonly string[] };

export function StructuralField({ spec, label, value, onChange }: {
  spec: StructuralFieldSpec;
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  if (spec.kind === 'json') return <StructuralJsonInput label={label} value={value} spec={spec} onChange={onChange} />;
  if (spec.kind === 'number') return <StructuralNumberInput label={label} value={value} spec={spec} onChange={onChange} />;
  const current = typeof value === 'string' ? value : '';
  return (
    <label className="block min-w-0 space-y-1 text-xs text-slate-400">
      <span>{label}</span>
      {spec.kind === 'enum'
        ? <select value={current} onChange={(event) => onChange(event.target.value || undefined)} className={structuralInputClass}>
            <option value="">—</option>
            {current && !spec.options.includes(current) && <option value={current}>{current}</option>}
            {spec.options.map((option) => <option key={option} value={option}>{option.replaceAll('_', ' ')}</option>)}
          </select>
        : <input value={current} onChange={(event) => onChange(event.target.value || undefined)} className={structuralInputClass} />}
    </label>
  );
}

function StructuralNumberInput({ label, value, spec, onChange }: {
  label: string;
  value: unknown;
  spec: Extract<StructuralFieldSpec, { kind: 'number' }>;
  onChange: (value: unknown) => void;
}) {
  const t = useTranslations('editor.structuralFields');
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState('');

  function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const n = input.valueAsNumber;
    setDraft(input.value);
    const message = input.validity.badInput
      ? t('number')
      : !input.value ? ''
      : spec.exclusiveMin !== undefined && n <= spec.exclusiveMin ? t('greaterThan', { value: spec.exclusiveMin })
      : spec.min !== undefined && n < spec.min ? t('min', { value: spec.min })
      : spec.max !== undefined && n > spec.max ? t('max', { value: spec.max })
      : spec.integer && !Number.isInteger(n) ? t('wholeNumber')
      : !Number.isFinite(n) ? t('number') : '';
    setError(message);
    input.setCustomValidity(message);
    if (!message) onChange(input.value === '' ? undefined : n);
  }

  return (
    <label className="block min-w-0 space-y-1 text-xs text-slate-400">
      <span>{label}</span>
      <input type="number" value={draft ?? (typeof value === 'number' ? value : '')} step={spec.integer ? 1 : 'any'}
        min={spec.min ?? spec.exclusiveMin} max={spec.max} aria-invalid={Boolean(error)} className={structuralInputClass}
        onChange={change} onBlur={() => { if (!error) setDraft(undefined); }} />
      {error && <span className="block text-red-400" role="alert">{error}</span>}
    </label>
  );
}

function StructuralJsonInput({ label, value, spec, onChange }: {
  label: string;
  value: unknown;
  spec: Extract<StructuralFieldSpec, { kind: 'json' }>;
  onChange: (value: unknown) => void;
}) {
  const t = useTranslations('editor.structuralFields');
  const [draft, setDraft] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const errorLabel = t(`json.${spec.options ? 'choiceOrMap' : spec.shape}`);

  function change(event: ChangeEvent<HTMLTextAreaElement>) {
    const raw = event.target.value;
    setDraft(raw);
    let parsed: unknown;
    let valid = true;
    if (spec.options?.includes(raw.trim())) {
      parsed = raw.trim();
    } else if (raw.trim()) {
      try {
        parsed = JSON.parse(raw);
        valid = validators[spec.shape](parsed);
      } catch {
        valid = false;
      }
    }
    setInvalid(!valid);
    event.target.setCustomValidity(valid ? '' : errorLabel);
    if (valid) onChange(parsed);
  }

  return (
    <label className="block space-y-1 text-xs text-slate-400">
      <span>{label} (JSON)</span>
      <textarea rows={2} value={draft ?? (value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value))} onChange={change}
        placeholder={spec.options?.join(' / ')}
        onBlur={() => { if (!invalid) setDraft(undefined); }} aria-invalid={invalid} className={structuralInputClass} />
      {invalid && <span className="block text-red-400" role="alert">{errorLabel}</span>}
    </label>
  );
}
