import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { cleanup, render, screen } from '@testing-library/react';
import { aggregate, SurveyDefinition, SurveySession, type MatrixValue } from 'survey-skipper';
import { divergingColors, MatrixResult } from '../src/MatrixResult';

afterEach(() => {
  cleanup();
});

function results(questions: ConstructorParameters<typeof SurveyDefinition>[0], answers: MatrixValue[]) {
  const definition = new SurveyDefinition(questions);
  const sessions = answers.map((value) => {
    const s = new SurveySession(definition);
    s.setAnswer({ value });
    return s;
  });
  const q = definition.questions[0];
  assert.ok(q);
  const stats = aggregate(sessions, definition).questions[String(q.id)];
  assert.ok(stats);
  return { q, stats };
}

void test('a rating grid shows a diverging bar per row with its mean, top-two share and opt-out count', () => {
  const { q, stats } = results(
    { questions: [{ id: 'rate', type: 'matrix', text: 'Rate', scale: { from: 1, to: 5 }, optOut: 'No answer', rows: [{ value: 'food', text: 'Food' }, { value: 'seat', text: 'Seat' }] }] },
    [{ food: 5, seat: 'na' }, { food: 4, seat: 2 }, { food: 1, seat: 2 }],
  );
  const { container } = render(<MatrixResult question={q} stats={stats} />);
  assert.ok(screen.getByText('mean 3.3'));
  assert.ok(screen.getByText(/1 No answer/));
  assert.ok(screen.getByText(/top 2 67%/));
  const food = [...container.querySelectorAll('.likert-segment')].filter((el) => el.getAttribute('title')?.startsWith('Food'));
  assert.equal(food.length, 3);
  assert.ok(screen.getByTitle('Food, 5: 1 (33%)'));
  // The table view has the same numbers in text.
  assert.ok(screen.getByText('Table view'));
});

void test('a checkbox grid shows a shaded table of counts', () => {
  const { q, stats } = results(
    { questions: [{ id: 'use', type: 'matrix', cell: 'checkbox', rows: [{ value: 'email', text: 'Email' }], answers: [{ value: 'phone', text: 'Phone' }, { value: 'laptop', text: 'Laptop' }] }] },
    [{ email: ['phone', 'laptop'] }, { email: ['laptop'] }],
  );
  const { container } = render(<MatrixResult question={q} stats={stats} />);
  assert.ok(container.querySelector('table.count-table.shaded'));
  const cells = [...container.querySelectorAll('tbody td')].map((td) => td.textContent);
  assert.deepEqual(cells, ['1', '2']);
});

void test('diverging colors have a gray middle only for odd scales and equal arms', () => {
  assert.deepEqual(divergingColors(5), ['var(--div-low-2)', 'var(--div-low-0)', 'var(--div-mid)', 'var(--div-high-0)', 'var(--div-high-2)']);
  assert.equal(divergingColors(4).includes('var(--div-mid)'), false);
  assert.equal(divergingColors(7).length, 7);
});
