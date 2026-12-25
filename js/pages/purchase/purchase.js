// Purchase page: the form and the purchase record.

import { C, D } from '../../core/database.js';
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
  shoe,
  showDate,
  sizeText,
  today,
  total,
} from '../../core/helpers.js';
import { combo } from '../../components/pick-list.js';
import { CATEGORIES, S, catSizes, isAdmin, liveItems, orderSizes } from '../../core/state.js';
import { askName } from './create-name.js';
import { readSizes, sizeInputs } from '../../components/size-boxes.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { savePurchase } from '../../data/purchase-actions.js';
import { binPurchase } from '../../data/bin-actions.js';
import { go } from '../layout.js';
import { limit, onSnapshot, orderBy, query } from '../../../firebase/firebase.js';
import { editPurchaseDlg } from './edit-purchase.js';
import { confirmDlg } from '../../components/dialog.js';

export let buy;

export function purchaseView(m) {
  buy = { ref: D('purchases'), category: '', brand: '', newBrand: false, colour: '', vals: {} };
  m.innerHTML = `<div class="head"><h1>Purchase</h1><span class="muted">Adds pairs to the inventory</span></div><div class="two"><form class="panel" id="buyForm" novalidate>
    <div class="f" style="margin-bottom:14px"><span>Category</span><div class="seg cat-pick" id="bCat" style="margin:0">${CATEGORIES.map((c) => `<button type="button" data-cat="${c}" aria-pressed="false">${c}</button>`).join('')}</div></div>
    <div class="grid"><div class="f"><span>Brand <i>(optional)</i></span><div id="bBrand" data-label="Brand"></div></div>
    <div class="f"><span>Colour</span><div id="bColour" data-label="Colour"></div></div>
    <label class="f"><span>Code <i>(optional)</i></span><input name="code" maxlength="30" list="codes" autocomplete="off"><datalist id="codes"></datalist></label>
    <label class="f"><span>Price per pair (₹)</span><input name="price" data-money inputmode="decimal" autocomplete="off"></label>
    <label class="f"><span>Purchase date</span><input name="date" type="date" value="${today()}" max="${today()}"></label>
    <label class="f"><span>Bought from or note <i>(optional)</i></span><input name="note" maxlength="100" placeholder="For example: own factory"></label></div>
    <p class="small muted" style="margin-top:8px">Enter a brand or a code (or both), so each shoe can be told apart.</p>
    <div class="row" style="margin:16px 0 6px"><b>Pairs in each size</b><span class="small muted" id="catNote"></span></div><div class="ladder" id="bSizes"></div>
    <p id="codeHint" class="small muted" style="margin-top:8px"></p><div class="sum" style="margin:14px 0"><span>Total pairs</span><b class="right num" id="bQty">0</b><span>Total amount</span><b class="right num big" id="bAmt">₹0</b></div>
    <div class="err" role="alert" id="bErr" style="margin-bottom:8px"></div><button class="btn go wide">Save purchase</button></form>
    <section><h2 style="margin-bottom:10px">Purchase record</h2><div id="buyList"></div></section></div>`;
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
    purchaseStockChanged();
  };
  f.code.oninput = purchaseStockChanged;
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
  drawBuySizes();
  f.onsubmit = (e) => {
    e.preventDefault();
    const err = $('#bErr'),
      sizes = readSizes($('#bSizes')),
      price = r2(+f.price.value || 0),
      code = clean(f.code.value);
    err.textContent = !buy.category
      ? 'Choose Ladies, Gents or Kids.'
      : !buy.brand && !key(code)
        ? 'Enter a brand or a code, so this shoe can be told apart.'
        : !buy.colour
          ? 'Pick a colour, or create a new one.'
          : code && !key(code)
            ? 'Code needs letters or numbers.'
            : !plain(code + f.note.value)
              ? 'Use English letters in the code and note.'
              : !(price > 0)
                ? 'Enter the price per pair.'
                : !f.date.value
                  ? 'Enter the purchase date.'
                  : f.date.value > today()
                    ? "The purchase date can't be in the future."
                    : !total(sizes)
                      ? 'Enter the pairs for at least one size.'
                      : '';
    if (err.textContent) return;
    busy($('.go', f), async () => {
      await savePurchase(buy.ref, {
        category: buy.category,
        brand: buy.brand,
        newBrand: buy.newBrand,
        colour: buy.colour,
        code,
        price,
        date: f.date.value,
        note: clean(f.note.value),
        sizes,
      });
      toast(`Added ${pairs(total(sizes))} to the inventory`);
      if (S.view === 'purchase') go('purchase');
    });
  };
  let n = 30,
    off;
  const load = () => {
    off?.();
    off = onSnapshot(
      query(C('purchases'), orderBy('createdAt', 'desc'), limit(n)),
      (s) => {
        const box = $('#buyList');
        if (!box) return;
        box.innerHTML = s.empty
          ? '<div class="empty"><p>No purchases yet.</p></div>'
          : `<div class="list-rows">${s.docs
              .map((d) => {
                const p = d.data();
                return `<div class="li"><b>${esc(shoe(p))}</b><span class="side num">+${pairs(p.qty)}</span>
      <span class="small muted">Sizes ${esc(sizeText(p.sizes))}</span><span class="small num right">${rs(p.price)} each<br>${rs(p.amount)}</span>
      <span class="small muted full">${showDate(p.date)}, by ${esc(p.byName)}${p.note ? ' · ' + esc(p.note) : ''}</span><div class="row full">${isAdmin() ? `<button class="btn sm" data-edit="${d.id}">Edit</button>` : ''}<button class="btn sm danger" data-del="${d.id}">Delete</button></div></div>`;
              })
              .join(
                '',
              )}</div>${s.size === n ? '<button class="btn wide" id="more" style="margin-top:10px">Show older purchases</button>' : ''}`;
        const get = (id) => ({ id, ...s.docs.find((d) => d.id === id).data() });
        $$('[data-edit]', box).forEach((b) => (b.onclick = () => editPurchaseDlg(get(b.dataset.edit))));
        $$('[data-del]', box).forEach(
          (b) =>
            (b.onclick = async () => {
              const p = get(b.dataset.del);
              if (
                await confirmDlg(
                  'Delete this purchase?',
                  `${pairs(p.qty)} of ${esc(shoe(p))} will be taken out of the inventory. The purchase moves to the recycle bin, where an admin can restore it.`,
                  'Delete purchase',
                  true,
                )
              )
                busy(b, async () => {
                  await binPurchase(p.id);
                  toast('Purchase moved to the recycle bin');
                });
            }),
        );
        const mb = $('#more', box);
        if (mb)
          mb.onclick = () => {
            n += 30;
            load();
          };
      },
      (e) => toast(friendly(e), true),
    );
  };
  load();
  S.viewSubs.push(() => off());
}

export const buyItem = () =>
  buy && S.items.find((i) => i.id === itemId(buy.category, buy.brand, $('#buyForm')?.code.value, buy.colour));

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
  $('#bAmt').textContent = rs(r2(q * (+f.price.value || 0)));
}
