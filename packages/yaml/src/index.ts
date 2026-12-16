import { parse, stringify } from 'yaml';
import {
  Answer,
  SurveyDefinition,
  SurveySession,
  valueKey,
  type Question,
  type SurveyDefinitionInput,
} from 'survey-skipper';

/**
 * Parses a survey written in YAML into the plain input `new SurveyDefinition(...)` accepts.
 * Rules and `showIf` conditions are JsonLogic written as YAML maps.
 * Throws a `TypeError` if the document is not a mapping with a `questions` list.
 */
export function parseSurvey(text: string): SurveyDefinitionInput {
  const doc: unknown = parse(text);
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new TypeError('A survey document must be a YAML mapping');
  }
  if (!('questions' in doc) || !Array.isArray(doc.questions)) {
    throw new TypeError('A survey document needs a "questions" list');
  }
  return doc as SurveyDefinitionInput;
}

/** Parses a YAML survey into a {@link SurveyDefinition}. Start respondents on it with `new SurveySession(definition)`. */
export function loadSurvey(text: string): SurveyDefinition {
  return new SurveyDefinition(parseSurvey(text));
}

/**
 * Writes a survey definition (metadata, cover, questions, answer options, rules, `showIf` / `skipIf`, media, endings and
 * answer map, scales) as
 * YAML. Given a session, writes its definition; respondent state such as answers, history and context is left out.
 */
export function stringifySurvey(survey: SurveyDefinition | SurveySession | SurveyDefinitionInput): string {
  const s = survey instanceof SurveySession ? survey.definition : SurveyDefinition.from(survey);
  const definition = compact({
    id: s.id,
    version: s.version,
    title: s.title,
    description: s.description,
    cover: s.cover,
    customKey: s.customKey === '*' ? undefined : s.customKey,
    keepAbandonedAnswers: s.keepAbandonedAnswers ? undefined : false,
    variables: Object.keys(s.variables).length > 0 ? s.variables : undefined,
    defaultLocale: s.defaultLocale,
    translations: Object.keys(s.translations).length > 0 ? s.translations : undefined,
    status: s.status,
    opensAt: s.opensAt,
    closesAt: s.closesAt,
    maxResponses: s.maxResponses,
    sections: Object.keys(s.sections).length > 0 ? s.sections : undefined,
    quotas: s.quotas.length > 0 ? s.quotas : undefined,
    mode: s.mode,
    endings: Object.keys(s.endings).length > 0 ? s.endings : undefined,
    scales: Object.keys(s.scales).length > 0 ? s.scales : undefined,
    questions: s.questions.map(questionDefinition),
    answerMap: Object.keys(s.answerMap).length > 0 ? s.answerMap : undefined,
  });
  return stringify(definition);
}

function questionDefinition(q: Question): Record<string, unknown> {
  return compact({
    id: q.id,
    text: q.text,
    media: q.media?.length ? q.media : undefined,
    scale: q.scale,
    optOut: q.optOut,
    answers: q.ownAnswers().length > 0 ? q.ownAnswers().map(answerDefinition) : undefined,
    answersFrom: q.answersFrom,
    rows: q.rows?.length ? q.rows.map(answerDefinition) : undefined,
    rowsFrom: q.rowsFrom,
    randomize: q.randomize ? true : undefined,
    randomizeRows: q.randomizeRows ? true : undefined,
    layout: q.layout,
    cell: q.cell,
    groups: q.toJSON().groups?.map((g) => compact({ ...g, answers: g.answers?.length ? g.answers.map((a) => answerDefinition(Answer.from(a))) : undefined })),
    type: q.type,
    section: q.section,
    required: q.required ? true : undefined,
    validation: Object.keys(q.validation).length > 0 ? q.validation : undefined,
    translations: Object.keys(q.translations).length > 0 ? q.translations : undefined,
    showIf: q.showIf,
    skipIf: q.skipIf,
    rules: q.rules.length > 0 ? q.rules : undefined,
  });
}

function answerDefinition(a: Answer): Record<string, unknown> {
  return compact({
    value: a.value ?? undefined,
    text: a.text === undefined || a.text === valueKey(a.value) ? undefined : a.text,
    isCustom: a.isCustom ? true : undefined,
    fixed: a.fixed ? true : undefined,
    score: a.score,
    media: a.media,
    goTo: a.goTo,
    end: a.end,
    optOut: a.optOut ? true : undefined,
    exclusive: a.exclusive ? true : undefined,
    showIf: a.showIf,
    weight: a.weight,
    endText: a.endText,
  });
}

function compact(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
}
