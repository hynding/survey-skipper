import type { AnswerValue, MediaItem, ScalarValue, ValidationError } from 'survey-skipper';
import type { QuestionView } from './api';
import { Media, MediaList } from './Media';

export interface QuestionFieldProps {
  question: QuestionView;
  value: AnswerValue | undefined;
  /** Called with `undefined` when the input is cleared. */
  onChange: (value: AnswerValue | undefined) => void;
  errors?: ValidationError[] | undefined;
  /** True when the value came from an answer given on a path the respondent later left. */
  restored?: boolean;
  /**
   * Story mode: a choice question shows its options as buttons that call `onChoose` at once, and a question with no
   * options or type is a passage to read, with no input.
   */
  story?: boolean;
  /** Called when a story choice is picked. */
  onChoose?: (value: ScalarValue) => void;
  /** Disables story choices while a pick is being saved. */
  busy?: boolean;
}

interface Option {
  value: ScalarValue;
  label: string;
  media?: MediaItem;
}

/** Whether a question shows as story choices: a single choice question (or untyped with options) in story mode. */
export function isStoryChoice(question: Pick<QuestionView, 'type' | 'answers'>): boolean {
  const count = question.answers?.length ?? 0;
  return question.type === 'single' || (question.type === undefined && count > 0);
}

/** Whether a question is a story passage: no type and no options, so there is nothing to answer. */
export function isPassage(question: Pick<QuestionView, 'type' | 'answers'>): boolean {
  return question.type === undefined && (question.answers?.length ?? 0) === 0;
}

/** Answer options (or matrix rows). Their values are always scalars. */
function options(list: QuestionView['answers']): Option[] {
  return (list ?? []).map((a) => {
    const value = (a as { value?: ScalarValue }).value ?? '';
    const { text, media } = a as { text?: string; media?: MediaItem };
    return { value, label: text ?? String(value), ...(media ? { media } : {}) };
  });
}

/** One question's input, chosen by its type. */
export function QuestionField({ question, value, onChange, errors = [], restored = false, story = false, onChoose, busy = false }: QuestionFieldProps) {
  const id = `q-${String(question.id)}`;
  const errorId = `${id}-errors`;
  const described = errors.length > 0 ? errorId : undefined;
  const opts = options(question.answers);
  const type = question.type ?? (opts.length > 0 ? 'single' : 'text');

  let input;
  switch (story && isPassage(question) ? 'passage' : story && isStoryChoice(question) ? 'story' : type) {
    case 'passage':
      input = null;
      break;
    case 'story':
      input = (
        <div role="group" aria-labelledby={`${id}-label`} aria-describedby={described} className="story-choices">
          {opts.map((o) => (
            <button
              key={String(o.value)}
              type="button"
              className={o.media ? 'story-choice with-media' : 'story-choice'}
              aria-pressed={value === o.value}
              disabled={busy}
              onClick={() => {
                onChange(o.value);
                onChoose?.(o.value);
              }}
            >
              {o.media ? <Media item={{ ...o.media, alt: o.media.alt ?? '' }} className="choice-media" /> : null}
              <span>{o.label}</span>
            </button>
          ))}
        </div>
      );
      break;
    case 'single':
      input = (
        <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={described}>
          {opts.map((o) => (
            <label key={String(o.value)} className="choice">
              <input type="radio" name={id} checked={value === o.value} onChange={() => { onChange(o.value); }} />
              {o.media ? <Media item={o.media} className="choice-media" /> : null}
              {o.label}
            </label>
          ))}
        </div>
      );
      break;
    case 'multi': {
      const selected = Array.isArray(value) ? value : [];
      input = (
        <div role="group" aria-labelledby={`${id}-label`} aria-describedby={described}>
          {opts.map((o) => (
            <label key={String(o.value)} className="choice">
              <input
                type="checkbox"
                checked={selected.includes(o.value as never)}
                onChange={(e) => {
                  onChange((e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value)));
                }}
              />
              {o.media ? <Media item={o.media} className="choice-media" /> : null}
              {o.label}
            </label>
          ))}
        </div>
      );
      break;
    }
    case 'ranking': {
      const values = opts.map((o) => o.value);
      const ranked = Array.isArray(value) ? value : [];
      const order = [...ranked, ...values.filter((v) => !ranked.includes(v))];
      const top = Math.min(question.validation?.maxSelected ?? values.length, values.length);
      const commit = (next: ScalarValue[]) => {
        onChange(next.slice(0, top));
      };
      const move = (from: number, to: number) => {
        const next = [...order];
        const [item] = next.splice(from, 1);
        if (item !== undefined) {
          next.splice(to, 0, item);
        }
        commit(next);
      };
      const label = (v: ScalarValue) => opts.find((o) => o.value === v)?.label ?? String(v);
      input = (
        <div aria-labelledby={`${id}-label`} aria-describedby={described} role="group">
          <ol className="ranking">
            {order.map((v, i) => (
              <li key={String(v)} className={i < top ? 'ranked' : 'unranked'}>
                <span>{label(v)}</span>
                <button type="button" aria-label={`Move ${label(v)} up`} disabled={i === 0} onClick={() => { move(i, i - 1); }}>↑</button>
                <button type="button" aria-label={`Move ${label(v)} down`} disabled={i === order.length - 1} onClick={() => { move(i, i + 1); }}>↓</button>
              </li>
            ))}
          </ol>
          {ranked.length === 0 ? (
            <button type="button" onClick={() => { commit(order); }}>Keep this order</button>
          ) : null}
          {top < values.length ? <p className="note">Your top {top} count.</p> : null}
        </div>
      );
      break;
    }
    case 'matrix': {
      const rows = options(question.rows).map((row) => ({ value: String(row.value), label: row.label }));
      const picked = value !== undefined && typeof value === 'object' && !Array.isArray(value) ? value : {};
      input = (
        <table className="matrix" aria-labelledby={`${id}-label`} aria-describedby={described}>
          <thead>
            <tr>
              <td />
              {opts.map((o) => <th key={String(o.value)} scope="col">{o.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.value}>
                <th scope="row">{row.label}</th>
                {opts.map((o) => (
                  <td key={String(o.value)}>
                    <input
                      type="radio"
                      name={`${id}-${row.value}`}
                      aria-label={`${row.label}: ${o.label}`}
                      checked={picked[row.value] === o.value}
                      onChange={() => { onChange({ ...picked, [row.value]: o.value }); }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
      break;
    }
    case 'boolean':
      input = (
        <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={described}>
          {[true, false].map((b) => (
            <label key={String(b)} className="choice">
              <input type="radio" name={id} checked={value === b} onChange={() => { onChange(b); }} />
              {b ? 'Yes' : 'No'}
            </label>
          ))}
        </div>
      );
      break;
    case 'rating': {
      const min = Number(question.validation?.min ?? 1);
      const max = Number(question.validation?.max ?? 5);
      const steps = Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);
      input = (
        <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={described} className="rating">
          {steps.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => { onChange(n); }}>
              {n}
            </button>
          ))}
        </div>
      );
      break;
    }
    case 'number':
      input = (
        <input
          id={id}
          type="number"
          aria-describedby={described}
          value={typeof value === 'number' ? value : ''}
          onChange={(e) => { onChange(e.target.value === '' ? undefined : Number(e.target.value)); }}
        />
      );
      break;
    case 'date':
      input = (
        <input id={id} type="date" aria-describedby={described} value={typeof value === 'string' ? value : ''} onChange={(e) => { onChange(e.target.value); }} />
      );
      break;
    default:
      input = (
        <textarea id={id} rows={3} aria-describedby={described} value={typeof value === 'string' ? value : ''} onChange={(e) => { onChange(e.target.value); }} />
      );
  }

  return (
    <fieldset className={['question', story ? 'scene' : '', errors.length > 0 ? 'invalid' : ''].filter(Boolean).join(' ')}>
      <MediaList media={question.media} />
      <label id={`${id}-label`} htmlFor={id} className="prompt">
        {question.displayText}
        {question.required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {restored ? <p className="note">We kept your earlier answer to this question.</p> : null}
      {input}
      {errors.length > 0 ? (
        <ul id={errorId} className="errors" role="alert">
          {errors.map((e, i) => (
            <li key={i}>{e.message}</li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}
