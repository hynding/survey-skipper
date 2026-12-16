import { isMatrix, matrixEntries, type Answer, type MatrixValue, type ScalarValue } from './answer.js';
import type { Question, QuestionId } from './question.js';
import { OPT_OUT_VALUE } from './scales.js';
import { SurveyDefinition, type SurveyDefinitionInput } from './definition.js';
import { scoreAnswers } from './scoring.js';
import { SurveySession, type SessionState, type TimelineEvent } from './session.js';

export interface QuestionStats {
  /** Sessions that were shown the question. */
  shown: number;
  /** Sessions with a valid answer to it. */
  answered: number;
  /** Unfinished sessions that stopped on this question. */
  droppedOff: number;
  /**
   * How often each answer value was given. Each item of a list answer counts once; each row of a matrix answer
   * counts once as `row: column`.
   */
  distribution: Record<string, number>;
  /**
   * Matrix questions: numbers for each row (`row`, or `row.column` for a value per column or scale group), keyed
   * like the distribution's rows.
   */
  rows?: Record<string, RowStats>;
}

/** One matrix row's answers. Means and boxes are over numeric answers, leaving opt-out answers out. */
export interface RowStats {
  /** Sessions that answered the row. */
  answered: number;
  /** How often each column was picked. */
  distribution: Record<string, number>;
  /** Answers in an opt-out column ("No answer"). */
  optOut: number;
  /** Mean and median of the numeric answers; set when there are any. */
  mean?: number;
  median?: number;
  /**
   * The share (0 to 1) of numeric answers in the top two and bottom two columns of the question's scale. Set when
   * `aggregate` is given the definition and the scale has at least four numeric columns.
   */
  topBox?: number;
  bottomBox?: number;
}

export interface SurveyStats {
  sessions: number;
  completed: number;
  /** `completed / sessions`, or 0 with no sessions. */
  completionRate: number;
  /** Completed sessions by ending; sessions that ran past the last question count under `(none)`. */
  endings: Record<string, number>;
  /** Per-question numbers, keyed by question id. */
  questions: Record<string, QuestionStats>;
  /** The routes respondents took (questions shown, in order), most common first. */
  paths: { questions: QuestionId[]; count: number }[];
  /** Score totals of completed sessions, when a definition with scored options is passed to `aggregate`. */
  score?: ScoreStats;
}

export interface ScoreStats {
  /** Completed sessions counted. */
  count: number;
  mean: number;
  min: number;
  max: number;
  /** How many completed sessions had each total. */
  distribution: Record<string, number>;
}

/**
 * Summarizes many sessions of one survey: completion, endings, per-question answer distributions and drop-off, and
 * the most common routes. Accepts live sessions or saved session JSON (`definitionId` is not checked). Pass the
 * definition to also get `score` statistics when its options have scores.
 */
export function aggregate(
  sessions: (SurveySession | SessionState)[],
  definition?: SurveyDefinition | SurveyDefinitionInput,
): SurveyStats {
  const def = definition === undefined ? undefined : SurveyDefinition.from(definition);
  const scored = def?.questions.some((q) => q.answers.some((a) => a.score !== undefined)) ? def : undefined;
  const totals: number[] = [];
  const stats: SurveyStats = { sessions: 0, completed: 0, completionRate: 0, endings: {}, questions: {}, paths: [] };
  const pathCounts = new Map<string, { questions: QuestionId[]; count: number }>();
  const question = (id: QuestionId): QuestionStats => {
    const key = String(id);
    stats.questions[key] ??= { shown: 0, answered: 0, droppedOff: 0, distribution: {} };
    return stats.questions[key];
  };

  for (const input of sessions) {
    const state: SessionState = input instanceof SurveySession ? input.toJSON() : input;
    stats.sessions += 1;
    const path = [...(state.history ?? []), ...(!state.finished && state.currentQuestionId !== undefined ? [state.currentQuestionId] : [])];
    const unique = new Set(path.map(String));
    for (const id of unique) {
      question(id).shown += 1;
    }
    for (const [id, answer] of Object.entries(state.answers ?? {})) {
      const value = answer.value;
      if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) {
        continue;
      }
      const qs = question(id);
      qs.answered += 1;
      if (isMatrix(value)) {
        addRows(qs, value, def?.getQuestionById(id));
      }
      const items = isMatrix(value)
        ? matrixEntries(value).flatMap(([row, column]) => (Array.isArray(column) ? column : [column]).map((c) => `${row}: ${String(c)}`))
        : Array.isArray(value)
          ? value
          : [value];
      for (const item of items) {
        const key = valueKey(item);
        qs.distribution[key] = (qs.distribution[key] ?? 0) + 1;
      }
    }
    if (state.finished) {
      stats.completed += 1;
      if (scored) {
        totals.push(scoreAnswers(scored, state.answers ?? {}).total);
      }
      const ending = state.ending ?? '(none)';
      stats.endings[ending] = (stats.endings[ending] ?? 0) + 1;
    } else if (state.currentQuestionId !== undefined) {
      question(state.currentQuestionId).droppedOff += 1;
    }
    const key = JSON.stringify(path.map(String));
    const entry = pathCounts.get(key) ?? { questions: path, count: 0 };
    entry.count += 1;
    pathCounts.set(key, entry);
  }
  for (const [id, qs] of Object.entries(stats.questions)) {
    finishRows(qs, def?.getQuestionById(id));
  }
  stats.completionRate = stats.sessions === 0 ? 0 : stats.completed / stats.sessions;
  stats.paths = [...pathCounts.values()].sort((a, b) => b.count - a.count);
  if (scored) {
    const distribution: Record<string, number> = {};
    for (const total of totals) {
      distribution[String(total)] = (distribution[String(total)] ?? 0) + 1;
    }
    stats.score = {
      count: totals.length,
      mean: totals.length === 0 ? 0 : totals.reduce((a, b) => a + b, 0) / totals.length,
      min: totals.length === 0 ? 0 : Math.min(...totals),
      max: totals.length === 0 ? 0 : Math.max(...totals),
      distribution,
    };
  }
  return stats;
}

/**
 * Milliseconds spent on each question, from a session's timeline: the time from each `shown` event to the next event
 * that moves the respondent (another `shown`, `back` or `complete`). Revisits add up.
 */
export function timeOnQuestions(timeline: TimelineEvent[]): Record<string, number> {
  const totals: Record<string, number> = {};
  let open: { id: string; at: number } | undefined;
  for (const event of timeline) {
    const at = Date.parse(event.at);
    if (open && (event.type === 'shown' || event.type === 'back' || event.type === 'complete')) {
      totals[open.id] = (totals[open.id] ?? 0) + (at - open.at);
      open = undefined;
    }
    if ((event.type === 'shown' || event.type === 'back') && event.questionId !== undefined) {
      open = { id: String(event.questionId), at };
    }
  }
  return totals;
}

/** Numeric answers per row, kept while counting and turned into means and boxes at the end. */
const numbers = new WeakMap<RowStats, number[]>();

/** The columns a matrix row path (`row` or `row.group`) is answered from. */
function columnsFor(question: Question | undefined, path: string): Answer[] | undefined {
  if (!question) {
    return undefined;
  }
  const group = question.groups?.find((g) => g.id === path.split('.').slice(1).join('.'));
  return group ? group.answers : question.answers;
}

function isOptOut(value: ScalarValue, columns: Answer[] | undefined): boolean {
  return columns ? columns.some((a) => a.optOut && a.value === value) : value === OPT_OUT_VALUE;
}

function addRows(qs: QuestionStats, value: MatrixValue, question: Question | undefined): void {
  qs.rows ??= {};
  for (const [row, cell] of matrixEntries(value)) {
    const picks = Array.isArray(cell) ? cell : [cell];
    if (picks.length === 0 || (picks.length === 1 && picks[0] === '')) {
      continue;
    }
    const rs = (qs.rows[row] ??= { answered: 0, distribution: {}, optOut: 0 });
    rs.answered += 1;
    for (const pick of picks) {
      rs.distribution[valueKey(pick)] = (rs.distribution[valueKey(pick)] ?? 0) + 1;
      if (isOptOut(pick, columnsFor(question, row))) {
        rs.optOut += 1;
      } else if (typeof pick === 'number') {
        const list = numbers.get(rs) ?? [];
        list.push(pick);
        numbers.set(rs, list);
      }
    }
  }
}

function finishRows(qs: QuestionStats, question: Question | undefined): void {
  for (const [path, rs] of Object.entries(qs.rows ?? {})) {
    const scale = (columnsFor(question, path) ?? [])
      .filter((a) => !a.optOut && typeof a.value === 'number')
      .map((a) => a.value as number)
      .sort((a, b) => a - b);
    const list = (numbers.get(rs) ?? []).sort((a, b) => a - b);
    if (list.length === 0) {
      continue;
    }
    rs.mean = list.reduce((a, b) => a + b, 0) / list.length;
    const mid = Math.floor(list.length / 2);
    rs.median = list.length % 2 === 1 ? (list[mid] ?? 0) : ((list[mid - 1] ?? 0) + (list[mid] ?? 0)) / 2;
    if (scale.length >= 4) {
      const low = scale[1] ?? 0;
      const high = scale[scale.length - 2] ?? 0;
      rs.topBox = list.filter((n) => n >= high).length / list.length;
      rs.bottomBox = list.filter((n) => n <= low).length / list.length;
    }
  }
}

function valueKey(value: ScalarValue): string {
  return String(value);
}
