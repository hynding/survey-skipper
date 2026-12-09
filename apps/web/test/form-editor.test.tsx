import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { parseSurvey } from 'survey-skipper-yaml';
import { Api } from '../src/api';
import { Builder, sourceFromForm, STARTER } from '../src/Builder';
import { scalarFromText } from '../src/FormEditor';

afterEach(() => {
  cleanup();
});

const noStorage = { getItem: () => null, setItem: () => undefined };
// The builder only calls the API to load or save, which these tests don't do.
const api = new Api('http://localhost:1');

function yaml(): string {
  return screen.getByLabelText<HTMLTextAreaElement>('Survey (YAML)').value;
}

function toForm() {
  fireEvent.click(screen.getByRole('tab', { name: 'Form' }));
}

function toYaml() {
  fireEvent.click(screen.getByRole('tab', { name: 'YAML' }));
}

void test('values typed in the form are read the way YAML reads them', () => {
  assert.equal(scalarFromText('3'), 3);
  assert.equal(scalarFromText('-2.5'), -2.5);
  assert.equal(scalarFromText('007'), '007');
  assert.equal(scalarFromText('true'), true);
  assert.equal(scalarFromText('bus'), 'bus');
  assert.equal(scalarFromText(''), '');
});

void test('the form shows the YAML survey and writes edits back to it', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  assert.equal(screen.getByRole('tab', { name: 'Form' }).getAttribute('aria-selected'), 'true');
  assert.equal(screen.getByLabelText<HTMLInputElement>('Title').value, 'My survey');

  const commute = screen.getByRole('group', { name: 'Question 2' });
  const text = within(commute).getByLabelText<HTMLTextAreaElement>('Question text');
  assert.equal(text.value, 'How do you get to work?');
  fireEvent.change(text, { target: { value: 'How do you commute?' } });
  fireEvent.change(within(commute).getByLabelText('Answer options 2 label'), { target: { value: 'City bus' } });
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Commute' } });

  toYaml();
  const parsed = parseSurvey(yaml());
  assert.equal(parsed.title, 'Commute');
  const q = parsed.questions?.[1];
  assert.equal(q?.text, 'How do you commute?');
  assert.deepEqual(q.answers, [{ value: 'car', text: 'Car' }, { value: 'bus', text: 'City bus' }]);
  assert.ok(screen.getByText('No problems found.'));
});

void test('YAML edits show up in the form', () => {
  render(<Builder api={api} storage={noStorage} />);
  fireEvent.change(screen.getByLabelText('Survey (YAML)'), { target: { value: STARTER.replace('title: My survey', 'title: Edited') } });
  toForm();
  assert.equal(screen.getByLabelText<HTMLInputElement>('Title').value, 'Edited');
});

void test('switching to the form is blocked while the YAML does not parse', () => {
  render(<Builder api={api} storage={noStorage} />);
  fireEvent.change(screen.getByLabelText('Survey (YAML)'), { target: { value: 'questions: [' } });
  toForm();
  assert.match(screen.getByRole('alert').textContent, /Fix the YAML before switching to the form/);
  assert.equal(screen.getByRole('tab', { name: 'YAML' }).getAttribute('aria-selected'), 'true');
  assert.equal(yaml(), 'questions: [', 'the YAML is left as typed');

  fireEvent.change(screen.getByLabelText('Survey (YAML)'), { target: { value: STARTER } });
  assert.equal(screen.queryByRole('alert'), null, 'the message clears once the YAML changes');
  toForm();
  assert.ok(screen.getByRole('group', { name: 'Question 1' }));
});

void test('branching rules are edited without writing JsonLogic by hand', () => {
  const { container } = render(<Builder api={api} storage={noStorage} />);
  toForm();
  const age = screen.getByRole('group', { name: 'Question 1' });
  const rule = within(age).getByRole('group', { name: 'Question 1 rule 1' });
  assert.equal(within(rule).getByLabelText<HTMLSelectElement>('Question 1 rule 1 condition operator').value, '<');
  fireEvent.change(within(rule).getByLabelText('Question 1 rule 1 condition operator'), { target: { value: '<=' } });
  fireEvent.change(within(rule).getByLabelText('Question 1 rule 1 condition value'), { target: { value: '16' } });
  fireEvent.change(within(rule).getByLabelText('Question 1 rule 1 action'), { target: { value: 'goTo' } });
  fireEvent.change(within(rule).getByLabelText('Question 1 rule 1 target'), { target: { value: 'wait' } });

  // The graph follows the form.
  const conditional = container.querySelectorAll('svg .edge.conditional').length;
  assert.ok(conditional >= 2);

  toYaml();
  const parsed = parseSurvey(yaml());
  assert.deepEqual(parsed.questions?.[0]?.rules, [{ if: { '<=': [{ var: 'answer' }, 16] }, goTo: 'wait' }]);
});

void test('complex conditions are edited as JSON, applied only once they parse', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  const parking = screen.getByRole('group', { name: 'Question 3' });
  fireEvent.click(within(parking).getByLabelText('Only ask if'));
  fireEvent.click(within(parking).getByText('JSON'));
  const box = within(parking).getByLabelText('Only ask if (JsonLogic)');
  fireEvent.change(box, { target: { value: '{"==": [{"var": "answers.commute"}, "car"' } });
  assert.match(within(parking).getByRole('alert').textContent, /Not valid JSON yet/);
  fireEvent.change(box, { target: { value: '{"==": [{"var": "answers.commute"}, "car"]}' } });
  assert.equal(within(parking).queryByRole('alert'), null);

  toYaml();
  assert.deepEqual(parseSurvey(yaml()).questions?.[2]?.showIf, { '==': [{ var: 'answers.commute' }, 'car'] });
});

void test('questions can be added, moved and removed', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  fireEvent.click(screen.getByText('Add question'));
  const added = screen.getByRole('group', { name: 'Question 5' });
  fireEvent.change(within(added).getByLabelText('Question text'), { target: { value: 'Anything else?' } });
  fireEvent.change(within(added).getByLabelText('Type'), { target: { value: 'text' } });
  fireEvent.click(screen.getByLabelText('Move Question 5 up'));
  fireEvent.click(screen.getByLabelText('Remove Question 3'));

  toYaml();
  const questions = parseSurvey(yaml()).questions ?? [];
  assert.deepEqual(questions.map((q) => q.id), ['age', 'commute', 'q5', 'wait']);
  assert.deepEqual(questions[2], { id: 'q5', text: 'Anything else?', type: 'text' });
});

void test('choice and matrix options can be added', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  const parking = screen.getByRole('group', { name: 'Question 3' });
  fireEvent.change(within(parking).getByLabelText('Type'), { target: { value: 'matrix' } });
  fireEvent.click(within(parking).getByText('Add column'));
  fireEvent.change(within(parking).getByLabelText('Columns 1 value'), { target: { value: '1' } });
  fireEvent.change(within(parking).getByLabelText('Columns 1 label'), { target: { value: 'Hard' } });
  fireEvent.change(within(parking).getByLabelText('Columns 1 score'), { target: { value: '2' } });
  fireEvent.click(within(parking).getByText('Add row'));
  fireEvent.change(within(parking).getByLabelText('Rows 1 label'), { target: { value: 'At work' } });

  toYaml();
  const q = parseSurvey(yaml()).questions?.[2];
  assert.equal(q?.type, 'matrix');
  assert.deepEqual(q.answers, [{ value: 1, text: 'Hard', score: 2 }]);
  assert.deepEqual(q.rows, [{ value: 'row1', text: 'At work' }]);
});

void test('fields the form has no controls for are kept', () => {
  const source = `${STARTER}variables:\n  adult: { ">=": [{ var: answers.age }, 18] }\n`.replace(
    '    type: number\n    required: true',
    '    type: number\n    required: true\n    validation: { min: 0, max: 120 }\n    translations: { fr: { text: Quel âge avez-vous ? } }',
  );
  render(<Builder api={api} storage={noStorage} />);
  fireEvent.change(screen.getByLabelText('Survey (YAML)'), { target: { value: source } });
  toForm();
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Kept' } });
  toYaml();
  const parsed = parseSurvey(yaml());
  assert.deepEqual(parsed.variables, { adult: { '>=': [{ var: 'answers.age' }, 18] } });
  assert.deepEqual(parsed.questions?.[0]?.validation, { min: 0, max: 120 });
  assert.deepEqual(parsed.questions[0].translations, { fr: { text: 'Quel âge avez-vous ?' } });
});

void test('a form value the survey cannot hold blocks Save and the switch to YAML', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  fireEvent.change(screen.getByLabelText('Opens at'), { target: { value: 'soon' } });
  assert.ok(screen.getByText(/Can’t read this yet: opensAt must be an ISO 8601 date-time/));
  assert.equal(screen.getByText<HTMLButtonElement>('Save').disabled, true);
  toYaml();
  assert.match(screen.getByRole('alert').textContent, /Fix the form before switching to YAML/);

  fireEvent.change(screen.getByLabelText('Opens at'), { target: { value: '2027-01-01T09:00:00Z' } });
  toYaml();
  assert.match(yaml(), /opensAt: 2027-01-01T09:00:00Z/);
  assert.equal(sourceFromForm({ opensAt: 'soon', questions: [] }).ok, false);
});
