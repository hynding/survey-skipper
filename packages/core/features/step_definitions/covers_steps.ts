import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Given, Then } from '@cucumber/cucumber';
import { Ajv2020 } from 'ajv/dist/2020';
import { diffDefinitions, lintDefinition, SurveyDefinition, type Cover, type SurveyDefinitionInput } from '../../src';
import type { SurveyWorld } from '../support/world';

interface CoverWorld extends SurveyWorld {
  coverInput?: SurveyDefinitionInput;
  covered?: SurveyDefinition;
}

const schema = JSON.parse(readFileSync(join(__dirname, '../../schema/survey-definition.schema.json'), 'utf8')) as object;
const validate = new Ajv2020({ allErrors: true }).compile(schema);

const base = (cover?: Cover): SurveyDefinitionInput => ({
  id: 'trip',
  title: 'Trip planner',
  ...(cover === undefined ? {} : { cover }),
  questions: [{ id: 'where', text: 'Where to?' }],
});

const covered = (world: CoverWorld): SurveyDefinition => {
  assert.ok(world.covered, 'No survey in this scenario');
  return world.covered;
};

Given('a survey with the cover {}', function (this: CoverWorld, json: string) {
  this.coverInput = base(JSON.parse(json) as Cover);
  this.covered = new SurveyDefinition(this.coverInput);
});

Given('a survey with no cover', function (this: CoverWorld) {
  this.coverInput = base();
  this.covered = new SurveyDefinition(this.coverInput);
});

Then("the survey's cover is {}", function (this: CoverWorld, json: string) {
  assert.deepEqual(covered(this).cover, JSON.parse(json));
});

Then('the covered survey survives a JSON round trip', function (this: CoverWorld) {
  const json = JSON.parse(JSON.stringify(covered(this))) as SurveyDefinitionInput;
  assert.deepEqual(json.cover, this.coverInput?.cover);
  assert.deepEqual(JSON.parse(JSON.stringify(new SurveyDefinition(json))), json);
});

Then("the covered survey's JSON has no cover", function (this: CoverWorld) {
  assert.ok(!('cover' in covered(this).toJSON()));
});

Then('the covered survey matches the published JSON Schema', function (this: CoverWorld) {
  for (const input of [this.coverInput, covered(this).toJSON()]) {
    assert.ok(validate(JSON.parse(JSON.stringify(input))), JSON.stringify(validate.errors));
  }
});

Then('the covered survey does not match the published JSON Schema', function (this: CoverWorld) {
  assert.ok(!validate(JSON.parse(JSON.stringify(this.coverInput))));
});

Then('linting the covered survey reports {string}', function (this: CoverWorld, codes: string) {
  assert.equal(lintDefinition(covered(this)).map((i) => i.code).join(', '), codes);
});

Then('diffing it against the cover {} reports {string}', function (this: CoverWorld, json: string, expected: string) {
  const changes = diffDefinitions(covered(this), base(JSON.parse(json) as Cover));
  assert.equal(changes.map((c) => c.target).join(', '), expected);
});
