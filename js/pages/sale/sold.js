// Sold tab: list of bills and search.

import { $, $$, clean, esc, key, pairs, rs, showDate } from '../../core/helpers.js';
import { billDlg } from './bill-details.js';
import { getDocs, limit, onSnapshot, orderBy, query, where } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';
import { friendly, toast } from '../../components/messages.js';
import { S } from '../../core/state.js';

export const billRow = (id, b) =>
  `<button class="li" data-bill="${id}"><b>${esc(b.client.name)}</b><span class="side num">${rs(b.status === 'cancelled' ? b.gross : b.net)}</span><span class="small muted">${esc(b.billNo)} · ${showDate(b.date)} · ${pairs(b.qty)}</span><span class="right">${b.status === 'cancelled' ? '<span class="pill bad">Cancelled</span>' : b.due > 0 ? `<span class="pill low num">Due ${rs(b.due)}</span>` : '<span class="pill good">Paid</span>'}${b.refund > 0 ? ` <span class="pill bad num">Refund ${rs(b.refund)}</span>` : ''}</span></button>`;

export const wireBills = (r) =>
  $$('[data-bill]', r).forEach((x) => (x.onclick = () => billDlg(x.dataset.bill)));

export function soldList(box) {
  box.innerHTML = `<input type="search" id="sq" placeholder="Search client name or bill number" aria-label="Search client name or bill number" style="margin-bottom:12px"><div id="sl"></div>`;
  let n = 30,
    off,
    last,
    tm;
  const draw = (docs, more) => {
    const l = $('#sl');
    if (!l) return;
    l.innerHTML = docs.length
      ? `<div class="list-rows">${docs.map((d) => billRow(d.id, d.data())).join('')}</div>${more ? '<button class="btn wide" id="more" style="margin-top:10px">Show older bills</button>' : ''}`
      : `<div class="empty"><p>${$('#sq').value ? 'No bill found.' : 'No bills yet.'}</p></div>`;
    wireBills(l);
    const mb = $('#more', l);
    if (mb)
      mb.onclick = () => {
        n += 30;
        load();
      };
  };
  const load = () => {
    off?.();
    off = onSnapshot(
      query(C('sales'), orderBy('createdAt', 'desc'), limit(n)),
      (s) => {
        last = s;
        if (!$('#sq')?.value) draw(s.docs, s.size === n);
      },
      (e) => toast(friendly(e), true),
    );
  };
  load();
  S.viewSubs.push(() => {
    off();
    clearTimeout(tm);
  });
  $('#sq').oninput = (e) => {
    clearTimeout(tm);
    const v = clean(e.target.value);
    if (!v) return last && draw(last.docs, last.size === n);
    tm = setTimeout(async () => {
      try {
        const k = key(v),
          qs = [
            getDocs(
              query(
                C('sales'),
                where('clientKey', '>=', k),
                where('clientKey', '<=', k + '\uf8ff'),
                limit(100),
              ),
            ),
          ];
        const d = v.match(/(\d+)$/);
        if (d) qs.push(getDocs(query(C('sales'), where('billSeq', '==', +d[1]))));
        const res = await Promise.all(qs),
          m = new Map(res.flatMap((r) => r.docs).map((x) => [x.id, x]));
        if (clean($('#sq')?.value) === v)
          draw(
            [...m.values()].sort(
              (a, b) => (b.data().createdAt?.toMillis() || 0) - (a.data().createdAt?.toMillis() || 0),
            ),
          );
      } catch (x) {
        toast(friendly(x), true);
      }
    }, 350);
  };
}
