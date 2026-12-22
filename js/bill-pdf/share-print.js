// Share on WhatsApp and print.

import { billPdf, pdfName } from './bill-pdf.js';
import { rs } from '../core/helpers.js';
import { toast } from '../components/messages.js';

export async function shareBill(b) {
  const file = new File([billPdf(b).output('blob')], pdfName(b), { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Bill ${b.billNo}` });
    } catch (e) {
      if (e.name !== 'AbortError') throw e;
    }
    return;
  }
  billPdf(b).save(pdfName(b));
  let ph = b.client.phone.replace(/\D/g, '');
  if (ph.length === 10) ph = '91' + ph;
  open(
    `https://wa.me/${ph}?text=${encodeURIComponent(`Bill ${b.billNo}: total ${rs(b.net)}, balance due ${rs(b.due)}`)}`,
    '_blank',
  );
  toast('PDF downloaded. Attach it in the WhatsApp chat.');
}

export function printBill(b) {
  const p = billPdf(b);
  p.autoPrint();
  const url = URL.createObjectURL(p.output('blob'));
  const w = open(url, '_blank');
  if (!w) {
    p.save(pdfName(b));
    toast('PDF downloaded. Open it to print.');
  }
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}
