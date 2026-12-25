// "Download all data": one zip with Inventory, Purchase, Sale and Ledger folders of Excel files.

import { getDocs } from '../../firebase/firebase.js';
import { C } from '../core/database.js';
import { r2, showDate, showTime, sizeText, stop, today, total } from '../core/helpers.js';
import { S } from '../core/state.js';
import { groupLabel, groupName, mfrCodeOf } from '../core/manufacturer.js';
import { billMath, discOf } from '../data/bill-actions.js';
import { buildLedger } from '../data/ledger-data.js';

const RUPEE = '"₹"#,##0.00';

// rows: first row is the header. money: header names that hold rupees.
function sheet(rows, money = [], filter = false) {
  const X = window.XLSX,
    ws = X.utils.aoa_to_sheet(rows),
    head = rows[0];
  head.forEach((h, c) => {
    if (!money.includes(h)) return;
    for (let r = 1; r < rows.length; r++) {
      const cell = ws[X.utils.encode_cell({ r, c })];
      if (cell && cell.t === 'n') cell.z = RUPEE;
    }
  });
  ws['!cols'] = head.map((h, c) => ({
    wch: Math.min(
      48,
      Math.max(String(h).length + 2, ...rows.slice(1, 300).map((r) => String(r[c] ?? '').length + 2)),
    ),
  }));
  if (filter && ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
  return ws;
}
function book(sheets) {
  const X = window.XLSX,
    wb = X.utils.book_new();
  for (const [name, ws] of sheets) X.utils.book_append_sheet(wb, ws, name);
  return X.write(wb, { type: 'array', bookType: 'xlsx' });
}

export async function downloadAllData() {
  if (!window.XLSX || !window.JSZip)
    stop('The Excel tool has not loaded yet. Check the internet and try again.');
  const [ps, ss] = await Promise.all([getDocs(C('purchases')), getDocs(C('sales'))]);
  const purchases = ps.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    sales = ss.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.billSeq || 0) - (b.billSeq || 0)),
    L = buildLedger(purchases, sales),
    zip = new window.JSZip(),
    mcode = (x) => x.mfrCode || mfrCodeOf(x.code);

  // ---- Inventory ----
  const items = S.items.filter((i) => i.purchased > 0);
  zip.file(
    'Inventory/Inventory.xlsx',
    book([
      [
        'Inventory',
        sheet(
          [
            [
              'Category',
              'Manufacturer code',
              'Manufacturer',
              'Brand',
              'Code',
              'Colour',
              'Pairs left',
              'Pairs by size',
              'Purchased',
              'Sold',
              'Last cost',
              'Selling price',
            ],
            ...items.map((i) => [
              i.category || '',
              mcode(i),
              groupName(i),
              i.brand || '',
              i.code || '',
              i.colour,
              i.total,
              sizeText(i.sizes),
              i.purchased,
              i.sold,
              i.lastCost,
              i.sellPrice || '',
            ]),
          ],
          ['Last cost', 'Selling price'],
          true,
        ),
      ],
    ]),
  );

  // ---- Purchase ----
  zip.file(
    'Purchase/Purchases.xlsx',
    book([
      [
        'Purchases',
        sheet(
          [
            [
              'Purchase date',
              'Category',
              'Manufacturer code',
              'Manufacturer',
              'Brand',
              'Code',
              'Colour',
              'Sizes',
              'Pairs',
              'Price per pair',
              'Amount',
              'Selling price',
              'Note',
              'Entered by',
              'Entered on',
            ],
            ...purchases.map((p) => [
              showDate(p.date),
              p.category || '',
              mcode(p),
              groupName(p),
              p.brand || '',
              p.code || '',
              p.colour,
              sizeText(p.sizes),
              p.qty,
              p.price,
              p.amount,
              p.sellPrice || '',
              p.note || '',
              p.byName,
              showTime(p.createdAt),
            ]),
          ],
          ['Price per pair', 'Amount', 'Selling price'],
          true,
        ),
      ],
    ]),
  );
  zip.file(
    'Purchase/Manufacturers.xlsx',
    book([
      [
        'Manufacturers',
        sheet(
          [['Manufacturer code', 'Manufacturer'], ...S.manufacturers.map((m) => [m.code, m.name || ''])],
          [],
          true,
        ),
      ],
    ]),
  );

  // ---- Sale ----
  const billRows = [],
    itemRows = [],
    payRows = [],
    dueRows = [],
    discRows = [];
  for (const b of sales) {
    const m = billMath(b.lines, b.gst, discOf(b)),
      cancelled = b.status === 'cancelled';
    billRows.push([
      b.billNo,
      showDate(b.date),
      b.client.name,
      b.client.phone || '',
      b.client.address || '',
      b.client.gstin || '',
      cancelled ? 'Cancelled' : 'Active',
      b.qty,
      m.sub,
      m.disc,
      m.tax,
      cancelled ? 0 : b.net,
      b.paid,
      b.due,
      b.refund,
      b.byName,
    ]);
    b.lines.forEach((l) =>
      itemRows.push([
        b.billNo,
        showDate(b.date),
        b.client.name,
        mcode(l),
        groupName(l),
        l.code || '',
        l.brand || '',
        l.colour,
        l.category || '',
        sizeText(l.sizes),
        l.qty,
        total(l.ret),
        l.rate,
        r2((l.qty - total(l.ret)) * l.rate),
        cancelled ? 'Cancelled' : 'Active',
      ]),
    );
    b.payments.forEach((p) =>
      payRows.push([
        b.billNo,
        b.client.name,
        showDate(p.date),
        p.mode,
        Math.abs(p.amount),
        p.amount < 0 ? 'Refund' : 'Payment',
        p.byName,
      ]),
    );
    if (!cancelled && b.due > 0)
      dueRows.push([b.client.name, b.billNo, showDate(b.date), b.net, b.paid, b.due]);
    m.applied.forEach((d) =>
      discRows.push([
        b.billNo,
        showDate(b.date),
        b.client.name,
        d.target === 'all' ? 'All items' : d.target,
        d.amount,
        d.note || '',
      ]),
    );
  }
  dueRows.sort((a, b) => a[0].localeCompare(b[0]));
  const money = [
    'Shoes total',
    'Discount',
    'GST',
    'Bill total',
    'Paid',
    'Balance due',
    'To refund',
    'Rate',
    'Amount',
    'Due',
  ];
  zip.file(
    'Sale/Bills.xlsx',
    book([
      [
        'Bills',
        sheet(
          [
            [
              'Bill no',
              'Bill date',
              'Client',
              'Phone',
              'Address',
              'Client GSTIN',
              'Status',
              'Pairs',
              'Shoes total',
              'Discount',
              'GST',
              'Bill total',
              'Paid',
              'Balance due',
              'To refund',
              'Made by',
            ],
            ...billRows,
          ],
          money,
          true,
        ),
      ],
    ]),
  );
  zip.file(
    'Sale/Bill items.xlsx',
    book([
      [
        'Bill items',
        sheet(
          [
            [
              'Bill no',
              'Bill date',
              'Client',
              'Manufacturer code',
              'Manufacturer',
              'Code',
              'Brand',
              'Colour',
              'Category',
              'Sizes',
              'Pairs sold',
              'Pairs returned',
              'Rate',
              'Amount',
              'Status',
            ],
            ...itemRows,
          ],
          money,
          true,
        ),
      ],
    ]),
  );
  zip.file(
    'Sale/Payments.xlsx',
    book([
      [
        'Payments',
        sheet(
          [['Bill no', 'Client', 'Date', 'Paid by', 'Amount', 'Type', 'Recorded by'], ...payRows],
          money,
          true,
        ),
      ],
    ]),
  );
  zip.file(
    'Sale/Dues.xlsx',
    book([
      [
        'Dues',
        sheet([['Client', 'Bill no', 'Bill date', 'Bill total', 'Paid', 'Due'], ...dueRows], money, true),
      ],
    ]),
  );
  zip.file(
    'Sale/Discounts.xlsx',
    book([
      [
        'Discounts',
        sheet(
          [['Bill no', 'Bill date', 'Client', 'Discount on', 'Amount', 'Remark'], ...discRows],
          money,
          true,
        ),
      ],
    ]),
  );

  // ---- Ledger: one file, three sheets ----
  const t = L.totals,
    detail = [];
  for (const g of L.groups) {
    g.purchases.forEach((p) =>
      detail.push([
        p.date,
        showDate(p.date),
        'Purchase',
        g.code,
        g.name,
        '',
        '',
        p.code || p.brand || '',
        `${p.colour} · ${sizeText(p.sizes)}`,
        p.qty,
        p.amount,
        '',
        '',
        '',
      ]),
    );
    g.sales.forEach((x) =>
      detail.push([
        x.bill.date,
        showDate(x.bill.date),
        'Sale',
        g.code,
        g.name,
        x.bill.billNo,
        x.bill.client.name,
        x.codes.join(', '),
        '',
        x.pairs,
        x.billed,
        x.discount,
        x.paid,
        x.due,
      ]),
    );
  }
  detail.sort((a, b) => a[0].localeCompare(b[0]));
  zip.file(
    'Ledger/Ledger.xlsx',
    book([
      [
        'Summary',
        sheet(
          [
            [
              'Manufacturer code',
              'Manufacturer',
              'Invested',
              'Pairs bought',
              'Sold (before discount)',
              'Discount on its codes',
              'Received',
              'Due',
              'Pairs sold',
              'Pairs in stock',
            ],
            ...L.groups.map((g) => [
              g.code,
              g.name || (g.code ? '' : groupLabel({})),
              g.invested,
              g.pairsBought,
              g.billed,
              g.discount,
              g.paid,
              g.due,
              g.pairsSold,
              g.stock,
            ]),
          ],
          ['Invested', 'Sold (before discount)', 'Discount on its codes', 'Received', 'Due'],
          true,
        ),
      ],
      [
        'Details',
        sheet(
          [
            [
              'Date',
              'Type',
              'Manufacturer code',
              'Manufacturer',
              'Bill no',
              'Client',
              'Code',
              'Colour and sizes',
              'Pairs',
              'Amount',
              'Discount',
              'Paid',
              'Due',
            ],
            ...detail.map((r) => r.slice(1)),
          ],
          ['Amount', 'Discount', 'Paid', 'Due'],
          true,
        ),
      ],
      [
        'Overall',
        sheet(
          [
            ['Figure', 'Amount'],
            ['Invested (all purchases)', t.invested],
            ['Sold (bills before discount)', t.sold],
            ['Discount on codes', t.codeDiscount],
            ['Discount on all items', t.allDiscount],
            ['Discount (total)', t.discount],
            ['Earned (sold minus discount)', t.earned],
          ],
          ['Amount'],
        ),
      ],
    ]),
  );

  const blob = await zip.generateAsync({ type: 'blob' }),
    a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Nine-Inches-data-${today()}.zip`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
