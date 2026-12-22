// Settings tab: shop details, bill number, GST, stock.

import { getDoc, getDocs, limit, query, where } from '../../../firebase/firebase.js';
import { C, D, log, tx } from '../../core/database.js';
import { $, clean, esc, plain, sizeKey, sortSizes, stop } from '../../core/helpers.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { DEFAULTS, S } from '../../core/state.js';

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
  b.innerHTML = `<form novalidate><section class="panel"><h2>Shop details on the bill</h2><div class="grid">${t('shopName', 'Shop name', s.shopName, 'maxlength="60"')}${t('address', 'Address', s.address, 'maxlength="160"')}${t('phone', 'Phone', s.phone, 'maxlength="30"')}${t('note', 'Line at the bottom of the bill <i>(optional)</i>', s.note, 'maxlength="160"')}</div></section>
    <section class="panel"><h2>Bill number</h2><div class="grid">${t('billPrefix', 'Starts with', s.billPrefix, 'maxlength="10"')}${t('next', 'Next number', next, 'data-int inputmode="numeric"')}</div><p class="muted" style="margin-top:10px">Next bill: <b id="nb"></b></p></section>
    <section class="panel"><h2>GST</h2><label class="check"><input type="checkbox" name="gstOn" ${s.gstOn ? 'checked' : ''}> Add GST to bills</label><div class="grid" id="gx" style="margin-top:14px">${t('gstin', 'Shop GSTIN', s.gstin, 'maxlength="15"')}${t('hsn', 'HSN code <i>(optional)</i>', s.hsn, 'maxlength="8" data-int inputmode="numeric"')}${t('gstRate', 'Usual GST %', s.gstRate, 'data-money inputmode="decimal"')}</div></section>
    <section class="panel"><h2>Stock</h2><div class="grid">${t('lowLimit', 'Low-stock alert when a size has this many pairs or fewer', s.lowLimit, 'data-int inputmode="numeric"')}${t('sizes', 'Usual sizes, with commas', s.sizes.join(', '), 'maxlength="200"')}</div></section><div class="err" role="alert" style="margin-bottom:10px"></div><button class="btn go">Save settings</button></form>`;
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
        billPrefix: f.billPrefix.value.trim(),
        gstOn: f.gstOn.checked,
        gstin: f.gstin.value.trim().toUpperCase(),
        hsn: f.hsn.value,
        gstRate: +f.gstRate.value || 0,
        lowLimit: +f.lowLimit.value || 0,
        sizes: sortSizes(new Set(f.sizes.value.split(',').map(sizeKey).filter(Boolean))),
      },
      nx = +f.next.value || 0,
      er = $('.err', f);
    er.textContent = !plain([n.shopName, n.address, n.phone, n.note, n.billPrefix].join(''))
      ? 'Use English letters, so the PDF prints correctly.'
      : nx < 1
        ? 'The next bill number must be 1 or more.'
        : n.gstOn && !/^\d{2}[A-Z0-9]{13}$/.test(n.gstin)
          ? 'Shop GSTIN must have 15 characters and start with 2 digits.'
          : n.gstRate > 100
            ? 'GST % is not valid.'
            : !n.sizes.length || n.sizes.some((z) => z.length > 8 || !/^[A-Z0-9][A-Z0-9 .\/-]*$/.test(z))
              ? 'Check the sizes. Write them like 6, 7, 8, 9.'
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
          .filter((k) => String(n[k]) !== String(old[k]))
          .map(
            (k) =>
              `${{ shopName: 'shop name', address: 'address', phone: 'phone', note: 'bottom line', billPrefix: 'bill prefix', gstOn: 'GST on/off', gstin: 'GSTIN', hsn: 'HSN', gstRate: 'GST %', lowLimit: 'low-stock limit', sizes: 'sizes' }[k]}: ${old[k] || 'empty'} → ${n[k] || 'empty'}`,
          );
        if (nx !== cur) ch.push(`next bill number: ${cur} → ${nx}`);
        log(t, 'Settings', ch.length ? `Changed ${ch.join('; ')}` : 'Saved settings with no change');
      });
      toast('Settings saved');
    });
  };
}
