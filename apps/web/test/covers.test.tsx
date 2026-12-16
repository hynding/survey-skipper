import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, afterEach, before, test } from 'node:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryStore, SurveyDefinition, type Cover } from 'survey-skipper';
import { createHandler } from 'survey-skipper-server';
import { Api } from '../src/api';
import { CoverPicker } from '../src/Cover';
import { ILLUSTRATIONS, illustration, resolveCover, suggestCovers } from '../src/covers';
import { Home } from '../src/Home';
import { Respondent } from '../src/Respondent';
import { SAMPLE_SURVEYS } from '../src/samples';

let server: Server;
let base: string;
const store = new MemoryStore();

before(async () => {
  await store.saveDefinition(new SurveyDefinition({ id: 'menu', title: 'Lunch menu', description: 'Pick tomorrow’s pizza', questions: [{ id: 'q' }] }));
  await store.saveDefinition(new SurveyDefinition({ id: 'own', title: 'Beach day', cover: { src: 'https://example.com/beach.jpg', alt: 'A sunny beach' }, questions: [{ id: 'q' }] }));
  await store.saveDefinition(new SurveyDefinition({ id: 'bad', title: 'Sneaky', cover: { src: 'javascript:alert(1)' }, questions: [{ id: 'q' }] }));
  const handler = createHandler({ store });
  server = createServer((req, res) => {
    void handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://localhost:${String((server.address() as AddressInfo).port)}`;
});
after(() => {
  server.close();
});
afterEach(() => {
  cleanup();
});

void test('every illustration has a unique name, a label, alt text and keywords', () => {
  assert.equal(new Set(ILLUSTRATIONS.map((i) => i.name)).size, ILLUSTRATIONS.length);
  for (const i of ILLUSTRATIONS) {
    assert.ok(i.label && i.alt && i.keywords.length > 0, i.name);
    assert.match(i.svg, /<path|<circle|<rect/);
  }
});

void test('suggestions follow the survey’s topic', () => {
  const first = (topic: Parameters<typeof suggestCovers>[0]) => suggestCovers(topic)[0]?.name;
  assert.equal(first({ title: 'Coffee break' }), 'coffee');
  assert.equal(first({ title: 'Team retro', description: 'How did the sprint go?' }), 'chat');
  assert.equal(first({ title: 'Customer feedback' }), 'stars');
  assert.equal(first({ title: 'Where next?', description: 'Help plan our summer trip' }), 'balloon');
  assert.equal(first({ title: 'Untitled', questions: ['Which planets have rings?'] }), 'rocket');
  assert.equal(first({ title: 'The haunted mill', mode: 'story' }), 'lighthouse');
  assert.equal(first({ title: 'Mi café favorito' }), 'coffee');
});

void test('surveys that match nothing still get a stable, varied pick', () => {
  const a = suggestCovers({ id: 'alpha', title: 'Untitled' });
  assert.equal(a.length, 3);
  assert.deepEqual(suggestCovers({ id: 'alpha', title: 'Untitled' }), a);
  const picks = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => suggestCovers({ id })[0]?.name));
  assert.ok(picks.size > 1, 'every unmatched survey got the same picture');
});

void test('a survey’s own cover wins over suggestions', () => {
  assert.deepEqual(resolveCover({ src: 'pic.png', alt: 'Mine' }, { title: 'Coffee' }), { src: 'pic.png', alt: 'Mine', suggested: false });
  const named = resolveCover({ illustration: 'cat' }, { title: 'Coffee' });
  assert.equal(named.illustration, 'cat');
  assert.equal(named.alt, illustration('cat')?.alt);
  assert.match(named.src, /^data:image\/svg\+xml/);
  const unknown = resolveCover({ illustration: 'nope' }, { title: 'Coffee' });
  assert.equal(unknown.illustration, 'coffee');
  assert.equal(unknown.suggested, true);
});

void test('every demo sample names a built-in illustration', () => {
  for (const sample of SAMPLE_SURVEYS) {
    assert.ok(illustration(sample.cover?.illustration), String(sample.id));
  }
});

void test('the home page shows a cover on every survey', async () => {
  const { container } = render(<Home api={new Api(base)} />);
  await waitFor(() => {
    assert.equal(container.querySelectorAll('.surveys li').length, 3);
  });
  const covers = [...container.querySelectorAll<HTMLImageElement>('.surveys img.cover')];
  assert.equal(covers.length, 3);
  const byAlt = (alt: string) => covers.find((img) => img.alt === alt);
  assert.equal(byAlt('A sunny beach')?.getAttribute('src'), 'https://example.com/beach.jpg');
  assert.equal(byAlt(illustration('pizza')?.alt ?? '')?.dataset.illustration, 'pizza');
  // An unsafe source is never put in the page; the survey gets a suggestion instead.
  assert.ok(covers.every((img) => !img.getAttribute('src')?.startsWith('javascript:')));
});

void test('the cover picker offers suggestions, every illustration and an image URL', () => {
  let value: Cover | undefined;
  const topic = { title: 'Pet survey', description: 'Tell us about your dog or cat' };
  const { rerender } = render(<CoverPicker value={value} topic={topic} onChange={(c) => { value = c; }} />);
  const suggested = screen.getByText('Suggested for this survey').parentElement;
  assert.match(suggested?.textContent ?? '', /Pet pals/);
  assert.equal(screen.getByRole('button', { name: /Automatic/ }).getAttribute('aria-pressed'), 'true');

  fireEvent.click(screen.getAllByRole('button', { name: /Party time/ })[0] as HTMLElement);
  assert.deepEqual(value, { illustration: 'party' });
  rerender(<CoverPicker value={value} topic={topic} onChange={(c) => { value = c; }} />);
  assert.equal(screen.getAllByRole('button', { name: /Party time/ })[0]?.getAttribute('aria-pressed'), 'true');

  fireEvent.change(screen.getByLabelText('Or your own image URL'), { target: { value: 'https://example.com/dog.jpg' } });
  assert.deepEqual(value, { src: 'https://example.com/dog.jpg' });
  rerender(<CoverPicker value={value} topic={topic} onChange={(c) => { value = c; }} />);
  fireEvent.change(screen.getByLabelText('Image description (alt text)'), { target: { value: 'A happy dog' } });
  assert.deepEqual(value, { src: 'https://example.com/dog.jpg', alt: 'A happy dog' });

  fireEvent.click(screen.getByRole('button', { name: /Automatic/ }));
  assert.equal(value, undefined);
});

void test('respondents see the cover on the first page only', async () => {
  const saved = new Map<string, string>();
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => { saved.set(k, v); }, removeItem: (k: string) => { saved.delete(k); } };
  const { container } = render(<Respondent api={new Api(base)} definitionId="own" storage={storage} />);
  await waitFor(() => {
    assert.equal(container.querySelector<HTMLImageElement>('img.respondent-cover')?.alt, 'A sunny beach');
  });
  fireEvent.change(container.querySelector('input, textarea') as Element, { target: { value: 'Sandcastles' } });
  fireEvent.click(screen.getByText('Next'));
  await waitFor(() => {
    assert.ok(screen.getByText('Thank you!'));
  });
  assert.equal(container.querySelector('img.respondent-cover'), null);
});
