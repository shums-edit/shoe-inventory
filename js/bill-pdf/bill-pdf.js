// The design of the printed bill.

import { nf2, showDate, stop, total } from '../core/helpers.js';
import { S } from '../core/state.js';

import { billTotals, miscOf } from '../data/bill-actions.js';
import { billRows } from '../data/bill-rows.js';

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
  let y = 20;
  const x = b.status === 'cancelled',
    m = billTotals(b),
    misc = miscOf(b);
  p.setTextColor(...INK)
    .setFont('helvetica', 'bold')
    .setFontSize(20);
  p.text(b.gst.on ? 'TAX INVOICE' : 'INVOICE', 14, y);
  p.setFont('helvetica', 'normal').setFontSize(10);
  p.text([`No: ${b.billNo}`, `Date: ${showDate(b.date)}`], R, 15, { align: 'right' });
  y += 8;
  if (s.shopName) {
    p.setFont('helvetica', 'bold').setFontSize(12);
    const name = p.splitTextToSize(s.shopName, 115);
    p.text(name, 14, y);
    y += name.length * 5.5;
    p.setFont('helvetica', 'normal').setFontSize(10);
  }
  for (const t of [
    s.address,
    s.phone && `Phone: ${s.phone}`,
    b.gst.on && s.gstin && `GSTIN: ${s.gstin}`,
  ].filter(Boolean)) {
    const l = p.splitTextToSize(t, 115);
    p.text(l, 14, y);
    y += l.length * 5;
  }
  y = Math.max(y, 30);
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
    styles: { fontSize: 8.8, cellPadding: 2, textColor: INK, lineColor: [190, 200, 212] },
    headStyles: { fillColor: [2, 41, 168], textColor: 255 },
    margin: { left: 14, right: 14 },
    columnStyles: {
      0: { cellWidth: 7 },
      2: { cellWidth: 20 },
      3: { cellWidth: 18 },
      4: { halign: 'right', cellWidth: 12 },
      5: { halign: 'right', cellWidth: 18 },
      6: { halign: 'right', cellWidth: 22 },
      7: { halign: 'right', cellWidth: 19 },
      8: { halign: 'right', cellWidth: 23 },
    },
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index > 3) d.cell.styles.halign = 'right';
      if (d.column.index === 8 && d.section === 'body') d.cell.styles.fontStyle = 'bold';
    },
    head: [['#', 'Items', 'Code', 'Size', 'Pairs', 'Rate', 'Amount', 'Discount', 'Net amount']],
    body: billRows(b.lines).map((r) => [
      r.n,
      r.first && b.gst.on && s.hsn ? `${r.items}\nHSN ${s.hsn}` : r.items,
      r.code,
      r.size,
      r.pairs,
      money(r.rate),
      money(r.amount),
      r.discount ? money(r.discount) : '-',
      money(r.net),
    ]),
  });
  y = p.lastAutoTable.finalY + 8;
  const rows = [
    ...(m.misc
      ? [['Miscellaneous charges', money(m.misc)], ...(misc.note ? [[misc.note, '', 0, 1]] : [])]
      : []),
    [`Total pairs: ${b.lines.reduce((a, l) => a + l.qty - total(l.ret), 0)}`, money(m.sub)],
    ...(m.itemDisc ? [['Discount on items', '- ' + money(m.itemDisc)]] : []),
    ...(m.applied.length
      ? [
          ...m.applied.flatMap((d) => [
            [`Discount (${d.target === 'all' ? 'all items' : d.target})`, '- ' + money(d.amount)],
            ...(d.note ? [[d.note, '', 0, 1]] : []),
          ]),
        ]
      : []),
    ...(b.gst.on && (m.disc || m.misc) ? [['Taxable amount', money(m.taxable)]] : []),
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
  // Terms and conditions at the bottom of the page (from Admin > Settings).
  const terms = String(s.terms ?? '')
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean);
  if (terms.length) {
    p.setFontSize(8.5);
    const lines = terms.flatMap((t, i) => p.splitTextToSize(`${i + 1}. ${t}`, 182));
    let ty = Math.max(y + 12, 287 - 6 - lines.length * 4);
    if (ty + 6 + lines.length * 4 > 290) {
      p.addPage();
      ty = 20;
    }
    p.setDrawColor(200).line(14, ty - 4, R, ty - 4);
    p.setFont('helvetica', 'bold')
      .setFontSize(9)
      .setTextColor(...INK)
      .text('Terms & Conditions', 14, ty);
    p.setFont('helvetica', 'normal')
      .setFontSize(8.5)
      .setTextColor(70, 80, 95)
      .text(lines, 14, ty + 5);
    p.setTextColor(...INK);
  }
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
