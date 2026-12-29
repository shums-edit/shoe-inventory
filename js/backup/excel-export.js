// "Download all data": one zip with Inventory, Purchase, Sale and Ledger folders of Excel files.

import { getDocs } from '../../firebase/firebase.js';
import { C } from '../core/database.js';
import { clock, r2, showDate, showTime, sizeText, stop, today, total } from '../core/helpers.js';
import { S } from '../core/state.js';
import { groupName, mfrCodeOf } from '../core/manufacturer.js';
import { billTotals, lineAmount, lineDiscount, miscOf } from '../data/bill-actions.js';
import { buildLedger } from '../data/ledger-data.js';
import { payOf } from '../data/mfr-pay.js';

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
              "Manufacturer's bill no",
              'Paid',
              'Due',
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
              p.billNo || '',
              payOf(p).paid,
              payOf(p).due,
              p.sellPrice || '',
              p.note || '',
              p.byName,
              showTime(p.createdAt),
            ]),
          ],
          ['Price per pair', 'Amount', 'Paid', 'Due', 'Selling price'],
          true,
        ),
      ],
      [
        'Manufacturer payments',
        sheet(
          [
            ['Payment date', 'Time', 'Manufacturer code', 'Manufacturer', 'Amount', 'Paid by', 'Entered by', 'Bills covered'],
            ...L.groups
              .flatMap((g) => g.payments.map((x) => ({ g, x })))
              .sort((a, b) => a.x.date.localeCompare(b.x.date) || a.x.at - b.x.at)
              .map(({ g, x }) => [
                showDate(x.date),
                clock(x.at),
                g.code,
                g.name || g.label,
                x.amount,
                x.mode,
                x.byName,
                x.bills
                  .map(
                    ({ bill, amount }) =>
                      `${bill.billNo || bill.purchases.map((p) => p.code || p.brand || p.colour).join(', ')} (${showDate(bill.date)}): ${amount}`,
                  )
                  .join('; '),
              ]),
          ],
          ['Amount'],
          true,
        ),
      ],
      [
        'Due to manufacturers',
        sheet(
          [
            ['Manufacturer code', 'Manufacturer', 'Bill date', "Manufacturer's bill no", 'Bill amount', 'Paid', 'Due'],
            ...L.groups.flatMap((g) =>
              g.bills
                .filter((b) => b.due > 0)
                .map((b) => [g.code, g.name, showDate(b.date), b.billNo, b.amount, b.paid, b.due]),
            ),
          ],
          ['Bill amount', 'Paid', 'Due'],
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
    const m = billTotals(b),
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
      m.misc,
      miscOf(b).note,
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
        +l.dpp || 0,
        lineDiscount(l),
        r2(lineAmount(l) - lineDiscount(l)),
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
    b.lines.forEach(
      (l) =>
        lineDiscount(l) &&
        discRows.push([
          b.billNo,
          showDate(b.date),
          b.client.name,
          l.code || [l.brand, l.colour].filter(Boolean).join(' '),
          lineDiscount(l),
          `Rs ${l.dpp} per pair`,
        ]),
    );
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
    'Misc charges',
    'Discount',
    'GST',
    'Bill total',
    'Paid',
    'Balance due',
    'To refund',
    'Rate',
    'Amount',
    'Discount per pair',
    'Net amount',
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
              'Misc charges',
              'Misc note',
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
              'Discount per pair',
              'Discount',
              'Net amount',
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

  // ---- Ledger: one file: Manufacturers, Manufacturer bills, Clients, Client bills, Sold by manufacturer, Overall ----
  const t = L.totals,
    shoes = (b) => [...new Set(b.purchases.map((p) => [p.code || p.brand || '', p.colour].filter(Boolean).join(' ')))].join(', ');
  zip.file(
    'Ledger/Ledger.xlsx',
    book([
      [
        'Manufacturers',
        sheet(
          [
            ['Manufacturer code', 'Manufacturer', 'Bills', 'Pairs bought', 'Total bill amount', 'Total paid', 'Total due'],
            ...L.groups.map((g) => [g.code, g.name || g.label, g.bills.length, g.pairs, g.amount, g.paid, g.due]),
          ],
          ['Total bill amount', 'Total paid', 'Total due'],
          true,
        ),
      ],
      [
        'Manufacturer bills',
        sheet(
          [
            ['Manufacturer code', 'Manufacturer', 'Date', "Manufacturer's bill no", 'Shoes', 'Pairs', 'Bill amount', 'Paid', 'Due', 'Payments'],
            ...L.groups.flatMap((g) =>
              g.bills.map((b) => [
                g.code,
                g.name || g.label,
                showDate(b.date),
                b.billNo,
                shoes(b),
                b.pairs,
                b.amount,
                b.paid,
                b.due,
                b.payments.map((x) => `${x.amount} on ${showDate(x.date)} (${x.mode})`).join('; '),
              ]),
            ),
          ],
          ['Bill amount', 'Paid', 'Due'],
          true,
        ),
      ],
      [
        'Clients',
        sheet(
          [
            ['Client', 'Phone', 'Bills', 'Total bill amount', 'Total paid', 'Total due', 'To refund'],
            ...L.clients.map((c) => {
              const s = c.bills.reduce(
                (a, x) => [a[0] + x.amount, a[1] + x.paid, a[2] + x.due, a[3] + x.refund],
                [0, 0, 0, 0],
              );
              return [c.name, c.phone, c.bills.length, ...s.map((v) => Math.round(v * 100) / 100)];
            }),
          ],
          ['Total bill amount', 'Total paid', 'Total due', 'To refund'],
          true,
        ),
      ],
      [
        'Client bills',
        sheet(
          [
            ['Client', 'Phone', 'Date', 'Bill no', 'Status', 'Bill amount', 'Discount', 'Paid', 'Due', 'To refund'],
            ...L.clients.flatMap((c) =>
              c.bills.map((x) => [
                c.name,
                c.phone,
                showDate(x.date),
                x.billNo,
                x.cancelled ? 'Cancelled' : 'Active',
                x.amount,
                x.discount,
                x.paid,
                x.due,
                x.refund,
              ]),
            ),
          ],
          ['Bill amount', 'Discount', 'Paid', 'Due', 'To refund'],
          true,
        ),
      ],
      [
        'Sold by manufacturer',
        sheet(
          [
            ['Manufacturer', 'Client', 'Date', 'Bill no', 'Shoe', 'Code', 'Pairs', 'Amount'],
            ...[...L.sold]
              .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }) || a.date.localeCompare(b.date))
              .map((x) => [
                x.label,
                x.bill.client.name,
                showDate(x.date),
                x.bill.billNo,
                [x.line.brand, x.line.colour, x.line.category].filter(Boolean).join(' · '),
                x.line.code || '',
                x.pairs,
                x.amount,
              ]),
          ],
          ['Amount'],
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
            ['Discount on items', t.codeDiscount],
            ['Discount on all items', t.allDiscount],
            ['Discount (total)', t.discount],
            ['Earned (sold minus discount)', t.earned],
            ['Miscellaneous charges', t.misc],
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
