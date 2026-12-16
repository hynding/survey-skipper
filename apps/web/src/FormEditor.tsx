import { useRef, useState } from 'react';
import { CoverPicker } from './Cover';
import { MatrixEditor } from './MatrixEditor';
import type {
  AnswerInput,
  Condition,
  Ending,
  MediaItem,
  QuestionId,
  QuestionInput,
  Rule,
  Scale,
  SurveyDefinitionInput,
  SurveyMode,
  SurveyStatus,
} from 'survey-skipper';

/**
 * The builder's form view: edits the survey's settings, questions, answer options, `showIf` / `skipIf` and branching
 * rules, media, choice routes and endings with form controls. It works on the same plain definition the YAML view parses to; fields it has no control
 * for (translations, validation, variables, quotas, the answer map and so on) are kept as they are.
 */
export interface FormEditorProps {
  value: SurveyDefinitionInput;
  onChange: (value: SurveyDefinitionInput) => void;
}

const TYPES = ['', 'single', 'multi', 'text', 'number', 'rating', 'date', 'boolean', 'ranking', 'matrix'];
const CHOICE_TYPES = new Set(['', 'single', 'multi', 'ranking', 'matrix']);
const STATUSES: (SurveyStatus | '')[] = ['', 'draft', 'open', 'closed'];

/**
 * Reads a value typed into a text box the way YAML would read it: whole and decimal numbers become numbers,
 * `true` / `false` become booleans, anything else stays a string. Exported for tests.
 */
export function scalarFromText(text: string): string | number | boolean {
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text)) {
    return Number(text);
  }
  if (text === 'true' || text === 'false') {
    return text === 'true';
  }
  return text;
}

function textOf(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return value === undefined || value === null ? '' : JSON.stringify(value);
}

/** Media written as one item or a list, as a list. */
function mediaOf(media: MediaItem | MediaItem[] | undefined): MediaItem[] {
  return media === undefined ? [] : Array.isArray(media) ? media : [media];
}

/** Leaves a key out rather than setting it to an empty value, so the YAML stays tidy. */
function withField<T extends object, K extends keyof T>(target: T, key: K, value: T[K] | undefined): T {
  if (value === undefined || value === '') {
    return Object.fromEntries(Object.entries(target).filter(([k]) => k !== key)) as T;
  }
  return { ...target, [key]: value };
}

export function FormEditor({ value, onChange }: FormEditorProps) {
  const questions = (value.questions ?? []) as QuestionInput[];
  // Stable keys, so local editor state (condition text) follows its question when questions move.
  const counter = useRef(0);
  const [keys, setKeys] = useState<number[]>(() => questions.map(() => counter.current++));
  const ids = questions.map((q) => q.id);

  const set = <K extends keyof SurveyDefinitionInput>(key: K, v: SurveyDefinitionInput[K] | undefined) => {
    onChange(withField(value, key, v));
  };
  const setQuestions = (next: QuestionInput[], nextKeys: number[]) => {
    setKeys(nextKeys);
    onChange({ ...value, questions: next });
  };
  const updateQuestion = (index: number, q: QuestionInput) => {
    setQuestions(questions.map((old, i) => (i === index ? q : old)), keys);
  };
  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    const nextQ = [...questions];
    const nextK = [...keys];
    [nextQ[index], nextQ[to]] = [nextQ[to] as QuestionInput, nextQ[index] as QuestionInput];
    [nextK[index], nextK[to]] = [nextK[to] as number, nextK[index] as number];
    setQuestions(nextQ, nextK);
  };
  const remove = (index: number) => {
    setQuestions(questions.filter((_, i) => i !== index), keys.filter((_, i) => i !== index));
  };
  const insertAfter = (index: number, q: QuestionInput) => {
    let id = String(q.id);
    for (let n = 2; ids.some((other) => String(other) === id); n++) {
      id = `${String(q.id)}_${String(n)}`;
    }
    const nextQ = [...questions];
    const nextK = [...keys];
    nextQ.splice(index + 1, 0, { ...q, id });
    nextK.splice(index + 1, 0, counter.current++);
    setQuestions(nextQ, nextK);
  };
  const add = () => {
    let n = questions.length + 1;
    while (ids.some((id) => String(id) === `q${String(n)}`)) {
      n++;
    }
    setQuestions([...questions, { id: `q${String(n)}`, text: '' }], [...keys, counter.current++]);
  };

  return (
    <div className="form-editor">
      <fieldset className="card">
        <legend>Survey settings</legend>
        <div className="grid">
          <Field label="Survey id" value={textOf(value.id)} onChange={(t) => { set('id', t === '' ? undefined : scalarFromText(t) as string | number); }} />
          <Field label="Version" value={textOf(value.version)} onChange={(t) => { set('version', t === '' ? undefined : scalarFromText(t) as string | number); }} />
          <Field label="Title" value={value.title ?? ''} onChange={(t) => { set('title', t); }} wide />
          <label className="wide">
            <span>Description</span>
            <textarea rows={2} value={value.description ?? ''} onChange={(e) => { set('description', e.target.value); }} />
          </label>
          <div className="wide">
            <span className="field-label">Cover picture</span>
            <CoverPicker
              value={value.cover}
              topic={{ id: value.id, title: value.title, description: value.description, mode: value.mode, questions: questions.map((q) => q.text) }}
              onChange={(cover) => { set('cover', cover); }}
            />
          </div>
          <label>
            <span>Status</span>
            <select value={value.status ?? ''} onChange={(e) => { set('status', e.target.value === '' ? undefined : e.target.value as SurveyStatus); }}>
              {STATUSES.map((s) => <option key={s} value={s}>{s === '' ? '(open)' : s}</option>)}
            </select>
          </label>
          <label>
            <span>Mode</span>
            <select value={value.mode ?? ''} onChange={(e) => { set('mode', e.target.value === '' ? undefined : e.target.value as SurveyMode); }}>
              <option value="">survey</option>
              <option value="story">story (choose your own adventure)</option>
            </select>
          </label>
          <Field label="Max responses" type="number" value={textOf(value.maxResponses)} onChange={(t) => { set('maxResponses', t === '' ? undefined : Number(t)); }} />
          <Field label="Opens at" placeholder="2027-01-01T09:00:00Z" value={value.opensAt ?? ''} onChange={(t) => { set('opensAt', t); }} />
          <Field label="Closes at" placeholder="2027-02-01T09:00:00Z" value={value.closesAt ?? ''} onChange={(t) => { set('closesAt', t); }} />
          <label className="check wide">
            <input
              type="checkbox"
              checked={value.keepAbandonedAnswers !== false}
              onChange={(e) => { set('keepAbandonedAnswers', e.target.checked ? undefined : false); }}
            />
            <span>Keep answers left on an abandoned route</span>
          </label>
        </div>
      </fieldset>

      {questions.map((q, i) => (
        <QuestionCard
          key={keys[i] ?? `extra-${String(i)}`}
          index={i}
          count={questions.length}
          question={q}
          ids={ids}
          inbound={questions.reduce(
            (n, other, j) =>
              n +
              (j === i
                ? 0
                : [...(other.rules ?? []), ...((other.answers ?? []) as AnswerInput[])].filter((r) => r.goTo !== undefined && String(r.goTo) === String(q.id)).length),
            0,
          )}
          onChange={(next) => { updateQuestion(i, next); }}
          scales={value.scales ?? {}}
          onScalesChange={(next) => { set('scales', Object.keys(next).length > 0 ? next : undefined); }}
          before={questions.slice(0, i)}
          onFollowUp={(followUp) => { insertAfter(i, followUp); }}
          onSaveScale={(scaleName, scale, next) => {
            onChange({ ...value, scales: { ...value.scales, [scaleName]: scale }, questions: questions.map((old, j) => (j === i ? next : old)) });
          }}
          onMove={(by) => { move(i, by); }}
          onRemove={() => { remove(i); }}
        />
      ))}
      <button type="button" className="add" onClick={add}>Add question</button>
      <EndingsEditor endings={value.endings ?? {}} onChange={(next) => { set('endings', Object.keys(next).length > 0 ? next : undefined); }} />
      <p className="note">Translations, validation, variables, quotas, the answer map and media captions are kept as they are; edit them in YAML.</p>
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  type?: string;
  placeholder?: string;
  wide?: boolean;
}

function Field({ label, value, onChange, type = 'text', placeholder, wide }: FieldProps) {
  return (
    <label className={wide ? 'wide' : undefined}>
      <span>{label}</span>
      <input type={type} value={value} placeholder={placeholder} onChange={(e) => { onChange(e.target.value); }} />
    </label>
  );
}

interface QuestionCardProps {
  index: number;
  count: number;
  question: QuestionInput;
  ids: QuestionId[];
  /** How many rules on other questions go to this one. */
  inbound: number;
  onChange: (q: QuestionInput) => void;
  /** The survey's named scales, for matrix questions. */
  scales: Record<string, Scale>;
  onScalesChange: (scales: Record<string, Scale>) => void;
  onSaveScale: (name: string, scale: Scale, q: QuestionInput) => void;
  /** The questions before this one, which a matrix question can take rows from. */
  before: QuestionInput[];
  /** Adds a question right after this one. */
  onFollowUp: (q: QuestionInput) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}

function plural(n: number, noun: string): string {
  return `${String(n)} ${noun}${n === 1 ? '' : 's'}`;
}

/** The warning shown before a question is removed: what goes with it, and what will point nowhere. Exported for tests. */
export function removalWarning(q: QuestionInput, inbound: number): string {
  const parts = [plural(q.answers?.length ?? 0, 'answer option'), plural(q.rules?.length ?? 0, 'rule')];
  const lost = `Its text, ${parts.join(' and ')} will be deleted.`;
  const dangling = inbound > 0 ? ` ${plural(inbound, 'rule')} on other questions ${inbound === 1 ? 'goes' : 'go'} to it and will need a new target.` : '';
  return `${lost}${dangling}`;
}

function TrashIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6M10 11v6M14 11v6" />
    </svg>
  );
}

function QuestionCard({ index, count, question: q, ids, inbound, onChange, scales, onScalesChange, onSaveScale, before, onFollowUp, onMove, onRemove }: QuestionCardProps) {
  const [confirming, setConfirming] = useState(false);
  const name = `Question ${String(index + 1)}`;
  const set = <K extends keyof QuestionInput>(key: K, v: QuestionInput[K] | undefined) => {
    onChange(withField(q, key, v));
  };
  const type = q.type ?? '';
  const answers = (q.answers ?? []) as AnswerInput[];
  const rules = q.rules ?? [];

  return (
    <fieldset className="card question-card" aria-label={name} data-question-index={index}>
      <legend>
        {name} <code>{String(q.id)}</code>
      </legend>
      <div className="card-actions">
        <button type="button" aria-label={`Move ${name} up`} title="Move up" disabled={index === 0} onClick={() => { onMove(-1); }}>↑</button>
        <button type="button" aria-label={`Move ${name} down`} title="Move down" disabled={index === count - 1} onClick={() => { onMove(1); }}>↓</button>
        <button
          type="button"
          className="danger"
          aria-label={`Remove ${name}`}
          title="Remove question"
          aria-expanded={confirming}
          onClick={() => { setConfirming(true); }}
        >
          <TrashIcon />
        </button>
      </div>
      {confirming ? (
        <div className="confirm" role="alertdialog" aria-label={`Remove ${name}?`}>
          <p>
            <strong>Remove {name} (<code>{String(q.id)}</code>)?</strong> {removalWarning(q, inbound)}
          </p>
          <div className="row">
            <button type="button" className="danger solid" onClick={() => { setConfirming(false); onRemove(); }}>Remove question</button>
            {/* Focus moves into the confirmation, onto the safe choice. */}
            <button type="button" autoFocus onClick={() => { setConfirming(false); }}>Cancel</button>
          </div>
        </div>
      ) : null}
      <div className="grid">
        <Field label="Id" value={textOf(q.id)} onChange={(t) => { onChange({ ...q, id: scalarFromText(t) as QuestionId }); }} />
        <label>
          <span>Type</span>
          <select value={type} onChange={(e) => { set('type', e.target.value); }}>
            {(TYPES.includes(type) ? TYPES : [...TYPES, type]).map((t) => <option key={t} value={t}>{t === '' ? '(any)' : t}</option>)}
          </select>
        </label>
        <label className="wide">
          <span>Question text</span>
          <textarea rows={2} value={q.text ?? ''} onChange={(e) => { set('text', e.target.value); }} />
        </label>
        <MediaEditor label={`${name} media`} media={mediaOf(q.media)} onChange={(next) => { set('media', next.length > 0 ? next : undefined); }} />
        <Field label="Section" value={q.section ?? ''} onChange={(t) => { set('section', t); }} />
        <label className="check">
          <input type="checkbox" checked={q.required === true} onChange={(e) => { set('required', e.target.checked ? true : undefined); }} />
          <span>Required</span>
        </label>
      </div>

      {type === 'matrix' ? (
        <MatrixEditor
          name={name}
          question={q}
          onChange={onChange}
          scales={scales}
          onScalesChange={onScalesChange}
          onSaveScale={onSaveScale}
          before={before}
          ids={ids.filter((id) => id !== q.id)}
          onFollowUp={onFollowUp}
        />
      ) : CHOICE_TYPES.has(type) || answers.length > 0 ? (
        <OptionList
          title="Answer options"
          noun="option"
          options={answers}
          onChange={(next) => { set('answers', next.length > 0 ? next : undefined); }}
          withScore
          routes={ids.filter((id) => id !== q.id)}
          randomize={q.randomize === true}
          onRandomize={(r) => { set('randomize', r ? true : undefined); }}
        />
      ) : null}

      <details className="logic" open={q.showIf !== undefined || q.skipIf !== undefined || rules.length > 0}>
        <summary>Branching{rules.length > 0 ? ` (${String(rules.length)} ${rules.length === 1 ? 'rule' : 'rules'})` : ''}</summary>
        <OptionalCondition label="Only ask if" value={q.showIf} onChange={(c) => { set('showIf', c); }} />
        <OptionalCondition label="Skip if" value={q.skipIf} onChange={(c) => { set('skipIf', c); }} />
        <h4>Rules, checked in order after this question</h4>
        {rules.map((rule, r) => (
          <RuleRow
            key={r}
            label={`${name} rule ${String(r + 1)}`}
            rule={rule}
            ids={ids.filter((id) => id !== q.id)}
            onChange={(next) => { set('rules', rules.map((old, j) => (j === r ? next : old))); }}
            onRemove={() => { const next = rules.filter((_, j) => j !== r); set('rules', next.length > 0 ? next : undefined); }}
          />
        ))}
        <button
          type="button"
          onClick={() => { set('rules', [...rules, { if: { '==': [{ var: 'answer' }, ''] }, end: 'done' }]); }}
        >
          Add rule
        </button>
      </details>
    </fieldset>
  );
}

interface OptionListProps {
  title: string;
  noun: string;
  options: AnswerInput[];
  onChange: (options: AnswerInput[]) => void;
  withScore?: boolean;
  /** The questions an option can lead to. When set, each option gets "Leads to" and image controls. */
  routes?: QuestionId[] | undefined;
  randomize?: boolean;
  onRandomize?: (randomize: boolean) => void;
}

function OptionList({ title, noun, options, onChange, withScore, routes, randomize, onRandomize }: OptionListProps) {
  const update = (i: number, next: AnswerInput) => {
    onChange(options.map((o, j) => (j === i ? next : o)));
  };
  return (
    <div className="options">
      <h4>{title}</h4>
      {options.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Value</th>
              <th>Label</th>
              {withScore ? <th>Score</th> : null}
              {routes ? <th>Leads to</th> : null}
              {routes ? <th>Image</th> : null}
              <th><span className="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {options.map((o, i) => (
              <tr key={i}>
                <td>
                  <input
                    aria-label={`${title} ${String(i + 1)} value`}
                    value={textOf(o.value)}
                    onChange={(e) => { update(i, withField(o, 'value', e.target.value === '' ? undefined : scalarFromText(e.target.value))); }}
                  />
                </td>
                <td>
                  <input aria-label={`${title} ${String(i + 1)} label`} value={o.text ?? ''} onChange={(e) => { update(i, withField(o, 'text', e.target.value)); }} />
                </td>
                {withScore ? (
                  <td>
                    <input
                      type="number"
                      className="narrow"
                      aria-label={`${title} ${String(i + 1)} score`}
                      value={textOf(o.score)}
                      onChange={(e) => { update(i, withField(o, 'score', e.target.value === '' ? undefined : Number(e.target.value))); }}
                    />
                  </td>
                ) : null}
                {routes ? (
                  <td>
                    <OptionRoute label={`${title} ${String(i + 1)}`} option={o} ids={routes} onChange={(next) => { update(i, next); }} />
                  </td>
                ) : null}
                {routes ? (
                  <td>
                    <input
                      aria-label={`${title} ${String(i + 1)} image`}
                      placeholder="https://… or path"
                      value={o.media?.src ?? ''}
                      onChange={(e) => { update(i, withField(o, 'media', e.target.value === '' ? undefined : { ...o.media, src: e.target.value })); }}
                    />
                  </td>
                ) : null}
                <td>
                  <button type="button" aria-label={`Remove ${noun} ${String(i + 1)}`} title={`Remove ${noun}`} onClick={() => { onChange(options.filter((_, j) => j !== i)); }}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="row">
        <button type="button" onClick={() => { onChange([...options, { value: `${noun}${String(options.length + 1)}`, text: '' }]); }}>Add {noun}</button>
        {onRandomize ? (
          <label className="check">
            <input type="checkbox" checked={randomize === true} onChange={(e) => { onRandomize(e.target.checked); }} />
            <span>Shuffle</span>
          </label>
        ) : null}
      </div>
    </div>
  );
}

/** Where picking an option leads: the next question (default), a chosen question, or an ending. */
function OptionRoute({ label, option, ids, onChange }: { label: string; option: AnswerInput; ids: QuestionId[]; onChange: (o: AnswerInput) => void }) {
  const mode = option.end !== undefined ? 'end' : option.goTo !== undefined ? 'goTo' : '';
  const goTo = option.goTo === undefined ? '' : String(option.goTo);
  const without = (o: AnswerInput): AnswerInput => withField(withField(o, 'goTo', undefined), 'end', undefined);
  return (
    <div className="row">
      <select
        aria-label={`${label} leads to`}
        value={mode === 'goTo' ? `goTo:${goTo}` : mode}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '') {
            onChange(without(option));
          } else if (v === 'end') {
            onChange({ ...without(option), end: option.end ?? 'the_end' });
          } else {
            const target = v.slice('goTo:'.length);
            onChange({ ...without(option), goTo: ids.find((id) => String(id) === target) ?? target });
          }
        }}
      >
        <option value="">(next)</option>
        {mode === 'goTo' && !ids.some((id) => String(id) === goTo) ? <option value={`goTo:${goTo}`}>{`${goTo} (missing)`}</option> : null}
        {ids.map((id) => <option key={String(id)} value={`goTo:${String(id)}`}>{`go to ${String(id)}`}</option>)}
        <option value="end">end on…</option>
      </select>
      {mode === 'end' ? (
        <input aria-label={`${label} ending`} className="narrow" placeholder="ending name" value={option.end ?? ''} onChange={(e) => { onChange({ ...option, end: e.target.value }); }} />
      ) : null}
    </div>
  );
}

/** A list of media sources with alt text. Other media fields (caption, poster, autoplay) are kept as they are. */
function MediaEditor({ label, media, onChange }: { label: string; media: MediaItem[]; onChange: (media: MediaItem[]) => void }) {
  const update = (i: number, next: MediaItem) => {
    onChange(media.map((m, j) => (j === i ? next : m)));
  };
  return (
    <div className="wide media-editor">
      <span>Images, video or audio</span>
      {media.map((m, i) => (
        <div className="row" key={i}>
          <input aria-label={`${label} ${String(i + 1)} source`} placeholder="https://… or path, e.g. scenes/cave.jpg" value={m.src} onChange={(e) => { update(i, { ...m, src: e.target.value }); }} />
          <input aria-label={`${label} ${String(i + 1)} alt text`} placeholder="Alt text" value={m.alt ?? ''} onChange={(e) => { update(i, withField(m, 'alt', e.target.value)); }} />
          <button type="button" aria-label={`Remove ${label} ${String(i + 1)}`} title="Remove media" onClick={() => { onChange(media.filter((_, j) => j !== i)); }}>✕</button>
        </div>
      ))}
      <button type="button" onClick={() => { onChange([...media, { src: '' }]); }}>Add media</button>
    </div>
  );
}

/** The screens shown for named endings: title, text and media. */
function EndingsEditor({ endings, onChange }: { endings: Record<string, Ending>; onChange: (endings: Record<string, Ending>) => void }) {
  const entries = Object.entries(endings);
  const update = (name: string, next: Ending, rename?: string) => {
    onChange(Object.fromEntries(entries.map(([n, e]) => (n === name ? [rename ?? n, next] : [n, e]))));
  };
  return (
    <fieldset className="card endings">
      <legend>Endings</legend>
      <p className="note">What respondents see when a rule or choice ends the survey on a named ending.</p>
      {entries.map(([name, ending], i) => (
        <div className="grid ending" key={i}>
          <Field label="Ending name" value={name} onChange={(t) => { if (t !== '' && !(t in endings)) { update(name, ending, t); } }} />
          <Field label="Ending title" value={ending.title ?? ''} onChange={(t) => { update(name, withField(ending, 'title', t)); }} />
          <label className="wide">
            <span>Ending text</span>
            <textarea rows={2} value={ending.text ?? ''} onChange={(e) => { update(name, withField(ending, 'text', e.target.value)); }} />
          </label>
          <MediaEditor label={`Ending ${name} media`} media={mediaOf(ending.media)} onChange={(next) => { update(name, withField(ending, 'media', next.length > 0 ? next : undefined)); }} />
          <button type="button" className="danger wide" onClick={() => { onChange(Object.fromEntries(entries.filter(([n]) => n !== name))); }}>Remove ending {name}</button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          let n = entries.length + 1;
          while (`ending${String(n)}` in endings) {
            n++;
          }
          onChange({ ...endings, [`ending${String(n)}`]: { title: '' } });
        }}
      >
        Add ending
      </button>
    </fieldset>
  );
}

const SIMPLE_OPS = ['==', '!=', '<', '<=', '>', '>=', 'in'] as const;
type SimpleOp = (typeof SIMPLE_OPS)[number];

/** `{ op: [{ var: 'answer' }, value] }`, the shape most rules take, which the form edits without JSON. */
function asSimple(condition: Condition | undefined): { op: SimpleOp; value: unknown } | null {
  if (typeof condition !== 'object' || Array.isArray(condition)) {
    return null;
  }
  const entries = Object.entries(condition as Record<string, unknown>);
  if (entries.length !== 1) {
    return null;
  }
  const [op, args] = entries[0] as [string, unknown];
  if (!(SIMPLE_OPS as readonly string[]).includes(op) || !Array.isArray(args) || args.length !== 2) {
    return null;
  }
  const [left, right] = args as [unknown, unknown];
  const isAnswer = left !== null && typeof left === 'object' && (left as { var?: unknown }).var === 'answer' && Object.keys(left).length === 1;
  const isScalar = ['string', 'number', 'boolean'].includes(typeof right);
  return isAnswer && isScalar ? { op: op as SimpleOp, value: right } : null;
}

interface ConditionEditorProps {
  label: string;
  value: Condition | undefined;
  onChange: (condition: Condition) => void;
}

/**
 * Edits a JsonLogic condition. Simple answer comparisons get an operator menu and a value box; anything else, or
 * when asked, is edited as JSON, which is only applied once it parses.
 */
export function ConditionEditor({ label, value, onChange }: ConditionEditorProps) {
  const simple = asSimple(value);
  const serialized = JSON.stringify(value ?? null);
  const [json, setJson] = useState(serialized);
  const [seen, setSeen] = useState(serialized);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState(simple === null);
  if (serialized !== seen) {
    // The condition changed from outside this box (the simple controls); show it.
    setSeen(serialized);
    setJson(serialized);
    setError(null);
  }

  if (!raw && simple) {
    return (
      <div className="condition" role="group" aria-label={label}>
        <span className="answer-var">answer</span>
        <select aria-label={`${label} operator`} value={simple.op} onChange={(e) => { onChange({ [e.target.value]: [{ var: 'answer' }, simple.value] }); }}>
          {SIMPLE_OPS.map((op) => <option key={op} value={op}>{op === 'in' ? 'is in' : op}</option>)}
        </select>
        <input aria-label={`${label} value`} value={textOf(simple.value)} onChange={(e) => { onChange({ [simple.op]: [{ var: 'answer' }, scalarFromText(e.target.value)] }); }} />
        <button type="button" className="link" onClick={() => { setRaw(true); }}>JSON</button>
      </div>
    );
  }
  return (
    <div className="condition raw" role="group" aria-label={label}>
      <textarea
        aria-label={`${label} (JsonLogic)`}
        spellCheck={false}
        rows={Math.min(6, Math.max(1, Math.ceil(json.length / 60)))}
        value={json}
        onChange={(e) => {
          setJson(e.target.value);
          try {
            const parsed = JSON.parse(e.target.value) as Condition;
            setError(null);
            setSeen(JSON.stringify(parsed));
            onChange(parsed);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          }
        }}
      />
      {simple ? <button type="button" className="link" onClick={() => { setRaw(false); }}>Simple</button> : null}
      {error ? <p className="issue error" role="alert">Not valid JSON yet: {error}</p> : null}
    </div>
  );
}

export function OptionalCondition({ label, value, onChange }: { label: string; value: Condition | undefined; onChange: (c: Condition | undefined) => void }) {
  return (
    <div className="optional-condition">
      <label className="check">
        <input
          type="checkbox"
          checked={value !== undefined}
          onChange={(e) => { onChange(e.target.checked ? { '==': [{ var: 'answer' }, ''] } : undefined); }}
        />
        <span>{label}</span>
      </label>
      {value !== undefined ? <ConditionEditor label={label} value={value} onChange={onChange} /> : null}
    </div>
  );
}

interface RuleRowProps {
  label: string;
  rule: Rule;
  ids: QuestionId[];
  onChange: (rule: Rule) => void;
  onRemove: () => void;
}

function RuleRow({ label, rule, ids, onChange, onRemove }: RuleRowProps) {
  const target = rule.end !== undefined ? 'end' : 'goTo';
  const goTo = rule.goTo === undefined ? '' : String(rule.goTo);
  return (
    <div className="rule" role="group" aria-label={label}>
      <div className="row">
        <label className="check">
          <input
            type="checkbox"
            checked={rule.if !== undefined}
            onChange={(e) => { onChange(withField(rule, 'if', e.target.checked ? { '==': [{ var: 'answer' }, ''] } : undefined)); }}
          />
          <span>When</span>
        </label>
        {rule.if === undefined ? <span className="note">always</span> : null}
        <button type="button" aria-label={`Remove ${label}`} title="Remove rule" onClick={onRemove}>✕</button>
      </div>
      {rule.if !== undefined ? <ConditionEditor label={`${label} condition`} value={rule.if} onChange={(c) => { onChange({ ...rule, if: c }); }} /> : null}
      <div className="row">
        <select
          aria-label={`${label} action`}
          value={target}
          onChange={(e) => {
            const rest = { ...rule };
            delete rest.goTo;
            delete rest.end;
            onChange(e.target.value === 'end' ? { ...rest, end: 'done' } : { ...rest, goTo: ids[0] ?? '' });
          }}
        >
          <option value="goTo">go to</option>
          <option value="end">end the survey</option>
        </select>
        {target === 'goTo' ? (
          <select aria-label={`${label} target`} value={goTo} onChange={(e) => { onChange({ ...rule, goTo: ids.find((id) => String(id) === e.target.value) ?? e.target.value }); }}>
            {ids.some((id) => String(id) === goTo) ? null : <option value={goTo}>{goTo === '' ? '(choose)' : `${goTo} (missing)`}</option>}
            {ids.map((id) => <option key={String(id)} value={String(id)}>{String(id)}</option>)}
          </select>
        ) : (
          <input aria-label={`${label} ending`} placeholder="ending name" value={rule.end ?? ''} onChange={(e) => { onChange({ ...rule, end: e.target.value }); }} />
        )}
      </div>
    </div>
  );
}
