// Recycle bin tab: deleted purchases and bills. Admins restore them, or delete them for good.

import { onSnapshot, orderBy, query } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';
import { $, $$, esc, nf, pairs, rs, shoe, showDate, showTime, sizeText } from '../../core/helpers.js';
import { S } from '../../core/state.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { confirmDlg } from '../../components/dialog.js';
import { typeToConfirm } from '../../components/type-confirm.js';
import { destroyFromBin, restoreFromBin } from '../../data/bin-actions.js';

const describe = (e) =>
  e.kind === 'bill'
    ? `<span class="pill">Bill</span> <b>${esc(e.data.billNo)}</b> · ${esc(e.data.client.name)} · ${pairs(e.data.qty)} · ${rs(e.data.status === 'cancelled' ? e.data.gross : e.data.net)}${e.data.status === 'cancelled' ? ' <span class="pill bad">Cancelled</span>' : ''}<span class="small muted" style="display:block">Bill date ${showDate(e.data.date)}</span>`
    : `<span class="pill">Purchase</span> <b>${esc(shoe(e.data))}</b> · ${pairs(e.data.qty)} at ${rs(e.data.price)}<span class="small muted" style="display:block">Sizes ${esc(sizeText(e.data.sizes))} · bought ${showDate(e.data.date)}</span>`;

export function binView(b) {
  b.innerHTML = `<p class="muted" style="margin-bottom:12px">Deleted purchases and bills stay here until an admin restores them or deletes them for good. Restoring puts the stock back the way it was.</p>
    <div class="row pick-bar" id="bbar" hidden><label class="check"><input type="checkbox" id="ball"> Select all</label><span class="muted" id="bcount"></span><span class="row"><button class="btn sm" id="brest" disabled>Restore</button><button class="btn sm danger" id="bdel" disabled>Delete for good</button></span></div>
    <div id="bl"><div class="empty">Loading…</div></div>`;
  let items = [];
  const picked = new Set();
  const bar = () => {
    for (const id of picked) if (!items.some((e) => e.id === id)) picked.delete(id);
    $('#bbar').hidden = !items.length;
    $('#bcount').textContent = picked.size ? `${nf.format(picked.size)} selected` : '';
    $('#brest').disabled = $('#bdel').disabled = !picked.size;
    $('#ball').checked = !!items.length && picked.size === items.length;
    $('#ball').indeterminate = picked.size > 0 && picked.size < items.length;
  };
  const draw = () => {
    $('#bl').innerHTML = items.length
      ? `<div class="list-rows">${items.map((e) => `<label class="li hrow"><input type="checkbox" data-b="${e.id}" ${picked.has(e.id) ? 'checked' : ''} aria-label="Select this item"><span>${describe(e)}<span class="small muted" style="display:block">Deleted ${showTime(e.deletedAt)} by ${esc(e.deletedByName)}</span></span></label>`).join('')}</div>`
      : '<div class="empty"><h2>The recycle bin is empty</h2><p>Deleted purchases and bills will show here.</p></div>';
    $$('[data-b]', b).forEach(
      (c) => (c.onchange = () => (c.checked ? picked.add(c.dataset.b) : picked.delete(c.dataset.b), bar())),
    );
    bar();
  };
  S.viewSubs.push(
    onSnapshot(
      query(C('bin'), orderBy('deletedAt', 'desc')),
      (s) => {
        if (!$('#bl')) return;
        items = s.docs.map((d) => ({ id: d.id, ...d.data() }));
        draw();
      },
      (e) => toast(friendly(e), true),
    ),
  );
  $('#ball').onchange = (e) => {
    items.forEach((x) => (e.target.checked ? picked.add(x.id) : picked.delete(x.id)));
    draw();
  };
  $('#brest').onclick = async (ev) => {
    const ids = [...picked];
    if (
      !(await confirmDlg(
        `Restore ${ids.length} ${ids.length === 1 ? 'item' : 'items'}?`,
        'They go back where they were, and the stock is updated.',
        'Restore',
      ))
    )
      return;
    busy(ev.target, async () => {
      const failed = [];
      for (const id of ids) {
        try {
          await restoreFromBin(id);
          picked.delete(id);
        } catch (e) {
          failed.push(friendly(e));
        }
      }
      if (failed.length) toast(`${ids.length - failed.length} restored. ${failed[0]}`, true);
      else toast(`${ids.length} restored`);
    });
  };
  $('#bdel').onclick = () => {
    const chosen = items.filter((e) => picked.has(e.id));
    typeToConfirm(
      `Delete ${chosen.length} ${chosen.length === 1 ? 'item' : 'items'} for good?`,
      'They will be removed from the recycle bin and cannot be brought back.',
      'Delete for good',
      async () => {
        await destroyFromBin(chosen);
        picked.clear();
        toast(`${chosen.length} deleted for good`);
      },
    );
  };
}
