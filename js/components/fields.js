// Password show/hide button, and number-only typing for pairs and money.

export const PWEYE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg>`;

export const pwField = (name, auto) =>
  `<span class="pw"><input type="password" name="${name}" autocomplete="${auto}" required minlength="6"><button type="button" data-eye aria-label="Show password" aria-pressed="false">${PWEYE}</button></span>`;

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-eye]');
  if (!b) return;
  const i = b.previousElementSibling,
    show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.setAttribute('aria-pressed', show);
  b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

// Pairs accept whole numbers only; money accepts up to 2 decimals.
document.addEventListener(
  'input',
  (e) => {
    const t = e.target;
    if (t.matches?.('[data-int]')) t.value = t.value.replace(/\D/g, '').slice(0, 6);
    if (t.matches?.('[data-money]'))
      t.value = t.value
        .replace(/[^\d.]/g, '')
        .replace(/^(\d*\.\d{0,2}).*$/, '$1')
        .slice(0, 11);
  },
  true,
);
