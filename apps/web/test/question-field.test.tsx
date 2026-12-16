import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { AnswerValue } from 'survey-skipper';
import { QuestionField } from '../src/QuestionField';

afterEach(() => {
  cleanup();
});

void test('a ranking question reorders its options and reports the order', () => {
  let value: AnswerValue | undefined;
  const question = {
    id: 'rank',
    type: 'ranking',
    displayText: 'Rank these',
    answers: [{ value: 'price', text: 'Price' }, { value: 'speed', text: 'Speed' }, { value: 'support', text: 'Support' }],
  };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByText('Keep this order'));
  assert.deepEqual(value, ['price', 'speed', 'support']);
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByLabelText('Move Support up'));
  assert.deepEqual(value, ['price', 'support', 'speed']);
});

void test('a top-2 ranking only reports the top two', () => {
  let value: AnswerValue | undefined;
  render(
    <QuestionField
      question={{ id: 'top', type: 'ranking', displayText: 'Top two', validation: { maxSelected: 2 }, answers: [{ value: 'a' }, { value: 'b' }, { value: 'c' }] }}
      value={undefined}
      onChange={(v) => { value = v; }}
    />,
  );
  fireEvent.click(screen.getByLabelText('Move c up'));
  assert.deepEqual(value, ['a', 'c']);
});

void test('a matrix question picks a column per row', () => {
  let value: AnswerValue | undefined;
  const question = {
    id: 'grid',
    type: 'matrix',
    displayText: 'Rate us',
    rows: [{ value: 'food', text: 'Food' }, { value: 'service', text: 'Service' }],
    answers: [{ value: 1, text: 'Bad' }, { value: 3, text: 'Great' }],
  };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByLabelText('Food: Great'));
  assert.deepEqual(value, { food: 3 });
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByLabelText('Service: Bad'));
  assert.deepEqual(value, { food: 3, service: 1 });
});

void test('question and option media render, and unsafe sources are dropped', () => {
  const { container } = render(
    <QuestionField
      question={{
        id: 'pick',
        type: 'single',
        displayText: 'Pick a fruit',
        media: [{ src: 'orchard.jpg', alt: 'An orchard', caption: 'Autumn' }, { src: 'javascript:alert(1)' }, { src: 'song.mp3', alt: 'Birdsong' }],
        answers: [{ value: 'apple', text: 'Apple', media: { src: 'apple.png', alt: 'An apple' } }, { value: 'pear', text: 'Pear' }],
      }}
      value={undefined}
      onChange={() => undefined}
    />,
  );
  assert.equal(screen.getByRole('img', { name: 'An orchard' }).getAttribute('src'), 'orchard.jpg');
  assert.ok(screen.getByText('Autumn'));
  assert.equal(container.querySelector('audio')?.getAttribute('aria-label'), 'Birdsong');
  assert.equal(container.querySelectorAll('[src^="javascript"]').length, 0);
  assert.ok(screen.getByLabelText(/Apple/).closest('label')?.querySelector('img[src="apple.png"]'));
});

void test('in story mode a choice is a button that picks and moves on, and a passage has no input', () => {
  const picked: unknown[] = [];
  render(
    <QuestionField
      story
      question={{ id: 'fork', type: 'single', displayText: 'Which way?', answers: [{ value: 'left', text: 'Left' }, { value: 'right', text: 'Right' }] }}
      value={undefined}
      onChange={() => undefined}
      onChoose={(v) => picked.push(v)}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Right' }));
  assert.deepEqual(picked, ['right']);
  cleanup();

  const { container } = render(<QuestionField story question={{ id: 'p', displayText: 'Once upon a time.' }} value={undefined} onChange={() => undefined} />);
  assert.ok(screen.getByText('Once upon a time.'));
  assert.equal(container.querySelector('input, textarea, button'), null);
});

const flight = {
  id: 'flight',
  type: 'matrix',
  displayText: 'Please rate the following aspects of your flight.',
  rows: [{ value: 'booking', text: 'Booking' }, { value: 'food', text: 'Food' }],
  answers: [1, 2, 3, 4, 5].map((n) => ({ value: n, text: String(n) })).concat([{ value: 'na' as never, text: 'No answer', optOut: true } as never]),
  scaleLabels: { startLabel: 'Very bad', endLabel: 'Very good' },
};

void test('a scaled matrix shows its end labels, names cells with them, and sets the opt-out column apart', () => {
  let value: AnswerValue | undefined;
  const { container } = render(<QuestionField question={flight} value={value} onChange={(v) => { value = v; }} />);
  assert.ok(screen.getAllByText('Very bad').length > 0);
  assert.ok(screen.getAllByText('Very good').length > 0);
  fireEvent.click(screen.getByLabelText('Booking: 1, Very bad'));
  assert.deepEqual(value, { booking: 1 });
  fireEvent.click(screen.getByLabelText('Food: No answer'));
  assert.deepEqual(value, { food: 'na' });
  assert.equal(container.querySelectorAll('th.opt-out').length, 1);
  assert.ok(container.querySelector('.matrix-wrap.layout-auto'));
});

void test('a one-row-at-a-time matrix moves to the next row after each pick', () => {
  let value: AnswerValue | undefined;
  const question = { ...flight, layout: 'one-at-a-time' as const };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  assert.ok(screen.getByText('1 of 2'));
  const booking = screen.getByRole('radiogroup', { name: 'Booking' });
  assert.ok(booking);
  fireEvent.click(screen.getByRole('radio', { name: '5, Very good' }));
  assert.deepEqual(value, { booking: 5 });
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  assert.ok(screen.getByText('2 of 2'));
  assert.ok(screen.getByRole('radiogroup', { name: 'Food' }));
  fireEvent.click(screen.getByText('Previous row'));
  assert.equal(screen.getByRole('radio', { name: '5, Very good' }).getAttribute('aria-checked'), 'true');
});

void test('a rating question shows its scale labels', () => {
  render(
    <QuestionField
      question={{ id: 'r', type: 'rating', displayText: 'How was it?', scaleLabels: { startLabel: 'Awful', endLabel: 'Superb' } }}
      value={undefined}
      onChange={() => undefined}
    />,
  );
  assert.ok(screen.getByText('Awful'));
  assert.ok(screen.getByText('Superb'));
});

void test('a checkbox grid picks several columns per row, and an exclusive column clears the others', () => {
  let value: AnswerValue | undefined;
  const question = {
    id: 'use',
    type: 'matrix',
    cell: 'checkbox' as const,
    displayText: 'Where do you use these?',
    rows: [{ value: 'email', text: 'Email' }],
    answers: [{ value: 'phone', text: 'Phone' }, { value: 'laptop', text: 'Laptop' }, { value: 'none', text: 'None', exclusive: true }],
  };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  const again = () => { rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />); };
  fireEvent.click(screen.getByLabelText('Email: Phone'));
  again();
  fireEvent.click(screen.getByLabelText('Email: Laptop'));
  assert.deepEqual(value, { email: ['phone', 'laptop'] });
  again();
  fireEvent.click(screen.getByLabelText('Email: None'));
  assert.deepEqual(value, { email: ['none'] });
  again();
  fireEvent.click(screen.getByLabelText('Email: Phone'));
  assert.deepEqual(value, { email: ['phone'] });
});

void test('a dropdown grid has a menu per row', () => {
  let value: AnswerValue | undefined;
  render(
    <QuestionField
      question={{ ...flight, cell: 'select' as const }}
      value={value}
      onChange={(v) => { value = v; }}
    />,
  );
  fireEvent.change(screen.getByLabelText('Food'), { target: { value: '4' } });
  assert.deepEqual(value, { food: 5 });
  assert.equal(screen.getAllByRole('option', { name: '1, Very bad' }).length, 2);
});

void test('a multiple choice "None" option clears the others', () => {
  let value: AnswerValue | undefined = ['wifi'];
  render(
    <QuestionField
      question={{ id: 'x', type: 'multi', displayText: 'Extras', answers: [{ value: 'wifi' }, { value: 'nothing', text: 'Nothing', exclusive: true }] }}
      value={value}
      onChange={(v) => { value = v; }}
    />,
  );
  fireEvent.click(screen.getByLabelText('Nothing'));
  assert.deepEqual(value, ['nothing']);
});

void test('a text grid has a box per row and column, and leaves empty boxes out', () => {
  let value: AnswerValue | undefined;
  const question = {
    id: 'why',
    type: 'matrix',
    cell: 'text' as const,
    displayText: 'What went wrong?',
    rows: [{ value: 'food', text: 'Food' }, { value: 'seat', text: 'Seat comfort' }],
    answers: [{ value: 'what', text: 'What happened?' }],
  };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.change(screen.getByLabelText('Food: What happened?'), { target: { value: 'Cold' } });
  assert.deepEqual(value, { food: { what: 'Cold' } });
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.change(screen.getByLabelText('Food: What happened?'), { target: { value: '' } });
  assert.equal(value, undefined);
});

void test('a number grid stores numbers', () => {
  let value: AnswerValue | undefined;
  render(
    <QuestionField
      question={{ id: 'hours', type: 'matrix', cell: 'number' as const, displayText: 'Hours a day', rows: [{ value: 'phone', text: 'Phone' }], answers: [{ value: 'weekday', text: 'Weekday' }, { value: 'weekend', text: 'Weekend' }] }}
      value={value}
      onChange={(v) => { value = v; }}
    />,
  );
  fireEvent.change(screen.getByLabelText('Phone: Weekend'), { target: { value: '3.5' } });
  assert.deepEqual(value, { phone: { weekend: 3.5 } });
});

void test('side-by-side scales answer each scale per row', () => {
  let value: AnswerValue | undefined;
  const question = {
    id: 'pair',
    type: 'matrix',
    displayText: 'Rate each feature',
    rows: [{ value: 'search', text: 'Search' }],
    groups: [
      { id: 'importance', text: 'Importance', answers: [{ value: 1, text: 'Low' }, { value: 2, text: 'High' }] },
      { id: 'satisfaction', text: 'Satisfaction', answers: [{ value: 1, text: 'Low' }, { value: 2, text: 'High' }] },
    ],
  };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByLabelText('Search, Importance: High'));
  assert.deepEqual(value, { search: { importance: 2 } });
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByLabelText('Search, Satisfaction: Low'));
  assert.deepEqual(value, { search: { importance: 2, satisfaction: 1 } });
});

void test('a constant sum shows a running total against the target', () => {
  let value: AnswerValue | undefined;
  const question = {
    id: 'budget',
    type: 'matrix',
    displayText: 'Split 100 points',
    cell: 'number' as const,
    validation: { sum: 100 },
    rows: [{ value: 'price', text: 'Price' }, { value: 'speed', text: 'Speed' }],
  };
  const { rerender } = render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.change(screen.getByLabelText('Price'), { target: { value: '60' } });
  assert.deepEqual(value, { price: 60 });
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  assert.ok(screen.getByText('Total 60 of 100 (40 left)'));
  fireEvent.change(screen.getByLabelText('Speed'), { target: { value: '40' } });
  rerender(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  assert.ok(screen.getByText('Total 100 of 100'));
});

void test('with each column only once, picking a column clears it from the other rows', () => {
  let value: AnswerValue | undefined = { a: 1 };
  const question = {
    id: 'order',
    type: 'matrix',
    displayText: 'Rank',
    validation: { uniqueColumns: true },
    rows: [{ value: 'a', text: 'A' }, { value: 'b', text: 'B' }],
    answers: [{ value: 1, text: 'First' }, { value: 2, text: 'Second' }],
  };
  render(<QuestionField question={question} value={value} onChange={(v) => { value = v; }} />);
  fireEvent.click(screen.getByLabelText('B: First'));
  assert.deepEqual(value, { b: 1 });
});

void test('a row with a right-hand label reads as a bipolar pair', () => {
  render(
    <QuestionField
      question={{ id: 'feel', type: 'matrix', displayText: 'The app is', rows: [{ value: 'speed', text: 'Slow', endText: 'Fast' }], answers: [{ value: 1, text: '1' }, { value: 2, text: '2' }] }}
      value={undefined}
      onChange={() => undefined}
    />,
  );
  assert.ok(screen.getByText('Fast'));
  assert.ok(screen.getByLabelText('Slow to Fast: 1'));
});
