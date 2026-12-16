import { valueKey } from './answer.js';
import type { SurveyDefinition } from './definition.js';
import { getEdges } from './graph.js';
import { isSafeMediaSource, type MediaItem } from './media.js';
import { getValidator, isKnownType } from './plugins.js';
import type { Question, QuestionId } from './question.js';
import type { Condition } from './rules.js';
import { isScalePreset, scaleAnswers } from './scales.js';
import { isNil } from './utils.js';

export type LintCode =
  | 'empty'
  | 'duplicate-id'
  | 'rule-shape'
  | 'unknown-target'
  | 'unreachable-rule'
  | 'unreachable-question'
  | 'unknown-reference'
  | 'invalid-pattern'
  | 'missing-options'
  | 'unknown-type'
  | 'unknown-validator'
  | 'quota-limit'
  | 'unsafe-media'
  | 'unknown-ending'
  | 'cover-shape'
  | 'unknown-scale'
  | 'scale-shape';

export interface LintIssue {
  severity: 'error' | 'warning';
  code: LintCode;
  message: string;
  questionId?: QuestionId;
}

/**
 * Checks a definition for authoring mistakes: duplicate ids, malformed rules, targets that don't exist, rules and
 * questions that can never be reached, conditions that mention unknown questions, bad regular expressions, and choice
 * questions without options. Returns an empty list for a clean definition.
 */
export function lintDefinition(definition: SurveyDefinition): LintIssue[] {
  const issues: LintIssue[] = [];
  const { questions } = definition;
  if (questions.length === 0) {
    return [{ severity: 'warning', code: 'empty', message: 'The survey has no questions' }];
  }
  const ids = new Set<string>();
  for (const q of questions) {
    const id = String(q.id);
    if (ids.has(id)) {
      issues.push({ severity: 'error', code: 'duplicate-id', message: `Question id "${id}" is used more than once`, questionId: q.id });
    }
    ids.add(id);
  }

  for (const q of questions) {
    let afterUnconditional = false;
    q.rules.forEach((rule, i) => {
      const where = `Rule ${String(i + 1)} on "${String(q.id)}"`;
      const hasGoTo = !isNil(rule.goTo);
      const hasEnd = typeof rule.end === 'string' && rule.end.length > 0;
      if (hasGoTo === hasEnd) {
        issues.push({ severity: 'error', code: 'rule-shape', message: `${where} needs exactly one of "goTo" or "end"`, questionId: q.id });
      }
      if (hasGoTo && !ids.has(String(rule.goTo))) {
        issues.push({ severity: 'error', code: 'unknown-target', message: `${where} goes to unknown question "${String(rule.goTo)}"`, questionId: q.id });
      }
      if (afterUnconditional) {
        issues.push({ severity: 'warning', code: 'unreachable-rule', message: `${where} comes after a rule that always matches`, questionId: q.id });
      }
      if (rule.if === undefined) {
        afterUnconditional = true;
      }
      checkCondition(rule.if, ids, where, q.id, issues);
    });
    checkCondition(q.showIf, ids, `showIf on "${String(q.id)}"`, q.id, issues);
    checkCondition(q.skipIf, ids, `skipIf on "${String(q.id)}"`, q.id, issues);

    if (q.validation.pattern !== undefined && !isRegExp(q.validation.pattern)) {
      issues.push({ severity: 'error', code: 'invalid-pattern', message: `The validation pattern on "${String(q.id)}" is not a valid regular expression`, questionId: q.id });
    }
    if (q.type !== undefined && !isKnownType(q.type)) {
      issues.push({ severity: 'warning', code: 'unknown-type', message: `"${String(q.id)}" has unregistered question type "${q.type}"`, questionId: q.id });
    }
    for (const entry of q.validation.custom ?? []) {
      if (!getValidator(entry.name)) {
        issues.push({ severity: 'error', code: 'unknown-validator', message: `"${String(q.id)}" uses unregistered validator "${entry.name}"`, questionId: q.id });
      }
    }
    for (const [field, from] of [['options', q.answersFrom], ['rows', q.rowsFrom]] as const) {
      if (from && !ids.has(String(from.question))) {
        issues.push({ severity: 'warning', code: 'unknown-reference', message: `"${String(q.id)}" carries ${field} from unknown question "${String(from.question)}"`, questionId: q.id });
      }
      checkCondition(from?.where, ids, `The ${field} filter on "${String(q.id)}"`, q.id, issues);
    }
    for (const row of q.rows ?? []) {
      checkCondition(row.showIf, ids, `showIf on row "${valueKey(row.value)}" of "${String(q.id)}"`, q.id, issues);
    }
    q.answers.forEach((option) => {
      const where = `Option "${valueKey(option.value)}" on "${String(q.id)}"`;
      const hasGoTo = !isNil(option.goTo);
      const hasEnd = typeof option.end === 'string' && option.end.length > 0;
      if (hasGoTo && hasEnd) {
        issues.push({ severity: 'error', code: 'rule-shape', message: `${where} has both "goTo" and "end"; use one`, questionId: q.id });
      }
      if (hasGoTo && !ids.has(String(option.goTo))) {
        issues.push({ severity: 'error', code: 'unknown-target', message: `${where} goes to unknown question "${String(option.goTo)}"`, questionId: q.id });
      }
      checkMedia(option.media ? [option.media] : undefined, where, q.id, issues);
    });
    checkMedia(q.media, `"${String(q.id)}"`, q.id, issues);
    checkScale(definition, q, issues);
    if (q.type === 'matrix' && (q.rows ?? []).length === 0 && !q.rowsFrom) {
      issues.push({ severity: 'warning', code: 'missing-options', message: `"${String(q.id)}" is a matrix question with no rows`, questionId: q.id });
    }
    const noColumnsNeeded = q.type === 'matrix' && (q.groups !== undefined || q.cell === 'number');
    if ((q.type === 'single' || q.type === 'multi' || q.type === 'ranking' || q.type === 'matrix') && q.answers.length === 0 && !q.answersFrom && !noColumnsNeeded) {
      issues.push({ severity: 'warning', code: 'missing-options', message: `"${String(q.id)}" is a ${q.type} choice question with no answer options`, questionId: q.id });
    }
  }

  for (const [from, targets] of Object.entries(definition.answerMap)) {
    for (const [key, target] of Object.entries(targets)) {
      if (!ids.has(String(target))) {
        issues.push({ severity: 'error', code: 'unknown-target', message: `The answer map sends "${key}" on "${from}" to unknown question "${String(target)}"`, questionId: from });
      }
    }
  }

  const { cover } = definition;
  if (cover !== undefined) {
    const hasSrc = typeof cover.src === 'string' && cover.src !== '';
    const hasIllustration = typeof cover.illustration === 'string' && cover.illustration !== '';
    if (!hasSrc && !hasIllustration) {
      issues.push({ severity: 'warning', code: 'cover-shape', message: 'The cover needs an "illustration" name or an image "src"' });
    } else if (hasSrc && hasIllustration) {
      issues.push({ severity: 'warning', code: 'cover-shape', message: 'The cover has both an "illustration" and a "src"; apps show the "src"' });
    }
    if (cover.src !== undefined) {
      checkMedia([{ src: cover.src }], 'The cover', undefined, issues);
    }
  }
  for (const [name, ending] of Object.entries(definition.endings)) {
    checkMedia(ending.media, `Ending "${name}"`, undefined, issues);
  }
  if (Object.keys(definition.endings).length > 0) {
    const named = (ending: string | undefined, where: string, questionId?: QuestionId) => {
      if (ending !== undefined && ending.length > 0 && !(ending in definition.endings)) {
        issues.push({ severity: 'warning', code: 'unknown-ending', message: `${where} ends on "${ending}", which has no entry in endings`, ...(questionId === undefined ? {} : { questionId }) });
      }
    };
    for (const q of questions) {
      q.rules.forEach((rule, i) => { named(rule.end, `Rule ${String(i + 1)} on "${String(q.id)}"`, q.id); });
      q.answers.forEach((option) => { named(option.end, `Option "${valueKey(option.value)}" on "${String(q.id)}"`, q.id); });
    }
    for (const quota of definition.quotas) {
      named(quota.end, `Quota "${quota.id}"`);
    }
  }

  const reachable = reachableIds(definition);
  for (const q of questions) {
    if (!reachable.has(String(q.id))) {
      issues.push({ severity: 'warning', code: 'unreachable-question', message: `No route leads to "${String(q.id)}"`, questionId: q.id });
    }
  }
  const quotaIds = new Set<string>();
  for (const quota of definition.quotas) {
    if (quotaIds.has(quota.id)) {
      issues.push({ severity: 'error', code: 'duplicate-id', message: `Quota id "${quota.id}" is used more than once` });
    }
    quotaIds.add(quota.id);
    if (!Number.isInteger(quota.limit) || quota.limit < 0) {
      issues.push({ severity: 'error', code: 'quota-limit', message: `Quota "${quota.id}" needs a whole-number limit of 0 or more` });
    }
    checkCondition(quota.if, ids, `Quota "${quota.id}"`, undefined, issues);
  }
  return issues;
}

/** Ids of the questions some route can reach from the first question. */
export function reachableIds(definition: SurveyDefinition): Set<string> {
  const first = definition.questions[0];
  const reached = new Set<string>();
  if (!first) {
    return reached;
  }
  const next = new Map<string, string[]>();
  for (const edge of getEdges(definition)) {
    if (edge.to !== null) {
      const list = next.get(String(edge.from)) ?? [];
      list.push(String(edge.to));
      next.set(String(edge.from), list);
    }
  }
  const queue = [String(first.id)];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (reached.has(id)) {
      continue;
    }
    reached.add(id);
    queue.push(...(next.get(id) ?? []));
  }
  return reached;
}

function checkCondition(
  condition: Condition | undefined,
  ids: Set<string>,
  where: string,
  questionId: QuestionId | undefined,
  issues: LintIssue[],
): void {
  const at = questionId === undefined ? {} : { questionId };
  walk(condition, (operator, args) => {
    if (operator === 'var') {
      const path = Array.isArray(args) ? (args[0] as unknown) : args;
      const prefix = typeof path === 'string' ? ['answers.', 'rows.'].find((p) => path.startsWith(p)) : undefined;
      if (typeof path === 'string' && prefix !== undefined) {
        const id = path.slice(prefix.length);
        // `answers.grid.food` reads row `food` of matrix question `grid`; ids may contain dots themselves.
        const parts = id.split('.');
        if (!parts.some((_, n) => ids.has(parts.slice(0, n + 1).join('.')))) {
          issues.push({ severity: 'warning', code: 'unknown-reference', message: `${where} reads unknown question "${id}"`, ...at });
        }
      }
    } else if ((operator === 'answered' || operator === 'skipped') && (typeof args === 'string' || typeof args === 'number') && !ids.has(String(args))) {
      issues.push({ severity: 'warning', code: 'unknown-reference', message: `${where} checks unknown question "${String(args)}"`, ...at });
    } else if (operator === 'matches' && Array.isArray(args) && typeof args[1] === 'string' && !isRegExp(args[1])) {
      issues.push({ severity: 'error', code: 'invalid-pattern', message: `${where} uses an invalid regular expression`, ...at });
    }
  });
}

function checkMedia(media: MediaItem[] | undefined, where: string, questionId: QuestionId | undefined, issues: LintIssue[]): void {
  for (const item of media ?? []) {
    for (const [field, value] of [['src', item.src], ['poster', item.poster]] as const) {
      // Definitions often come from JSON or YAML, so a source may not be a string at all.
      const src: unknown = value;
      if (src !== undefined && (typeof src !== 'string' || !isSafeMediaSource(src))) {
        issues.push({
          severity: 'error',
          code: 'unsafe-media',
          message:
            typeof src === 'string'
              ? `${where} has media ${field} "${src.slice(0, 40)}" that is not an http(s) URL, a relative path or an image, video or audio data URL`
              : `${where} has a media ${field} that is not text`,
          ...(questionId === undefined ? {} : { questionId }),
        });
      }
    }
  }
}

function walk(node: unknown, visit: (operator: string, args: unknown) => void): void {
  if (Array.isArray(node)) {
    node.forEach((child) => {
      walk(child, visit);
    });
  } else if (node !== null && typeof node === 'object') {
    for (const [operator, args] of Object.entries(node)) {
      visit(operator, args);
      walk(args, visit);
    }
  }
}

function isRegExp(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

function checkScale(definition: SurveyDefinition, q: Question, issues: LintIssue[]): void {
  const where = `"${String(q.id)}"`;
  const scale = typeof q.scale === 'string' ? definition.scales[q.scale] : q.scale;
  if (typeof q.scale === 'string' && scale === undefined) {
    issues.push({ severity: 'error', code: 'unknown-scale', message: `${where} uses scale "${q.scale}", which is not in the survey's scales`, questionId: q.id });
  }
  if (scale !== undefined) {
    try {
      scaleAnswers(scale);
    } catch (e) {
      const preset: unknown = scale.preset;
      issues.push({ severity: 'error', code: preset !== undefined && !isScalePreset(preset) ? 'unknown-scale' : 'scale-shape', message: `${where}: ${(e as Error).message}`, questionId: q.id });
    }
  }
  for (const group of q.groups ?? []) {
    if (typeof group.scale === 'string' && definition.scales[group.scale] === undefined) {
      issues.push({ severity: 'error', code: 'unknown-scale', message: `Scale group "${group.id}" on ${where} uses scale "${group.scale}", which is not in the survey's scales`, questionId: q.id });
    }
    if (group.answers.length === 0) {
      issues.push({ severity: 'warning', code: 'missing-options', message: `Scale group "${group.id}" on ${where} has no columns`, questionId: q.id });
    }
  }
  for (const option of q.answers) {
    if (option.optOut && option.score !== undefined) {
      issues.push({ severity: 'warning', code: 'scale-shape', message: `Opt-out option "${valueKey(option.value)}" on ${where} has a score, which is ignored`, questionId: q.id });
    }
  }
}
