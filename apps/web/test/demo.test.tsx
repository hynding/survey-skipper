import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { lintDefinition, SurveyDefinition } from 'survey-skipper';
import { App } from '../src/App';
import { createDemoApi, DEMO_PREFIX, resetDemo } from '../src/demo';
import { SAMPLE_SURVEYS } from '../src/samples';

afterEach(() => {
  cleanup();
});

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

void test('every sample survey lints clean', () => {
  for (const survey of SAMPLE_SURVEYS) {
    assert.deepEqual(lintDefinition(new SurveyDefinition(survey)), [], String(survey.id));
  }
});

void test('the demo API lists the samples and branches without a server', async () => {
  const api = createDemoApi(memoryStorage());
  assert.deepEqual((await api.listDefinitions()).map((d) => d.id).sort(), ['coffee', 'feedback', 'flight', 'lighthouse', 'quiz']);

  // Coffee: a "no" skips the coffee questions, and "neither" ends the survey early.
  let view = await api.startSession('coffee');
  view = await api.answer(view.sessionId, 'drinks_coffee', false);
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'tea');
  view = await api.answer(view.sessionId, 'tea', 'none');
  view = await api.next(view.sessionId);
  assert.equal(view.finished, true);
  assert.equal(view.ending, 'neither');

  // Feedback: a low score goes to the "what should we fix" branch.
  view = await api.startSession('feedback');
  await api.answer(view.sessionId, 'nps', 3);
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'improve');

  // Quiz: a perfect score reads the score into the question text.
  view = await api.startSession('quiz');
  for (const [id, value] of [['planets', '8'], ['red', 'mars'], ['moon', '1s']] as const) {
    await api.answer(view.sessionId, id, value);
    view = await api.next(view.sessionId);
  }
  assert.equal(view.question?.id, 'perfect');
  assert.match(view.question.displayText, /A perfect 3 out of 3/);

  const stats = await api.getStats('coffee');
  assert.equal(stats.completed, 1);
  assert.match(await api.getResponsesCsv('coffee'), /drinks_coffee/);
});

void test('demo data is kept in storage, and reset brings the samples back', async () => {
  const storage = memoryStorage();
  storage.setItem('other-app', 'keep me');
  storage.setItem('survey-skipper:session:coffee', 'old-session');
  const first = createDemoApi(storage);
  await first.saveDefinitionYaml('id: mine\ntitle: Mine\nquestions:\n  - id: q\n    text: Hello?\n');
  await first.startSession('mine');

  const again = createDemoApi(storage);
  assert.deepEqual((await again.listDefinitions()).map((d) => d.id).sort(), ['coffee', 'feedback', 'flight', 'lighthouse', 'mine', 'quiz']);

  resetDemo(storage);
  assert.deepEqual([...storage.map.keys()], ['other-app']);
  const fresh = createDemoApi(storage);
  assert.deepEqual((await fresh.listDefinitions()).map((d) => d.id).sort(), ['coffee', 'feedback', 'flight', 'lighthouse', 'quiz']);
  assert.ok([...storage.map.keys()].some((k) => k.startsWith(DEMO_PREFIX)));
});

void test('samples added in a later release reach browsers seeded before, but deleted samples stay deleted', async () => {
  const storage = memoryStorage();
  // A browser seeded before the demo kept its list of samples: only the seeded marker is there.
  storage.setItem(`${DEMO_PREFIX}seeded`, '2026-11-24T00:00:00.000Z');
  const api = createDemoApi(storage);
  assert.deepEqual((await api.listDefinitions()).map((d) => d.id).sort(), ['flight', 'lighthouse']);
  assert.deepEqual(JSON.parse(storage.getItem(`${DEMO_PREFIX}samples`) ?? '[]'), ['coffee', 'feedback', 'quiz', 'lighthouse', 'flight']);

  // A sample already on the list is not added again, for example after the visitor removed it.
  const other = memoryStorage();
  other.setItem(`${DEMO_PREFIX}samples`, JSON.stringify(['coffee', 'feedback', 'quiz', 'lighthouse', 'flight']));
  assert.deepEqual(await createDemoApi(other).listDefinitions(), []);
});

void test('the lighthouse sample is a story whose choices lead to scenes and endings with pictures', async () => {
  const api = createDemoApi(memoryStorage());
  let view = await api.startSession('lighthouse');
  assert.equal(view.question?.id, 'dusk');
  assert.ok(view.question.media);
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'storm');
  await api.answer(view.sessionId, 'storm', 'row');
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'dinghy');
  await api.answer(view.sessionId, 'dinghy', 'save');
  view = await api.next(view.sessionId);
  assert.equal(view.ending, 'rescue');
  assert.equal(view.endingContent?.title, 'Hero of the harbour');
  assert.equal(view.endingContent.media?.[0]?.src, 'stories/lighthouse/rescue.svg');
});

void test('the app shows the demo banner and its reset button', async () => {
  const storage = memoryStorage();
  let resets = 0;
  window.location.hash = '#/';
  render(
    <App
      api={createDemoApi(storage)}
      demo={{
        onReset: () => {
          resets++;
        },
      }}
    />,
  );
  assert.ok(screen.getByLabelText('Demo mode'));
  await screen.findByText('Coffee break');
  assert.ok(screen.getByText('Space quiz'));

  const original = Object.getOwnPropertyDescriptor(window, 'confirm');
  window.confirm = () => true;
  try {
    fireEvent.click(screen.getByText('Reset demo'));
  } finally {
    if (original) {
      Object.defineProperty(window, 'confirm', original);
    }
  }
  assert.equal(resets, 1);
});

void test('without demo options there is no banner', () => {
  render(<App api={createDemoApi(memoryStorage())} />);
  assert.equal(screen.queryByLabelText('Demo mode'), null);
});

void test('the header shows the logo mark and an icon beside each navigation link', () => {
  window.location.hash = '#/builder';
  const { container } = render(<App api={createDemoApi(memoryStorage())} />);
  const brand = screen.getByRole('link', { name: 'Survey Skipper' });
  assert.ok(brand.querySelector('svg[aria-hidden="true"]'));
  const nav = screen.getByRole('navigation', { name: 'Main' });
  const links = [...nav.querySelectorAll('a')];
  assert.deepEqual(links.map((a) => a.textContent), ['Surveys', 'Builder']);
  for (const link of links) {
    assert.ok(link.querySelector('svg[aria-hidden="true"]'));
  }
  assert.equal(screen.getByRole('link', { name: 'Builder' }).getAttribute('aria-current'), 'page');
  assert.equal(screen.getByRole('link', { name: 'Surveys' }).getAttribute('aria-current'), null);
  assert.equal(container.querySelectorAll('header svg').length, 3);
  window.location.hash = '';
});

void test('the flight sample rates a grid on a 1 to 5 scale with a No answer column, and asks why only for low ratings', async () => {
  const api = createDemoApi(memoryStorage());
  let view = await api.startSession('flight');
  assert.equal(view.question?.id, 'rate');
  assert.deepEqual(view.question.scaleLabels, { startLabel: 'Very bad', endLabel: 'Very good' });
  assert.deepEqual(view.question.answers?.map((a) => (a as { value?: unknown }).value), [1, 2, 3, 4, 5, 'na']);
  view = await api.answer(view.sessionId, 'rate', { booking: 4, seat: 4, staff: 'na', food: 2, arrival: 5 });
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'statements');
  assert.equal(view.question.answers?.length, 5);
  view = await api.answer(view.sessionId, 'statements', { again: 4, value: 3 });
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'why');
  assert.deepEqual(view.question.rows?.map((r) => (r as { text?: string }).text), ['Food']);
  view = await api.answer(view.sessionId, 'why', { food: { what: 'Cold pasta' } });
  view = await api.next(view.sessionId);
  assert.equal(view.question?.id, 'thanks');
});
