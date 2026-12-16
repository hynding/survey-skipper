import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { Ajv2020 } from 'ajv/dist/2020';
import {
  diffDefinitions,
  getEdges,
  isSafeMediaSource,
  mediaType,
  simulatePaths,
  SurveyDefinition,
  SurveySession,
  type AnswerValue,
  type SurveyDefinitionInput,
} from '../../src';
import type { SurveyWorld } from '../support/world';

interface StoryWorld extends SurveyWorld {
  storyInput?: SurveyDefinitionInput;
  story?: SurveyDefinition;
  reader?: SurveySession;
}

const schema = JSON.parse(readFileSync(join(__dirname, '../../schema/survey-definition.schema.json'), 'utf8')) as object;
const validate = new Ajv2020({ allErrors: true }).compile(schema);

const story = (world: StoryWorld): SurveyDefinition => {
  assert.ok(world.story, 'No story definition in this scenario');
  return world.story;
};
const reader = (world: StoryWorld): SurveySession => {
  assert.ok(world.reader, 'No story session in this scenario');
  return world.reader;
};

function pick(world: StoryWorld, value: AnswerValue): void {
  const session = reader(world);
  const result = session.answer({ value });
  assert.ok(result.ok, JSON.stringify(result.errors));
  session.getNextQuestion();
}

Given('a story definition:', function (this: StoryWorld, json: string) {
  this.storyInput = JSON.parse(json) as SurveyDefinitionInput;
  this.story = new SurveyDefinition(this.storyInput);
});

Given('a story session for {string}', function (this: StoryWorld, name: string) {
  this.reader = new SurveySession(story(this), { context: { name } });
});

Given('a story session for {string} with context {}', function (this: StoryWorld, name: string, json: string) {
  this.reader = new SurveySession(story(this), { context: { name, ...(JSON.parse(json) as object) } });
});

Given('a definition with a routed multiple choice question', function (this: StoryWorld) {
  this.story = new SurveyDefinition({
    questions: [
      { id: 'pick', type: 'multi', answers: [{ value: 'a' }, { value: 'b', goTo: 'from-b' }, { value: 'c', goTo: 'from-c' }] },
      { id: 'from-c', text: 'C' },
      { id: 'from-b', text: 'B' },
    ],
  });
  this.reader = new SurveySession(this.story);
});

When('the reader picks {string}', function (this: StoryWorld, value: string) {
  pick(this, value);
});

When('the respondent picks {}', function (this: StoryWorld, json: string) {
  pick(this, JSON.parse(json) as AnswerValue);
});

When('the reader goes back', function (this: StoryWorld) {
  assert.ok(reader(this).back());
});

Then('the reader is on {string} reading {string}', function (this: StoryWorld, id: string, text: string) {
  assert.equal(reader(this).getQuestion()?.id, id);
  assert.equal(reader(this).getQuestionText(), text);
});

Then('the story ended on {string}', function (this: StoryWorld, ending: string) {
  assert.equal(reader(this).getQuestion(), null);
  assert.equal(reader(this).ending, ending);
});

Then('the ending content is {}', function (this: StoryWorld, json: string) {
  assert.deepEqual(reader(this).getEnding(), JSON.parse(json));
});

Then('there is no ending content yet', function (this: StoryWorld) {
  assert.equal(reader(this).getEnding(), undefined);
});

Then('the media types on {string} are {string}', function (this: StoryWorld, id: string, types: string) {
  const media = story(this).getQuestionById(id)?.media ?? [];
  assert.equal(media.map(mediaType).join(', '), types);
});

Then('the definition survives a JSON round trip', function (this: StoryWorld) {
  const json = JSON.parse(JSON.stringify(story(this))) as SurveyDefinitionInput;
  assert.deepEqual(JSON.parse(JSON.stringify(new SurveyDefinition(json))), json);
  assert.equal(json.mode, 'story');
  assert.deepEqual(json.questions?.[0]?.answers?.[0], {
    value: 'enter',
    text: 'Go in',
    isCustom: false,
    goTo: 'dark',
    media: { src: 'choices/torch.png', alt: '' },
  });
});

Then('the story definition matches the published JSON Schema', function (this: StoryWorld) {
  for (const input of [this.storyInput, story(this).toJSON()]) {
    const ok = validate(JSON.parse(JSON.stringify(input)));
    assert.ok(ok, JSON.stringify(validate.errors));
  }
});

Then("the story's graph edges from {string} are {string}", function (this: StoryWorld, id: string, expected: string) {
  const edges = getEdges(story(this)).filter((e) => String(e.from) === id);
  assert.equal(
    edges.map((e) => `${e.kind} ${e.answerKey ?? ''} -> ${e.to === null ? `end:${e.ending ?? ''}` : String(e.to)}`).join(', '),
    expected,
  );
});

Then("the story's simulated endings are {string}", function (this: StoryWorld, expected: string) {
  const endings = [...new Set(simulatePaths(story(this)).map((p) => p.ending ?? '(none)'))].sort();
  assert.equal(endings.join(', '), expected);
});

Then('these media sources are safe: {string}', function (this: StoryWorld, list: string) {
  for (const src of list.split(', ')) {
    assert.ok(isSafeMediaSource(src), src);
  }
});

Then('these media sources are unsafe: {string}', function (this: StoryWorld, list: string) {
  for (const src of list.split(', ')) {
    assert.ok(!isSafeMediaSource(src.replace('\\t', '\t')), src);
  }
});

Then(
  'diffing the story against one where {string} goes to {string} and {string} has no media reports {string}',
  function (this: StoryWorld, option: string, target: string, ending: string, expected: string) {
    const changed = JSON.parse(JSON.stringify(this.storyInput)) as {
      questions: { answers?: { value: string; goTo?: string }[] }[];
      endings: Record<string, { media?: unknown }>;
    };
    for (const q of changed.questions) {
      for (const a of q.answers ?? []) {
        if (a.value === option) {
          a.goTo = target;
        }
      }
    }
    Reflect.deleteProperty(changed.endings[ending] ?? {}, 'media');
    const changes = diffDefinitions(story(this), changed as SurveyDefinitionInput);
    assert.equal(changes.map((c) => c.target).join(', '), expected);
  },
);
