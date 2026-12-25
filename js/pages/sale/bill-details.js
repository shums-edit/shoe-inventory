// One saved bill, with its buttons.

import { confirmDlg, openDlg } from '../../components/dialog.js';
import { onSnapshot } from '../../../firebase/firebase.js';
import { D } from '../../core/database.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { billMath, putBack } from '../../data/bill-actions.js';
import { $, $$, esc, pairs, r2, rs, shoe, showDate, sizeText, total } from '../../core/helpers.js';
import { sumRows } from './new-bill.js';
import { isAdmin } from '../../core/state.js';
import { printBill, shareBill } from '../../bill-pdf/share-print.js';
import { billPdf, pdfName } from '../../bill-pdf/bill-pdf.js';
import { payDlg } from './payment.js';
import { returnDlg } from './return-shoes.js';
import { discountDlg } from './edit-discount.js';
import { binBill } from '../../data/bin-actions.js';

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
      m = billMath(b.lines, b.gst, b.discount);
    $('.body', d).innerHTML =
      `<h2>Bill ${esc(b.billNo)} ${x ? '<span class="pill bad">Cancelled</span>' : ''}</h2><p><b>${esc(b.client.name)}</b>${b.client.phone ? ' · ' + esc(b.client.phone) : ''}</p><p class="muted small">${showDate(b.date)}, made by ${esc(b.byName)}${x ? `. Cancelled by ${esc(b.cancelledBy)}` : ''}</p>
      <div style="margin:12px 0">${b.lines.map((l) => `<div class="li" style="padding-inline:0"><b>${esc(shoe(l))}</b><span class="side num">${rs(r2(l.qty * l.rate))}</span><span class="small muted">Sizes ${esc(sizeText(l.sizes))}</span><span class="small muted num right">${pairs(l.qty)} at ${rs(l.rate)}</span>${total(l.ret) ? `<span class="small bad full">Returned: ${esc(sizeText(l.ret))}</span>` : ''}</div>`).join('')}</div>
      <div class="sum">${x ? `<span>Bill was</span><span class="right num">${rs(b.gross)}</span>` : sumRows(b.lines, b.gst, m, b.discountNote) + `<b>Bill total</b><b class="right num big">${rs(b.net)}</b>`}<span>Paid</span><span class="right num">${rs(b.paid)}</span>${b.refund > 0 ? `<b class="bad">To refund to client</b><b class="right num bad">${rs(b.refund)}</b>` : `<b>Balance due</b><b class="right num">${rs(b.due)}</b>`}</div>
      ${b.payments.length ? `<p style="margin-top:14px;font-weight:700">Payments</p>${b.payments.map((p) => `<div class="row small" style="justify-content:space-between"><span>${showDate(p.date)}, ${p.amount < 0 ? 'refund, ' : ''}${esc(p.mode)}, by ${esc(p.byName)}</span><span class="num">${rs(p.amount)}</span></div>`).join('')}` : ''}
      <div class="actions"><button class="btn go" data-a="share">Share on WhatsApp</button><button class="btn" data-a="print">Print</button><button class="btn" data-a="pdf">Download PDF</button></div>
      <div class="actions">${b.due > 0 ? '<button class="btn" data-a="pay">Add payment</button>' : ''}${isAdmin() ? `${b.refund > 0 ? '<button class="btn" data-a="refund">Record refund</button>' : ''}${!x ? `<button class="btn" data-a="disc">${b.discount ? 'Change discount' : 'Add discount'}</button>` : ''}${!x && b.net > 0 ? '<button class="btn" data-a="ret">Return shoes</button>' : ''}${!x ? '<button class="btn danger" data-a="cancel">Cancel bill</button>' : ''}` : ''}<button class="btn danger" data-a="del">Delete bill</button></div>`;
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
  }
}
