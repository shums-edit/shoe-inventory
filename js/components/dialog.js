// Dialog windows and the Are-you-sure box.

import { $, esc } from '../core/helpers.js';

export function openDlg(html, onOpen) {
  const d = document.createElement('dialog');
  d.innerHTML = `<div class="dlg"><button class="x" type="button" aria-label="Close">×</button>${html}</div>`;
  document.body.append(d);
  $('.x', d).onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
  onOpen?.(d);
  return d;
}

export function confirmDlg(title, body, okText, danger) {
  return new Promise((res) => {
    const d = openDlg(
      `<h2>${esc(title)}</h2><p>${body}</p><div class="actions"><button class="btn ${danger ? 'danger fill' : 'go'}" data-ok>${esc(okText)}</button><button class="btn" data-no>Go back</button></div>`,
    );
    let ok = false;
    $('[data-ok]', d).onclick = () => {
      ok = true;
      d.close();
    };
    $('[data-no]', d).onclick = () => d.close();
    d.addEventListener('close', () => res(ok));
  });
}
