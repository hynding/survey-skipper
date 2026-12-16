import { useState } from 'react';
import type { AnswerValue, MatrixLayout, MatrixValue, ScalarValue } from 'survey-skipper';
import type { QuestionView } from './api';

export interface MatrixFieldProps {
  question: QuestionView;
  value: AnswerValue | undefined;
  onChange: (value: AnswerValue | undefined) => void;
  /** The id of the question's label. */
  labelledBy: string;
  describedBy?: string | undefined;
}

interface Column {
  value: ScalarValue;
  label: string;
  optOut: boolean;
  exclusive: boolean;
  /** The scale label this column sits under, such as "Very bad" on the first column. */
  anchor?: string;
}

interface Row {
  value: string;
  label: string;
  /** The label at the right-hand end, for a semantic differential. */
  endLabel?: string;
}

/** A matrix question: one choice per row, as a table, cards, or one row at a time. */
export function MatrixField({ question, value, onChange, labelledBy, describedBy }: MatrixFieldProps) {
  const columns = columnsOf(question);
  const rows: Row[] = (question.rows ?? []).map((r) => {
    const v = String((r as { value?: ScalarValue }).value ?? '');
    const endText = (r as { endText?: string }).endText;
    return { value: v, label: (r as { text?: string }).text ?? v, ...(endText === undefined ? {} : { endLabel: endText }) };
  });
  const picked: Record<string, unknown> = value !== undefined && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const multiple = question.cell === 'checkbox';
  const unique = question.validation?.uniqueColumns === true;
  const pick = (row: string, column: ScalarValue) => {
    const base = unique && !columns.find((c) => c.value === column)?.optOut
      ? Object.fromEntries(Object.entries(picked as MatrixValue).filter(([r, v]) => r === row || v !== column))
      : (picked as MatrixValue);
    onChange({ ...base, [row]: multiple ? toggle(columns, listOf(picked[row]), column) : column });
  };
  const isPicked = (row: string, column: ScalarValue) => (multiple ? listOf(picked[row]).includes(column) : picked[row] === column);
  const layout: MatrixLayout = question.layout ?? 'auto';
  const id = `q-${String(question.id)}`;

  if (question.groups?.length) {
    return <GroupGrid id={id} question={question} rows={rows} picked={picked} onChange={onChange} labelledBy={labelledBy} describedBy={describedBy} />;
  }
  if (question.cell === 'number' && columns.length === 0) {
    return <ConstantSum id={id} question={question} rows={rows} picked={picked} onChange={onChange} labelledBy={labelledBy} describedBy={describedBy} />;
  }
  if (question.cell === 'text' || question.cell === 'number') {
    return <InputGrid id={id} question={question} rows={rows} columns={columns} picked={picked} onChange={onChange} labelledBy={labelledBy} describedBy={describedBy} />;
  }

  if (layout === 'one-at-a-time') {
    return (
      <OneRowAtATime id={id} rows={rows} columns={columns} isPicked={isPicked} pick={pick} multiple={multiple} labelledBy={labelledBy} describedBy={describedBy} />
    );
  }

  if (question.cell === 'select') {
    return (
      <div className="matrix-wrap layout-table">
        <table className="matrix matrix-select" aria-labelledby={labelledBy} aria-describedby={describedBy}>
          <tbody>
            {rows.map((row) => (
              <tr key={row.value}>
                <th scope="row">
                  <label htmlFor={`${id}-${row.value}`}>{row.label}</label>
                </th>
                <td>
                  <select
                    id={`${id}-${row.value}`}
                    value={picked[row.value] === undefined ? '' : columns.findIndex((c) => c.value === picked[row.value])}
                    onChange={(e) => {
                      const c = columns[Number(e.target.value)];
                      if (c) {
                        pick(row.value, c.value);
                      }
                    }}
                  >
                    <option value="" disabled>Choose…</option>
                    {columns.map((c, i) => <option key={String(c.value)} value={i}>{cellName(c)}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const scale = columns.filter((c) => !c.optOut);
  const labels = question.scaleLabels;
  const bipolar = rows.some((r) => r.endLabel !== undefined);
  return (
    <div className={`matrix-wrap layout-${layout}`}>
      <table className="matrix" aria-labelledby={labelledBy} aria-describedby={describedBy}>
        <thead>
          {labels && (labels.startLabel ?? labels.midLabel ?? labels.endLabel) !== undefined ? (
            <tr className="scale-labels">
              <td />
              <td colSpan={scale.length}>
                <div className="scale-ends">
                  <span>{labels.startLabel}</span>
                  <span>{labels.midLabel}</span>
                  <span>{labels.endLabel}</span>
                </div>
              </td>
              {columns.length > scale.length ? <td colSpan={columns.length - scale.length} /> : null}
            </tr>
          ) : null}
          <tr>
            <td />
            {columns.map((c) => (
              <th key={String(c.value)} scope="col" className={c.optOut ? 'opt-out' : undefined}>{c.label}</th>
            ))}
            {bipolar ? <td /> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.value}>
              <th scope="row" id={`${id}-row-${row.value}`}>{row.label}</th>
              {columns.map((c) => (
                <td key={String(c.value)} className={c.optOut ? 'opt-out' : undefined}>
                  <label className="cell">
                    <input
                      type={multiple ? 'checkbox' : 'radio'}
                      name={`${id}-${row.value}`}
                      aria-label={`${row.endLabel === undefined ? row.label : `${row.label} to ${row.endLabel}`}: ${cellName(c)}`}
                      checked={isPicked(row.value, c.value)}
                      onChange={() => { pick(row.value, c.value); }}
                    />
                    <span className="cell-label" aria-hidden="true">
                      {c.label}
                      {c.anchor !== undefined && c.anchor !== c.label ? <small>{c.anchor}</small> : null}
                    </span>
                  </label>
                </td>
              ))}
              {bipolar ? <th scope="row" className="end-label">{row.endLabel}</th> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface OneRowProps {
  id: string;
  rows: Row[];
  columns: Column[];
  isPicked: (row: string, column: ScalarValue) => boolean;
  pick: (row: string, column: ScalarValue) => void;
  /** Several columns per row: picks toggle, and the respondent moves on with Next row. */
  multiple: boolean;
  labelledBy: string;
  describedBy?: string | undefined;
}

/** One row at a time: picking a column moves on to the next row (unless several can be picked). */
function OneRowAtATime({ id, rows, columns, isPicked, pick, multiple, labelledBy, describedBy }: OneRowProps) {
  const firstOpen = rows.findIndex((r) => !columns.some((c) => isPicked(r.value, c.value)));
  const [current, setCurrent] = useState(firstOpen === -1 ? 0 : firstOpen);
  const row = rows[Math.min(current, rows.length - 1)];
  if (!row) {
    return null;
  }
  const index = rows.indexOf(row);
  return (
    <div className="matrix-step" role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <p className="note" aria-live="polite">
        {`${String(index + 1)} of ${String(rows.length)}`}
      </p>
      <div role={multiple ? 'group' : 'radiogroup'} aria-labelledby={`${id}-step-label`} className="matrix-step-options">
        <span id={`${id}-step-label`} className="matrix-step-row">{row.label}</span>
        {columns.map((c) => (
          <button
            key={String(c.value)}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={isPicked(row.value, c.value)}
            aria-label={cellName(c)}
            className={c.optOut ? 'opt-out' : undefined}
            onClick={() => {
              pick(row.value, c.value);
              if (!multiple && index < rows.length - 1) {
                setCurrent(index + 1);
              }
            }}
          >
            {c.label}
            {c.anchor !== undefined && c.anchor !== c.label ? <small>{c.anchor}</small> : null}
          </button>
        ))}
      </div>
      <div className="matrix-step-nav">
        <button type="button" disabled={index === 0} onClick={() => { setCurrent(index - 1); }}>Previous row</button>
        <button type="button" disabled={index === rows.length - 1} onClick={() => { setCurrent(index + 1); }}>Next row</button>
      </div>
    </div>
  );
}

interface GridProps {
  id: string;
  question: QuestionView;
  rows: Row[];
  picked: Record<string, unknown>;
  onChange: (value: AnswerValue | undefined) => void;
  labelledBy: string;
  describedBy?: string | undefined;
}

/** Side-by-side scales: a choice on each group's scale in every row. */
function GroupGrid({ id, question, rows, picked, onChange, labelledBy, describedBy }: GridProps) {
  const groups = (question.groups ?? []).map((g) => ({
    id: g.id,
    label: g.text ?? g.id,
    columns: (g.answers ?? []).map((a) => {
      const { value, text, optOut } = a as { value?: ScalarValue; text?: string; optOut?: boolean };
      return { value: value ?? '', label: text ?? String(value ?? ''), optOut: optOut === true };
    }),
  }));
  const cellOf = (row: string): Record<string, ScalarValue> => {
    const v = picked[row];
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, ScalarValue>) : {};
  };
  return (
    <div className={`matrix-wrap layout-${question.layout === 'table' ? 'table' : question.layout === 'cards' ? 'cards' : 'auto'}`}>
      <table className="matrix matrix-groups" aria-labelledby={labelledBy} aria-describedby={describedBy}>
        <thead>
          <tr className="group-titles">
            <td />
            {groups.map((g) => <th key={g.id} scope="colgroup" colSpan={g.columns.length}>{g.label}</th>)}
          </tr>
          <tr>
            <td />
            {groups.flatMap((g) =>
              g.columns.map((c, i) => (
                <th key={`${g.id}-${String(c.value)}`} scope="col" className={[c.optOut ? 'opt-out' : '', i === 0 ? 'group-start' : ''].filter(Boolean).join(' ') || undefined}>{c.label}</th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.value}>
              <th scope="row">{row.label}</th>
              {groups.flatMap((g) => [
                <td key={`${g.id}-title`} className="group-card-title" aria-hidden="true">{g.label}</td>,
                ...g.columns.map((c, i) => (
                  <td key={`${g.id}-${String(c.value)}`} className={[c.optOut ? 'opt-out' : '', i === 0 ? 'group-start' : ''].filter(Boolean).join(' ') || undefined}>
                    <label className="cell">
                      <input
                        type="radio"
                        name={`${id}-${row.value}-${g.id}`}
                        aria-label={`${row.label}, ${g.label}: ${c.label}`}
                        checked={cellOf(row.value)[g.id] === c.value}
                        onChange={() => { onChange({ ...(picked as MatrixValue), [row.value]: { ...cellOf(row.value), [g.id]: c.value } }); }}
                      />
                      <span className="cell-label" aria-hidden="true">{c.label}</span>
                    </label>
                  </td>
                )),
              ])}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A number per row that must add up to the question's `validation.sum`, with a running total. */
function ConstantSum({ id, question, rows, picked, onChange, labelledBy, describedBy }: GridProps) {
  const target = question.validation?.sum;
  const total = rows.reduce((n, r) => n + (typeof picked[r.value] === 'number' ? (picked[r.value] as number) : 0), 0);
  return (
    <div className="constant-sum" role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {rows.map((row) => (
        <label key={row.value} className="sum-row">
          <span>{row.label}</span>
          <input
            id={`${id}-${row.value}`}
            type="number"
            inputMode="decimal"
            value={typeof picked[row.value] === 'number' ? (picked[row.value] as number) : ''}
            onChange={(e) => {
              const next = without({ ...(picked as MatrixValue), [row.value]: Number(e.target.value) }, e.target.value === '' ? row.value : undefined);
              onChange(Object.keys(next).length > 0 ? next : undefined);
            }}
          />
        </label>
      ))}
      <p className={target !== undefined && total !== target ? 'sum-total off' : 'sum-total'} aria-live="polite">
        {target === undefined ? `Total ${String(total)}` : `Total ${String(total)} of ${String(target)}${total === target ? '' : ` (${total < target ? `${String(target - total)} left` : `${String(total - target)} too many`})`}`}
      </p>
    </div>
  );
}

interface InputGridProps {
  id: string;
  question: QuestionView;
  rows: Row[];
  columns: Column[];
  picked: Record<string, unknown>;
  onChange: (value: AnswerValue | undefined) => void;
  labelledBy: string;
  describedBy?: string | undefined;
}

/** A text or number box for each row and column. Empty boxes are left out of the answer. */
function InputGrid({ id, question, rows, columns, picked, onChange, labelledBy, describedBy }: InputGridProps) {
  const numeric = question.cell === 'number';
  const cellOf = (row: string): Record<string, ScalarValue> => {
    const v = picked[row];
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, ScalarValue>) : {};
  };
  const set = (row: string, column: string, text: string) => {
    const nextRow = without({ ...cellOf(row), [column]: numeric ? Number(text) : text }, text === '' ? column : undefined);
    const next = without({ ...(picked as MatrixValue), [row]: nextRow }, Object.keys(nextRow).length > 0 ? undefined : row);
    onChange(Object.keys(next).length > 0 ? next : undefined);
  };
  const single = columns.length === 1;
  return (
    <div className={`matrix-wrap layout-${question.layout === 'table' ? 'table' : 'auto'}`}>
      <table className="matrix matrix-inputs" aria-labelledby={labelledBy} aria-describedby={describedBy}>
        {single ? null : (
          <thead>
            <tr>
              <td />
              {columns.map((c) => <th key={String(c.value)} scope="col">{c.label}</th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row) => (
            <tr key={row.value}>
              <th scope="row">{row.label}</th>
              {columns.map((c) => {
                const v = cellOf(row.value)[String(c.value)];
                return (
                  <td key={String(c.value)}>
                    <label className="cell">
                      <span className="cell-label" aria-hidden="true">{single ? null : c.label}</span>
                      {numeric ? (
                        <input id={`${id}-${row.value}-${String(c.value)}`} type="number" aria-label={`${row.label}: ${c.label}`} value={typeof v === 'number' ? v : ''} onChange={(e) => { set(row.value, String(c.value), e.target.value); }} />
                      ) : (
                        <textarea id={`${id}-${row.value}-${String(c.value)}`} rows={single ? 2 : 1} aria-label={`${row.label}: ${c.label}`} value={typeof v === 'string' ? v : ''} onChange={(e) => { set(row.value, String(c.value), e.target.value); }} />
                      )}
                    </label>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** `record` without the entry `key` (when given). */
function without<T>(record: Record<string, T>, key: string | undefined): Record<string, T> {
  return key === undefined ? record : Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

/** A row's picks as a list. */
function listOf(cell: unknown): ScalarValue[] {
  return Array.isArray(cell) ? (cell as ScalarValue[]) : [];
}

/** Picks or unpicks `column`; an exclusive column (such as "None") clears the others, and the others clear it. */
export function toggle(columns: { value: ScalarValue; exclusive: boolean }[], picks: ScalarValue[], column: ScalarValue): ScalarValue[] {
  if (picks.includes(column)) {
    return picks.filter((v) => v !== column);
  }
  const exclusive = columns.find((c) => c.value === column)?.exclusive === true;
  return exclusive ? [column] : [...picks.filter((v) => !columns.some((c) => c.exclusive && c.value === v)), column];
}

/** The question's columns, with the scale's end and middle labels attached to the columns they sit under. */
function columnsOf(question: QuestionView): Column[] {
  const columns: Column[] = (question.answers ?? []).map((a) => {
    const { value, text, optOut, exclusive } = a as { value?: ScalarValue; text?: string; optOut?: boolean; exclusive?: boolean };
    return { value: value ?? '', label: text ?? String(value ?? ''), optOut: optOut === true, exclusive: exclusive === true };
  });
  const scale = columns.filter((c) => !c.optOut);
  const labels = question.scaleLabels ?? {};
  const first = scale[0];
  const last = scale.at(-1);
  const mid = scale.length % 2 === 1 ? scale[(scale.length - 1) / 2] : undefined;
  if (first && labels.startLabel !== undefined) {
    first.anchor = labels.startLabel;
  }
  if (last && last !== first && labels.endLabel !== undefined) {
    last.anchor = labels.endLabel;
  }
  if (mid && mid !== first && mid !== last && labels.midLabel !== undefined) {
    mid.anchor = labels.midLabel;
  }
  return columns;
}

/** A column's accessible name: its label, with the scale label it sits under ("1, Very bad"). */
function cellName(c: Column): string {
  return c.anchor !== undefined && c.anchor !== c.label ? `${c.label}, ${c.anchor}` : c.label;
}
