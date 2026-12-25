// Calendar for Invested, Sold or Discount: each day's total; tap a day to see its entries.

import { openDlg } from '../../components/dialog.js';
import { $, $$, esc, pairs, rs, showDate, today } from '../../core/helpers.js';

const TITLE = { invested: 'Invested', sold: 'Sold', discount: 'Discount' };

export function calendarDlg(L, kind) {
  const dates = [...L.days.keys()].filter((d) => L.days.get(d)[kind] > 0).sort();
  let cur = (dates.at(-1) || today()).slice(0, 7);
  const first = (dates[0] || today()).slice(0, 7),
    last = today().slice(0, 7);
  openDlg(
    `<h2>${TITLE[kind]} by day</h2><div class="cal-nav"><button class="btn sm" data-prev aria-label="Previous month">‹</button><b data-month></b><button class="btn sm" data-next aria-label="Next month">›</button></div><div class="cal" data-cal></div><div data-day></div>`,
    (d) => {
      const draw = () => {
        const [y, mo] = cur.split('-').map(Number),
          start = new Date(y, mo - 1, 1),
          len = new Date(y, mo, 0).getDate(),
          pad = (start.getDay() + 6) % 7;
        $('[data-month]', d).textContent = start.toLocaleDateString('en-IN', {
          month: 'long',
          year: 'numeric',
        });
        $('[data-prev]', d).disabled = cur <= first;
        $('[data-next]', d).disabled = cur >= last;
        let monthTotal = 0;
        const cells = [];
        for (let i = 1; i <= len; i++) {
          const iso = `${cur}-${String(i).padStart(2, '0')}`,
            v = L.days.get(iso)?.[kind] || 0;
          monthTotal += v;
          cells.push(
            `<button class="cal-day ${v ? 'has' : ''}" data-d="${iso}" ${v ? '' : 'disabled'}><span>${i}</span>${v ? `<small class="num">${rs(Math.round(v))}</small>` : ''}</button>`,
          );
        }
        $('[data-cal]', d).innerHTML =
          ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            .map((w) => `<span class="cal-w">${w}</span>`)
            .join('') +
          '<span></span>'.repeat(pad) +
          cells.join('') +
          `<p class="cal-total">Month total: <b class="num">${rs(Math.round(monthTotal * 100) / 100)}</b></p>`;
        $$('[data-d]', d).forEach((b) => (b.onclick = () => showDay(b.dataset.d)));
        $('[data-day]', d).innerHTML = '';
      };
      const showDay = (iso) => {
        const x = L.days.get(iso),
          rows =
            kind === 'invested'
              ? x.purchases.map((p) => [
                  `${esc(p.code || p.brand || '-')} · ${esc(p.colour)} · ${pairs(p.qty)}`,
                  p.amount,
                  esc(p.manufacturer || ''),
                ])
              : kind === 'sold'
                ? x.sales.map(({ bill, m }) => [
                    `${esc(bill.billNo)} · ${esc(bill.client.name)} · ${pairs(bill.qty)}`,
                    m.sub,
                    '',
                  ])
                : x.discounts.map((q) => [
                    `${esc(q.bill.billNo)} · ${esc(q.bill.client.name)} · on ${q.target === 'all' ? 'all items' : esc(q.target)}`,
                    q.amount,
                    esc(q.note || ''),
                  ]);
        $('[data-day]', d).innerHTML =
          `<h3 class="lh">${showDate(iso)} · ${rs(x[kind])}</h3><div class="list-rows">${rows.map(([a, v, n]) => `<div class="li"><b>${a}</b><span class="side num">${rs(v)}</span>${n ? `<span class="small muted full">${n}</span>` : ''}</div>`).join('')}</div>`;
        $('[data-day]', d).scrollIntoView({ block: 'nearest' });
      };
      const step = (n) => {
        const [y, mo] = cur.split('-').map(Number),
          t = new Date(y, mo - 1 + n, 1);
        cur = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
        draw();
      };
      $('[data-prev]', d).onclick = () => step(-1);
      $('[data-next]', d).onclick = () => step(1);
      draw();
    },
  );
}
