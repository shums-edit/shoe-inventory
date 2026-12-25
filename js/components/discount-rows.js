// Discount rows in a bill: [All items / a code in this bill] [amount] [remark], each choice usable once.

import { $, $$, esc, plain, r2, rs } from '../core/helpers.js';
import { billMath, codeAmounts } from '../data/bill-actions.js';
import { groupName } from '../core/manufacturer.js';

const blank = () => ({ target: '', amount: '', note: '' });

// box: where the rows go. lines(): the bill's shoes. start: saved discounts. changed(): called on every edit.
export function discountRows(box, { lines, start = [], changed = () => {} }) {
  let rows = start.length
    ? start.map((d) => ({ target: d.target, amount: String(d.amount), note: d.note || '' }))
    : [blank()];
  const choices = () => {
    const ls = lines(),
      seen = new Map();
    ls.forEach((l) => l.code && !seen.has(l.code) && seen.set(l.code, groupName(l)));
    return [['all', 'All items'], ...[...seen].map(([c, n]) => [c, n ? `${c} · ${n}` : c])];
  };
  const read = () =>
    $$('[data-drow]', box).forEach((r, i) => {
      rows[i] = {
        target: $('select', r).value,
        amount: $('[name=da]', r).value,
        note: $('[name=dn]', r).value,
      };
    });
  const draw = () => {
    const ch = choices();
    box.innerHTML =
      rows
        .map((d, i) => {
          const used = rows.filter((x, j) => j !== i).map((x) => x.target);
          const opts = ch.filter(([v]) => !used.includes(v) || v === d.target);
          const stale = d.target && !ch.some(([v]) => v === d.target);
          return `<div class="drow" data-drow><label class="f"><span>Discount on</span><select aria-label="Discount on"><option value="">Choose…</option>${opts.map(([v, n]) => `<option value="${esc(v)}" ${v === d.target ? 'selected' : ''}>${esc(n)}</option>`).join('')}${stale ? `<option value="${esc(d.target)}" selected>${esc(d.target)} (not in bill)</option>` : ''}</select></label>
            <label class="f"><span>Amount (₹)</span><input name="da" data-money inputmode="decimal" placeholder="0" value="${esc(d.amount)}"></label>
            <label class="f"><span>Remark <i>(optional)</i></span><input name="dn" maxlength="80" placeholder="For example: Rs 2 off each pair" value="${esc(d.note)}"></label>
            ${rows.length > 1 ? `<button type="button" class="btn sm danger" data-dx="${i}" aria-label="Remove this discount">Remove</button>` : ''}</div>`;
        })
        .join('') +
      (rows.length < ch.length
        ? '<button type="button" class="btn sm" data-dadd>+ Add discount</button>'
        : '');
    $$('[data-dx]', box).forEach(
      (b) =>
        (b.onclick = () => {
          read();
          rows.splice(+b.dataset.dx, 1);
          draw();
          changed();
        }),
    );
    const add = $('[data-dadd]', box);
    if (add)
      add.onclick = () => {
        read();
        rows.push(blank());
        draw();
        $$('[data-drow] select', box).at(-1)?.focus();
        changed();
      };
  };
  box.oninput = box.onchange = (e) => {
    read();
    if (e.type === 'change' && e.target.tagName === 'SELECT') draw();
    changed();
  };
  draw();
  return {
    refresh: () => (read(), draw()),
    // Discounts with an amount, ready to save.
    list: () =>
      rows
        .filter((d) => +d.amount > 0)
        .map((d) => ({ target: d.target, amount: r2(+d.amount), note: d.note.trim().replace(/\s+/g, ' ') })),
    raw: () => rows,
    check() {
      const ls = lines(),
        byCode = codeAmounts(ls),
        sub = billMath(ls).sub;
      for (const d of rows) {
        if (!(+d.amount > 0)) continue;
        if (!d.target) return 'Choose what each discount is for: All items or a code.';
        if (d.target !== 'all' && !(d.target in byCode))
          return `${d.target} is no longer in this bill. Remove its discount.`;
        if (d.target !== 'all' && +d.amount > byCode[d.target])
          return `The discount on ${d.target} can't be more than ${rs(byCode[d.target])}.`;
        if (d.note && !plain(d.note))
          return 'Use English letters in the discount remark, so the PDF prints correctly.';
      }
      const tot = rows.reduce((a, d) => a + (+d.amount > 0 ? +d.amount : 0), 0);
      return tot > sub + 0.001 ? `Discounts can't be more than the shoes total of ${rs(sub)}.` : '';
    },
  };
}
