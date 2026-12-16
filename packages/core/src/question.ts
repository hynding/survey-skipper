import { Answer, type AnswerInput } from './answer.js';
import { mediaList, type MediaItem } from './media.js';
import { optOutAnswer, scaleAnswers, type Scale, type ScaleLabels } from './scales.js';
import type { Condition, Rule } from './rules.js';
import { isNil } from './utils.js';

export type QuestionId = string | number;

/**
 * What kind of answer a question expects. Untyped questions accept any value.
 * - `single`: one of the answer options (any value if a custom option exists)
 * - `multi`: a list of answer options
 * - `text`: a string
 * - `number`: a finite number
 * - `rating`: a whole number on a scale (`validation.min`..`validation.max`, default 1..5)
 * - `date`: an ISO date string, `YYYY-MM-DD`
 * - `boolean`: `true` or `false`
 * - `ranking`: the answer options as a list, most preferred first. Every option must be ranked, unless
 *   `validation.maxSelected` asks for only the top few.
 * - `matrix`: the column picked for each of the question's `rows`, as `{ [rowValue]: columnValue }`; the columns are
 *   the answer options (or a `scale`). `required` means every row needs an answer; `validation.minRows` asks for some.
 */
export type BuiltInQuestionType = 'single' | 'multi' | 'text' | 'number' | 'rating' | 'date' | 'boolean' | 'ranking' | 'matrix';

/** A built-in type, or a name registered with `registerQuestionType`. */
// `string & {}` keeps editor suggestions for the built-in names.
export type QuestionType = BuiltInQuestionType | (string & {});

/**
 * How apps lay out a matrix question: `table` always as a table, `cards` as one card per row, `one-at-a-time` one row
 * at a time, and `auto` (the default) as a table when it fits and as cards when it doesn't.
 */
export type MatrixLayout = 'auto' | 'table' | 'cards' | 'one-at-a-time';

/** Text in other languages, keyed by locale (`fr`, `fr-CA`). */
export interface QuestionTranslation {
  text?: string;
  /** Answer option text keyed by the option's value. */
  answers?: Record<string, string>;
  /** Matrix row text keyed by the row's value. */
  rows?: Record<string, string>;
  /** The scale's end and middle labels. */
  scale?: ScaleLabels;
}

/** Constraints checked by `validateAnswer` and `SurveySession.answer`. */
export interface ValidationRules {
  /** Lowest number or rating, or earliest date (`YYYY-MM-DD`). */
  min?: number | string;
  /** Highest number or rating, or latest date (`YYYY-MM-DD`). */
  max?: number | string;
  minLength?: number;
  maxLength?: number;
  /** A regular expression that text answers must match. */
  pattern?: string;
  minSelected?: number;
  maxSelected?: number;
  /** Matrix questions: answer at least this many rows. `required` asks for every row. */
  minRows?: number;
  /** Validators registered with `registerValidator`, run in order after the built-in checks. */
  custom?: { name: string; args?: unknown; message?: string }[];
}

export interface QuestionInput {
  id: QuestionId;
  text?: string;
  /** Plain objects are wrapped in {@link Answer}. */
  answers?: (Answer | AnswerInput)[];
  /** Branching rules, checked in order when leaving this question. See {@link Rule}. */
  rules?: Rule[];
  /** When set, the question is only asked if this condition holds; otherwise the survey routes past it. */
  showIf?: Condition;
  /** When set, the question is routed past without being asked if this condition holds. */
  skipIf?: Condition;
  type?: QuestionType;
  /** Consecutive questions with the same section form one page. See `SurveySession.getPage`. */
  section?: string;
  /** Whether an answer is needed before moving on. Checked by `SurveySession.answer` and `validate`. */
  required?: boolean;
  validation?: ValidationRules;
  /** Translations keyed by locale. The session picks one from `context.locale`. */
  translations?: Record<string, QuestionTranslation>;
  /**
   * Shows the answer options in a random order, fixed per session (see `SurveySession.getOptions`). Options marked
   * `fixed`, and custom options, keep their place.
   */
  randomize?: boolean;
  /**
   * Builds this question's options from an earlier choice question: the options the respondent picked there
   * (`selected`, the default), the ones they didn't (`unselected`), or all of them. The question's own `answers` are
   * added after them. When no options carry forward, the question is routed past.
   */
  answersFrom?: AnswersFrom;
  /** The rows of a `matrix` question. Plain objects are wrapped in {@link Answer}. */
  rows?: (Answer | AnswerInput)[];
  /** Images, video or audio shown with the question, such as a story scene's illustration. One item or a list. */
  media?: MediaItem | MediaItem[];
  /**
   * The answer options (a matrix's columns) as a scale: a preset, a range of numbers, or the name of one of the
   * definition's `scales`. Used only when the question has no `answers` of its own. Its `startLabel` / `endLabel`
   * are shown at the ends of the scale. See {@link Scale}.
   */
  scale?: Scale | string;
  /** Adds an opt-out option with this label, such as "No answer" (value `na`, see `Answer.optOut`). */
  optOut?: string;
  /** Shows a matrix question's rows in a random order, fixed per session. Rows marked `fixed` keep their place. */
  randomizeRows?: boolean;
  /** How apps lay out a matrix question. Unset behaves like `auto`. See {@link MatrixLayout}. */
  layout?: MatrixLayout;
}

export interface AnswersFrom {
  question: QuestionId;
  include?: 'selected' | 'unselected' | 'all';
}

export class Question {
  id: QuestionId;
  text: string | undefined;
  answers: Answer[];
  rules: Rule[];
  showIf: Condition | undefined;
  skipIf: Condition | undefined;
  type: QuestionType | undefined;
  section: string | undefined;
  required: boolean;
  validation: ValidationRules;
  translations: Record<string, QuestionTranslation>;
  randomize: boolean | undefined;
  answersFrom: AnswersFrom | undefined;
  rows: Answer[] | undefined;
  /** Shown with the question, in order. Always a list, even when written as one item. */
  media: MediaItem[] | undefined;
  scale: Scale | string | undefined;
  optOut: string | undefined;
  randomizeRows: boolean | undefined;
  layout: MatrixLayout | undefined;
  /** Options made from `scale` and `optOut` rather than written out; left out of `toJSON()`. */
  readonly #derived = new Set<Answer>();
  #labels: ScaleLabels = {};

  constructor({ id, text, answers = [], rules = [], showIf, skipIf, type, section, required = false, validation = {}, translations = {}, randomize, answersFrom, rows, media, scale, optOut, randomizeRows, layout }: QuestionInput) {
    if (isNil(id)) {
      throw new TypeError('Question requires an id');
    }
    this.id = id;
    this.text = text;
    this.answers = answers.map((answer) => Answer.from(answer));
    this.rules = rules.map((rule) => ({ ...rule }));
    this.showIf = showIf;
    this.skipIf = skipIf;
    this.type = type;
    this.section = section;
    this.required = required;
    this.validation = { ...validation };
    this.translations = { ...translations };
    this.randomize = randomize;
    this.answersFrom = answersFrom === undefined ? undefined : { ...answersFrom };
    this.rows = rows?.map((row) => Answer.from(row));
    this.media = mediaList(media);
    this.scale = typeof scale === 'object' ? { ...scale } : scale;
    this.optOut = optOut;
    this.randomizeRows = randomizeRows;
    this.layout = layout;
    this.applyScale(typeof scale === 'object' ? scale : undefined);
  }

  /**
   * Makes the options from `scale` (when the question has none of its own) and adds the opt-out option. The definition
   * calls it with the named scale when `scale` is a name. Calling it again replaces the options it made before.
   */
  applyScale(scale: Scale | undefined): this {
    this.answers = this.answers.filter((a) => !this.#derived.has(a));
    this.#derived.clear();
    this.#labels = {};
    if (scale) {
      if (this.answers.length === 0) {
        // A malformed scale makes no options; lintDefinition reports it.
        this.derive(safeScaleAnswers(scale));
      }
      const { startLabel, midLabel, endLabel } = scale;
      this.#labels = {
        ...(startLabel === undefined ? {} : { startLabel }),
        ...(midLabel === undefined ? {} : { midLabel }),
        ...(endLabel === undefined ? {} : { endLabel }),
      };
    }
    const optOut = this.optOut ?? scale?.optOut;
    if (optOut !== undefined && !this.answers.some((a) => a.optOut)) {
      this.derive([optOutAnswer(optOut)]);
    }
    return this;
  }

  /** The labels at the ends and middle of the question's scale, untranslated. Empty without a scale. */
  get scaleLabels(): ScaleLabels {
    return { ...this.#labels };
  }

  /** The answer options written on the question, without those made from its `scale` or `optOut`. */
  ownAnswers(): Answer[] {
    return this.answers.filter((a) => !this.#derived.has(a));
  }

  /** The question as plain input: options made from `scale` and `optOut` are left out, since those make them again. */
  toJSON(): QuestionInput {
    const json = Object.fromEntries(Object.entries(this)) as QuestionInput;
    const own = this.ownAnswers();
    if (own.length > 0 || this.#derived.size === 0) {
      json.answers = own;
    } else {
      delete json.answers;
    }
    return json;
  }

  private derive(inputs: AnswerInput[]): void {
    for (const input of inputs) {
      const answer = new Answer(input);
      this.#derived.add(answer);
      this.answers.push(answer);
    }
  }

  /** Wraps a plain object (e.g. deserialized JSON) in a Question; passes Questions through. */
  static from(input: Question | QuestionInput): Question {
    return input instanceof Question ? input : new Question(input);
  }
}

function safeScaleAnswers(scale: Scale): AnswerInput[] {
  try {
    return scaleAnswers(scale);
  } catch {
    return [];
  }
}
