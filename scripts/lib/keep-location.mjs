/**
 * The switcher's links are rendered without a query or an anchor; both are added when a link is about
 * to be used, so a plain click, Enter, a new tab and the context menu keep the reader's place.
 */
export function keepLocation(menu, location) {
  const carry = (event) => {
    const link = event.target.closest?.('a[hreflang]');
    if (!link) return;
    const path = link.getAttribute('href').split(/[?#]/)[0];
    link.setAttribute('href', path + location.search + location.hash);
  };
  for (const type of ['pointerdown', 'keydown', 'contextmenu', 'click', 'auxclick']) menu.addEventListener(type, carry);
}
