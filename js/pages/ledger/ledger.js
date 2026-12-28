// Ledger page (admins and owner): overall totals, then
//   Manufacturers: what was bought from each one, paid and due, bill by bill;
//   Clients: each client's bills, paid and due; with the manufacturer filter, whose shoes went to whom.
// The dates (From / To) work on both tabs.

import { $, $$, esc, r2, rs, showDate, today } from '../../core/helpers.js';
import { friendly } from '../../components/messages.js';
import { clientsIn, findClients, findGroups, groupsIn, loadLedger, soldTo } from '../../data/ledger-data.js';
import { calendarDlg } from './calendar.js';
import { manufacturerDlg } from './manufacturer.js';
import { clientDlg } from './client.js';
import { soldToDlg } from './sold-to.js';

let L = null,
  q = '',
  tab = 'mfr',
  from = '',
  to = '',
  mfrSel = '';

const monthStart = () => today().slice(0, 8) + '01';

const rangeText = () =>
  !from && !to
    ? ''
    : from && to
      ? `From ${showDate(from)} to ${showDate(to)}`
      : from
        ? `From ${showDate(from)}`
        : `Up to ${showDate(to)}`;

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
  if (mfrSel && !L.mfrOptions.some((o) => o.key === mfrSel)) mfrSel = '';
  const t = L.totals,
    stat = (k, title, v, note) =>
      `<button class="stat stat-btn" data-cal="${k}"><span>${title}</span><strong class="num">${rs(v)}</strong><span class="small muted">${note}</span></button>`;
  $('#ledger').innerHTML =
    `<div class="stats">${stat('invested', 'Invested', t.invested, 'All purchases · tap for calendar')}${stat('sold', 'Sold', t.sold, 'Bills before discount · tap for calendar')}${stat('discount', 'Discount', t.discount, 'All discounts · tap for calendar')}<div class="stat"><span>Earned</span><strong class="num">${rs(t.earned)}</strong><span class="small muted">Sold minus discount (GST not included)</span></div>${t.misc ? `<div class="stat"><span>Miscellaneous charges</span><strong class="num">${rs(t.misc)}</strong><span class="small muted">Plastic, bags, boxes and so on. Not counted under any manufacturer</span></div>` : ''}</div>
    <div class="seg"><button data-lt="mfr" aria-pressed="${tab === 'mfr'}">Manufacturers</button><button data-lt="client" aria-pressed="${tab === 'client'}">Clients</button></div>
    <div class="panel l-filters"><div class="l-dates"><label class="f"><span>From</span><input type="date" id="lFrom" max="${today()}" value="${from}"></label><label class="f"><span>To</span><input type="date" id="lTo" max="${today()}" value="${to}"></label></div>
    <div class="row l-quick"><button class="btn sm" id="lMonth">This month</button><button class="btn sm" id="lAll">All time</button><span class="small muted" id="lRange"></span></div>
    <label class="f" id="lMfrBox" style="margin-top:10px"><span>Manufacturer</span><select id="lMfr"><option value="">All manufacturers</option>${L.mfrOptions.map((o) => `<option value="${esc(o.key)}" ${o.key === mfrSel ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label></div>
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
  const setDates = (f, t) => {
    from = f;
    to = t;
    $('#lFrom').value = from;
    $('#lTo').value = to;
    drawList();
  };
  $('#lFrom').onchange = (e) => setDates(e.target.value, to);
  $('#lTo').onchange = (e) => setDates(from, e.target.value);
  $('#lMonth').onclick = () => setDates(monthStart(), today());
  $('#lAll').onclick = () => setDates('', '');
  $('#lMfr').onchange = (e) => {
    mfrSel = e.target.value;
    drawList();
  };
  $('#lq').oninput = (e) => {
    q = e.target.value;
    drawList();
  };
  drawList();
}

const sumBar = (items) =>
  `<div class="sum l-sum"><span>Total bill amount</span><b class="right num">${rs(items.reduce((a, x) => r2(a + x.amount), 0))}</b><span>Total paid</span><b class="right num">${rs(items.reduce((a, x) => r2(a + x.paid), 0))}</b><span>Total due</span><b class="right num">${rs(items.reduce((a, x) => r2(a + x.due), 0))}</b></div>`;

const duePill = (x) =>
  x.due
    ? `<span class="pill low">Total due ${rs(x.due)}</span>`
    : x.refund
      ? `<span class="pill bad">Refund ${rs(x.refund)}</span>`
      : '<span class="pill good">All paid</span>';

function drawList() {
  const box = $('#lList');
  if (!box) return;
  const bad = from && to && from > to;
  $('#lRange').textContent = bad ? '"From" is after "To".' : rangeText() || 'All dates';
  $('#lMfrBox').hidden = tab !== 'client';
  $('#lq').placeholder =
    tab === 'mfr' ? 'Search manufacturer name or code (like 111)' : 'Search client name or phone';
  if (bad) {
    box.innerHTML = '<div class="empty"><p>Pick a "From" date before the "To" date.</p></div>';
    return;
  }
  const nothing = (what) =>
    `<div class="empty"><p>${q ? `No ${what} found.` : rangeText() ? 'Nothing in these dates.' : 'Nothing yet.'}</p></div>`;

  if (tab === 'client' && mfrSel) {
    const label = L.mfrOptions.find((o) => o.key === mfrSel)?.label || '',
      cs = findClients(soldTo(L, mfrSel, from, to), q),
      sum = r2(cs.reduce((a, c) => a + c.amount, 0));
    box.innerHTML = cs.length
      ? `<div class="sum l-sum"><span>${esc(label)} shoes sold</span><b class="right num">${rs(sum)}</b><span>Pairs</span><b class="right num">${cs.reduce((a, c) => a + c.pairs, 0)}</b></div><div class="list-rows">${cs
          .map(
            (c) =>
              `<button class="li" data-s="${esc(c.key)}"><b>${esc(c.name)}</b><span class="side num">${rs(c.amount)}</span><span class="small muted num full">${c.bills} ${c.bills === 1 ? 'bill' : 'bills'} · ${c.pairs} pairs</span></button>`,
          )
          .join('')}</div>`
      : nothing('client');
    $$('[data-s]', box).forEach(
      (b) => (b.onclick = () => soldToDlg(cs.find((c) => c.key === b.dataset.s), label, rangeText())),
    );
    return;
  }

  if (tab === 'client') {
    const cs = findClients(clientsIn(L, from, to), q);
    box.innerHTML = cs.length
      ? `${sumBar(cs)}<div class="list-rows">${cs
          .map(
            (c) =>
              `<button class="li" data-c="${esc(c.key)}"><b>${esc(c.name)}</b><span class="side">${duePill(c)}</span>
      <span class="small muted num full">${c.bills.length} ${c.bills.length === 1 ? 'bill' : 'bills'} · Bill amount ${rs(c.amount)} · Paid ${rs(c.paid)}</span></button>`,
          )
          .join('')}</div>`
      : nothing('client');
    $$('[data-c]', box).forEach(
      (b) => (b.onclick = () => clientDlg(cs.find((c) => c.key === b.dataset.c), rangeText())),
    );
    return;
  }

  const gs = findGroups(groupsIn(L, from, to), q);
  box.innerHTML = gs.length
    ? `${sumBar(gs)}<div class="list-rows">${gs
        .map(
          (g) =>
            `<button class="li" data-g="${esc(g.key)}"><b>${esc(g.label)}</b><span class="side">${duePill(g)}</span>
      <span class="small muted num full">${g.bills.length} ${g.bills.length === 1 ? 'bill' : 'bills'} · Bill amount ${rs(g.amount)} · Paid ${rs(g.paid)}</span></button>`,
        )
        .join('')}</div>`
    : nothing('manufacturer');
  $$('[data-g]', box).forEach(
    (b) => (b.onclick = () => manufacturerDlg(gs.find((g) => g.key === b.dataset.g), rangeText())),
  );
}
