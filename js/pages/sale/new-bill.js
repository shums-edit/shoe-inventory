// New bill: pick shoes from stock, client, payment.

import { D } from '../../core/database.js';
import {
  $,
  $$,
  clean,
  esc,
  key,
  pairs,
  plain,
  r2,
  rs,
  shoe,
  sizeText,
  today,
  total,
} from '../../core/helpers.js';
import { S, liveItems, orderSizes } from '../../core/state.js';
import { combo } from '../../components/pick-list.js';
import { balance, billMath, saveBill } from '../../data/bill-actions.js';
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
    discount: '',
    discountNote: '',
    gstRate: null,
    inter: false,
  };
  pick = { brandKey: null, item: null, edit: -1 };
}

const pickLabel = (i) => `${i.colour}${i.code ? ` · ${i.code}` : ''}${i.category ? ` · ${i.category}` : ''}`;

export function newBill(b) {
  bill.ref ||= D('sales');
  bill.date ||= today();
  bill.gstRate ??= S.settings.gstRate;
  const c = bill.client,
    gst = S.settings.gstOn;
  b.innerHTML = `<div class="two"><div><section class="panel"><h2>Add shoes</h2><div class="grid"><div class="f"><span>Brand</span><div id="pBrand" data-label="Brand"></div></div><div class="f"><span>Colour</span><div id="pColour" data-label="Colour"></div></div></div><div id="pSizes"></div></section>
    <section class="panel"><h2>Shoes in this bill</h2><div id="cart"></div></section></div>
    <form class="panel" id="billForm" novalidate><h2>Client and payment</h2><div class="grid"><label class="f"><span>Client name</span><input name="name" maxlength="60" list="clients" autocomplete="off" value="${esc(c.name)}"><datalist id="clients">${S.clients.map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist></label>
    <label class="f"><span>Phone <i>(optional)</i></span><input name="phone" type="tel" maxlength="20" value="${esc(c.phone)}"></label><label class="f"><span>Address <i>(optional)</i></span><input name="address" maxlength="120" value="${esc(c.address)}"></label>
    ${
      gst
        ? `<label class="f"><span>Client GSTIN <i>(optional)</i></span><input name="gstin" maxlength="15" value="${esc(c.gstin)}"></label><label class="f"><span>GST %</span><input name="gstRate" data-money inputmode="decimal" value="${bill.gstRate}"></label>
    <label class="f"><span>Client is in</span><select name="inter"><option value="">Same state (CGST + SGST)</option><option value="1" ${bill.inter ? 'selected' : ''}>Another state (IGST)</option></select></label>`
        : ''
    }
    <label class="f"><span>Bill date</span><input name="date" type="date" max="${today()}" value="${bill.date}"></label></div>
    <div class="grid" style="margin-top:12px"><label class="f"><span>Discount (₹) <i>(optional)</i></span><input name="discount" data-money inputmode="decimal" placeholder="0" value="${esc(bill.discount)}"></label><label class="f"><span>Discount remark <i>(optional)</i></span><input name="discountNote" maxlength="80" placeholder="For example: Rs 2 off each pair" value="${esc(bill.discountNote)}"></label></div>
    <div class="sum" id="billSum" style="margin:16px 0"></div>
    <div class="grid"><label class="f"><span>Paid now (₹)</span><input name="paid" data-money inputmode="decimal" placeholder="0" value="${esc(bill.paid)}"></label><label class="f"><span>Paid by</span><select name="mode">${['Cash', 'UPI', 'Bank', 'Cheque'].map((x) => `<option ${x === bill.mode ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <p style="margin-top:8px"><button type="button" class="link" id="fullPaid">Paid in full</button></p><div class="sum" style="margin:10px 0"><span>Balance due</span><b class="right num big" id="billDue"></b></div>
    <div class="err" role="alert" id="billErr" style="margin-bottom:8px"></div><button class="btn go wide">Save bill</button></form></div>`;
  const f = $('#billForm');
  pick = { brandKey: null, item: null, edit: -1 };
  pick.brand = combo($('#pBrand'), {
    placeholder: 'Search brand or code',
    // One entry per brand in stock, plus "No brand" for shoes saved with only a code.
    options: () =>
      [...new Map(liveItems().map((i) => [i.brandKey || '', i.brand || 'No brand']))]
        .map(([id, label]) => {
          const its = liveItems().filter((i) => (i.brandKey || '') === id),
            n = its.reduce((a, i) => a + i.total, 0);
          return {
            id,
            label,
            search: its.map((i) => i.code).filter(Boolean),
            sub: n ? pairs(n) : 'Finished',
            off: !n,
          };
        })
        .sort((a, c) => a.off - c.off || a.label.localeCompare(c.label, 'en', { numeric: true })),
    onPick: (o) => {
      if (o.id !== pick.brandKey || pick.brandKey === null) {
        pick.brandKey = o.id;
        pick.item = null;
        pick.edit = -1;
        pick.colour.set('');
        drawPick();
      }
      pick.colour.input.disabled = false;
      pick.colour.input.placeholder = 'Search colour';
      pick.colour.input.focus();
    },
  });
  pick.colour = combo($('#pColour'), {
    placeholder: 'Pick a brand first',
    options: () =>
      liveItems()
        .filter((i) => (i.brandKey || '') === pick.brandKey)
        .map((i) => ({
          id: i.id,
          label: pickLabel(i),
          search: [i.code, i.category].filter(Boolean),
          sub: i.total ? pairs(i.total) : 'Finished',
          off: !i.total,
        }))
        .sort((a, c) => a.off - c.off || a.label.localeCompare(c.label)),
    onPick: (o) => {
      const at = bill.lines.findIndex((l) => l.itemId === o.id);
      at >= 0 ? editLine(at) : ((pick.item = o.id), (pick.edit = -1), drawPick());
    },
  });
  pick.colour.input.disabled = true;
  f.oninput = (e) => {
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
    f.paid.value = bill.lines.length ? billMath(bill.lines, billGst(), bill.discount).net : '';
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
    discount: f.discount.value,
    discountNote: f.discountNote.value,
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

export function drawPick() {
  const box = $('#pSizes'),
    it = S.items.find((i) => i.id === pick.item);
  if (!box) return;
  if (!it) {
    box.innerHTML = '';
    return;
  }
  const ln = bill.lines[pick.edit];
  box.innerHTML = `<p style="margin:16px 0 6px;font-weight:700">Pairs in each size</p><div class="ladder">${sizeInputs(orderSizes(it.category, Object.keys(it.sizes)), ln?.sizes || {}, true)}</div><div class="err" role="alert" id="pErr"></div>
    <div class="grid" style="margin-top:14px;align-items:end"><label class="f"><span>Selling price per pair (₹)</span><input id="pRate" data-money inputmode="decimal" autocomplete="off" value="${ln?.rate || it.lastRate || ''}"></label><button class="btn go" id="pAdd" type="button">${ln ? 'Update shoes' : 'Add to bill'}</button></div><p class="small muted num" id="pTot" style="margin-top:8px"></p>`;
  box.oninput = checkPick;
  checkPick();
  $('#pAdd').onclick = () => {
    const sizes = readSizes(box),
      rate = r2(+$('#pRate').value || 0),
      err = $('#pErr');
    if (checkPick()) return;
    if (!total(sizes)) return (err.textContent = 'Enter the pairs for at least one size.');
    if (!(rate > 0)) return (err.textContent = 'Enter the selling price per pair.');
    const line = {
      itemId: it.id,
      category: it.category || '',
      brand: it.brand,
      code: it.code,
      colour: it.colour,
      sizes,
      qty: total(sizes),
      rate,
      ret: {},
    };
    pick.edit >= 0 ? (bill.lines[pick.edit] = line) : bill.lines.push(line);
    pick.item = null;
    pick.edit = -1;
    pick.brandKey = null;
    pick.brand.set('');
    pick.colour.set('');
    pick.colour.input.disabled = true;
    pick.colour.input.placeholder = 'Pick a brand first';
    drawPick();
    drawCart();
    drawSum();
  };
}

export function checkPick() {
  const box = $('#pSizes'),
    it = S.items.find((i) => i.id === pick.item);
  if (!it || !box.firstChild) return '';
  const bad = [];
  $$('[data-size]', box).forEach((i) => {
    const s = i.dataset.size,
      left = it.sizes[s] || 0,
      over = +i.value > left,
      w = i.parentElement;
    i.disabled = left === 0 && !+i.value;
    w.classList.toggle('out', left === 0 && !over);
    w.classList.toggle('over', over);
    i.setAttribute('aria-invalid', over);
    $('small', w).textContent = left ? `${left} left` : 'Finished';
    if (over) bad.push(`size ${s} has only ${pairs(left)}`);
  });
  $('#pErr').textContent = bad.length ? `Not enough stock: ${bad.join(', ')}.` : '';
  const q = total(readSizes(box));
  $('#pTot').textContent = q ? `${pairs(q)}, ${rs(r2(q * (+$('#pRate').value || 0)))}` : '';
  return $('#pErr').textContent;
}

export function editLine(i) {
  const l = bill.lines[i];
  pick.edit = i;
  pick.item = l.itemId;
  pick.brandKey = key(l.brand);
  pick.brand.set(l.brand || 'No brand');
  pick.colour.set(pickLabel(l));
  pick.colour.input.disabled = false;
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
  c.innerHTML = bill.lines.length
    ? bill.lines
        .map((l, i) => {
          const sh = shortOf(l);
          return `<div class="li" style="padding-inline:0"><b>${esc(shoe(l))}</b><span class="side num">${rs(r2(l.qty * l.rate))}</span><span class="small muted">Sizes ${esc(sizeText(l.sizes))}</span><span class="small muted num right">${pairs(l.qty)} at ${rs(l.rate)}</span>${sh.length ? `<span class="err full">Not enough stock: ${esc(sh.join(', '))}.</span>` : ''}<div class="row full"><button class="btn sm" data-le="${i}">Change</button><button class="btn sm danger" data-lx="${i}">Remove</button></div></div>`;
        })
        .join('')
    : '<p class="muted">No shoes added yet. Pick a brand above.</p>';
  $$('[data-le]', c).forEach((b) => (b.onclick = () => editLine(+b.dataset.le)));
  $$('[data-lx]', c).forEach(
    (b) =>
      (b.onclick = () => {
        bill.lines.splice(+b.dataset.lx, 1);
        if (pick.edit >= 0) {
          pick.item = null;
          pick.edit = -1;
          pick.brand.set('');
          pick.colour.set('');
          drawPick();
        }
        drawCart();
        drawSum();
      }),
  );
}

export const sumRows = (lines, gst, m, note) =>
  `<span>${pairs(lines.reduce((a, l) => a + l.qty - total(l.ret), 0))}</span><span class="right num">${rs(m.sub)}</span>` +
  (m.disc
    ? `<span>Discount</span><span class="right num good">− ${rs(m.disc)}</span>${note ? `<span class="small muted" style="grid-column:1/-1;margin-top:-4px">${esc(note)}</span>` : ''}` +
      (gst.on ? `<span>Taxable amount</span><span class="right num">${rs(m.taxable)}</span>` : '')
    : '') +
  (gst.on
    ? gst.inter
      ? `<span>IGST ${gst.rate}%</span><span class="right num">${rs(m.tax)}</span>`
      : `<span>CGST ${gst.rate / 2}%</span><span class="right num">${rs(m.half)}</span><span>SGST ${gst.rate / 2}%</span><span class="right num">${rs(m.half)}</span>`
    : '');

export function drawSum() {
  const m = billMath(bill.lines, billGst(), bill.discount);
  $('#billSum').innerHTML =
    sumRows(bill.lines, billGst(), m, clean(bill.discountNote)) +
    `<b>Bill total</b><b class="right num big">${rs(m.net)}</b>`;
  $('#billDue').textContent = rs(balance(m.net, +bill.paid || 0).due);
}

export function billStockChanged() {
  if (pick.item && $('#pSizes')) checkPick();
  drawCart();
}

export function submitBill(e) {
  e.preventDefault();
  keepBill();
  const f = $('#billForm'),
    err = $('#billErr'),
    g = billGst(),
    sub = billMath(bill.lines, g).sub,
    discount = r2(+bill.discount || 0),
    discountNote = clean(bill.discountNote),
    m = billMath(bill.lines, g, discount),
    paid = r2(+bill.paid || 0);
  const c = Object.fromEntries(Object.entries(bill.client).map(([k, v]) => [k, clean(v)]));
  c.gstin = c.gstin.toUpperCase();
  const short = bill.lines.flatMap((l) => shortOf(l).map((x) => `${shoe(l)}, ${x}`));
  err.textContent = !bill.lines.length
    ? 'Add at least one shoe to the bill.'
    : pick.item
      ? 'Finish the shoe you are adding, or clear it by picking another brand.'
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
                  : discount > sub
                    ? `Discount can't be more than the shoes total of ${rs(sub)}.`
                    : discountNote && !plain(discountNote)
                      ? 'Use English letters in the discount remark, so the PDF prints correctly.'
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
      discount,
      discountNote: discount ? discountNote : '',
    });
    resetBill();
    if (S.view === 'sale') go('sale', 'new');
    toast(`Bill ${s.billNo} saved. Stock updated.`);
    billDlg(s.id);
  });
}
