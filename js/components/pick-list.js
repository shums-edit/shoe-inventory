// Search box with suggestions. Only listed options can be chosen.

import { $, $$, clean, esc, key } from '../core/helpers.js';

export let comboId = 0;

export function combo(box, { placeholder, options, onPick, createLabel, onCreate }) {
  const id = 'cb' + ++comboId;
  box.classList.add('combo');
  box.innerHTML = `<input type="text" role="combobox" autocomplete="off" aria-expanded="false" aria-controls="${id}" placeholder="${esc(placeholder)}"><div class="list" id="${id}" role="listbox" hidden></div>`;
  const input = $('input', box),
    list = $('.list', box);
  const label = box.dataset.label;
  if (label) input.setAttribute('aria-label', label);
  let picked = '',
    shown = [],
    on = -1;
  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    on = -1;
  };
  const draw = (q) => {
    const k = key(q);
    shown = options().filter(
      (o) => !k || key(o.label).includes(k) || (o.search || []).some((s) => key(s).includes(k)),
    );
    list.innerHTML =
      shown
        .map(
          (o, i) =>
            `<div class="opt" role="option" data-i="${i}" aria-disabled="${!!o.off}"><span>${esc(o.label)}</span><small>${esc(o.sub || '')}</small></div>`,
        )
        .join('') || `<div class="none">${q ? 'Nothing found with this name.' : 'Nothing here yet.'}</div>`;
    if (onCreate)
      list.insertAdjacentHTML(
        'beforeend',
        `<div class="opt new" role="option" data-new>+ ${esc(createLabel)}</div>`,
      );
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    on = -1;
  };
  const choose = (o) => {
    if (!o || o.off) return;
    picked = o.label;
    input.value = picked;
    close();
    onPick(o);
  };
  input.onfocus = () => {
    input.select();
    draw('');
  };
  input.oninput = () => draw(input.value);
  input.onblur = () =>
    setTimeout(() => {
      if (box.contains(document.activeElement)) return;
      close();
      input.value = picked;
    }, 120);
  list.onpointerdown = (e) => e.preventDefault();
  list.onclick = (e) => {
    if (e.target.closest('[data-new]')) {
      const t = input.value === picked ? '' : clean(input.value);
      close();
      input.value = picked;
      input.blur();
      return onCreate(t);
    }
    const el = e.target.closest('[data-i]');
    if (el) choose(shown[+el.dataset.i]);
  };
  input.onkeydown = (e) => {
    const els = $$('.opt', list);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) draw(input.value);
      else {
        on = (on + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length;
        els.forEach((x, i) => x.classList.toggle('on', i === on));
        els[on]?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const usable = shown.filter((o) => !o.off);
      if (on >= 0) els[on].click();
      else if (!list.hidden && usable.length === 1) choose(usable[0]);
    } else if (e.key === 'Escape' && !list.hidden) {
      e.stopPropagation();
      e.preventDefault();
      close();
    }
  };
  return {
    set(v) {
      picked = v || '';
      input.value = picked;
    },
    input,
  };
}
