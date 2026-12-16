import type { MediaItem } from './media.js';
import type { QuestionId } from './question.js';
import type { Condition } from './rules.js';
import { isNil } from './utils.js';

/** A single value an answer can carry. */
export type ScalarValue = string | number | boolean;

/**
 * One row of a matrix answer: the column picked (radio and dropdown grids), the columns picked (checkbox grids), or a
 * value per column or scale group (input grids and side-by-side scales).
 */
export type MatrixCell = ScalarValue | ScalarValue[] | Record<string, ScalarValue | ScalarValue[]>;

/** A matrix answer, keyed by row value. See {@link MatrixCell}. */
export type MatrixValue = Record<string, MatrixCell>;

/**
 * The value of an answer: one scalar, a list of them (multiple choice, ranking), or a {@link MatrixValue} (matrix).
 */
export type AnswerValue = ScalarValue | ScalarValue[] | MatrixValue;

/** Plain-object shape accepted wherever an {@link Answer} is expected. */
export interface AnswerInput {
  text?: string;
  value?: AnswerValue | null;
  isCustom?: boolean;
  /** Keeps this option in place when the question's options are shuffled (`randomize`). Custom options always stay. */
  fixed?: boolean;
  /** Points for picking this option, added up by `SurveySession.getScore()`. */
  score?: number;
  /** An image, video or audio clip shown with this option, such as a picture of a story choice. */
  media?: MediaItem;
  /**
   * Where picking this option leads: the question to go to next. Checked after the question's rules and before the
   * answer map. For multiple choice, the first picked option (in option order) with `goTo` or `end` decides.
   */
  goTo?: QuestionId;
  /** Picking this option finishes the survey on this named ending. Use `goTo` or `end`, not both. */
  end?: string;
  /**
   * An opt-out choice such as "No answer" or "N/A": shown apart from the scale, scoring nothing, and left out of
   * means. Answering with it still counts as an answer.
   */
  optOut?: boolean;
  /**
   * In a multiple choice question or checkbox grid row, picking this option (such as "None of these") clears the
   * others, and it cannot be picked with them.
   */
  exclusive?: boolean;
  /** On a matrix row: show the row only when this condition holds, like a question's `showIf`. */
  showIf?: Condition;
  /** On a matrix row: multiplies the score of the column picked in this row. Defaults to 1. */
  weight?: number;
  /** On a matrix row: the label at the right-hand end, for a semantic differential ("Cheap" ... "Expensive"). */
  endText?: string;
}

export class Answer {
  text: string | undefined;
  value: AnswerValue | null | undefined;
  isCustom: boolean;
  /** Set only on options that stay in place when options are shuffled. */
  fixed?: boolean;
  /** Points for picking this option. */
  score?: number;
  /** Shown with this option. */
  media?: MediaItem;
  /** The question picking this option leads to. */
  goTo?: QuestionId;
  /** The ending picking this option finishes on. */
  end?: string;
  /** Set only on opt-out choices. */
  optOut?: boolean;
  /** Set only on options that cannot be picked with others. */
  exclusive?: boolean;
  /** Set only on matrix rows shown under a condition. */
  showIf?: Condition;
  /** Set only on matrix rows with a score weight. */
  weight?: number;
  /** Set only on matrix rows with a right-hand label. */
  endText?: string;

  constructor({ text, value, isCustom = false, fixed, score, media, goTo, end, optOut, exclusive, showIf, weight, endText }: AnswerInput = {}) {
    this.value = Array.isArray(value) ? [...value] : isMatrix(value) ? { ...value } : value;
    this.text = text ?? (isNil(this.value) ? undefined : formatAnswerValue(this.value));
    this.isCustom = isCustom;
    if (fixed) {
      this.fixed = true;
    }
    if (score !== undefined) {
      this.score = score;
    }
    if (media !== undefined) {
      this.media = { ...media };
    }
    if (!isNil(goTo)) {
      this.goTo = goTo;
    }
    if (end !== undefined) {
      this.end = end;
    }
    if (optOut) {
      this.optOut = true;
    }
    if (exclusive) {
      this.exclusive = true;
    }
    if (showIf !== undefined) {
      this.showIf = showIf;
    }
    if (weight !== undefined) {
      this.weight = weight;
    }
    if (endText !== undefined) {
      this.endText = endText;
    }
  }

  /** Wraps a plain object (e.g. deserialized JSON) in an Answer; passes Answers through. */
  static from(input: Answer | AnswerInput): Answer {
    return input instanceof Answer ? input : new Answer(input);
  }

  /** An answer is valid when it has a value that is not `null`, `undefined`, an empty string or an empty list. */
  isValid(): this is Answer & { value: AnswerValue } {
    if (isNil(this.value) || this.value === '') {
      return false;
    }
    if (Array.isArray(this.value)) {
      return this.value.length > 0;
    }
    return !isMatrix(this.value) || Object.keys(this.value).length > 0;
  }
}

/** Whether a value is a matrix answer (a plain object). */
export function isMatrix(value: unknown): value is MatrixValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * An answer value as text: lists joined with `, `, matrices as `row: column` pairs (`row: [a, b]` for several columns,
 * `row.column: value` for a value per column).
 */
export function formatAnswerValue(value: AnswerValue): string {
  if (Array.isArray(value)) {
    return value.map(String).join(', ');
  }
  if (isMatrix(value)) {
    return matrixEntries(value)
      .map(([path, cell]) => `${path}: ${Array.isArray(cell) ? `[${cell.map(String).join(', ')}]` : String(cell)}`)
      .join(', ');
  }
  return String(value);
}

/**
 * A matrix answer as `[path, value]` pairs: `['food', 3]` for a picked column, `['food', [1, 2]]` for several, and
 * `['food.weekday', 2]` for a value per column or scale group.
 */
export function matrixEntries(value: MatrixValue): [string, ScalarValue | ScalarValue[]][] {
  return Object.entries(value).flatMap(([row, cell]): [string, ScalarValue | ScalarValue[]][] =>
    isMatrix(cell) ? Object.entries(cell).map(([key, v]): [string, ScalarValue | ScalarValue[]] => [`${row}.${key}`, v]) : [[row, cell]],
  );
}

/** An option or answer value as a lookup key: like `String(value)`, with lists joined by `,`. */
export function valueKey(value: AnswerValue | null | undefined): string {
  if (value === null || value === undefined) {
    return String(value);
  }
  return Array.isArray(value) ? value.map(String).join(',') : isMatrix(value) ? formatAnswerValue(value) : String(value);
}
