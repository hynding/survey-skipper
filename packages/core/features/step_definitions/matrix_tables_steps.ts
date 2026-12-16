import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Given, Then } from '@cucumber/cucumber';
import { Ajv2020 } from 'ajv/dist/2020';
import {
  lintDefinition,
  scoreAnswers,
  SurveyDefinition,
  SurveySession,
  valueKey,
  type AnswerInput,
  type AnswerValue,
  type QuestionInput,
  type SurveyDefinitionInput,
} from '../../src';
import type { SurveyWorld } from '../support/world';

interface TableWorld extends SurveyWorld {
  table?: SurveyDefinition;
  tableSession?: SurveySession;
}

const schema = JSON.parse(readFileSync(join(__dirname, '../../schema/survey-definition.schema.json'), 'utf8')) as object;
const validate = new Ajv2020({ allErrors: true, allowUnionTypes: true }).compile(schema);

const table = (world: TableWorld): SurveyDefinition => {
  assert.ok(world.table, 'No table survey in this scenario');
  return world.table;
};
const question = (world: TableWorld, id: string) => {
  const q = table(world).getQuestionById(id);
  assert.ok(q, `No question "${id}"`);
  return q;
};
const session = (world: TableWorld): SurveySession => {
  world.tableSession ??= new SurveySession(table(world));
  return world.tableSession;
};
const saved = (world: TableWorld) => JSON.parse(JSON.stringify(table(world))) as SurveyDefinitionInput;

Given('a table survey:', function (this: TableWorld, json: string) {
  this.table = new SurveyDefinition(JSON.parse(json) as SurveyDefinitionInput);
});

Given('a table session that rates {}', function (this: TableWorld, json: string) {
  const s = session(this);
  const result = s.answer({ value: JSON.parse(json) as AnswerValue });
  assert.ok(result.ok, JSON.stringify(result.errors));
  s.getNextQuestion();
});

Given('a table session with seed {int}', function (this: TableWorld, seed: number) {
  this.tableSession = new SurveySession(table(this), { seed });
});

Given('a table session in {string}', function (this: TableWorld, locale: string) {
  this.tableSession = new SurveySession(table(this), { context: { locale } });
});

Then('the columns of {string} are {}', function (this: TableWorld, id: string, json: string) {
  assert.deepEqual(question(this, id).answers.map((a) => a.value), JSON.parse(json));
});

Then('the opt-out columns of {string} are {}', function (this: TableWorld, id: string, json: string) {
  assert.deepEqual(question(this, id).answers.filter((a) => a.optOut).map((a) => a.value), JSON.parse(json));
});

Then('the scale labels of {string} are {}', function (this: TableWorld, id: string, json: string) {
  assert.deepEqual(question(this, id).scaleLabels, JSON.parse(json));
});

Then('the column texts of {string} start with {string}', function (this: TableWorld, id: string, texts: string) {
  const expected = texts.split(', ');
  assert.deepEqual(question(this, id).answers.slice(0, expected.length).map((a) => a.text), expected);
});

Then('the saved {string} has no answers but keeps its scale and opt-out', function (this: TableWorld, id: string) {
  const q = saved(this).questions?.find((x) => String(x.id) === id);
  assert.ok(q);
  assert.equal(q.answers, undefined);
  assert.deepEqual(q.scale, { preset: 'numeric', from: 1, to: 5, startLabel: 'Very bad', endLabel: 'Very good' });
  assert.equal(q.optOut, 'No answer');
});

Then('the saved survey validates against the JSON schema', function (this: TableWorld) {
  assert.ok(validate(saved(this)), JSON.stringify(validate.errors));
});

Then('reloading the saved survey gives {string} the columns {}', function (this: TableWorld, id: string, json: string) {
  const reloaded = new SurveyDefinition(saved(this));
  assert.deepEqual(reloaded.getQuestionById(id)?.answers.map((a) => a.value), JSON.parse(json));
});

Then('answering table question {string} with {} gives {string}', function (this: TableWorld, id: string, json: string, expected: string) {
  const s = new SurveySession(table(this));
  const result = s.answer({ value: JSON.parse(json) as AnswerValue }, question(this, id));
  assert.equal(result.ok ? 'ok' : result.errors[0]?.code, expected, JSON.stringify(result.errors));
});

Then('the table session is on {string}', function (this: TableWorld, id: string) {
  assert.equal(String(session(this).getQuestion()?.id), id);
});

Then('the rows of {string} are shuffled the same way twice, with {string} last', function (this: TableWorld, id: string, last: string) {
  const q = question(this, id);
  const first = session(this).getRows(q).map((r) => valueKey(r.value));
  const again = session(this).getRows(q).map((r) => valueKey(r.value));
  assert.deepEqual(first, again);
  assert.equal(first.at(-1), last);
  assert.deepEqual([...first].sort(), ['a', 'b', 'c', 'd', 'other']);
  const restored = new SurveySession(table(this), session(this).toJSON());
  assert.deepEqual(restored.getRows(q).map((r) => valueKey(r.value)), first);
});

Then('the row text of {string} on {string} is {string}', function (this: TableWorld, row: string, id: string, text: string) {
  const q = question(this, id);
  const r = q.rows?.find((x) => valueKey(x.value) === row);
  assert.ok(r);
  assert.equal(session(this).getRowText(r, q), text);
});

Then('the scale labels of {string} in the session are {}', function (this: TableWorld, id: string, json: string) {
  assert.deepEqual(session(this).getScaleLabels(question(this, id)), JSON.parse(json));
});

Then('the score for {string} answered {} is {int}', function (this: TableWorld, id: string, json: string, total: number) {
  assert.equal(scoreAnswers(table(this), { [id]: { value: JSON.parse(json) as AnswerValue } }).total, total);
});

Then('linting a question with scale {} reports {string}', function (this: TableWorld, json: string, code: string) {
  const scale = JSON.parse(json) as QuestionInput['scale'];
  const definition = new SurveyDefinition({ questions: [{ id: 'q', type: 'matrix', rows: [{ value: 'r' }], answers: [{ value: 1 }], scale }] });
  assert.ok(lintDefinition(definition).some((i) => i.code === code), JSON.stringify(lintDefinition(definition)));
});

Then('linting a question with answers {} reports {string}', function (this: TableWorld, json: string, code: string) {
  const answers = JSON.parse(json) as AnswerInput[];
  const definition = new SurveyDefinition({ questions: [{ id: 'q', type: 'single', answers }] });
  assert.ok(lintDefinition(definition).some((i) => i.code === code), JSON.stringify(lintDefinition(definition)));
});

Then('linting the table survey reports no {string}', function (this: TableWorld, code: string) {
  assert.deepEqual(lintDefinition(table(this)).filter((i) => i.code === code), []);
});
