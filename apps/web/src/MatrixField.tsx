import { useState } from 'react';
import type { AnswerValue, MatrixLayout, ScalarValue } from 'survey-skipper';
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
  /** The scale label this column sits under, such as "Very bad" on the first column. */
  anchor?: string;
}

interface Row {
  value: string;
  label: string;
}

/** A matrix question: one choice per row, as a table, cards, or one row at a time. */
export function MatrixField({ question, value, onChange, labelledBy, describedBy }: MatrixFieldProps) {
  const columns = columnsOf(question);
  const rows: Row[] = (question.rows ?? []).map((r) => {
    const v = String((r as { value?: ScalarValue }).value ?? '');
    return { value: v, label: (r as { text?: string }).text ?? v };
  });
  const picked: Record<string, unknown> = value !== undefined && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const pick = (row: string, column: ScalarValue) => {
    onChange({ ...(picked as Record<string, ScalarValue>), [row]: column });
  };
  const layout: MatrixLayout = question.layout ?? 'auto';
  const id = `q-${String(question.id)}`;

  if (layout === 'one-at-a-time') {
    return <OneRowAtATime id={id} rows={rows} columns={columns} picked={picked} pick={pick} labelledBy={labelledBy} describedBy={describedBy} />;
  }

  const scale = columns.filter((c) => !c.optOut);
  const labels = question.scaleLabels;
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
                      type="radio"
                      name={`${id}-${row.value}`}
                      aria-label={`${row.label}: ${cellName(c)}`}
                      checked={picked[row.value] === c.value}
                      onChange={() => { pick(row.value, c.value); }}
                    />
                    <span className="cell-label" aria-hidden="true">
                      {c.label}
                      {c.anchor !== undefined && c.anchor !== c.label ? <small>{c.anchor}</small> : null}
                    </span>
                  </label>
                </td>
              ))}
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
  picked: Record<string, unknown>;
  pick: (row: string, column: ScalarValue) => void;
  labelledBy: string;
  describedBy?: string | undefined;
}

/** One row at a time: picking a column moves on to the next row. */
function OneRowAtATime({ id, rows, columns, picked, pick, labelledBy, describedBy }: OneRowProps) {
  const firstOpen = rows.findIndex((r) => !(r.value in picked));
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
      <div role="radiogroup" aria-labelledby={`${id}-step-label`} className="matrix-step-options">
        <span id={`${id}-step-label`} className="matrix-step-row">{row.label}</span>
        {columns.map((c) => (
          <button
            key={String(c.value)}
            type="button"
            role="radio"
            aria-checked={picked[row.value] === c.value}
            aria-label={cellName(c)}
            className={c.optOut ? 'opt-out' : undefined}
            onClick={() => {
              pick(row.value, c.value);
              if (index < rows.length - 1) {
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

/** The question's columns, with the scale's end and middle labels attached to the columns they sit under. */
function columnsOf(question: QuestionView): Column[] {
  const columns: Column[] = (question.answers ?? []).map((a) => {
    const { value, text, optOut } = a as { value?: ScalarValue; text?: string; optOut?: boolean };
    return { value: value ?? '', label: text ?? String(value ?? ''), optOut: optOut === true };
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
