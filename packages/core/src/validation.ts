import { Answer, isMatrix, valueKey, type AnswerInput, type AnswerValue, type MatrixValue, type ScalarValue } from './answer.js';
import { getQuestionType, getValidator } from './plugins.js';
import type { Question } from './question.js';

export type ValidationCode =
  | 'required'
  | 'type'
  | 'option'
  | 'min'
  | 'max'
  | 'minLength'
  | 'maxLength'
  | 'pattern'
  | 'minSelected'
  | 'maxSelected'
  | 'duplicate'
  | 'minRows'
  | 'exclusive'
  | 'sum'
  | 'custom';

export interface ValidationError {
  code: ValidationCode;
  message: string;
  /** The registered validator's name, for `custom` errors. */
  validator?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks an answer against the question's `type`, `required` flag, answer options and `validation` rules.
 * Returns an empty list when the answer is acceptable. A missing answer only fails when the question is required.
 * Pass `options` to check choices against them instead of the question's own `answers`, as sessions do for
 * carried-forward options. Without `options`, choices on a question with `answersFrom` are not checked. Pass `rows` to
 * check a matrix answer against the rows the respondent was shown instead of the question's own `rows`.
 */
export function validateAnswer(
  question: Question,
  input: Answer | AnswerInput | null | undefined,
  options?: Answer[],
  rows?: Answer[],
): ValidationError[] {
  const answer = input ? Answer.from(input) : undefined;
  if (!answer?.isValid()) {
    return question.required ? [error('required', 'An answer is required')] : [];
  }
  const typeError = checkType(question, answer.value);
  if (typeError) {
    return [typeError];
  }
  const choices = options ?? question.answers;
  if (question.type === 'ranking') {
    return [...checkRanking(question, answer.value as ScalarValue[], choices), ...checkCustom(question, answer.value)];
  }
  if (question.type === 'matrix') {
    return [...checkMatrix(question, answer.value as MatrixValue, choices, rows ?? question.rows ?? []), ...checkCustom(question, answer.value)];
  }
  const optionErrors = options === undefined && question.answersFrom ? [] : checkOptions(question, answer, choices);
  return [...optionErrors, ...checkRules(question, answer.value), ...checkCustom(question, answer.value)];
}

function checkType(question: Question, value: AnswerValue): ValidationError | undefined {
  switch (question.type) {
    case undefined:
      return undefined;
    case 'multi':
      return Array.isArray(value) ? undefined : error('type', 'Expected a list of choices');
    case 'single':
      return Array.isArray(value) ? error('type', 'Expected a single choice') : undefined;
    case 'text':
      return typeof value === 'string' ? undefined : error('type', 'Expected text');
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? undefined : error('type', 'Expected a number');
    case 'rating':
      return typeof value === 'number' && Number.isInteger(value) ? undefined : error('type', 'Expected a whole number');
    case 'boolean':
      return typeof value === 'boolean' ? undefined : error('type', 'Expected yes or no');
    case 'ranking':
      return Array.isArray(value) ? undefined : error('type', 'Expected the choices in order');
    case 'matrix':
      return isMatrix(value) ? undefined : error('type', 'Expected an answer for each row');
    case 'date':
      return typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(value))
        ? undefined
        : error('type', 'Expected a date as YYYY-MM-DD');
    default: {
      const message = getQuestionType(question.type)?.(value, question);
      return message === undefined ? undefined : error('type', message);
    }
  }
}

function checkCustom(question: Question, value: AnswerValue): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const entry of question.validation.custom ?? []) {
    const validator = getValidator(entry.name);
    if (!validator) {
      throw new RangeError(`No validator named "${entry.name}" is registered`);
    }
    const message = validator(value, question, entry.args);
    if (message !== undefined) {
      errors.push({ code: 'custom', message: entry.message ?? message, validator: entry.name });
    }
  }
  return errors;
}

function checkRanking(question: Question, value: ScalarValue[], choices: Answer[]): ValidationError[] {
  const options = choices.filter((a) => !a.isCustom).map((a) => a.value);
  const unknown = value.filter((v) => !options.some((o) => o === v));
  if (unknown.length > 0) {
    return [error('option', `Not one of the choices: ${unknown.map(String).join(', ')}`)];
  }
  if (new Set(value).size !== value.length) {
    return [error('duplicate', 'Each choice can be ranked only once')];
  }
  const needed = Math.min(question.validation.maxSelected ?? options.length, options.length);
  if (value.length < needed) {
    return [error('minSelected', needed === options.length ? 'Rank every choice' : `Rank your top ${String(needed)}`)];
  }
  if (value.length > needed) {
    return [error('maxSelected', `Rank only your top ${String(needed)}`)];
  }
  return [];
}

function checkMatrix(question: Question, value: MatrixValue, columns: Answer[], shownRows: Answer[]): ValidationError[] {
  const rows = shownRows.map((r) => valueKey(r.value));
  const unknownRows = Object.keys(value).filter((row) => !rows.includes(row));
  if (unknownRows.length > 0) {
    return [error('option', `Not one of the rows: ${unknownRows.join(', ')}`)];
  }
  const options = columns.filter((a) => !a.isCustom);
  const isOption = (v: unknown) => options.some((o) => o.value === v);
  const kind = question.cell ?? 'radio';
  const errors: ValidationError[] = [];
  const answered: string[] = [];
  const constantSum = kind === 'number' && options.length === 0;
  for (const [row, cell] of Object.entries(value)) {
    if (question.groups) {
      if (!isMatrix(cell)) {
        return [error('type', `Expected a choice on each scale for ${row}`)];
      }
      for (const [groupId, pick] of Object.entries(cell)) {
        const group = question.groups.find((g) => g.id === groupId);
        if (!group) {
          return [error('option', `Not one of the scales: ${row}: ${groupId}`)];
        }
        if (Array.isArray(pick) || !group.answers.some((o) => !o.isCustom && o.value === pick)) {
          errors.push(error('option', `Not one of the columns: ${row}: ${groupId}: ${String(pick)}`));
        }
      }
      if (question.groups.every((g) => g.id in cell)) {
        answered.push(row);
      } else if (!question.required && Object.keys(cell).length > 0) {
        answered.push(row);
      }
    } else if (constantSum) {
      if (typeof cell !== 'number' || !Number.isFinite(cell)) {
        return [error('type', `Expected a number for ${row}`)];
      }
      errors.push(...checkRules(question, cell).map((e) => ({ ...e, message: `${row}: ${e.message}` })));
      answered.push(row);
    } else if (kind === 'checkbox') {
      if (!Array.isArray(cell)) {
        return [error('type', `Expected a list of choices for ${row}`)];
      }
      errors.push(...checkPicks(question, row, cell, options));
      if (cell.length > 0) {
        answered.push(row);
      }
    } else if (kind === 'text' || kind === 'number') {
      if (!isMatrix(cell)) {
        return [error('type', `Expected a value for each column of ${row}`)];
      }
      for (const [column, v] of Object.entries(cell)) {
        if (!options.some((o) => valueKey(o.value) === column)) {
          return [error('option', `Not one of the columns: ${row}: ${column}`)];
        }
        if (kind === 'number' ? typeof v !== 'number' || !Number.isFinite(v) : typeof v !== 'string') {
          return [error('type', kind === 'number' ? `Expected a number for ${row}: ${column}` : `Expected text for ${row}: ${column}`)];
        }
        errors.push(...checkRules(question, v).map((e) => ({ ...e, message: `${row}, ${column}: ${e.message}` })));
      }
      if (Object.values(cell).some((v) => v !== '')) {
        answered.push(row);
      }
    } else {
      if (Array.isArray(cell) || isMatrix(cell)) {
        return [error('type', `Expected one choice for ${row}`)];
      }
      if (!isOption(cell)) {
        errors.push(error('option', `Not one of the columns: ${row}: ${String(cell)}`));
      }
      answered.push(row);
    }
  }
  if (question.validation.uniqueColumns && kind !== 'checkbox' && !question.groups) {
    const picks = Object.values(value).filter((v) => !options.some((o) => o.optOut && o.value === v));
    if (new Set(picks.map((v) => valueKey(v as ScalarValue))).size !== picks.length) {
      errors.push(error('duplicate', 'Each column can be picked in one row only'));
    }
  }
  if (errors.length > 0) {
    return errors;
  }
  const missing = rows.filter((row) => !answered.includes(row));
  const target = question.validation.sum;
  if (constantSum && target !== undefined && answered.length > 0) {
    const total = Object.values(value).reduce<number>((n, v) => n + (typeof v === 'number' ? v : 0), 0);
    if (Math.abs(total - target) > 1e-9) {
      return [error('sum', `The numbers must add up to ${String(target)} (they add up to ${String(Math.round(total * 1000) / 1000)})`)];
    }
  }
  if (question.required && missing.length > 0) {
    return [error('required', `Answer every row (missing: ${missing.join(', ')})`)];
  }
  const minRows = Math.min(question.validation.minRows ?? 0, rows.length);
  if (answered.length < minRows) {
    return [error('minRows', `Answer at least ${String(minRows)} ${minRows === 1 ? 'row' : 'rows'}`)];
  }
  return [];
}

/** Checks a list of picks (a multiple choice answer, or a checkbox grid row): known, once each, exclusive alone, count. */
function checkPicks(question: Question, where: string | undefined, picks: ScalarValue[], options: Answer[]): ValidationError[] {
  const prefix = where === undefined ? '' : `${where}: `;
  const unknown = picks.filter((v) => !options.some((o) => o.value === v));
  if (unknown.length > 0) {
    return [error('option', `${prefix}Not one of the choices: ${unknown.map(String).join(', ')}`)];
  }
  if (new Set(picks).size !== picks.length) {
    return [error('duplicate', `${prefix}Each choice can be picked only once`)];
  }
  const exclusive = options.find((o) => o.exclusive && picks.includes(o.value as ScalarValue));
  if (exclusive && picks.length > 1) {
    return [error('exclusive', `${prefix}“${exclusive.text ?? valueKey(exclusive.value)}” cannot be picked with other choices`)];
  }
  const rules = question.validation;
  if (picks.length > 0 && rules.minSelected !== undefined && picks.length < rules.minSelected) {
    return [error('minSelected', `${prefix}Choose at least ${String(rules.minSelected)}`)];
  }
  if (rules.maxSelected !== undefined && picks.length > rules.maxSelected) {
    return [error('maxSelected', `${prefix}Choose at most ${String(rules.maxSelected)}`)];
  }
  return [];
}

function checkOptions(question: Question, answer: Answer, choices: Answer[]): ValidationError[] {
  if (question.type !== 'single' && question.type !== 'multi') {
    return [];
  }
  if (Array.isArray(answer.value) && answer.value.length > 1) {
    const picked = answer.value;
    const exclusive = choices.find((o) => o.exclusive && !o.isCustom && picked.includes(o.value as ScalarValue));
    if (exclusive) {
      return [error('exclusive', `“${exclusive.text ?? valueKey(exclusive.value)}” cannot be picked with other choices`)];
    }
  }
  const options = choices.filter((a) => !a.isCustom).map((a) => a.value);
  const allowsCustom = choices.some((a) => a.isCustom);
  if ((options.length === 0 && !question.answersFrom) || allowsCustom || answer.isCustom) {
    return [];
  }
  const values: ScalarValue[] = Array.isArray(answer.value) ? answer.value : [answer.value as ScalarValue];
  const unknown = values.filter((v) => !options.some((o) => o === v));
  return unknown.length > 0 ? [error('option', `Not one of the choices: ${unknown.map(String).join(', ')}`)] : [];
}

function checkRules(question: Question, value: AnswerValue): ValidationError[] {
  const rules = question.validation;
  const errors: ValidationError[] = [];
  const min = rules.min ?? (question.type === 'rating' ? 1 : undefined);
  const max = rules.max ?? (question.type === 'rating' ? 5 : undefined);

  if (Array.isArray(value)) {
    if (rules.minSelected !== undefined && value.length < rules.minSelected) {
      errors.push(error('minSelected', `Choose at least ${String(rules.minSelected)}`));
    }
    if (rules.maxSelected !== undefined && value.length > rules.maxSelected) {
      errors.push(error('maxSelected', `Choose at most ${String(rules.maxSelected)}`));
    }
    return errors;
  }
  if (typeof value === 'number' || (question.type === 'date' && typeof value === 'string')) {
    if (min !== undefined && value < min) {
      errors.push(error('min', `Must be at least ${String(min)}`));
    }
    if (max !== undefined && value > max) {
      errors.push(error('max', `Must be at most ${String(max)}`));
    }
  }
  if (typeof value === 'string' && question.type !== 'date') {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      errors.push(error('minLength', `Must be at least ${String(rules.minLength)} characters`));
    }
    if (rules.maxLength !== undefined && value.length > rules.maxLength) {
      errors.push(error('maxLength', `Must be at most ${String(rules.maxLength)} characters`));
    }
    if (rules.pattern !== undefined && !new RegExp(rules.pattern).test(value)) {
      errors.push(error('pattern', 'Does not match the expected format'));
    }
  }
  return errors;
}

function error(code: ValidationCode, message: string): ValidationError {
  return { code, message };
}
