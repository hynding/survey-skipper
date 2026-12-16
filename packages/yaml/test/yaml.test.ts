import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SurveyDefinition, SurveySession } from 'survey-skipper';
import { loadSurvey, parseSurvey, stringifySurvey } from '../src';

const doc = `
title: Commute survey
questions:
  - id: age
    text: How old are you?
    rules:
      - if: { "<": [{ var: answer }, 18] }
        end: too_young
  - id: role
    showIf: { "==": [{ var: context.employed }, true] }
    answers:
      - value: manager
      - value: other
        text: Something else
  - id: commute
    rules:
      - if:
          and:
            - answered: role
            - "==": [{ var: answers.role }, manager]
        goTo: done
  - id: bus
  - id: done
`;

void test('a YAML survey routes with its JsonLogic rules', () => {
  const survey = new SurveySession(loadSurvey(doc));
  survey.setContext({ employed: true });
  survey.setAnswer({ value: 30 });
  assert.equal(survey.getNextQuestion()?.id, 'role');
  survey.setAnswer({ value: 'manager' });
  assert.equal(survey.getNextQuestion()?.id, 'commute');
  survey.setAnswer({ value: 'car' });
  assert.equal(survey.getNextQuestion()?.id, 'done');
});

void test('showIf reads context from YAML conditions', () => {
  const survey = new SurveySession(loadSurvey(doc));
  survey.setAnswer({ value: 30 });
  assert.equal(survey.getNextQuestion()?.id, 'commute');
});

void test('an end rule from YAML finishes the survey', () => {
  const survey = new SurveySession(loadSurvey(doc));
  survey.setAnswer({ value: 10 });
  assert.equal(survey.getNextQuestion(), null);
  assert.equal(survey.ending, 'too_young');
});

void test('stringify then parse keeps the definition', () => {
  const original = new SurveySession(loadSurvey(doc));
  original.setAnswer({ value: 30 });
  const text = stringifySurvey(original);
  assert.doesNotMatch(text, /^(answers|history|context):/m);
  const again = parseSurvey(text);
  assert.equal(again.title, 'Commute survey');
  assert.deepEqual(loadSurvey(text).questions, loadSurvey(doc).questions);
});

void test('documents without a questions list are rejected', () => {
  assert.throws(() => parseSurvey('title: nothing'), /questions/);
  assert.throws(() => parseSurvey('- just a list'), /mapping/);
});

void test('skipIf and version survive a round-trip', () => {
  const text = stringifySurvey({ version: 2, questions: [{ id: 'a', skipIf: { '==': [{ var: 'context.x' }, 1] } }] });
  const definition = loadSurvey(text);
  assert.equal(definition.version, 2);
  assert.deepEqual(definition.questions[0]?.skipIf, { '==': [{ var: 'context.x' }, 1] });
});

void test('question types and validation survive a round-trip', () => {
  const text = stringifySurvey({
    questions: [{ id: 'age', type: 'number', required: true, validation: { min: 0, max: 120 } }],
  });
  const [age] = loadSurvey(text).questions;
  assert.equal(age?.type, 'number');
  assert.equal(age.required, true);
  assert.deepEqual(age.validation, { min: 0, max: 120 });
});

void test('lifecycle, sections, randomizing, scores, carry-forward and matrix rows survive a round-trip', () => {
  const input = {
    id: 'full',
    status: 'open' as const,
    opensAt: '2026-06-01T00:00:00Z',
    closesAt: '2026-07-01T00:00:00Z',
    maxResponses: 100,
    sections: { s: { randomize: true } },
    quotas: [{ id: 'q', if: { '==': [{ var: 'answers.a' }, 'x'] }, limit: 5, end: 'full' }],
    questions: [
      { id: 'a', type: 'multi', randomize: true, answers: [{ value: 'x', score: 2 }, { value: 'none', fixed: true }] },
      { id: 'b', type: 'single', answersFrom: { question: 'a', include: 'unselected' as const } },
      { id: 'c', type: 'matrix', section: 's', rows: [{ value: 'r1', text: 'Row 1' }], answers: [{ value: 1 }] },
    ],
  };
  const json = new SurveyDefinition(parseSurvey(stringifySurvey(input))).toJSON();
  assert.deepEqual(JSON.parse(JSON.stringify(json)), JSON.parse(JSON.stringify(new SurveyDefinition(input).toJSON())));
});

void test('story mode, media, choice routes and endings survive a round-trip', () => {
  const input = {
    id: 'cave',
    mode: 'story' as const,
    endings: { rich: { title: 'Rich', text: 'Well done.', media: { src: 'gold.png', alt: 'Gold' } } },
    questions: [
      {
        id: 'start',
        text: 'A cave.',
        media: [{ src: 'cave.jpg', alt: 'A cave' }, { src: 'drip.mp4', poster: 'drip.jpg', loop: true }],
        answers: [
          { value: 'in', text: 'Go in', goTo: 'gold', media: { src: 'torch.png', alt: '' } },
          { value: 'out', end: 'home' },
        ],
      },
      { id: 'gold', answers: [{ value: 'take', end: 'rich' }] },
    ],
  };
  const text = stringifySurvey(input);
  assert.match(text, /mode: story/);
  const json = new SurveyDefinition(parseSurvey(text)).toJSON();
  assert.deepEqual(JSON.parse(JSON.stringify(json)), JSON.parse(JSON.stringify(new SurveyDefinition(input).toJSON())));
  assert.equal(json.questions[0]?.answers?.[0]?.goTo, 'gold');
});

void test('a cover survives a YAML round trip', () => {
  for (const cover of [{ illustration: 'rocket' }, { src: 'https://example.com/beach.jpg', alt: 'A sunny beach' }]) {
    const written = stringifySurvey(new SurveyDefinition({ title: 'Trip', cover, questions: [{ id: 'where' }] }));
    assert.match(written, /^cover:/m);
    assert.deepEqual(loadSurvey(written).cover, cover);
  }
});

void test('matrix scales, opt-out columns, shared scales and row settings survive a round-trip without writing scale columns out', () => {
  const input = {
    id: 'tables',
    scales: { agree: { preset: 'agree-5' as const, optOut: 'Not sure', endLabel: 'Totally' } },
    questions: [
      {
        id: 'rate',
        type: 'matrix',
        scale: { preset: 'numeric' as const, from: 1, to: 5, startLabel: 'Very bad', endLabel: 'Very good' },
        optOut: 'No answer',
        randomizeRows: true,
        layout: 'cards' as const,
        validation: { minRows: 2 },
        rows: [{ value: 'food', text: 'Food', fixed: true }, { value: 'seat' }],
        translations: { fr: { rows: { food: 'Repas' }, scale: { startLabel: 'Très mauvais' } } },
      },
      { id: 'agree', type: 'matrix', scale: 'agree', rows: [{ value: 'a' }] },
      { id: 'own', type: 'matrix', rows: [{ value: 'x' }], answers: [{ value: 'yes' }, { value: 'na', text: 'N/A', optOut: true }] },
    ],
  };
  const text = stringifySurvey(input);
  assert.doesNotMatch(text, /Strongly disagree/);
  const parsed = parseSurvey(text);
  assert.deepEqual(parsed.questions?.[0]?.answers, undefined);
  const json = new SurveyDefinition(parsed).toJSON();
  assert.deepEqual(JSON.parse(JSON.stringify(json)), JSON.parse(JSON.stringify(new SurveyDefinition(input).toJSON())));
  const reloaded = new SurveyDefinition(parsed);
  assert.deepEqual(reloaded.getQuestionById('agree')?.answers.map((a) => a.value), [1, 2, 3, 4, 5, 'na']);
  assert.deepEqual(reloaded.getQuestionById('own')?.answers.map((a) => a.optOut ?? false), [false, true]);
});

void test('checkbox, input and side-by-side grids, row logic and constant sums survive a round-trip', () => {
  const input = {
    id: 'grids',
    scales: { sat: { preset: 'satisfaction-5' as const } },
    questions: [
      { id: 'flew', type: 'multi', answers: [{ value: 'a' }, { value: 'none', exclusive: true }] },
      {
        id: 'use',
        type: 'matrix',
        cell: 'checkbox' as const,
        rowsFrom: { question: 'flew', include: 'all' as const, where: { '!=': [{ var: 'value' }, 'none'] } },
        rows: [{ value: 'r', showIf: { '==': [1, 1] }, weight: 2, endText: 'Right' }],
        answers: [{ value: 'x' }, { value: 'none', exclusive: true }],
      },
      {
        id: 'both',
        type: 'matrix',
        rows: [{ value: 'r' }],
        groups: [{ id: 'imp', text: 'Importance', scale: { preset: 'importance-5' as const }, optOut: 'N/A' }, { id: 'sat', scale: 'sat' }, { id: 'own', answers: [{ value: 1, text: 'One' }] }],
      },
      { id: 'split', type: 'matrix', cell: 'number' as const, validation: { sum: 100, uniqueColumns: true }, rows: [{ value: 'a' }] },
    ],
  };
  const text = stringifySurvey(input);
  assert.doesNotMatch(text, /Not at all important/);
  const json = new SurveyDefinition(parseSurvey(text)).toJSON();
  assert.deepEqual(JSON.parse(JSON.stringify(json)), JSON.parse(JSON.stringify(new SurveyDefinition(input).toJSON())));
});
