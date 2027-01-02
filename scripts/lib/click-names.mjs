// Names of the buttons and expandable blocks the visit counter records, for elements that have no
// id: Starlight draws most of them, so the name is looked up by selector at the click instead of
// standing in the markup. The labels go to /analytics-events.json.

/** [selector, name, label]; the first match wins. */
export const BUTTONS = [
  ['[data-open-modal]', 'search', 'Поиск'],
  ['[data-close-modal]', 'search-close', 'Закрыть поиск'],
  ['.pagefind-ui__search-clear', 'search-clear', 'Очистить поиск'],
  ['.pagefind-ui__button', 'search-more', 'Ещё результаты поиска'],
  ['.sl-menu-button', 'menu', 'Меню на телефоне'],
  ['.expressive-code .copy button', 'copy-text', 'Скопировать текст или код'],
  ['.atlas-hist-bar', 'chart-bar', 'Столбик графика'],
];

export const BLOCKS = [
  ['[data-lang-menu] > summary', 'language', 'Выбор языка'],
  ['.sidebar summary', 'menu-group', 'Группа в меню'],
  ['#starlight__on-this-page--mobile', 'page-contents', 'Содержание страницы'],
];

/** The switcher's links carry these names in the markup. */
export const LANGUAGES = [
  ['language-en', 'Язык: английский'],
  ['language-ru', 'Язык: русский'],
];

/** Russian headings make percent-encoded anchors that the counter would cut to noise. */
export const FOREIGN_ANCHOR = ['anchor', 'Раздел русской страницы'];
export const TOP = ['top', 'Начало страницы'];

/** @returns {string | undefined} */
export function clickName(element) {
  if (element.tagName === 'A') {
    const href = element.getAttribute('href') ?? '';
    if (href === '#_top') return TOP[0];
    return href.match(/#.*(%[0-9a-f]{2}|[^\x21-\x7e])/i) ? FOREIGN_ANCHOR[0] : undefined;
  }
  return (element.tagName === 'SUMMARY' ? BLOCKS : BUTTONS).find(([selector]) => element.matches(selector))?.[1];
}

/** Puts the name on the element before all-clicks.ts reads it: `window` captures ahead of `document`. */
export function nameClicks() {
  window.addEventListener(
    'click',
    (e) => {
      const element = e.target instanceof Element ? e.target.closest('a[href], button, summary') : null;
      const name = element && !element.dataset.analyticsName && clickName(element);
      if (name) element.dataset.analyticsName = name;
    },
    true,
  );
}
