import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clickName } from './click-names.mjs';
import { analyticsDictionary, classifyClick, questionsOf } from './site-clicks.mjs';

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

test('links inside the site are left to all-clicks; other sites carry their domain', () => {
  assert.equal(classifyClick('/indexing/', PAGE), null);
  assert.equal(classifyClick('https://atlas.smolevich.com/ru/', PAGE), null);
  assert.deepEqual(classifyClick('https://developers.google.com/search/docs', PAGE), { event: 'source_opened', detail: 'developers.google.com', goal: false });
  assert.equal(classifyClick('https://github.com/someone/else', PAGE).event, 'source_opened');
});

test('the dictionary names every event and the goal', () => {
  const { events } = analyticsDictionary();
  assert.deepEqual(events.map((e) => e.event), [
    'plugin_opened', 'link_clicked_header', 'link_clicked_page', 'link_clicked_footer', 'button_clicked',
    'question_opened', 'feedback_opened', 'source_opened', 'email_link_clicked',
  ]);
  assert.deepEqual(events.filter((e) => e.group === 'goal').map((e) => e.event), ['plugin_opened']);
});

test('a label is keyed by the detail as the counter stores it, cut to 32 characters', () => {
  const { events } = analyticsDictionary({ targets: [['anchor.where-to-look-for-the-first-users', 'Где искать']] });
  assert.equal(events.find((e) => e.event === 'link_clicked_page').details['anchor.where-to-look-for-the-fir'], 'Где искать');
});

test('questions of a <Faq> are read with their ids', () => {
  assert.deepEqual(questionsOf("{\n id: 'a-1',\n question: 'Why?',\n answer: '…' }, { id: 'b', question: \"What's up?\", answer: '' }"), [['a-1', 'Why?'], ['b', "What's up?"]]);
});

test('a Russian anchor gets a common name, an English one keeps its own', () => {
  const link = (href) => ({ tagName: 'A', getAttribute: () => href });
  assert.equal(clickName(link('#%D1%87%D1%82%D0%BE')), 'anchor');
  assert.equal(clickName(link('#что-делать')), 'anchor');
  assert.equal(clickName(link('/geo/#what-to-do')), undefined);
});
