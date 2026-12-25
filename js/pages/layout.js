// Top bar, menu, moving between pages, and live updates.

import { friendly, root, toast } from '../components/messages.js';
import { DEFAULTS, S, isAdmin } from '../core/state.js';
import { drawBadge, startBadge } from '../data/history-badge.js';
import { auth, onSnapshot, signOut } from '../../firebase/firebase.js';
import { C, D } from '../core/database.js';
import { $, $$, esc } from '../core/helpers.js';
import { drawInventory, inventoryView } from './inventory.js';
import { bill, billStockChanged } from './sale/new-bill.js';
import { purchaseStockChanged, purchaseView } from './purchase/purchase.js';
import { confirmDlg } from '../components/dialog.js';
import { saleView } from './sale/sale.js';
import { adminView } from './admin/admin.js';
import { ledgerView } from './ledger/ledger.js';

export function startApp() {
  const bad = (e) => toast(friendly(e), true);
  const list = (n, k) =>
    S.subs.push(
      onSnapshot(
        C(n),
        (s) => {
          S[k] = s.docs.map((d) => ({ ...d.data(), id: d.id }));
          S.ready.add(k);
          changed(k);
        },
        bad,
      ),
    );
  list('items', 'items');
  list('brands', 'brands');
  list('colours', 'colours');
  list('clients', 'clients');
  list('manufacturers', 'manufacturers');
  S.subs.push(
    onSnapshot(
      D('settings', 'main'),
      (s) => {
        S.settings = { ...DEFAULTS, ...(s.data() || {}) };
        changed('settings');
      },
      bad,
    ),
  );
  shell();
  startBadge();
}

// Live updates refresh stock numbers but never disturb a form someone is typing in.
export function changed(k) {
  if (S.view === 'inventory' && ['items', 'settings'].includes(k)) drawInventory();
  if (S.view === 'sale' && (S.sub.sale || 'new') === 'new' && k === 'items') billStockChanged();
  if (S.view === 'purchase' && k === 'items') purchaseStockChanged();
}

export const ICON = {
  inventory: '<path d="M3 8l9-5 9 5v9l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v9"/>',
  purchase: '<path d="M12 3v11m-4-4l4 4 4-4"/><path d="M4 15v5h16v-5"/>',
  sale: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9.5 7h5M9.5 11h5M9.5 15h3"/>',
  ledger:
    '<path d="M5 3h11a3 3 0 0 1 3 3v15H8a3 3 0 0 1-3-3z"/><path d="M5 18a3 3 0 0 1 3-3h11M9 7h6M9 11h6"/>',
  admin: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/>',
};

export function shell() {
  const tabs = [
    ['inventory', 'Inventory'],
    ['purchase', 'Purchase'],
    ['sale', 'Sale'],
    ...(isAdmin()
      ? [
          ['ledger', 'Ledger'],
          ['admin', 'Admin'],
        ]
      : []),
  ];
  root.innerHTML = `<div class="shell"><header class="top"><img class="brand-logo" src="assets/logo.png" alt="Nine Inches" width="745" height="140"><span class="who">${esc(S.me.name)}</span><button data-out>Sign out</button></header>
    <div class="offline" ${navigator.onLine ? 'hidden' : ''}>No internet. You can look, but nothing can be saved.</div>
    <nav class="nav" aria-label="Main">${tabs.map(([k, n]) => `<button data-go="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${n}</button>`).join('')}</nav><main></main></div>`;
  $('[data-out]').onclick = async () => {
    if (
      bill.lines.length &&
      !(await confirmDlg('Sign out?', 'The bill you are making is not saved yet.', 'Sign out', true))
    )
      return;
    signOut(auth);
  };
  $$('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  go(isAdmin() || !['admin', 'ledger'].includes(S.view) ? S.view : 'inventory');
  drawBadge();
}

addEventListener('online', () => {
  const o = $('.offline');
  if (o) o.hidden = true;
});

addEventListener('offline', () => {
  const o = $('.offline');
  if (o) o.hidden = false;
});

addEventListener('beforeunload', (e) => {
  if (bill?.lines.length) e.preventDefault();
});

export function go(v, sub) {
  S.viewSubs.forEach((f) => f());
  S.viewSubs = [];
  S.view = v;
  if (sub) S.sub[v] = sub;
  $$('[data-go]').forEach((b) =>
    b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
  );
  ({
    inventory: inventoryView,
    purchase: purchaseView,
    sale: saleView,
    ledger: ledgerView,
    admin: adminView,
  })[v]($('main'));
  scrollTo(0, 0);
}
