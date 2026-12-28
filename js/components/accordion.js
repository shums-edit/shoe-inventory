// Collapsed rows (<details>): opening one closes the others in the same list.
// onOpen(key) remembers which one is open, so it stays open when the list redraws.

import { $$ } from '../core/helpers.js';

export function wireAccordion(box, onOpen = () => {}) {
  const all = $$('details.acc', box);
  all.forEach((d) =>
    d.addEventListener('toggle', () => {
      if (d.open) {
        all.forEach((x) => x !== d && (x.open = false));
        onOpen(d.dataset.key);
      } else if (!all.some((x) => x.open)) onOpen('');
    }),
  );
}
