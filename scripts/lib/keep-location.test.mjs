import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepLocation } from './keep-location.mjs';

function menuWithLink(location) {
  const handlers = {};
  let href = '/en/vyplata/';
  const link = { getAttribute: () => href, setAttribute: (_, value) => (href = value) };
  keepLocation({ addEventListener: (type, handler) => (handlers[type] = handler) }, location);
  return { use: (type) => handlers[type]({ target: { closest: () => link } }), href: () => href };
}

test('switching the language keeps the query and the anchor, however the link is used', () => {
  for (const type of ['pointerdown', 'keydown', 'contextmenu', 'click', 'auxclick']) {
    const menu = menuWithLink({ search: '?b=864', hash: '#branches-nis' });
    menu.use(type);
    assert.equal(menu.href(), '/en/vyplata/?b=864#branches-nis', type);
  }
});

test('the anchor of the moment of use wins over an earlier one', () => {
  const location = { search: '?b=864', hash: '#branches-nis' };
  const menu = menuWithLink(location);
  menu.use('pointerdown');
  Object.assign(location, { search: '', hash: '#now' });
  menu.use('click');
  assert.equal(menu.href(), '/en/vyplata/#now');
});
