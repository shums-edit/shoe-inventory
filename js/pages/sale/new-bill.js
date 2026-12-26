// New bill: pick shoes from stock, client, payment.

import { D } from '../../core/database.js';
import {
  $,
  $$,
  clean,
  esc,
  key,
  nf,
  pairs,
  plain,
  r2,
  rs,
  shoe,
  today,
  total,
} from '../../core/helpers.js';
import { S, liveItems, orderSizes } from '../../core/state.js';
import { groupKey, groupLabel, groupName, mfrCodeOf } from '../../core/manufacturer.js';
import { discountRows } from '../../components/discount-rows.js';
import { combo } from '../../components/pick-list.js';
import { balance, billMath, saveBill } from '../../data/bill-actions.js';
import { billRows, itemsText } from '../../data/bill-rows.js';
import { readSizes, sizeInputs } from '../../components/size-boxes.js';
import { busy, toast } from '../../components/messages.js';
import { go } from '../layout.js';
import { billDlg } from './bill-details.js';

export let bill, pick;

export function resetBill() {
  bill = {
    ref: null,
    lines: [],
    client: { name: '', phone: '', address: '', gstin: '' },
    date: '',
    paid: '',
    mode: 'Cash',
    discounts: [],
    misc: { amount: '', note: '' },
    gstRate: null,
    inter: false,
  };
  pick = { group: null, code: null };
}

let discRows;

// Shoes in stock, grouped by manufacturer, then by code. Each code can have several colours.
const groups = () => {
  const m = new Map();
  for (const i of liveItems()) {
    const k = groupKey(i);
    if (!m.has(k)) m.set(k, { id: k, label: groupLabel(i), code: i.mfrCode || mfrCodeOf(i.code), items: [] });
    m.get(k).items.push(i);
  }
  return [...m.values()];
};
// One choice per code; shoes saved without a code are listed one by one.
const codeKey = (i) => (i.code ? 'c:' + key(i.code) : 'i:' + i.id);
const variants = () => liveItems().filter((i) => groupKey(i) === pick.group && codeKey(i) === pick.code);
const variantLabel = (i) => [i.brand, i.colour, i.category].filter(Boolean).join(' · ');

export function newBill(b) {
  bill.ref ||= D('sales');
  bill.date ||= today();
  bill.gstRate ??= S.settings.gstRate;
  const c = bill.client,
    gst = S.settings.gstOn;
  b.innerHTML = `<div class="two"><div><section class="panel"><h2>Add shoes</h2><div class="grid"><div class="f"><span>Manufacturer</span><div id="pMfr" data-label="Manufacturer"></div></div><div class="f"><span>Code</span><div id="pCode" data-label="Code"></div></div></div><div id="pSizes"></div></section>
    <section class="panel"><h2>This bill</h2><div id="cart"></div><div class="sum" id="billSum" style="margin-top:14px"></div></section></div>
    <form class="panel" id="billForm" novalidate><h2>Client and payment</h2><div class="grid"><label class="f"><span>Client name</span><input name="name" maxlength="60" list="clients" autocomplete="off" value="${esc(c.name)}"><datalist id="clients">${S.clients.map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist></label>
    <label class="f"><span>Phone <i>(optional)</i></span><input name="phone" type="tel" maxlength="20" value="${esc(c.phone)}"></label><label class="f"><span>Address <i>(optional)</i></span><input name="address" maxlength="120" value="${esc(c.address)}"></label>
    ${
      gst
        ? `<label class="f"><span>Client GSTIN <i>(optional)</i></span><input name="gstin" maxlength="15" value="${esc(c.gstin)}"></label><label class="f"><span>GST %</span><input name="gstRate" data-money inputmode="decimal" value="${bill.gstRate}"></label>
    <label class="f"><span>Client is in</span><select name="inter"><option value="">Same state (CGST + SGST)</option><option value="1" ${bill.inter ? 'selected' : ''}>Another state (IGST)</option></select></label>`
        : ''
    }
    <label class="f"><span>Bill date</span><input name="date" type="date" max="${today()}" value="${bill.date}"></label></div>
    <h3 style="margin:16px 0 6px;font:700 19px/1.2 var(--cond)">Miscellaneous charges <span class="muted" style="font:500 14px Barlow,sans-serif">(optional)</span></h3>
    <div class="grid"><label class="f"><span>Amount (₹)</span><input name="miscAmt" data-money inputmode="decimal" placeholder="0" value="${esc(bill.misc.amount)}"></label><label class="f"><span>Note</span><input name="miscNote" maxlength="80" placeholder="For example: plastic bags, boxes" value="${esc(bill.misc.note)}"></label></div>
    <h3 style="margin:16px 0 6px;font:700 19px/1.2 var(--cond)">Discount <span class="muted" style="font:500 14px Barlow,sans-serif">(optional)</span></h3><div id="discRows"></div>
    <div class="sum" style="margin:16px 0"><b>Bill total</b><b class="right num big" id="billNet"></b></div>
    <div class="grid"><label class="f"><span>Paid now (₹)</span><input name="paid" data-money inputmode="decimal" placeholder="0" value="${esc(bill.paid)}"></label><label class="f"><span>Paid by</span><select name="mode">${['Cash', 'UPI', 'Bank', 'Cheque'].map((x) => `<option ${x === bill.mode ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <p style="margin-top:8px"><button type="button" class="link" id="fullPaid">Paid in full</button></p><div class="sum" style="margin:10px 0"><span>Balance due</span><b class="right num big" id="billDue"></b></div>
    <div class="err" role="alert" id="billErr" style="margin-bottom:8px"></div><button class="btn go wide">Save bill</button></form></div>`;
  const f = $('#billForm');
  pick = { group: null, code: null };
  pick.mfr = combo($('#pMfr'), {
    placeholder: 'Search manufacturer or code',
    options: () =>
      groups()
        .map((g) => {
          const n = g.items.reduce((a, i) => a + i.total, 0);
          return {
            id: g.id,
            label: g.label,
            search: [g.code, ...g.items.map((i) => i.code), ...g.items.map((i) => i.brand)].filter(Boolean),
            sub: n ? pairs(n) : 'Finished',
            off: !n,
          };
        })
        .sort(
          (a, c) =>
            a.off - c.off ||
            (a.id === 'none') - (c.id === 'none') ||
            a.label.localeCompare(c.label, 'en', { numeric: true }),
        ),
    onPick: (o) => {
      if (o.id !== pick.group) {
        pick.group = o.id;
        pick.code = null;
        pick.codeBox.set('');
        drawPick();
      }
      pick.codeBox.input.disabled = false;
      pick.codeBox.input.placeholder = 'Search code';
      pick.codeBox.input.focus();
    },
  });
  pick.codeBox = combo($('#pCode'), {
    placeholder: 'Pick a manufacturer first',
    options: () => {
      const m = new Map();
      for (const i of liveItems().filter((i) => groupKey(i) === pick.group)) {
        const k = codeKey(i);
        if (!m.has(k)) m.set(k, { id: k, label: i.code || shoe(i), items: [] });
        m.get(k).items.push(i);
      }
      return [...m.values()]
        .map((o) => {
          const n = o.items.reduce((a, i) => a + i.total, 0);
          return {
            id: o.id,
            label: o.label,
            search: o.items.flatMap((i) => [i.brand, i.colour, i.category]).filter(Boolean),
            sub: n ? `${pairs(n)}${o.items.length > 1 ? `, ${o.items.length} colours` : ''}` : 'Finished',
            off: !n,
          };
        })
        .sort((a, c) => a.off - c.off || a.label.localeCompare(c.label, 'en', { numeric: true }));
    },
    onPick: (o) => {
      pick.code = o.id;
      drawPick();
    },
  });
  pick.codeBox.input.disabled = true;
  discRows = discountRows($('#discRows'), {
    lines: () => bill.lines,
    start: bill.discounts,
    changed: () => {
      bill.discounts = discRows.raw();
      $('#billErr').textContent = '';
      drawSum();
    },
  });
  f.oninput = (e) => {
    if (e.target.closest('#discRows')) return;
    if (e.target.name === 'name') {
      const x = S.clients.find((x) => x.id === key(f.name.value));
      if (x && clean(f.name.value) === x.name) {
        f.phone.value = x.phone || '';
        f.address.value = x.address || '';
        if (f.gstin) f.gstin.value = x.gstin || '';
      }
    }
    $('#billErr').textContent = '';
    keepBill();
    drawSum();
  };
  $('#fullPaid').onclick = () => {
    f.paid.value = bill.lines.length
      ? billMath(bill.lines, billGst(), discRows.list(), +bill.misc.amount || 0).net
      : '';
    keepBill();
    drawSum();
  };
  f.onsubmit = submitBill;
  drawPick();
  drawCart();
  drawSum();
}

export function keepBill() {
  const f = $('#billForm');
  Object.assign(bill, {
    client: {
      name: f.name.value,
      phone: f.phone.value,
      address: f.address.value,
      gstin: f.gstin?.value || '',
    },
    date: f.date.value,
    paid: f.paid.value,
    mode: f.mode.value,
    misc: { amount: f.miscAmt.value, note: f.miscNote.value },
  });
  if (f.gstRate) {
    bill.gstRate = f.gstRate.value;
    bill.inter = !!f.inter.value;
  }
}

export const billGst = () =>
  S.settings.gstOn
    ? { on: true, rate: +bill.gstRate || 0, inter: bill.inter }
    : { on: false, rate: 0, inter: false };

// After a code is picked: one row of size boxes per colour, filled in if already in the bill.
export function drawPick() {
  const box = $('#pSizes');
  if (!box) return;
  const vs = pick.code ? variants() : [];
  if (!vs.length) {
    box.innerHTML = '';
    return;
  }
  const inBill = vs.some((i) => bill.lines.some((l) => l.itemId === i.id));
  box.innerHTML =
    vs
      .map((i) => {
        const ln = bill.lines.find((l) => l.itemId === i.id);
        return `<div class="variant" data-item="${esc(i.id)}"><p class="vhead"><b>${esc(i.code || shoe(i))}</b> · ${esc(variantLabel(i))}</p><div class="ladder">${sizeInputs(orderSizes(i.category, Object.keys(i.sizes)), ln?.sizes || {}, true)}</div>
      <div class="vrate"><label class="f"><span>Selling price per pair (₹)</span><input data-rate data-money inputmode="decimal" autocomplete="off" value="${ln?.rate || i.sellPrice || i.lastRate || ''}"></label><span class="small muted num" data-vtot></span></div></div>`;
      })
      .join('') +
    `<div class="err" role="alert" id="pErr"></div><button class="btn go" id="pAdd" type="button" style="margin-top:12px">${inBill ? 'Update items in bill' : '+ Add item'}</button>`;
  box.oninput = checkPick;
  checkPick();
  $('#pAdd').onclick = () => {
    const err = $('#pErr');
    if (checkPick()) return;
    const got = $$('[data-item]', box).map((r) => ({
      it: S.items.find((i) => i.id === r.dataset.item),
      sizes: readSizes(r),
      rate: r2(+$('[data-rate]', r).value || 0),
    }));
    if (!got.some((g) => total(g.sizes))) return (err.textContent = 'Enter the pairs for at least one size.');
    const noRate = got.find((g) => total(g.sizes) && !(g.rate > 0));
    if (noRate) return (err.textContent = `Enter the selling price for ${variantLabel(noRate.it)}.`);
    // Replace this code's lines in the bill, keeping their place.
    const ids = got.map((g) => g.it.id),
      at = bill.lines.findIndex((l) => ids.includes(l.itemId)),
      fresh = got
        .filter((g) => total(g.sizes))
        .map(({ it, sizes, rate }) => ({
          itemId: it.id,
          category: it.category || '',
          brand: it.brand,
          code: it.code,
          colour: it.colour,
          mfrCode: it.mfrCode || mfrCodeOf(it.code),
          manufacturer: groupName(it),
          sizes,
          qty: total(sizes),
          rate,
          ret: {},
        }));
    bill.lines = bill.lines.filter((l) => !ids.includes(l.itemId));
    bill.lines.splice(at < 0 ? bill.lines.length : at, 0, ...fresh);
    pick.code = null;
    pick.group = null;
    pick.mfr.set('');
    pick.codeBox.set('');
    pick.codeBox.input.disabled = true;
    pick.codeBox.input.placeholder = 'Pick a manufacturer first';
    drawPick();
    drawCart();
    discRows.refresh();
    drawSum();
    toast(`${pairs(fresh.reduce((a, l) => a + l.qty, 0))} in the bill`);
  };
}

export function checkPick() {
  const box = $('#pSizes');
  if (!box?.firstChild || !pick.code) return '';
  const bad = [];
  $$('[data-item]', box).forEach((r) => {
    const it = S.items.find((i) => i.id === r.dataset.item);
    if (!it) return;
    $$('[data-size]', r).forEach((i) => {
      const s = i.dataset.size,
        left = it.sizes[s] || 0,
        over = +i.value > left,
        w = i.parentElement;
      i.disabled = left === 0 && !+i.value;
      w.classList.toggle('out', left === 0 && !over);
      w.classList.toggle('over', over);
      i.setAttribute('aria-invalid', over);
      $('small', w).textContent = left ? `${left} left` : 'Finished';
      if (over) bad.push(`${it.colour}, ${s} has only ${pairs(left)}`);
    });
    const q = total(readSizes(r));
    $('[data-vtot]', r).textContent = q
      ? `${pairs(q)}, ${rs(r2(q * (+$('[data-rate]', r).value || 0)))}`
      : '';
  });
  $('#pErr').textContent = bad.length ? `Not enough stock: ${bad.join('; ')}.` : '';
  return $('#pErr').textContent;
}

export function editLine(i) {
  const l = bill.lines[i],
    it = S.items.find((x) => x.id === l.itemId);
  if (!it) return;
  pick.group = groupKey(it);
  pick.code = codeKey(it);
  pick.mfr.set(groupLabel(it));
  pick.codeBox.set(it.code || shoe(it));
  pick.codeBox.input.disabled = false;
  drawPick();
  $('#pSizes').scrollIntoView({ block: 'center' });
}

export const shortOf = (l) => {
  const it = S.items.find((i) => i.id === l.itemId);
  return Object.keys(l.sizes)
    .filter((s) => l.sizes[s] > (it?.sizes[s] || 0))
    .map((s) => `size ${s} has only ${pairs(it?.sizes[s] || 0)}`);
};

export function drawCart() {
  const c = $('#cart');
  if (!c) return;
  if (!bill.lines.length) {
    c.innerHTML = '<p class="muted">No shoes added yet. Pick a manufacturer above.</p>';
    return;
  }
  const short = bill.lines.map(shortOf);
  c.innerHTML = `<div class="table-wrap"><table class="bill-table"><thead><tr><th>#</th><th>Items</th><th>Code</th><th>Size</th><th class="right">Pairs</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead><tbody>${billRows(
    bill.lines,
  )
    .map(
      (r) =>
        `${r.first && r.line > 0 ? '<tr class="gap"><td colspan="7"></td></tr>' : ''}<tr class="${r.first ? 'first' : ''}"><td>${r.n}</td><td>${esc(r.items)}</td><td>${esc(r.code)}</td><td>${esc(r.size)}</td><td class="right num">${r.pairs}</td><td class="right num">${rs(r.rate)}</td><td class="right num">${rs(r.amount)}</td></tr>`,
    )
    .join('')}</tbody></table></div>
    <div class="line-actions">${bill.lines
      .map(
        (l, i) =>
          `<div class="row"><span class="small"><b>${i + 1}.</b> ${esc(l.code || itemsText(l))}${l.code ? ' · ' + esc(itemsText(l)) : ''}</span><button class="btn sm" data-le="${i}">Change</button><button class="btn sm danger" data-lx="${i}">Remove</button>${short[i].length ? `<span class="err" style="flex-basis:100%">Not enough stock: ${esc(short[i].join(', '))}.</span>` : ''}</div>`,
      )
      .join('')}</div>`;
  $$('[data-le]', c).forEach((b) => (b.onclick = () => editLine(+b.dataset.le)));
  $$('[data-lx]', c).forEach(
    (b) =>
      (b.onclick = () => {
        bill.lines.splice(+b.dataset.lx, 1);
        drawPick();
        drawCart();
        discRows.refresh();
        drawSum();
      }),
  );
}

export const sumRows = (lines, gst, m, miscNote = '') =>
  (m.misc
    ? `<span>Miscellaneous charges</span><span class="right num">${rs(m.misc)}</span>${miscNote ? `<span class="small muted" style="grid-column:1/-1;margin-top:-4px">${esc(miscNote)}</span>` : ''}`
    : '') +
  `<span>Total pairs: ${nf.format(lines.reduce((a, l) => a + l.qty - total(l.ret), 0))}</span><span class="right num">${rs(m.sub)}</span>` +
  m.applied
    .map(
      (d) =>
        `<span>Discount (${esc(d.target === 'all' ? 'all items' : d.target)})</span><span class="right num good">− ${rs(d.amount)}</span>${d.note ? `<span class="small muted" style="grid-column:1/-1;margin-top:-4px">${esc(d.note)}</span>` : ''}`,
    )
    .join('') +
  ((m.disc || m.misc) && gst.on
    ? `<span>Taxable amount</span><span class="right num">${rs(m.taxable)}</span>`
    : '') +
  (gst.on
    ? gst.inter
      ? `<span>IGST ${gst.rate}%</span><span class="right num">${rs(m.tax)}</span>`
      : `<span>CGST ${gst.rate / 2}%</span><span class="right num">${rs(m.half)}</span><span>SGST ${gst.rate / 2}%</span><span class="right num">${rs(m.half)}</span>`
    : '');

export function drawSum() {
  const m = billMath(bill.lines, billGst(), discRows ? discRows.list() : [], +bill.misc.amount || 0);
  $('#billSum').innerHTML = bill.lines.length
    ? sumRows(bill.lines, billGst(), m, clean(bill.misc.note)) +
      `<b>Bill total</b><b class="right num big">${rs(m.net)}</b>`
    : '';
  $('#billNet').textContent = rs(m.net);
  $('#billDue').textContent = rs(balance(m.net, +bill.paid || 0).due);
}

export function billStockChanged() {
  if (pick.code && $('#pSizes')) checkPick();
  drawCart();
}

export function submitBill(e) {
  e.preventDefault();
  keepBill();
  const f = $('#billForm'),
    err = $('#billErr'),
    g = billGst(),
    discounts = discRows.list(),
    discErr = discRows.check(),
    misc = { amount: r2(+bill.misc.amount || 0), note: clean(bill.misc.note) },
    m = billMath(bill.lines, g, discounts, misc.amount),
    paid = r2(+bill.paid || 0);
  const c = Object.fromEntries(Object.entries(bill.client).map(([k, v]) => [k, clean(v)]));
  c.gstin = c.gstin.toUpperCase();
  const short = bill.lines.flatMap((l) => shortOf(l).map((x) => `${shoe(l)}, ${x}`));
  err.textContent = !bill.lines.length
    ? 'Add at least one shoe to the bill.'
    : pick.code && $$('#pSizes [data-size]').some((i) => +i.value > 0)
      ? 'Finish the item you are adding with "+ Add item", or pick another manufacturer.'
      : short.length
        ? `Not enough stock: ${short.join('; ')}.`
        : !key(c.name)
          ? 'Enter the client name.'
          : !plain(c.name + c.address + c.phone)
            ? 'Use English letters for the client, so the PDF prints correctly.'
            : c.gstin && !/^\d{2}[A-Z0-9]{13}$/.test(c.gstin)
              ? 'Client GSTIN must have 15 characters and start with 2 digits.'
              : g.on && g.rate > 100
                ? 'GST % is not valid.'
                : !bill.date || bill.date > today()
                  ? 'Enter a valid bill date.'
                  : misc.note && !plain(misc.note)
                    ? 'Use English letters in the miscellaneous charges note.'
                    : discErr
                      ? discErr
                      : paid > m.net
                        ? `Paid amount can't be more than the bill total of ${rs(m.net)}.`
                        : '';
  if (err.textContent) return;
  busy($('.go', f), async () => {
    const s = await saveBill(bill.ref, {
      lines: bill.lines,
      client: c,
      date: bill.date,
      paid,
      mode: bill.mode,
      gst: g,
      discounts,
      misc: { amount: misc.amount, note: misc.amount ? misc.note : '' },
    });
    resetBill();
    if (S.view === 'sale') go('sale', 'new');
    toast(`Bill ${s.billNo} saved. Stock updated.`);
    billDlg(s.id);
  });
}
