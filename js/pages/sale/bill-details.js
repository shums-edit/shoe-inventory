// One saved bill, with its buttons.

import { confirmDlg, openDlg } from '../../components/dialog.js';
import { onSnapshot } from '../../../firebase/firebase.js';
import { D } from '../../core/database.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { billTotals, deletePayment, miscOf, putBack } from '../../data/bill-actions.js';
import { $, $$, dateTime, esc, pairs, rs, showDate, total } from '../../core/helpers.js';
import { sumRows } from './new-bill.js';
import { isAdmin } from '../../core/state.js';
import { printBill, shareBill } from '../../bill-pdf/share-print.js';
import { billPdf, pdfName } from '../../bill-pdf/bill-pdf.js';
import { payDlg } from './payment.js';
import { returnDlg } from './return-shoes.js';
import { discountDlg } from './edit-discount.js';
import { binBill } from '../../data/bin-actions.js';
import { billTableHtml } from '../../data/bill-rows.js';

export function billDlg(id) {
  const d = openDlg('<div class="body">Loading…</div>');
  const off = onSnapshot(
    D('sales', id),
    (s) => {
      const b = s.data();
      if (b) draw({ id, ...b });
    },
    (e) => toast(friendly(e), true),
  );
  d.addEventListener('close', off);
  function draw(b) {
    const x = b.status === 'cancelled',
      m = billTotals(b);
    $('.body', d).innerHTML =
      `<h2>Bill ${esc(b.billNo)} ${x ? '<span class="pill bad">Cancelled</span>' : ''}</h2><p><b>${esc(b.client.name)}</b>${b.client.phone ? ' · ' + esc(b.client.phone) : ''}</p><p class="muted small">${showDate(b.date)}, made by ${esc(b.byName)}${x ? `. Cancelled by ${esc(b.cancelledBy)}` : ''}</p>
      <div style="margin:12px 0">${billTableHtml(b.lines)}</div>
      <div class="sum">${x ? `<span>Bill was</span><span class="right num">${rs(b.gross)}</span>` : sumRows(b.lines, b.gst, m, miscOf(b).note) + `<b>Bill total</b><b class="right num big">${rs(b.net)}</b>`}<span>Paid</span><span class="right num">${rs(b.paid)}</span>${b.refund > 0 ? `<b class="bad">To refund to client</b><b class="right num bad">${rs(b.refund)}</b>` : `<b>Balance due</b><b class="right num">${rs(b.due)}</b>`}</div>
      ${b.payments.length ? `<p style="margin-top:14px;font-weight:700">Payments</p>${b.payments.map((p, i) => `<div class="row small pay-item" style="justify-content:space-between"><span>${dateTime(p.date, p.at)}, ${p.amount < 0 ? 'refund, ' : ''}${esc(p.mode)}, by ${esc(p.byName)}</span><span class="row" style="gap:8px"><span class="num">${rs(p.amount)}</span>${isAdmin() ? `<button class="btn sm danger" data-dpay="${i}">Delete</button>` : ''}</span></div>`).join('')}` : ''}
      <div class="actions"><button class="btn go" data-a="share">Share on WhatsApp</button><button class="btn" data-a="print">Print</button><button class="btn" data-a="pdf">Download PDF</button></div>
      <div class="actions">${b.due > 0 ? '<button class="btn" data-a="pay">Add payment</button>' : ''}${isAdmin() ? `${b.refund > 0 ? '<button class="btn" data-a="refund">Record refund</button>' : ''}${!x ? `<button class="btn" data-a="disc">Change discount</button>` : ''}${!x && b.net > 0 ? '<button class="btn" data-a="ret">Return shoes</button>' : ''}${!x ? '<button class="btn danger" data-a="cancel">Cancel bill</button>' : ''}` : ''}<button class="btn danger" data-a="del">Delete bill</button></div>`;
    const act = {
      share: () => shareBill(b),
      print: () => printBill(b),
      pdf: () => billPdf(b).save(pdfName(b)),
      pay: () => payDlg(b),
      refund: () => payDlg(b, true),
      ret: () => returnDlg(b),
      disc: () => discountDlg(b),
      del: async (btn) => {
        const n = x ? 0 : b.lines.reduce((a, l) => a + l.qty - total(l.ret), 0);
        if (
          await confirmDlg(
            `Delete bill ${b.billNo}?`,
            `The bill moves to the recycle bin, where an admin can restore it.${n ? ` ${pairs(n)} will go back to the inventory.` : ''} The bill number ${esc(b.billNo)} will not be used again.`,
            'Delete bill',
            true,
          )
        )
          busy(btn, async () => {
            await binBill(b.id);
            d.close();
            toast('Bill moved to the recycle bin. Stock updated.');
          });
      },
      cancel: async (btn) => {
        const n = b.lines.reduce((a, l) => a + l.qty - total(l.ret), 0);
        if (
          await confirmDlg(
            `Cancel bill ${b.billNo}?`,
            `${pairs(n)} will go back to the inventory.${b.paid > 0 ? ` ${rs(b.paid)} was received and will show as a refund to give.` : ''} This can't be undone.`,
            'Cancel bill',
            true,
          )
        )
          busy(btn, async () => {
            await putBack(b.id, null);
            toast('Bill cancelled. Stock is back.');
          });
      },
    };
    $$('[data-a]', d).forEach(
      (q) =>
        (q.onclick = () => {
          try {
            const r = act[q.dataset.a](q);
            r?.catch?.((e) => toast(friendly(e), true));
          } catch (e) {
            toast(friendly(e), true);
          }
        }),
    );
    // Admins only: delete a payment typed by mistake. The bill redraws by itself afterwards.
    $$('[data-dpay]', d).forEach(
      (q) =>
        (q.onclick = async () => {
          const i = +q.dataset.dpay,
            p = b.payments[i],
            paid = b.paid - p.amount,
            left = paid > b.net ? `${rs(paid - b.net)} to refund` : `${rs(Math.max(0, b.net - paid))} due`;
          if (
            await confirmDlg(
              `Delete this ${p.amount < 0 ? 'refund' : 'payment'}?`,
              `${rs(Math.abs(p.amount))} ${p.amount < 0 ? 'refunded to' : 'paid by'} ${esc(b.client.name)} on ${dateTime(p.date, p.at)} (${esc(p.mode)}) will be deleted. Bill ${esc(b.billNo)} will then show ${left}.<br><br>After deleting, add the correct payment again.`,
              p.amount < 0 ? 'Delete refund' : 'Delete payment',
              true,
            )
          )
            busy(q, async () => {
              await deletePayment(b.id, i, p);
              toast('Payment deleted');
            });
        }),
    );
  }
}
