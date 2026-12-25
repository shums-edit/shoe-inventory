// The design of the printed bill.

import { nf2, r2, showDate, sizeText, stop, total } from '../core/helpers.js';
import { S, shopName } from '../core/state.js';

// The logo is loaded once when the app opens, so bills can be made straight away.
let logo = null;
fetch(new URL('../../assets/logo-band.jpg', import.meta.url))
  .then((r) => (r.ok ? r.blob() : null))
  .then(
    (b) =>
      b &&
      new Promise((ok) => {
        const f = new FileReader();
        f.onload = () => ok((logo = f.result));
        f.readAsDataURL(b);
      }),
  )
  .catch(() => {});
import { billMath, discOf } from '../data/bill-actions.js';

export const pdfName = (b) => `Bill ${b.billNo} ${b.client.name}`.replace(/[^\w .-]+/g, '-') + '.pdf';

export function billPdf(b) {
  if (!window.jspdf?.jsPDF?.API?.autoTable)
    stop('The PDF tool has not loaded yet. Check the internet and try again.');
  const p = new window.jspdf.jsPDF(),
    s = S.settings,
    W = 210,
    R = W - 14,
    INK = [20, 38, 61],
    money = (n) => (n < 0 ? '-' : '') + nf2.format(Math.abs(n));
  let y = 14;
  const x = b.status === 'cancelled',
    m = billMath(b.lines, b.gst, discOf(b));
  if (logo) {
    p.addImage(logo, 'JPEG', 14, 10, 66, 13.9);
    y = 31;
  }
  p.setTextColor(...INK)
    .setFont('helvetica', 'bold')
    .setFontSize(13);
  p.text(b.gst.on ? 'TAX INVOICE' : 'BILL', R, 15, { align: 'right' });
  p.setFont('helvetica', 'normal').setFontSize(10);
  p.text([`No: ${b.billNo}`, `Date: ${showDate(b.date)}`], R, 21, { align: 'right' });
  p.setFont('helvetica', 'bold').setFontSize(logo ? 12 : 18);
  const name = p.splitTextToSize(shopName(), 115);
  p.text(name, 14, y);
  p.setFont('helvetica', 'normal').setFontSize(10);
  y += name.length * (logo ? 5.5 : 7);
  for (const t of [
    s.address,
    s.phone && `Phone: ${s.phone}`,
    b.gst.on && s.gstin && `GSTIN: ${s.gstin}`,
  ].filter(Boolean)) {
    const l = p.splitTextToSize(t, 115);
    p.text(l, 14, y);
    y += l.length * 5;
  }
  y = Math.max(y, logo ? 40 : 34);
  p.setDrawColor(150).line(14, y, R, y);
  y += 7;
  p.setFont('helvetica', 'bold').text('Bill to', 14, y);
  y += 5.5;
  p.setFontSize(12).text(p.splitTextToSize(b.client.name, 180), 14, y);
  y += 5.5;
  p.setFont('helvetica', 'normal').setFontSize(10);
  for (const t of [
    b.client.address,
    b.client.phone && `Phone: ${b.client.phone}`,
    b.client.gstin && `GSTIN: ${b.client.gstin}`,
  ].filter(Boolean)) {
    const l = p.splitTextToSize(t, 180);
    p.text(l, 14, y);
    y += l.length * 5;
  }
  p.autoTable({
    startY: y + 2,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 2.2, textColor: INK, lineColor: [190, 200, 212] },
    headStyles: { fillColor: [2, 41, 168], textColor: 255 },
    margin: { left: 14, right: 14 },
    columnStyles: {
      0: { cellWidth: 8 },
      2: { cellWidth: 22 },
      4: { halign: 'right', cellWidth: 14 },
      5: { halign: 'right', cellWidth: 22 },
      6: { halign: 'right', cellWidth: 26 },
    },
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index > 3) d.cell.styles.halign = 'right';
    },
    head: [['#', 'Shoe', 'Code', 'Size: pairs', 'Pairs', 'Rate (Rs.)', 'Amount (Rs.)']],
    body: b.lines.map((l, i) => [
      i + 1,
      `${l.brand || '-'}\n${l.colour}${l.category ? ', ' + l.category : ''}${b.gst.on && s.hsn ? '\nHSN ' + s.hsn : ''}`,
      l.code || '',
      sizeText(l.sizes) + (total(l.ret) ? `\nReturned: ${sizeText(l.ret)}` : ''),
      l.qty - total(l.ret),
      money(l.rate),
      money(r2((l.qty - total(l.ret)) * l.rate)),
    ]),
  });
  y = p.lastAutoTable.finalY + 8;
  const rows = [
    [`Total pairs: ${b.lines.reduce((a, l) => a + l.qty - total(l.ret), 0)}`, money(m.sub)],
    ...(m.disc
      ? [
          ...m.applied.flatMap((d) => [
            [`Discount (${d.target === 'all' ? 'all items' : d.target})`, '- ' + money(d.amount)],
            ...(d.note ? [[d.note, '', 0, 1]] : []),
          ]),
          ...(b.gst.on ? [['Taxable amount', money(m.taxable)]] : []),
        ]
      : []),
    ...(b.gst.on
      ? b.gst.inter
        ? [[`IGST ${b.gst.rate}%`, money(m.tax)]]
        : [
            [`CGST ${b.gst.rate / 2}%`, money(m.half)],
            [`SGST ${b.gst.rate / 2}%`, money(m.half)],
          ]
      : []),
    ['Total', 'Rs. ' + money(m.net), 1],
    ['Paid', money(b.paid)],
    ...(b.refund > 0
      ? [['To refund', 'Rs. ' + money(b.refund), 1]]
      : [['Balance due', 'Rs. ' + money(b.due), 1]]),
  ];
  if (y + rows.length * 6.5 + 26 > 285) {
    p.addPage();
    y = 20;
  }
  for (const [a, v, big, note] of rows) {
    if (note) {
      const l = p.splitTextToSize(a, R - 122);
      p.setFont('helvetica', 'italic').setFontSize(8.5).setTextColor(90, 100, 115);
      p.text(l, 122, y - 2);
      p.setTextColor(...INK);
      y += l.length * 3.8 + 1.5;
      continue;
    }
    p.setFont('helvetica', big ? 'bold' : 'normal').setFontSize(big ? 11.5 : 10);
    p.text(a, 122, y);
    p.text(v, R, y, { align: 'right' });
    y += 6.5;
  }
  y += 14;
  p.setFont('helvetica', 'normal').setFontSize(10);
  if (s.note) p.text(p.splitTextToSize(s.note, 95), 14, y);
  p.line(R - 50, y - 4, R, y - 4);
  p.text('Signature', R - 25, y + 1, { align: 'center' });
  if (x)
    for (let i = 1; i <= p.getNumberOfPages(); i++) {
      p.setPage(i)
        .setTextColor(179, 38, 30)
        .setFont('helvetica', 'bold')
        .setFontSize(40)
        .text('CANCELLED', 105, 150, { align: 'center', angle: 25 });
    }
  return p;
}
