// Ledger page (admins and owner): overall totals, and every manufacturer's purchases and sales.

import { $, $$, esc, nf, rs } from '../../core/helpers.js';
import { friendly } from '../../components/messages.js';
import { findClients, findGroups, loadLedger } from '../../data/ledger-data.js';
import { calendarDlg } from './calendar.js';
import { manufacturerDlg } from './manufacturer.js';
import { clientDlg } from './client.js';

let L = null,
  q = '',
  tab = 'mfr';

export async function ledgerView(m) {
  m.innerHTML = `<div class="head"><h1>Ledger</h1><button class="btn sm" id="lRefresh">Refresh</button></div><div id="ledger"><div class="empty">Adding everything up…</div></div>`;
  $('#lRefresh').onclick = () => ledgerView(m);
  try {
    L = await loadLedger();
  } catch (e) {
    $('#ledger').innerHTML = `<div class="empty"><p>${esc(friendly(e))}</p></div>`;
    return;
  }
  if (!$('#ledger')) return;
  const t = L.totals,
    stat = (k, title, v, note) =>
      `<button class="stat stat-btn" data-cal="${k}"><span>${title}</span><strong class="num">${rs(v)}</strong><span class="small muted">${note}</span></button>`;
  $('#ledger').innerHTML =
    `<div class="stats">${stat('invested', 'Invested', t.invested, 'All purchases · tap for calendar')}${stat('sold', 'Sold', t.sold, 'Bills before discount · tap for calendar')}${stat('discount', 'Discount', t.discount, 'All discounts · tap for calendar')}<div class="stat"><span>Earned</span><strong class="num">${rs(t.earned)}</strong><span class="small muted">Sold minus discount (GST not included)</span></div>${t.misc ? `<div class="stat"><span>Miscellaneous charges</span><strong class="num">${rs(t.misc)}</strong><span class="small muted">Plastic, bags, boxes and so on. Not counted under any manufacturer</span></div>` : ''}</div>
    <div class="seg"><button data-lt="mfr" aria-pressed="${tab === 'mfr'}">Manufacturers</button><button data-lt="client" aria-pressed="${tab === 'client'}">Clients</button></div>
    <input id="lq" type="search" aria-label="Search" value="${esc(q)}" style="margin-bottom:12px">
    <div id="lList"></div>`;
  $$('[data-cal]').forEach((b) => (b.onclick = () => calendarDlg(L, b.dataset.cal)));
  $$('[data-lt]').forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.lt;
        q = '';
        $('#lq').value = '';
        $$('[data-lt]').forEach((x) => x.setAttribute('aria-pressed', x === b));
        drawList();
      }),
  );
  $('#lq').oninput = (e) => {
    q = e.target.value;
    drawList();
  };
  drawList();
}

function drawList() {
  const box = $('#lList');
  if (!box) return;
  $('#lq').placeholder =
    tab === 'mfr' ? 'Search manufacturer name or code (like 111)' : 'Search client name or phone';
  if (tab === 'client') {
    const cs = findClients(L, q);
    box.innerHTML = cs.length
      ? `<div class="list-rows">${cs
          .map(
            (
              c,
            ) => `<button class="li" data-c="${esc(c.key)}"><b>${esc(c.name)}</b><span class="side num">${rs(c.billed)} billed</span>
      <span class="small muted num">${c.bills} ${c.bills === 1 ? 'bill' : 'bills'} · received ${rs(c.received)}</span><span class="small right num">${c.due ? `<span class="pill low">Due ${rs(c.due)}</span>` : c.refund ? `<span class="pill bad">Refund ${rs(c.refund)}</span>` : '<span class="pill good">All paid</span>'}</span></button>`,
          )
          .join('')}</div>`
      : `<div class="empty"><p>${q ? 'No client found.' : 'No bills yet.'}</p></div>`;
    $$('[data-c]', box).forEach(
      (b) => (b.onclick = () => clientDlg(L.clients.find((c) => c.key === b.dataset.c))),
    );
    return;
  }
  const gs = findGroups(L, q);
  box.innerHTML = gs.length
    ? `<div class="list-rows">${gs
        .map(
          (
            g,
          ) => `<button class="li" data-g="${esc(g.key)}"><b>${esc(g.label)}</b><span class="side num">${rs(g.billed - g.discount)} sold</span>
      <span class="small muted num">Invested ${rs(g.invested)} · ${nf.format(g.stock)} pairs in stock</span><span class="small right num">${g.due ? `<span class="pill low">Due ${rs(g.due)}</span>` : g.sales.length ? '<span class="pill good">All paid</span>' : ''}</span></button>`,
        )
        .join('')}</div>`
    : `<div class="empty"><p>${q ? 'No manufacturer found with this name or code.' : 'Nothing yet. Purchases and bills will show here.'}</p></div>`;
  $$('[data-g]', box).forEach(
    (b) => (b.onclick = () => manufacturerDlg(L.groups.find((g) => g.key === b.dataset.g))),
  );
}
