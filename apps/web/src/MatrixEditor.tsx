import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { SCALE_PRESETS, scaleAnswers, type AnswerInput, type MatrixLayout, type QuestionInput, type Scale, type ScalePreset } from 'survey-skipper';
import { MatrixField } from './MatrixField';

/**
 * The builder's editor for a matrix question: pick a scale instead of typing columns, edit row and column labels in
 * the table itself, paste lists or spreadsheet ranges, and set the matrix options in plain words. It writes the same
 * fields the YAML view shows (`scale`, `answers`, `rows`, `optOut`, `randomizeRows`, `layout`, `required`,
 * `validation.minRows`), so either view can be used.
 */
export interface MatrixEditorProps {
  /** Used in accessible names, such as "Question 2". */
  name: string;
  question: QuestionInput;
  onChange: (q: QuestionInput) => void;
  /** The survey's named scales. */
  scales: Record<string, Scale>;
  onScalesChange: (scales: Record<string, Scale>) => void;
  /** Saves `scale` under `name` in the survey's scales and changes the question to use it, in one edit. */
  onSaveScale: (name: string, scale: Scale, q: QuestionInput) => void;
}

const PRESETS = (Object.keys(SCALE_PRESETS) as ScalePreset[]).filter((p) => p !== 'numeric');
const LAYOUTS: { value: MatrixLayout | ''; label: string }[] = [
  { value: '', label: 'Table, or cards when narrow' },
  { value: 'cards', label: 'Always cards' },
  { value: 'one-at-a-time', label: 'One row at a time' },
  { value: 'table', label: 'Always a table (scrolls)' },
];

/** A value made from a label: lower case, words joined with `_`. Exported for tests. */
export function slug(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Whether a value was made from the label (or is a placeholder for an empty label), so it can follow the label. */
function isAutoValue(value: string, label: string | undefined): boolean {
  const base = slug(label ?? '');
  return value === '' || value === base || value.startsWith(`${base}_`) || (base === '' && /^(row|col|item)\d+(_\d+)?$/.test(value));
}

/** A value for `label` not already used by `others`. */
function uniqueValue(label: string, others: AnswerInput[], fallback: string): string {
  const base = slug(label) || fallback;
  const used = new Set(others.map((o) => textOf(o.value)));
  let candidate = base;
  for (let n = 2; used.has(candidate); n++) {
    candidate = `${base}_${String(n)}`;
  }
  return candidate;
}

/**
 * Reads pasted text as rows, or as a table: tab-separated lines give columns from the first line (after its first
 * cell) and rows from the first cell of the others. Exported for tests.
 */
export function readPaste(text: string): { rows: string[]; columns?: string[] } | undefined {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) {
    return undefined;
  }
  if (lines.every((l) => l.includes('\t'))) {
    const [head = '', ...rest] = lines;
    return { columns: head.split('\t').slice(1).map((c) => c.trim()).filter(Boolean), rows: rest.map((l) => (l.split('\t')[0] ?? '').trim()).filter(Boolean) };
  }
  return { rows: lines.map((l) => l.trim()) };
}

function list(labels: string[], existing: AnswerInput[] = []): AnswerInput[] {
  const out = [...existing];
  for (const label of labels) {
    out.push({ value: uniqueValue(label, out, `item${String(out.length + 1)}`), text: label });
  }
  return out;
}

export function MatrixEditor({ name, question: q, onChange, scales, onScalesChange, onSaveScale }: MatrixEditorProps) {
  const [advanced, setAdvanced] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [saving, setSaving] = useState<string | undefined>(undefined);
  const rowRefs = useRef<(HTMLInputElement | null)[]>([]);
  const focusRow = useRef<number | undefined>(undefined);

  const shared = typeof q.scale === 'string' ? q.scale : undefined;
  const scale: Scale = shared === undefined ? ((q.scale as Scale | undefined) ?? {}) : (scales[shared] ?? {});
  const ownColumns = (q.answers ?? []) as AnswerInput[];
  const scaleColumns = ownColumns.length === 0 ? safeScale(scale) : [];
  const fromScale = ownColumns.length === 0 && scaleColumns.length > 0;
  const columns = fromScale ? scaleColumns : ownColumns;
  const rows = (q.rows ?? []) as AnswerInput[];
  const optOut = q.optOut ?? scale.optOut;

  const set = <K extends keyof QuestionInput>(key: K, v: QuestionInput[K] | undefined) => {
    patch({ [key]: v });
  };
  const patch = (fields: Partial<QuestionInput>) => {
    const next = Object.fromEntries(Object.entries({ ...q, ...fields }).filter(([, v]) => (v as unknown) !== undefined));
    onChange({ ...next, id: q.id });
  };
  /** Changes the scale: the shared one when the question uses one (which changes every question using it), else its own. */
  const setScale = (next: Scale) => {
    const tidy = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== '')) as Scale;
    if (shared !== undefined) {
      onScalesChange({ ...scales, [shared]: tidy });
    } else {
      set('scale', Object.keys(tidy).length > 0 ? tidy : undefined);
    }
  };
  const setRows = (next: AnswerInput[]) => { set('rows', next.length > 0 ? next : undefined); };
  /** Writes the columns out, so they can be edited one by one; the scale keeps only its labels. */
  const ownedColumns = (): { answers: AnswerInput[]; scale: Scale | undefined } => {
    const labels = labelsOf(scale);
    return { answers: columns.map((c) => ({ ...c })), scale: Object.keys(labels).length > 0 ? labels : undefined };
  };
  const setColumns = (next: AnswerInput[]) => {
    const own = fromScale ? ownedColumns() : { answers: ownColumns, scale: q.scale };
    patch({ answers: next.length > 0 ? next : undefined, scale: shared === undefined ? own.scale : undefined });
  };

  const scaleChoice = shared !== undefined ? `shared:${shared}` : !fromScale ? 'custom' : scale.preset === 'numeric' || scale.preset === undefined ? 'numeric' : scale.preset;
  const chooseScale = (choice: string) => {
    const labels = shared === undefined ? labelsOf(scale) : {};
    if (choice.startsWith('shared:')) {
      patch({ scale: choice.slice('shared:'.length), answers: undefined });
    } else if (choice === 'custom') {
      const own = ownedColumns();
      patch({ answers: own.answers.length > 0 ? own.answers : [{ value: 'col1', text: 'Column 1' }], scale: own.scale });
    } else if (choice === 'numeric') {
      patch({ scale: { ...labels, preset: 'numeric', from: 1, to: 5 }, answers: undefined });
    } else {
      patch({ scale: { ...labels, preset: choice as ScalePreset }, answers: undefined });
    }
  };

  const updateRow = (i: number, label: string) => {
    const old = rows[i] ?? {};
    const auto = old.value === undefined || isAutoValue(textOf(old.value), old.text);
    const others = rows.filter((_, j) => j !== i);
    setRows(rows.map((r, j) => (j === i ? { ...r, text: label, ...(auto && !advanced ? { value: uniqueValue(label, others, `row${String(i + 1)}`) } : {}) } : r)));
  };
  const updateColumn = (i: number, label: string) => {
    const base = fromScale ? ownedColumns().answers : ownColumns;
    const old = base[i] ?? {};
    const auto = typeof old.value === 'string' && isAutoValue(old.value, old.text);
    const others = base.filter((_, j) => j !== i);
    setColumns(base.map((c, j) => (j === i ? { ...c, text: label, ...(auto && !advanced ? { value: uniqueValue(label, others, `col${String(i + 1)}`) } : {}) } : c)));
  };
  const addRowAfter = (i: number) => {
    const next = [...rows];
    next.splice(i + 1, 0, { value: uniqueValue('', rows, `row${String(rows.length + 1)}`), text: '' });
    focusRow.current = i + 1;
    setRows(next);
  };
  const moveRow = (i: number, by: -1 | 1) => {
    const next = [...rows];
    const [item] = next.splice(i, 1);
    if (item) {
      next.splice(i + by, 0, item);
    }
    setRows(next);
  };
  const onRowKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addRowAfter(i);
    }
  };
  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = readPaste(e.clipboardData.getData('text/plain'));
    if (!pasted) {
      return;
    }
    e.preventDefault();
    const keep = rows.filter((r, j) => j !== i || (r.text ?? '') !== '');
    const nextRows = list(pasted.rows, keep);
    if (pasted.columns?.length) {
      const own = fromScale ? ownedColumns() : { answers: ownColumns, scale: q.scale };
      patch({ rows: nextRows, answers: list(pasted.columns), scale: shared === undefined ? own.scale : undefined });
    } else {
      setRows(nextRows);
    }
  };
  const swap = () => {
    const own = fromScale ? ownedColumns() : { answers: ownColumns, scale: q.scale };
    patch({ rows: own.answers.filter((c) => !c.optOut), answers: rows.length > 0 ? rows : undefined, scale: shared === undefined ? own.scale : undefined });
  };

  const answerMode = q.required ? 'all' : q.validation?.minRows !== undefined ? 'some' : 'any';
  const setAnswerMode = (mode: string) => {
    const validation = { ...q.validation };
    delete validation.minRows;
    patch({
      required: mode === 'all' ? true : undefined,
      validation: mode === 'some' ? { ...validation, minRows: q.validation?.minRows ?? 1 } : Object.keys(validation).length > 0 ? validation : undefined,
    });
  };

  // Focus the row added by Enter (or Add row) once it renders.
  useEffect(() => {
    if (focusRow.current !== undefined) {
      rowRefs.current[focusRow.current]?.focus();
      focusRow.current = undefined;
    }
  }, [rows.length]);

  return (
    <div className="wide matrix-editor">
      <div className="grid">
        <label>
          <span>Scale</span>
          <select aria-label={`${name} scale`} value={scaleChoice} onChange={(e) => { chooseScale(e.target.value); }}>
            <optgroup label="Presets">
              {PRESETS.map((p) => (
                <option key={p} value={p}>{`${SCALE_PRESETS[p].title}: ${presetSummary(p)}`}</option>
              ))}
            </optgroup>
            <option value="numeric">Numbers (from … to)</option>
            {Object.keys(scales).length > 0 ? (
              <optgroup label="This survey's scales">
                {Object.keys(scales).map((n) => <option key={n} value={`shared:${n}`}>{n}</option>)}
              </optgroup>
            ) : null}
            <option value="custom">Custom columns</option>
          </select>
        </label>
        {scaleChoice === 'numeric' || (shared !== undefined && scale.preset === 'numeric') ? (
          <div className="row">
            <label>
              <span>From</span>
              <input type="number" className="narrow" aria-label={`${name} scale from`} value={scale.from ?? 1} onChange={(e) => { setScale({ ...scale, from: Number(e.target.value) }); }} />
            </label>
            <label>
              <span>To</span>
              <input type="number" className="narrow" aria-label={`${name} scale to`} value={scale.to ?? 5} onChange={(e) => { setScale({ ...scale, to: Number(e.target.value) }); }} />
            </label>
          </div>
        ) : null}
        <label>
          <span>Start label</span>
          <input aria-label={`${name} start label`} placeholder="Very bad" value={scale.startLabel ?? ''} onChange={(e) => { setScale({ ...scale, startLabel: e.target.value }); }} />
        </label>
        <label>
          <span>End label</span>
          <input aria-label={`${name} end label`} placeholder="Very good" value={scale.endLabel ?? ''} onChange={(e) => { setScale({ ...scale, endLabel: e.target.value }); }} />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={optOut !== undefined}
            onChange={(e) => {
              if (shared !== undefined) {
                setScale({ ...scale, optOut: e.target.checked ? 'No answer' : undefined });
              } else {
                set('optOut', e.target.checked ? 'No answer' : undefined);
              }
            }}
          />
          <span>Add a “No answer” column</span>
        </label>
        {optOut !== undefined ? (
          <label>
            <span>Its label</span>
            <input
              aria-label={`${name} no answer label`}
              value={optOut}
              onChange={(e) => {
                if (shared !== undefined && q.optOut === undefined) {
                  setScale({ ...scale, optOut: e.target.value });
                } else {
                  set('optOut', e.target.value);
                }
              }}
            />
          </label>
        ) : null}
      </div>
      {shared !== undefined ? (
        <p className="note">{`Uses the survey's “${shared}” scale: changes here change every question that uses it.`}</p>
      ) : null}

      <div className="matrix-grid-editor">
        <table>
          <thead>
            <tr>
              <th><span className="visually-hidden">Rows</span></th>
              {columns.map((c, i) => (
                <th key={i}>
                  <input
                    aria-label={`${name} column ${String(i + 1)} label`}
                    value={c.text ?? textOf(c.value)}
                    onChange={(e) => { updateColumn(i, e.target.value); }}
                  />
                  {advanced ? (
                    <input
                      className="value"
                      aria-label={`${name} column ${String(i + 1)} value`}
                      value={textOf(c.value)}
                      onChange={(e) => {
                        const base = fromScale ? ownedColumns().answers : ownColumns;
                        setColumns(base.map((x, j) => (j === i ? { ...x, value: scalarOf(e.target.value) } : x)));
                      }}
                    />
                  ) : null}
                  {advanced ? (
                    <input
                      type="number"
                      className="value"
                      placeholder="score"
                      aria-label={`${name} column ${String(i + 1)} score`}
                      value={c.score ?? ''}
                      onChange={(e) => {
                        const base = fromScale ? ownedColumns().answers : ownColumns;
                        setColumns(base.map((x, j) => (j === i ? withScore(x, e.target.value) : x)));
                      }}
                    />
                  ) : null}
                  {!fromScale ? (
                    <button type="button" aria-label={`Remove column ${String(i + 1)}`} title="Remove column" onClick={() => { setColumns(ownColumns.filter((_, j) => j !== i)); }}>✕</button>
                  ) : null}
                </th>
              ))}
              {optOut !== undefined ? <th className="opt-out">{optOut}</th> : null}
              <th>
                <button
                  type="button"
                  aria-label={`Add column to ${name}`}
                  title="Add column"
                  onClick={() => {
                    const base = fromScale ? ownedColumns().answers : ownColumns;
                    setColumns([...base, { value: uniqueValue('', base, `col${String(base.length + 1)}`), text: '' }]);
                  }}
                >
                  +
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <th>
                  <input
                    ref={(el) => { rowRefs.current[i] = el; }}
                    aria-label={`${name} row ${String(i + 1)} label`}
                    placeholder="Row label (Enter adds a row; paste a list)"
                    value={r.text ?? textOf(r.value)}
                    onChange={(e) => { updateRow(i, e.target.value); }}
                    onKeyDown={(e) => { onRowKey(i, e); }}
                    onPaste={(e) => { onPaste(i, e); }}
                  />
                  {advanced ? (
                    <input
                      className="value"
                      aria-label={`${name} row ${String(i + 1)} value`}
                      value={textOf(r.value)}
                      onChange={(e) => { setRows(rows.map((x, j) => (j === i ? { ...x, value: scalarOf(e.target.value) } : x))); }}
                    />
                  ) : null}
                </th>
                {columns.map((_, j) => <td key={j} aria-hidden="true">○</td>)}
                {optOut !== undefined ? <td aria-hidden="true">○</td> : null}
                <td className="row-actions">
                  <button type="button" aria-label={`Move row ${String(i + 1)} up`} disabled={i === 0} onClick={() => { moveRow(i, -1); }}>↑</button>
                  <button type="button" aria-label={`Move row ${String(i + 1)} down`} disabled={i === rows.length - 1} onClick={() => { moveRow(i, 1); }}>↓</button>
                  <button type="button" aria-label={`Remove row ${String(i + 1)}`} onClick={() => { setRows(rows.filter((_, j) => j !== i)); }}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row">
          <button type="button" onClick={() => { addRowAfter(rows.length - 1); }}>Add row</button>
          <button type="button" onClick={swap} disabled={rows.length === 0 && columns.length === 0}>Swap rows and columns</button>
          <label className="check">
            <input type="checkbox" checked={advanced} onChange={(e) => { setAdvanced(e.target.checked); }} />
            <span>Show values and scores</span>
          </label>
        </div>
      </div>

      <div className="grid">
        <label>
          <span>Respondents answer</span>
          <select aria-label={`${name} rows to answer`} value={answerMode} onChange={(e) => { setAnswerMode(e.target.value); }}>
            <option value="any">any rows they like</option>
            <option value="some">at least some rows</option>
            <option value="all">every row</option>
          </select>
        </label>
        {answerMode === 'some' ? (
          <label>
            <span>At least</span>
            <input
              type="number"
              min={1}
              className="narrow"
              aria-label={`${name} minimum rows`}
              value={q.validation?.minRows ?? 1}
              onChange={(e) => { set('validation', { ...q.validation, minRows: Math.max(0, Number(e.target.value)) }); }}
            />
          </label>
        ) : null}
        <label>
          <span>On phones</span>
          <select aria-label={`${name} layout`} value={q.layout ?? ''} onChange={(e) => { set('layout', e.target.value === '' ? undefined : e.target.value as MatrixLayout); }}>
            {LAYOUTS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={q.randomizeRows === true} onChange={(e) => { set('randomizeRows', e.target.checked ? true : undefined); }} />
          <span>Shuffle rows</span>
        </label>
      </div>

      <div className="row">
        {shared === undefined ? (
          saving === undefined ? (
            <button type="button" onClick={() => { setSaving(''); }}>Save this scale for other questions</button>
          ) : (
            <>
              <input aria-label={`${name} new scale name`} placeholder="Scale name, e.g. satisfaction" value={saving} onChange={(e) => { setSaving(slug(e.target.value) || e.target.value); }} />
              <button
                type="button"
                disabled={saving === '' || saving in scales}
                onClick={() => {
                  const stored: Scale = fromScale ? { ...scale } : { ...scale, answers: ownColumns };
                  if (q.optOut !== undefined) {
                    stored.optOut = q.optOut;
                  }
                  const next = Object.fromEntries(Object.entries({ ...q, scale: saving }).filter(([k]) => k !== 'answers' && k !== 'optOut'));
                  onSaveScale(saving, stored, { ...next, id: q.id });
                  setSaving(undefined);
                }}
              >
                Save scale
              </button>
              <button type="button" onClick={() => { setSaving(undefined); }}>Cancel</button>
            </>
          )
        ) : null}
      </div>
      <details className={narrow ? 'matrix-preview narrow' : 'matrix-preview'}>
        <summary id={`${name.replace(/\W+/g, '-')}-preview`}>Preview</summary>
        <label className="check">
          <input type="checkbox" checked={narrow} onChange={(e) => { setNarrow(e.target.checked); }} />
          <span>Preview at phone width</span>
        </label>
        <MatrixField
          question={{
            ...q,
            displayText: q.text ?? '',
            answers: [...columns, ...(optOut !== undefined ? [{ value: 'na', text: optOut, optOut: true }] : [])],
            rows,
            ...(scale.startLabel ?? scale.endLabel ?? scale.midLabel
              ? { scaleLabels: { ...(scale.startLabel ? { startLabel: scale.startLabel } : {}), ...(scale.midLabel ? { midLabel: scale.midLabel } : {}), ...(scale.endLabel ? { endLabel: scale.endLabel } : {}) } }
              : {}),
          }}
          value={undefined}
          onChange={() => undefined}
          labelledBy={`${name.replace(/\W+/g, '-')}-preview`}
        />
      </details>
    </div>
  );
}

/** A scale's labels and opt-out, without what makes its columns. */
function labelsOf(scale: Scale): Scale {
  const out: Scale = {};
  for (const key of ['startLabel', 'midLabel', 'endLabel', 'optOut'] as const) {
    if (scale[key] !== undefined) {
      out[key] = scale[key];
    }
  }
  return out;
}

function withScore(option: AnswerInput, text: string): AnswerInput {
  const next = { ...option };
  if (text === '') {
    delete next.score;
  } else {
    next.score = Number(text);
  }
  return next;
}

function textOf(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return value === undefined || value === null ? '' : JSON.stringify(value);
}

function safeScale(scale: Scale): AnswerInput[] {
  try {
    return scaleAnswers(scale);
  } catch {
    return [];
  }
}

function presetSummary(p: ScalePreset): string {
  const texts = SCALE_PRESETS[p].answers.map((a) => a.text ?? '');
  return texts.length > 2 ? `${texts[0] ?? ''} … ${texts.at(-1) ?? ''}` : texts.join(' / ');
}

function scalarOf(text: string): string | number {
  return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) ? Number(text) : text;
}
