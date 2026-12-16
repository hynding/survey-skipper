import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { parseSurvey } from 'survey-skipper-yaml';
import { Api } from '../src/api';
import { Builder, sourceFromForm, STARTER } from '../src/Builder';
import { removalWarning, scalarFromText } from '../src/FormEditor';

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
  fireEvent.click(screen.getByText('Remove question'));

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
  fireEvent.change(within(parking).getByLabelText('Question 3 scale'), { target: { value: 'custom' } });
  fireEvent.click(within(parking).getByLabelText('Show values and scores'));
  fireEvent.change(within(parking).getByLabelText('Question 3 column 1 value'), { target: { value: '1' } });
  fireEvent.change(within(parking).getByLabelText('Question 3 column 1 label'), { target: { value: 'Hard' } });
  fireEvent.change(within(parking).getByLabelText('Question 3 column 1 score'), { target: { value: '2' } });
  fireEvent.click(within(parking).getByText('Add row'));
  fireEvent.change(within(parking).getByLabelText('Question 3 row 1 value'), { target: { value: 'row1' } });
  fireEvent.change(within(parking).getByLabelText('Question 3 row 1 label'), { target: { value: 'At work' } });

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

void test('question card actions have labels and titles, and removing asks first', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  const remove = screen.getByLabelText('Remove Question 2');
  assert.equal(remove.getAttribute('title'), 'Remove question');
  assert.equal(remove.textContent, '', 'a trash icon, not a word');
  assert.ok(remove.querySelector('svg'));
  assert.equal(screen.getByLabelText('Move Question 2 up').getAttribute('title'), 'Move up');
  assert.equal(screen.getByLabelText('Move Question 2 down').getAttribute('title'), 'Move down');

  // The commute question has 2 options and a rule; nothing else goes to it.
  fireEvent.click(remove);
  const dialog = screen.getByRole('alertdialog', { name: 'Remove Question 2?' });
  assert.match(dialog.textContent, /2 answer options and 1 rule will be deleted/);
  assert.equal(document.activeElement?.textContent, 'Cancel', 'focus starts on Cancel');
  fireEvent.click(within(dialog).getByText('Cancel'));
  assert.equal(screen.queryByRole('alertdialog'), null);
  assert.ok(screen.getByRole('group', { name: 'Question 4' }), 'nothing removed');

  // The wait question is a rule target, so removing it warns about that.
  fireEvent.click(screen.getByLabelText('Remove Question 4'));
  assert.match(screen.getByRole('alertdialog').textContent, /1 rule on other questions goes to it and will need a new target/);
  fireEvent.click(screen.getByText('Remove question'));
  assert.equal(screen.queryByRole('group', { name: 'Question 4' }), null);
  assert.ok(screen.getByText(/nowhere|wait/, { selector: '.lint *' }), 'lint flags the dangling rule');
});

void test('the removal warning counts what goes and what points at it', () => {
  assert.equal(removalWarning({ id: 'a' }, 0), 'Its text, 0 answer options and 0 rules will be deleted.');
  assert.equal(
    removalWarning({ id: 'a', answers: [{ value: 1 }], rules: [{ end: 'x' }, { end: 'y' }] }, 2),
    'Its text, 1 answer option and 2 rules will be deleted. 2 rules on other questions go to it and will need a new target.',
  );
});

void test('in form mode, clicking a question in the graph jumps to its card', () => {
  const { container } = render(<Builder api={api} storage={noStorage} />);
  assert.equal(container.querySelector('svg .node[role="button"]'), null, 'not clickable in YAML mode');
  toForm();
  const node = screen.getByRole('button', { name: 'Edit question parking' });
  fireEvent.click(node);
  const card = screen.getByRole('group', { name: 'Question 3' });
  assert.ok(card.classList.contains('selected'));
  assert.equal(document.activeElement, within(card).getByLabelText('Id'));

  fireEvent.keyDown(screen.getByRole('button', { name: 'Edit question wait' }), { key: 'Enter' });
  assert.equal(document.activeElement, within(screen.getByRole('group', { name: 'Question 4' })).getByLabelText('Id'));
});

void test('story mode, scene media, choice routes, choice images and endings are edited in the form', () => {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'story' } });

  const commute = screen.getByRole('group', { name: 'Question 2' });
  fireEvent.click(within(commute).getByText('Add media'));
  fireEvent.change(within(commute).getByLabelText('Question 2 media 1 source'), { target: { value: 'scenes/road.jpg' } });
  fireEvent.change(within(commute).getByLabelText('Question 2 media 1 alt text'), { target: { value: 'A road' } });
  fireEvent.change(within(commute).getByLabelText('Answer options 1 leads to'), { target: { value: 'goTo:parking' } });
  fireEvent.change(within(commute).getByLabelText('Answer options 1 image'), { target: { value: 'car.png' } });
  fireEvent.change(within(commute).getByLabelText('Answer options 2 leads to'), { target: { value: 'end' } });
  fireEvent.change(within(commute).getByLabelText('Answer options 2 ending'), { target: { value: 'by_bus' } });

  const endings = screen.getByRole('group', { name: 'Endings' });
  fireEvent.click(within(endings).getByText('Add ending'));
  fireEvent.change(within(endings).getByLabelText('Ending name'), { target: { value: 'by_bus' } });
  fireEvent.change(within(endings).getByLabelText('Ending title'), { target: { value: 'Enjoy the ride' } });

  toYaml();
  const parsed = parseSurvey(yaml());
  assert.equal(parsed.mode, 'story');
  const q = parsed.questions?.[1];
  assert.deepEqual(q?.media, [{ src: 'scenes/road.jpg', alt: 'A road' }]);
  assert.deepEqual(q.answers, [
    { value: 'car', text: 'Car', media: { src: 'car.png' }, goTo: 'parking' },
    { value: 'bus', text: 'Bus', end: 'by_bus' },
  ]);
  assert.deepEqual(parsed.endings, { by_bus: { title: 'Enjoy the ride' } });
});

function matrixQuestion() {
  render(<Builder api={api} storage={noStorage} />);
  toForm();
  const card = screen.getByRole('group', { name: 'Question 3' });
  fireEvent.change(within(card).getByLabelText('Type'), { target: { value: 'matrix' } });
  return card;
}

void test('a matrix question gets a numeric scale with end labels and a No answer column, without typing columns', () => {
  const card = matrixQuestion();
  fireEvent.change(within(card).getByLabelText('Question 3 scale'), { target: { value: 'numeric' } });
  fireEvent.change(within(card).getByLabelText('Question 3 start label'), { target: { value: 'Very bad' } });
  fireEvent.change(within(card).getByLabelText('Question 3 end label'), { target: { value: 'Very good' } });
  fireEvent.click(within(card).getByLabelText('Add a “No answer” column'));
  fireEvent.click(within(card).getByText('Add row'));
  fireEvent.change(within(card).getByLabelText('Question 3 row 1 label'), { target: { value: 'Seat comfort' } });
  fireEvent.change(within(card).getByLabelText('Question 3 rows to answer'), { target: { value: 'all' } });
  // The preview shows the columns the scale makes.
  assert.ok(within(card).getByLabelText('Seat comfort: 1, Very bad'));
  assert.ok(within(card).getByLabelText('Seat comfort: No answer'));
  fireEvent.change(within(card).getByLabelText('Question 3 layout'), { target: { value: 'one-at-a-time' } });
  fireEvent.click(within(card).getByLabelText('Shuffle rows'));

  toYaml();
  const q = parseSurvey(yaml()).questions?.[2];
  assert.deepEqual(q?.scale, { preset: 'numeric', from: 1, to: 5, startLabel: 'Very bad', endLabel: 'Very good' });
  assert.equal(q.answers, undefined);
  assert.equal(q.optOut, 'No answer');
  assert.deepEqual(q.rows, [{ value: 'seat_comfort', text: 'Seat comfort' }]);
  assert.equal(q.required, true);
  assert.equal(q.layout, 'one-at-a-time');
  assert.equal(q.randomizeRows, true);
});

void test('pasting a list adds rows, pasting a spreadsheet range fills columns too, and rows and columns swap', () => {
  const card = matrixQuestion();
  fireEvent.click(within(card).getByText('Add row'));
  fireEvent.paste(within(card).getByLabelText('Question 3 row 1 label'), { clipboardData: { getData: () => 'Booking\nFood\nArrival' } });
  toYaml();
  assert.deepEqual(parseSurvey(yaml()).questions?.[2]?.rows, [
    { value: 'booking', text: 'Booking' },
    { value: 'food', text: 'Food' },
    { value: 'arrival', text: 'Arrival' },
  ]);
  toForm();
  const again = screen.getByRole('group', { name: 'Question 3' });
  fireEvent.paste(within(again).getByLabelText('Question 3 row 1 label'), { clipboardData: { getData: () => '\tPhone\tLaptop\nEmail\tx\tx\nChat\t\tx' } });
  fireEvent.click(within(again).getByText('Swap rows and columns'));
  toYaml();
  const q = parseSurvey(yaml()).questions?.[2];
  assert.deepEqual(q?.rows, [{ value: 'phone', text: 'Phone' }, { value: 'laptop', text: 'Laptop' }]);
  assert.deepEqual((q.answers ?? []).map((a) => (a as { text?: string }).text), ['Booking', 'Food', 'Arrival', 'Email', 'Chat']);
});

void test('a scale can be saved for other questions and is then shared', () => {
  const card = matrixQuestion();
  fireEvent.change(within(card).getByLabelText('Question 3 scale'), { target: { value: 'satisfaction-5' } });
  fireEvent.click(within(card).getByText('Save this scale for other questions'));
  fireEvent.change(within(card).getByLabelText('Question 3 new scale name'), { target: { value: 'Satisfaction' } });
  fireEvent.click(within(card).getByText('Save scale'));
  assert.ok(within(card).getByText(/Uses the survey's “satisfaction” scale/));
  fireEvent.change(within(card).getByLabelText('Question 3 end label'), { target: { value: 'Love it' } });
  toYaml();
  const parsed = parseSurvey(yaml());
  assert.deepEqual(parsed.scales, { satisfaction: { preset: 'satisfaction-5', endLabel: 'Love it' } });
  assert.equal(parsed.questions?.[2]?.scale, 'satisfaction');
});

void test('the kind of table is picked from a gallery, and checkbox grids can mark a column to be picked alone', () => {
  const card = matrixQuestion();
  fireEvent.click(within(card).getByRole('radio', { name: /Checkbox grid/ }));
  fireEvent.change(within(card).getByLabelText('Question 3 scale'), { target: { value: 'custom' } });
  fireEvent.click(within(card).getByLabelText('Show values and scores'));
  fireEvent.change(within(card).getByLabelText('Question 3 column 1 label'), { target: { value: 'None' } });
  fireEvent.click(within(card).getByLabelText('Question 3 column 1 only on its own'));
  toYaml();
  const q = parseSurvey(yaml()).questions?.[2];
  assert.equal(q?.cell, 'checkbox');
  assert.deepEqual(q.answers, [{ value: 'col1', text: 'None', exclusive: true }]);
});

void test('a follow-up for low-rated rows, a row rule and a row condition are added without writing JsonLogic', () => {
  const card = matrixQuestion();
  fireEvent.change(within(card).getByLabelText('Question 3 scale'), { target: { value: 'numeric' } });
  fireEvent.click(within(card).getByText('Add row'));
  fireEvent.change(within(card).getByLabelText('Question 3 row 1 label'), { target: { value: 'Food' } });
  fireEvent.click(within(card).getByLabelText('Row 1 condition'));
  fireEvent.click(within(card).getByLabelText('Only show row “Food” if'));
  fireEvent.change(within(card).getByLabelText('Question 3 follow-up value'), { target: { value: '2' } });
  fireEvent.change(within(card).getByLabelText('Question 3 follow-up target'), { target: { value: 'wait' } });
  fireEvent.click(within(card).getByText('Add branching rule'));
  fireEvent.click(within(card).getByText('Ask why for those rows'));
  toYaml();
  const parsed = parseSurvey(yaml());
  const q = parsed.questions?.[2];
  assert.ok(q);
  const rows = (q.rows ?? []) as { value?: unknown; showIf?: unknown }[];
  assert.ok(rows[0]?.showIf);
  assert.deepEqual(q.rules?.at(-1), { if: { some: [{ var: `rows.${String(q.id)}` }, { '<=': [{ var: 'value' }, 2] }] }, goTo: 'wait' });
  const followUp = parsed.questions?.[3];
  assert.equal(followUp?.id, `${String(q.id)}_why`);
  assert.equal(followUp.cell, 'text');
  assert.deepEqual(followUp.rowsFrom, { question: q.id, include: 'all', where: { '<=': [{ var: 'value' }, 2] } });
});

void test('side-by-side scales and a constant sum are set up from the gallery', () => {
  const card = matrixQuestion();
  fireEvent.click(within(card).getByRole('radio', { name: /Side-by-side scales/ }));
  fireEvent.change(within(card).getByLabelText('Question 3 scale 1 title'), { target: { value: 'Importance' } });
  fireEvent.click(within(within(card).getByRole('group', { name: 'Question 3 scale 2' })).getByLabelText('N/A column'));
  toYaml();
  let q = parseSurvey(yaml()).questions?.[2];
  const groups = (q?.groups ?? []) as { text?: string; optOut?: unknown }[];
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.text, 'Importance');
  assert.equal(groups[1]?.optOut, 'N/A');

  toForm();
  const again = screen.getByRole('group', { name: 'Question 3' });
  fireEvent.click(within(again).getByRole('radio', { name: /Constant sum/ }));
  fireEvent.change(within(again).getByLabelText('Question 3 total'), { target: { value: '10' } });
  toYaml();
  q = parseSurvey(yaml()).questions?.[2];
  assert.equal(q?.cell, 'number');
  assert.equal(q.groups, undefined);
  assert.equal(q.validation?.sum, 10);
});
