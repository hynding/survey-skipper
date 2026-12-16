import type { AnswerInput } from './answer.js';

/** The built-in scales a question's `scale.preset` can name. */
export type ScalePreset =
  | 'agree-5'
  | 'agree-7'
  | 'satisfaction-5'
  | 'quality-5'
  | 'importance-5'
  | 'frequency-5'
  | 'likelihood-5'
  | 'yes-no-unsure'
  | 'numeric';

/**
 * The columns of a matrix question, or the options of a single choice or rating question, described as a scale instead
 * of written out. A scale makes the options only when the question has no `answers` of its own.
 *
 * - `preset` names a built-in scale (see {@link SCALE_PRESETS}); `numeric` (or `from` / `to` with no preset) makes
 *   the numbers `from`..`to` by `step` (default 1 to 5 by 1).
 * - `answers` writes the columns out, for a named scale in the definition's `scales`.
 * - `startLabel`, `midLabel` and `endLabel` describe the ends and middle of the scale ("Very bad" ... "Very good").
 * - `optOut` adds a column with this label (value `na`), such as "No answer". It is set apart from the scale and
 *   scores nothing.
 */
export interface Scale {
  preset?: ScalePreset;
  from?: number;
  to?: number;
  step?: number;
  answers?: AnswerInput[];
  startLabel?: string;
  midLabel?: string;
  endLabel?: string;
  optOut?: string;
}

/** The labels shown at the ends and middle of a scale. */
export interface ScaleLabels {
  startLabel?: string;
  midLabel?: string;
  endLabel?: string;
}

/** Each preset's name for people and its options. Option values are numbers, so means and scores work. */
export const SCALE_PRESETS: Readonly<Record<ScalePreset, { title: string; answers: readonly AnswerInput[] }>> = {
  'agree-5': {
    title: 'Agreement (5 points)',
    answers: labelled(['Strongly disagree', 'Disagree', 'Neither agree nor disagree', 'Agree', 'Strongly agree']),
  },
  'agree-7': {
    title: 'Agreement (7 points)',
    answers: labelled([
      'Strongly disagree',
      'Disagree',
      'Somewhat disagree',
      'Neither agree nor disagree',
      'Somewhat agree',
      'Agree',
      'Strongly agree',
    ]),
  },
  'satisfaction-5': {
    title: 'Satisfaction (5 points)',
    answers: labelled(['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied']),
  },
  'quality-5': {
    title: 'Quality (5 points)',
    answers: labelled(['Very bad', 'Bad', 'Fair', 'Good', 'Very good']),
  },
  'importance-5': {
    title: 'Importance (5 points)',
    answers: labelled(['Not at all important', 'Slightly important', 'Moderately important', 'Very important', 'Extremely important']),
  },
  'frequency-5': {
    title: 'Frequency (5 points)',
    answers: labelled(['Never', 'Rarely', 'Sometimes', 'Often', 'Always']),
  },
  'likelihood-5': {
    title: 'Likelihood (5 points)',
    answers: labelled(['Very unlikely', 'Unlikely', 'Neither likely nor unlikely', 'Likely', 'Very likely']),
  },
  'yes-no-unsure': {
    title: 'Yes / No / Not sure',
    answers: [
      { value: 'yes', text: 'Yes' },
      { value: 'no', text: 'No' },
      { value: 'unsure', text: 'Not sure' },
    ],
  },
  numeric: { title: 'Numbers', answers: [] },
};

/** The value of the column a scale's `optOut` adds. */
export const OPT_OUT_VALUE = 'na';

/** Whether `name` is a built-in scale preset. */
export function isScalePreset(name: unknown): name is ScalePreset {
  return typeof name === 'string' && Object.hasOwn(SCALE_PRESETS, name);
}

/**
 * The options a scale describes, without the opt-out column: its own `answers`, a preset's, or the numbers
 * `from`..`to`. Empty when the scale describes none. Throws a `RangeError` for an unknown preset or a numeric scale
 * with a step that is not positive or more than 100 points.
 */
export function scaleAnswers(scale: Scale): AnswerInput[] {
  if (scale.answers?.length) {
    return scale.answers.map((a) => ({ ...a }));
  }
  if (scale.preset !== undefined && !isScalePreset(scale.preset)) {
    throw new RangeError(`Unknown scale preset "${String(scale.preset)}"`);
  }
  if (scale.preset !== undefined && scale.preset !== 'numeric') {
    return SCALE_PRESETS[scale.preset].answers.map((a) => ({ ...a }));
  }
  if (scale.preset === undefined && scale.from === undefined && scale.to === undefined) {
    return [];
  }
  const from = scale.from ?? 1;
  const to = scale.to ?? 5;
  const step = scale.step ?? 1;
  if (!(step > 0) || !Number.isFinite(from) || !Number.isFinite(to) || (to - from) / step > 100) {
    throw new RangeError(`A numeric scale needs a positive step and at most 100 points (got ${String(from)}..${String(to)} by ${String(step)})`);
  }
  const answers: AnswerInput[] = [];
  for (let i = 0; from + i * step <= to + 1e-9; i++) {
    const value = round(from + i * step);
    answers.push({ value, text: String(value) });
  }
  return answers;
}

/** The column a scale's or question's `optOut` label adds. */
export function optOutAnswer(text: string): AnswerInput {
  return { value: OPT_OUT_VALUE, text, optOut: true };
}

function labelled(texts: string[]): AnswerInput[] {
  return texts.map((text, i) => ({ value: i + 1, text }));
}

function round(n: number): number {
  return Math.round(n * 1e9) / 1e9;
}
