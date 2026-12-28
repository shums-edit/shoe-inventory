// Purchase page: New purchase (the form), Purchased (the record) and Balance due (owed to manufacturers).

import { D } from '../../core/database.js';
import {
  $,
  $$,
  clean,
  esc,
  itemId,
  key,
  nf,
  pairs,
  plain,
  r2,
  rs,
  today,
  total,
} from '../../core/helpers.js';
import { combo } from '../../components/pick-list.js';
import { CATEGORIES, S, catSizes, liveItems, orderSizes } from '../../core/state.js';
import { askName } from './create-name.js';
import { readSizes, sizeInputs } from '../../components/size-boxes.js';
import { busy, toast } from '../../components/messages.js';
import { savePurchase } from '../../data/purchase-actions.js';
import { go } from '../layout.js';
import { segs, wireSegs } from '../../components/tabs.js';
import { mfrByCode, mfrCodeOf, validCode } from '../../core/manufacturer.js';
import { purchasedList } from './purchased.js';
import { mfrDueList } from './mfr-due.js';

export let buy;

export function purchaseView(m) {
  const sub = S.sub.purchase || 'new';
  buy = null;
  m.innerHTML = `<div class="head"><h1>Purchase</h1><span class="muted">Adds pairs to the inventory</span></div>${segs(
    'purchase',
    [
      ['new', 'New purchase'],
      ['bought', 'Purchased'],
      ['due', 'Balance due'],
    ],
    sub,
  )}<div id="purchase"></div>`;
  wireSegs('purchase');
  const b = $('#purchase');
  sub === 'new' ? purchaseForm(b) : sub === 'bought' ? purchasedList(b) : mfrDueList(b);
}

function purchaseForm(box) {
  buy = { ref: D('purchases'), category: '', brand: '', newBrand: false, colour: '', vals: {} };
  box.innerHTML = `<form class="panel buy-panel" id="buyForm" novalidate>
    <div class="f" style="margin-bottom:14px"><span>Category</span><div class="seg cat-pick" id="bCat" style="margin:0">${CATEGORIES.map((c) => `<button type="button" data-cat="${c}" aria-pressed="false">${c}</button>`).join('')}</div></div>
    <div class="grid"><div class="f"><span>Brand <i>(optional)</i></span><div id="bBrand" data-label="Brand"></div></div>
    <div class="f"><span>Colour</span><div id="bColour" data-label="Colour"></div></div>
    <label class="f"><span>Code <i>(optional, like 111-429)</i></span><input name="code" maxlength="30" list="codes" autocomplete="off" placeholder="111-429"><datalist id="codes"></datalist></label>
    <label class="f"><span>Manufacturer name</span><input name="mfr" maxlength="60" list="mfrs" autocomplete="off"><datalist id="mfrs"></datalist><small class="small muted" id="mfrNote" style="display:block;margin-top:3px"></small></label>
    <label class="f"><span>Manufacturer's bill no. <i>(optional)</i></span><input name="billNo" maxlength="30" autocomplete="off" placeholder="Number on the manufacturer's bill"></label>
    <label class="f"><span>Price per pair (₹)</span><input name="price" data-money inputmode="decimal" autocomplete="off"></label>
    <label class="f"><span>Selling price per pair (₹) <i>(optional)</i></span><input name="sell" data-money inputmode="decimal" autocomplete="off"></label>
    <label class="f"><span>Purchase date</span><input name="date" type="date" value="${today()}" max="${today()}"></label>
    <label class="f"><span>Bought from or note <i>(optional)</i></span><input name="note" maxlength="100" placeholder="For example: own factory"></label></div>
    <p class="small muted" style="margin-top:8px">Enter a brand or a code (or both), so each shoe can be told apart.</p>
    <div class="row" style="margin:16px 0 6px"><b>Pairs in each size</b><span class="small muted" id="catNote"></span></div><div class="ladder" id="bSizes"></div>
    <p id="codeHint" class="small muted" style="margin-top:8px"></p><div class="sum" style="margin:14px 0"><span>Total pairs</span><b class="right num" id="bQty">0</b><span>Total amount</span><b class="right num big" id="bAmt">₹0</b></div>
    <div class="grid"><label class="f"><span>Paid now (₹) <i>(leave empty if not paid)</i></span><input name="paidNow" data-money inputmode="decimal" autocomplete="off"><button type="button" class="link small" id="payFull" style="margin-top:4px">Paid in full</button></label>
    <label class="f"><span>Paid by</span><select name="payMode"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select></label></div>
    <div class="sum" style="margin:10px 0 14px"><span>Due to the manufacturer</span><b class="right num" id="bDue">₹0</b></div>
    <div class="err" role="alert" id="bErr" style="margin-bottom:8px"></div><button class="btn go wide">Save purchase</button></form>`;
  const f = $('#buyForm');
  const bc = combo($('#bBrand'), {
    placeholder: 'Search or create',
    createLabel: 'Create new brand',
    options: () => [
      { label: 'No brand', none: true, sub: 'Use a code instead' },
      ...S.brands
        .map((b) => ({
          label: b.name,
          sub: pairs(
            liveItems()
              .filter((i) => i.brandKey === b.id)
              .reduce((a, i) => a + i.total, 0),
          ),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
    ],
    onPick: (o) => {
      buy.brand = o.none ? '' : o.label;
      if (o.none) bc.set('');
      buy.newBrand = false;
      suggestCode(true);
    },
    onCreate: (t) =>
      askName(
        'brand',
        t,
        (k) => S.brands.find((b) => b.id === k)?.name,
        (n) => {
          buy.brand = n;
          buy.newBrand = true;
          bc.set(n);
          suggestCode(true);
        },
      ),
  });
  const cc = combo($('#bColour'), {
    placeholder: 'Search or create',
    createLabel: 'Create new colour',
    options: () => S.colours.map((b) => ({ label: b.name })).sort((a, b) => a.label.localeCompare(b.label)),
    onPick: (o) => {
      buy.colour = o.label;
      suggestCode();
    },
    onCreate: (t) =>
      askName(
        'colour',
        t,
        (k) => S.colours.find((b) => b.id === k)?.name,
        (n) => {
          buy.colour = n;
          cc.set(n);
          suggestCode();
        },
      ),
  });
  const suggestCode = (fresh) => {
    const codes = buy.brand
        ? [
            ...new Set(
              liveItems()
                .filter((i) => i.brandKey === key(buy.brand))
                .map((i) => i.code),
            ),
          ]
        : [],
      named = codes.filter(Boolean);
    $('#codes').innerHTML = named.map((c) => `<option value="${esc(c)}">`).join('');
    if (fresh) f.code.value = codes.length === 1 ? codes[0] : '';
    lockMfr();
    purchaseStockChanged();
  };
  $('#mfrs').innerHTML = [...new Set(S.manufacturers.map((m) => m.name).filter(Boolean))]
    .map((n) => `<option value="${esc(n)}">`)
    .join('');
  // One manufacturer code, one manufacturer: a saved name fills in and is locked.
  const lockMfr = () => {
    const code = mfrCodeOf(f.code.value),
      saved = mfrByCode(code);
    if (saved?.name) {
      f.mfr.value = saved.name;
      f.mfr.disabled = true;
      $('#mfrNote').textContent = `Saved for manufacturer code ${saved.code}`;
    } else {
      if (f.mfr.disabled) f.mfr.value = '';
      f.mfr.disabled = false;
      $('#mfrNote').textContent = code ? `New manufacturer code ${code}` : '';
    }
  };
  f.code.oninput = () => {
    lockMfr();
    purchaseStockChanged();
  };
  $$('#bCat [data-cat]').forEach(
    (b) =>
      (b.onclick = () => {
        buy.vals = {};
        buy.category = b.dataset.cat;
        $$('#bCat [data-cat]').forEach((x) => x.setAttribute('aria-pressed', x === b));
        drawBuySizes();
      }),
  );
  f.oninput = buyTotals;
  $('#payFull').onclick = () => {
    f.paidNow.value = r2(total(readSizes($('#bSizes'))) * (+f.price.value || 0)) || '';
    buyTotals();
  };
  drawBuySizes();
  f.onsubmit = (e) => {
    e.preventDefault();
    const err = $('#bErr'),
      sizes = readSizes($('#bSizes')),
      price = r2(+f.price.value || 0),
      sell = r2(+f.sell.value || 0),
      mfr = clean(f.mfr.value),
      code = clean(f.code.value),
      billNo = clean(f.billNo.value),
      amount = r2(total(sizes) * price),
      paidNow = r2(+f.paidNow.value || 0);
    err.textContent = !buy.category
      ? 'Choose Ladies, Gents or Kids.'
      : !buy.brand && !key(code)
        ? 'Enter a brand or a code, so this shoe can be told apart.'
        : !buy.colour
          ? 'Pick a colour, or create a new one.'
          : code && !validCode(code)
            ? 'Enter a valid code with a hyphen, like 111-429 or SD-12.'
            : !mfr
              ? 'Enter the manufacturer name.'
              : !plain(code + f.note.value + mfr + billNo)
              ? 'Use English letters in the code, manufacturer, bill no. and note.'
              : !(price > 0)
                ? 'Enter the price per pair.'
                : !f.date.value
                  ? 'Enter the purchase date.'
                  : f.date.value > today()
                    ? "The purchase date can't be in the future."
                    : !total(sizes)
                      ? 'Enter the pairs for at least one size.'
                      : paidNow < 0 || paidNow > amount
                        ? `Paid now can't be more than the total amount, ${rs(amount)}.`
                        : '';
    if (err.textContent) return;
    busy($('.go', f), async () => {
      await savePurchase(buy.ref, {
        category: buy.category,
        brand: buy.brand,
        newBrand: buy.newBrand,
        colour: buy.colour,
        code,
        mfrCode: mfrCodeOf(code),
        manufacturer: mfr,
        sellPrice: sell,
        billNo,
        paidNow,
        payMode: f.payMode.value,
        price,
        date: f.date.value,
        note: clean(f.note.value),
        sizes,
      });
      toast(`Added ${pairs(total(sizes))} to the inventory`);
      if (S.view === 'purchase') go('purchase', 'new');
    });
  };
}
export const buyItem = () =>
  buy &&
  $('#buyForm') && S.items.find((i) => i.id === itemId(buy.category, buy.brand, $('#buyForm')?.code.value, buy.colour));

export const buySizes = () =>
  buy.category
    ? orderSizes(buy.category, [...catSizes(buy.category), ...Object.keys(buyItem()?.sizes || {})])
    : [];

export function drawBuySizes() {
  $('#catNote').textContent = buy.category ? `${buy.category} sizes` : '';
  $('#bSizes').innerHTML = buy.category
    ? sizeInputs(buySizes(), buy.vals, true)
    : '<p class="muted">Choose Ladies, Gents or Kids first.</p>';
  purchaseLeft();
  buyTotals();
}

export function purchaseLeft() {
  const it = buyItem();
  $$('#bSizes [data-left]').forEach((s) => (s.textContent = `${it?.sizes[s.dataset.left] || 0} now`));
}

export function purchaseStockChanged() {
  const f = $('#buyForm');
  if (!f) return;
  if (
    buySizes().join() !==
      $$('[data-size]', f)
        .map((i) => i.dataset.size)
        .join() &&
    !f.contains(document.activeElement?.closest?.('[data-size]'))
  ) {
    buy.vals = readSizes($('#bSizes'));
    drawBuySizes();
  } else purchaseLeft();
  const codes = buy.brand
    ? [
        ...new Set(
          liveItems()
            .filter((i) => i.brandKey === key(buy.brand) && i.category === buy.category)
            .map((i) => i.code),
        ),
      ]
    : [];
  $('#codeHint').textContent =
    codes.length && !codes.some((c) => key(c) === key(f.code.value))
      ? `${buy.brand} is already saved with ${codes.map((c) => (c ? 'code ' + c : 'no code')).join(', ')}. A different code is kept as separate stock.`
      : '';
}

export function buyTotals() {
  const f = $('#buyForm'),
    q = total(readSizes($('#bSizes')));
  $('#bQty').textContent = nf.format(q);
  const amt = r2(q * (+f.price.value || 0));
  $('#bAmt').textContent = rs(amt);
  $('#bDue').textContent = rs(Math.max(0, r2(amt - (+f.paidNow.value || 0))));
}
