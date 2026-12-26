// Settings tab: shop details, bill number, GST, stock.

import { getDoc, getDocs, limit, query, where } from '../../../firebase/firebase.js';
import { C, D, log, tx } from '../../core/database.js';
import { $, clean, esc, plain, sizeKey, stop } from '../../core/helpers.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { CATEGORIES, DEFAULTS, S, catSizes } from '../../core/state.js';
import { downloadAllData } from '../../backup/excel-export.js';

export async function settingsView(b) {
  b.innerHTML = '<div class="empty">Loading…</div>';
  let next = 1;
  try {
    const c = await getDoc(D('counters', 'bill'));
    next = c.data()?.next || 1;
  } catch (e) {
    b.innerHTML = `<div class="empty"><p>${esc(friendly(e))}</p></div>`;
    return;
  }
  if (!b.isConnected) return;
  const s = S.settings,
    t = (n, l, v, a = '') =>
      `<label class="f"><span>${l}</span><input name="${n}" value="${esc(v)}" ${a}></label>`;
  b.innerHTML = `<section class="panel"><h2>Download all data</h2><p class="muted" style="margin-bottom:12px">One zip with Excel files in four folders: Inventory, Purchase, Sale and Ledger.</p><button class="btn" id="allData" type="button">Download all data (Excel)</button></section><form novalidate><section class="panel"><h2>Shop details on the bill</h2><div class="grid">${t('shopName', 'Shop name', s.shopName, 'maxlength="60" placeholder="Nine Inches"')}${t('address', 'Address', s.address, 'maxlength="160"')}${t('phone', 'Phone', s.phone, 'maxlength="30"')}${t('note', 'Line at the bottom of the bill <i>(optional)</i>', s.note, 'maxlength="160"')}</div>
    <label class="f" style="margin-top:12px"><span>Terms & Conditions <i>(one per line, printed at the bottom of every bill)</i></span><textarea name="terms" rows="5" maxlength="1200">${esc(s.terms)}</textarea></label></section>
    <section class="panel"><h2>Bill number</h2><div class="grid">${t('billPrefix', 'Starts with', s.billPrefix, 'maxlength="10"')}${t('next', 'Next number', next, 'data-int inputmode="numeric"')}</div><p class="muted" style="margin-top:10px">Next bill: <b id="nb"></b></p></section>
    <section class="panel"><h2>GST</h2><label class="check"><input type="checkbox" name="gstOn" ${s.gstOn ? 'checked' : ''}> Add GST to bills</label><div class="grid" id="gx" style="margin-top:14px">${t('gstin', 'Shop GSTIN', s.gstin, 'maxlength="15"')}${t('hsn', 'HSN code <i>(optional)</i>', s.hsn, 'maxlength="8" data-int inputmode="numeric"')}${t('gstRate', 'Usual GST %', s.gstRate, 'data-money inputmode="decimal"')}</div></section>
    <section class="panel"><h2>Stock</h2><div class="grid">${t('lowLimit', 'Low-stock alert when a size has this many pairs or fewer', s.lowLimit, 'data-int inputmode="numeric"')}</div>
    <h3 style="margin:16px 0 4px;font:700 19px/1.2 var(--cond)">Sizes for each category</h3><p class="small muted" style="margin-bottom:10px">Separate sizes with commas. A size can be a range, like <b>6 to 10</b>, or one size, like <b>7</b>. The order here is the order of the boxes in Purchase and Sale.</p>
    <div class="grid">${CATEGORIES.map((c) => t('size_' + c, c, catSizes(c).join(', '), 'maxlength="300"')).join('')}</div></section><div class="err" role="alert" style="margin-bottom:10px"></div><button class="btn go">Save settings</button></form>`;
  $('#allData', b).onclick = (e) =>
    busy(e.currentTarget, async () => {
      await downloadAllData();
      toast('Data downloaded');
    });
  const f = $('form', b),
    sync = () => {
      $('#nb').textContent = f.billPrefix.value.trim() + (f.next.value || '1');
      $('#gx').hidden = !f.gstOn.checked;
    };
  f.oninput = sync;
  sync();
  f.onsubmit = (e) => {
    e.preventDefault();
    const n = {
        shopName: clean(f.shopName.value),
        address: clean(f.address.value),
        phone: clean(f.phone.value),
        note: clean(f.note.value),
        terms: f.terms.value.split('\n').map(clean).filter(Boolean).join('\n'),
        billPrefix: f.billPrefix.value.trim(),
        gstOn: f.gstOn.checked,
        gstin: f.gstin.value.trim().toUpperCase(),
        hsn: f.hsn.value,
        gstRate: +f.gstRate.value || 0,
        lowLimit: +f.lowLimit.value || 0,
        sizeSets: Object.fromEntries(
          CATEGORIES.map((c) => [
            c,
            [...new Set(f['size_' + c].value.split(',').map(sizeKey).filter(Boolean))],
          ]),
        ),
      },
      nx = +f.next.value || 0,
      er = $('.err', f);
    er.textContent = !plain(
      [n.shopName, n.address, n.phone, n.note, n.billPrefix, n.terms.replace(/\n/g, ' ')].join(''),
    )
      ? 'Use English letters, so the PDF prints correctly.'
      : nx < 1
        ? 'The next bill number must be 1 or more.'
        : n.gstOn && !/^\d{2}[A-Z0-9]{13}$/.test(n.gstin)
          ? 'Shop GSTIN must have 15 characters and start with 2 digits.'
          : n.gstRate > 100
            ? 'GST % is not valid.'
            : CATEGORIES.some((c) => !n.sizeSets[c].length)
              ? 'Each category needs at least one size.'
              : Object.values(n.sizeSets)
                    .flat()
                    .some((z) => z.length > 20 || !plain(z) || /[~`]/.test(z))
                ? 'Check the sizes. Write them like 6 to 10, 7, 1/4 or Oversize.'
                : '';
    if (er.textContent) return;
    busy($('.go', f), async () => {
      const billNo = n.billPrefix + nx;
      if (!(await getDocs(query(C('sales'), where('billNo', '==', billNo), limit(1)))).empty)
        stop(`Bill ${billNo} already exists. Use a higher number.`);
      await tx(async (t) => {
        const cRef = D('counters', 'bill'),
          sRef = D('settings', 'main'),
          [c, o] = await Promise.all([t.get(cRef), t.get(sRef)]),
          cur = c.data()?.next || 1,
          old = { ...DEFAULTS, ...(o.data() || {}) };
        if (n.billPrefix === old.billPrefix && nx < cur)
          stop(`The next number can't be lower than ${cur}, so that no bill number is used twice.`);
        t.set(sRef, n);
        t.set(cRef, { next: nx });
        const ch = Object.keys(n)
          .filter((k) => JSON.stringify(n[k]) !== JSON.stringify(old[k]))
          .map(
            (k) =>
              `${
                {
                  shopName: 'shop name',
                  address: 'address',
                  phone: 'phone',
                  note: 'bottom line',
                  billPrefix: 'bill prefix',
                  gstOn: 'GST on/off',
                  gstin: 'GSTIN',
                  hsn: 'HSN',
                  gstRate: 'GST %',
                  lowLimit: 'low-stock limit',
                  sizeSets: 'sizes',
                  terms: 'terms',
                }[k]
              }: ${k === 'sizeSets' ? CATEGORIES.map((c) => `${c} ${(n[k][c] || []).join(', ')}`).join(' | ') : `${old[k] || 'empty'} → ${n[k] || 'empty'}`}`,
          );
        if (nx !== cur) ch.push(`next bill number: ${cur} → ${nx}`);
        log(t, 'Settings', ch.length ? `Changed ${ch.join('; ')}` : 'Saved settings with no change');
      });
      toast('Settings saved');
    });
  };
}
