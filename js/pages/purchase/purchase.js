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
import { savePurchases } from '../../data/purchase-actions.js';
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
  // cart: articles already added to this purchase. They all share the manufacturer, bill no., date and note.
  buy = { refs: [], cart: [], category: '', brand: '', newBrand: false, colour: '', vals: {} };
  box.innerHTML = `<form class="panel buy-panel" id="buyForm" novalidate>
    <div class="f" style="margin-bottom:14px"><span>Category</span><div class="seg cat-pick" id="bCat" style="margin:0">${CATEGORIES.map((c) => `<button type="button" data-cat="${c}" aria-pressed="false">${c}</button>`).join('')}</div></div>
    <div class="grid"><div class="f"><span>Brand <i>(optional)</i></span><div id="bBrand" data-label="Brand"></div></div>
    <div class="f"><span>Colour</span><div id="bColour" data-label="Colour"></div></div>
    <label class="f"><span>Code <i>(optional, like 111-429)</i></span><input name="code" maxlength="30" list="codes" autocomplete="off" placeholder="111-429"><datalist id="codes"></datalist></label>
    <label class="f"><span>Manufacturer name</span><input name="mfr" maxlength="60" list="mfrs" autocomplete="off"><datalist id="mfrs"></datalist><small class="small muted" id="mfrNote" style="display:block;margin-top:3px"></small></label>
    <label class="f" data-shared><span>Manufacturer's bill no. <i>(optional)</i></span><input name="billNo" maxlength="30" autocomplete="off" placeholder="Number on the manufacturer's bill"></label>
    <label class="f"><span>Price per pair (₹)</span><input name="price" data-money inputmode="decimal" autocomplete="off"></label>
    <label class="f"><span>Selling price per pair (₹) <i>(optional)</i></span><input name="sell" data-money inputmode="decimal" autocomplete="off"></label>
    <label class="f" data-shared><span>Purchase date</span><input name="date" type="date" value="${today()}" max="${today()}"></label>
    <label class="f" data-shared><span>Bought from or note <i>(optional)</i></span><input name="note" maxlength="100" placeholder="For example: own factory"></label></div>
    <p class="small muted" id="bSharedSum" hidden style="margin-top:8px"></p>
    <p class="small muted" style="margin-top:8px">Enter a brand or a code (or both), so each shoe can be told apart.</p>
    <div class="row" style="margin:16px 0 6px"><b>Pairs in each size</b><span class="small muted" id="catNote"></span></div><div class="ladder" id="bSizes"></div>
    <p id="codeHint" class="small muted" style="margin-top:8px"></p>
    <button type="button" class="btn wide" id="bAdd" style="margin-top:12px">+ Add another article</button>
    <div id="bCart" style="margin-top:14px"></div><div class="sum" style="margin:14px 0"><span>Total pairs</span><b class="right num" id="bQty">0</b><span>Total amount</span><b class="right num big" id="bAmt">₹0</b></div>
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
    if (fresh) f.code.value = codes.length === 1 ? codes[0] : buy.mfrCode ? buy.mfrCode + '-' : '';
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
    if (buy.cart.length) {
      f.mfr.value = buy.mfrName;
      f.mfr.disabled = true;
      $('#mfrNote').textContent = `Same manufacturer for every article of this purchase${buy.mfrCode ? ` (code ${buy.mfrCode})` : ''}`;
    } else if (saved?.name) {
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
  f.oninput = () => {
    $('#bErr').textContent = '';
    buyTotals();
  };
  $('#payFull').onclick = () => {
    f.paidNow.value = purchaseTotal().amount || '';
    buyTotals();
  };
  drawBuySizes();
  // The article being typed: null when nothing is entered yet (allowed once an article is added).
  const blank = () =>
    !buy.category &&
    !buy.brand &&
    !buy.colour &&
    !total(readSizes($('#bSizes'))) &&
    !+f.price.value &&
    (!clean(f.code.value) || clean(f.code.value) === (buy.mfrCode ? buy.mfrCode + '-' : ''));
  const readArticle = () => {
    const sizes = readSizes($('#bSizes')),
      price = r2(+f.price.value || 0),
      code = clean(f.code.value),
      mfr = clean(f.mfr.value),
      id = itemId(buy.category, buy.brand, code, buy.colour);
    const err = !buy.category
      ? 'Choose Ladies, Gents or Kids.'
      : !buy.brand && !key(code)
        ? 'Enter a brand or a code, so this shoe can be told apart.'
        : !buy.colour
          ? 'Pick a colour, or create a new one.'
          : code && !validCode(code)
            ? 'Enter a valid code with a hyphen, like 111-429 or SD-12.'
            : buy.cart.length && mfrCodeOf(code) !== buy.mfrCode
              ? buy.mfrCode
                ? `Every article of this purchase must have a code starting with ${buy.mfrCode}-. Save this purchase first, then start a new one for another manufacturer.`
                : 'This purchase is for a manufacturer without a code. Save it first, then start a new one for another manufacturer.'
              : !mfr
                ? 'Enter the manufacturer name.'
                : !plain(code + mfr)
                  ? 'Use English letters in the code and manufacturer.'
                  : !(price > 0)
                    ? 'Enter the price per pair.'
                    : !total(sizes)
                      ? 'Enter the pairs for at least one size.'
                      : buy.cart.some((l) => l.id === id)
                        ? 'This article is already added to this purchase. Remove it below and add it again to change it.'
                        : '';
    return {
      err,
      line: {
        id,
        category: buy.category,
        brand: buy.brand,
        newBrand: buy.newBrand,
        colour: buy.colour,
        code,
        sellPrice: r2(+f.sell.value || 0),
        price,
        sizes,
      },
      mfr,
    };
  };
  const sharedErr = () =>
    !plain(f.note.value + f.billNo.value)
      ? 'Use English letters in the bill no. and note.'
      : !f.date.value
        ? 'Enter the purchase date.'
        : f.date.value > today()
          ? "The purchase date can't be in the future."
          : '';
  // Clear the article boxes for the next article; the code starts with the manufacturer code.
  const nextArticle = () => {
    buy.category = buy.brand = buy.colour = '';
    buy.newBrand = false;
    buy.vals = {};
    bc.set('');
    cc.set('');
    $$('#bCat [data-cat]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    f.code.value = buy.mfrCode ? buy.mfrCode + '-' : '';
    f.price.value = '';
    f.sell.value = '';
    lockMfr();
    drawBuySizes();
  };
  const drawCart = () => {
    const has = buy.cart.length > 0;
    $$('[data-shared]', f).forEach((x) => (x.hidden = has));
    $('#bSharedSum').hidden = !has;
    $('#bSharedSum').textContent = has
      ? `Bill no. ${clean(f.billNo.value) || 'none'} · ${f.date.value ? new Date(f.date.value + 'T00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''}${clean(f.note.value) ? ' · ' + clean(f.note.value) : ''}. These are the same for every article of this purchase.`
      : '';
    $('#bCart').innerHTML = has
      ? `<b>Articles in this purchase</b><div class="table-wrap" style="margin-top:6px"><table class="bill-table ledger-table"><thead><tr><th class="sn">#</th><th>Article</th><th class="right">Pairs</th><th class="right">Price</th><th class="right">Amount</th><th></th></tr></thead><tbody>${buy.cart
          .map(
            (l, i) =>
              `<tr><td class="sn num">${i + 1}</td><td>${esc([l.brand, l.code, l.colour, l.category].filter(Boolean).join(' · '))}</td><td class="right num">${total(l.sizes)}</td><td class="right num">${rs(l.price)}</td><td class="right num">${rs(r2(total(l.sizes) * l.price))}</td><td class="right"><button type="button" class="btn sm danger" data-rm="${i}">Remove</button></td></tr>`,
          )
          .join('')}</tbody></table></div><p class="small muted" style="margin-top:6px">Fill in the next article above, or press Save purchase.</p>`
      : '';
    $$('[data-rm]', f).forEach(
      (b) =>
        (b.onclick = () => {
          buy.cart.splice(+b.dataset.rm, 1);
          if (!buy.cart.length) {
            buy.mfrCode = '';
            buy.mfrName = '';
          }
          lockMfr();
          drawCart();
          buyTotals();
        }),
    );
  };
  $('#bAdd').onclick = () => {
    const err = $('#bErr'),
      a = readArticle();
    err.textContent = a.err || (buy.cart.length ? '' : sharedErr());
    if (err.textContent) return;
    if (!buy.cart.length) {
      buy.mfrCode = mfrCodeOf(a.line.code);
      buy.mfrName = a.mfr;
    }
    buy.cart.push(a.line);
    drawCart();
    nextArticle();
    toast(`Article ${buy.cart.length} added. Fill in the next one.`);
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const err = $('#bErr'),
      skip = buy.cart.length && blank(),
      a = skip ? null : readArticle();
    err.textContent = (a && a.err) || sharedErr();
    if (err.textContent) return;
    const lines = a ? [...buy.cart, a.line] : [...buy.cart],
      amount = r2(lines.reduce((x, l) => x + total(l.sizes) * l.price, 0)),
      paidNow = r2(+f.paidNow.value || 0);
    if (paidNow < 0 || paidNow > amount) {
      err.textContent = `Paid now can't be more than the total amount, ${rs(amount)}.`;
      return;
    }
    const code0 = lines[0].code,
      mfr = buy.cart.length ? buy.mfrName : a.mfr,
      qty = lines.reduce((x, l) => x + total(l.sizes), 0);
    while (buy.refs.length < lines.length) buy.refs.push(D('purchases'));
    busy($('.go', f), async () => {
      await savePurchases(buy.refs.slice(0, lines.length), lines, {
        mfrCode: mfrCodeOf(code0),
        manufacturer: mfr,
        billNo: clean(f.billNo.value),
        date: f.date.value,
        note: clean(f.note.value),
        paidNow,
        payMode: f.payMode.value,
      });
      toast(`Added ${pairs(qty)} to the inventory${lines.length > 1 ? ` (${lines.length} articles)` : ''}`);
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

// Totals of the whole purchase: the articles already added plus the one being typed.
export function purchaseTotal() {
  const f = $('#buyForm'),
    q = total(readSizes($('#bSizes'))),
    cartQty = (buy?.cart || []).reduce((a, l) => a + total(l.sizes), 0),
    cartAmt = (buy?.cart || []).reduce((a, l) => a + total(l.sizes) * l.price, 0);
  return { qty: q + cartQty, amount: r2(cartAmt + q * (+f.price.value || 0)) };
}

export function buyTotals() {
  const f = $('#buyForm'),
    t = purchaseTotal();
  $('#bQty').textContent = nf.format(t.qty);
  $('#bAmt').textContent = rs(t.amount);
  $('#bDue').textContent = rs(Math.max(0, r2(t.amount - (+f.paidNow.value || 0))));
}
