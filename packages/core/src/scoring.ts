import { isMatrix, matrixEntries, valueKey, type Answer, type AnswerInput, type ScalarValue } from './answer.js';
import type { SurveyDefinition } from './definition.js';

/** A respondent's score: the total, and the part from each section. */
export interface Score {
  total: number;
  /** Totals by question `section`. Questions without a section count only in `total`. */
  sections: Record<string, number>;
}

/**
 * Adds up the `score` of the options picked in `answers`: one option for single answers, every picked option for
 * list answers, and the column picked in each row for matrix answers (times the row's `weight`). Answers that match no option score their
 * question's custom option, if it has a score. Opt-out options (`optOut`) score nothing.
 */
export function scoreAnswers(
  definition: SurveyDefinition,
  answers: Record<string, Answer | AnswerInput | undefined>,
): Score {
  const result: Score = { total: 0, sections: {} };
  for (const question of definition.questions) {
    const answer = answers[String(question.id)];
    const value = answer?.value;
    if (value === undefined || value === null || value === '') {
      continue;
    }
    const scoredIn = (options: Answer[]) => options.filter((a) => a.score !== undefined && !a.optOut);
    const scored = scoredIn(question.answers);
    const groupScored = new Map((question.groups ?? []).map((g) => [g.id, scoredIn(g.answers)]));
    if (scored.length === 0 && ![...groupScored.values()].some((list) => list.length > 0)) {
      continue;
    }
    let points = 0;
    const weightOf = (path: string) => question.rows?.find((r) => valueKey(r.value) === path.split('.')[0])?.weight ?? 1;
    const items: [ScalarValue, number, Answer[]][] = isMatrix(value)
      ? matrixEntries(value).flatMap(([path, cell]) => {
          const options = groupScored.get(path.split('.').slice(1).join('.')) ?? scored;
          return (Array.isArray(cell) ? cell : [cell]).map((c): [ScalarValue, number, Answer[]] => [c, weightOf(path), options]);
        })
      : (Array.isArray(value) ? value : [value]).map((v): [ScalarValue, number, Answer[]] => [v, 1, scored]);
    for (const [item, weight, options] of items) {
      const option = options.find((a) => !a.isCustom && valueKey(a.value) === String(item)) ?? options.find((a) => a.isCustom);
      points += (option?.score ?? 0) * weight;
    }
    result.total += points;
    if (question.section !== undefined) {
      result.sections[question.section] = (result.sections[question.section] ?? 0) + points;
    }
  }
  return result;
}

