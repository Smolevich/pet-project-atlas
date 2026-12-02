import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyticsDictionary, classifyClick } from './site-clicks.mjs';

const PAGE = 'https://atlas.smolevich.com/geo/';

test('the plugin is the goal: its ChatGPT page and the repository', () => {
  assert.deepEqual(
    classifyClick('https://chatgpt.com/plugins/plugin_asdk_app_6ae7ba73a20c819194ad481a9bf41597', PAGE),
    { event: 'plugin_opened', detail: 'chatgpt', goal: true },
  );
  assert.deepEqual(classifyClick('https://github.com/Smolevich/pet-project-atlas', PAGE), { event: 'plugin_opened', detail: 'github', goal: true });
  assert.equal(classifyClick('https://github.com/Smolevich/pet-project-atlas/blob/main/plugin/LICENSE', PAGE).event, 'plugin_opened');
});

test('issues, reports and page edits are feedback, not the goal', () => {
  assert.equal(classifyClick('https://github.com/Smolevich/pet-project-atlas/issues/new?template=page-did-not-help.yml&title=x', PAGE).detail, 'did_not_help');
  assert.equal(classifyClick('https://github.com/Smolevich/pet-project-atlas/issues/new?template=share-case.yml', PAGE).detail, 'case');
  assert.equal(classifyClick('https://github.com/Smolevich/pet-project-atlas/edit/main/src/content/docs/index.mdx', PAGE).detail, 'edit');
  assert.equal(classifyClick('https://github.com/Smolevich/pet-project-atlas/blob/main/CONTRIBUTING.md#guest-cases', PAGE).detail, 'contributing');
});

test('links inside the site are not recorded; other sites carry their domain', () => {
  assert.equal(classifyClick('/indexing/', PAGE), null);
  assert.equal(classifyClick('https://atlas.smolevich.com/ru/', PAGE), null);
  assert.deepEqual(classifyClick('https://developers.google.com/search/docs', PAGE), { event: 'source_opened', detail: 'developers.google.com', goal: false });
  assert.equal(classifyClick('https://github.com/someone/else', PAGE).event, 'source_opened');
});

test('the dictionary names every event and the goal', () => {
  assert.deepEqual(analyticsDictionary.events.map((e) => e.event), ['plugin_opened', 'feedback_opened', 'source_opened']);
  assert.deepEqual(analyticsDictionary.events.filter((e) => e.group === 'goal').map((e) => e.event), ['plugin_opened']);
});
