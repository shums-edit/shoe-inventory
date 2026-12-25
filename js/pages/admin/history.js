// History tab: every action with date and time. Admins can download a backup and delete records with the password.

import { $, $$, esc, nf, showTime, today } from '../../core/helpers.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { getDocs, limit, orderBy, query, startAfter, where } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';
import { openDlg } from '../../components/dialog.js';
import { pwField } from '../../components/fields.js';
import { hashPassword, PASSWORD_LENGTH, validPassword } from '../../core/password.js';
import { checkDeletePassword, deleteHistory } from '../../data/history-actions.js';
import { downloadBackup } from '../../backup/backup.js';

export function historyView(b) {
  const types = [
    'Purchase',
    'Sale',
    'Payment',
    'Discount',
    'Return',
    'Cancel',
    'Edit',
    'Recycle bin',
    'Delete',
    'Staff',
    'Settings',
    'Clean',
  ];
  b.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:12px"><button class="btn" id="backup">Download backup (zip)</button></div>
    <div class="grid" style="margin-bottom:14px"><label class="f"><span>From</span><input type="date" id="hf" max="${today()}"></label><label class="f"><span>To</span><input type="date" id="ht" max="${today()}"></label><label class="f"><span>Action</span><select id="hy"><option value="">All actions</option>${types.map((t) => `<option>${t}</option>`).join('')}</select></label></div>
    <div class="row pick-bar" id="hbar" hidden><label class="check"><input type="checkbox" id="hall"> Select all shown</label><span class="muted" id="hcount"></span><button class="btn sm danger" id="hdel" disabled>Delete selected</button></div>
    <div id="hl"></div>`;
  $('#backup').onclick = (e) =>
    busy(e.currentTarget, async () => {
      await downloadBackup();
      toast('Backup downloaded');
    });
  let docs,
    last,
    end,
    run = 0;
  const picked = new Set();
  const shown = () => {
    const y = $('#hy').value;
    return docs.filter((d) => !y || d.type === y);
  };
  const bar = () => {
    const r = shown(),
      n = r.filter((h) => picked.has(h.id)).length;
    $('#hbar').hidden = !r.length;
    $('#hcount').textContent = picked.size ? `${nf.format(picked.size)} selected` : '';
    $('#hdel').disabled = !picked.size;
    $('#hall').checked = !!r.length && n === r.length;
    $('#hall').indeterminate = n > 0 && n < r.length;
  };
  const draw = () => {
    const r = shown();
    $('#hl').innerHTML =
      (r.length
        ? `<div class="list-rows">${r.map((h) => `<label class="li hrow"><input type="checkbox" data-h="${h.id}" ${picked.has(h.id) ? 'checked' : ''} aria-label="Select this record"><span><span class="pill">${esc(h.type)}</span> ${esc(h.text)}<span class="small muted" style="display:block">${showTime(h.at)}, by ${esc(h.byName)}</span></span></label>`).join('')}</div>`
        : `<div class="empty"><p>${end ? 'Nothing recorded here.' : 'Nothing in the latest records. Load older ones below.'}</p></div>`) +
      (end ? '' : '<button class="btn wide" id="more" style="margin-top:10px">Show older records</button>');
    $$('[data-h]', b).forEach(
      (c) => (c.onchange = () => (c.checked ? picked.add(c.dataset.h) : picked.delete(c.dataset.h), bar())),
    );
    const m = $('#more');
    if (m) m.onclick = () => busy(m, load);
    bar();
  };
  $('#hall').onchange = (e) => {
    shown().forEach((h) => (e.target.checked ? picked.add(h.id) : picked.delete(h.id)));
    draw();
  };
  $('#hdel').onclick = () => askDelete([...picked], () => start());
  const load = async () => {
    const me = run,
      c = [];
    const a = $('#hf').value,
      z = $('#ht').value;
    if (a) c.push(where('at', '>=', new Date(a + 'T00:00')));
    if (z) c.push(where('at', '<=', new Date(z + 'T23:59:59.999')));
    c.push(orderBy('at', 'desc'));
    if (last) c.push(startAfter(last));
    c.push(limit(100));
    const s = await getDocs(query(C('history'), ...c));
    if (me !== run || !$('#hl')) return;
    docs.push(...s.docs.map((d) => ({ id: d.id, ...d.data() })));
    last = s.docs.at(-1) || last;
    end = s.size < 100;
    draw();
  };
  const start = () => {
    run++;
    docs = [];
    last = null;
    end = false;
    picked.clear();
    $('#hl').innerHTML = '<div class="empty">Loading…</div>';
    bar();
    load().catch((e) => toast(friendly(e), true));
  };
  $('#hf').onchange = $('#ht').onchange = start;
  $('#hy').onchange = draw;
  start();
}

function askDelete(ids, done) {
  openDlg(
    `<h2>Delete ${nf.format(ids.length)} ${ids.length === 1 ? 'record' : 'records'}?</h2>
    <p>They will be deleted for good. There is no recycle bin.</p>
    <p class="small muted" style="margin-top:6px">To keep a copy, close this and use <b>Download backup (zip)</b> first.</p>
    <form novalidate><label class="f" style="margin-top:14px"><span>Delete password (${PASSWORD_LENGTH} digits)</span>${pwField('p', 'off')}</label>
    <div class="err" role="alert"></div><div class="actions"><button class="btn danger fill">Delete for good</button></div></form>`,
    (d) => {
      const f = $('form', d);
      Object.assign(f.p, { inputMode: 'numeric', maxLength: PASSWORD_LENGTH });
      f.p.oninput = () => (f.p.value = f.p.value.replace(/\D/g, '').slice(0, PASSWORD_LENGTH));
      f.p.focus();
      f.onsubmit = (e) => {
        e.preventDefault();
        const er = $('.err', f),
          btn = $('.fill', f);
        er.textContent = validPassword(f.p.value) ? '' : `Enter the ${PASSWORD_LENGTH}-digit password.`;
        if (er.textContent) return;
        busy(btn, async () => {
          const key = await hashPassword(f.p.value);
          await checkDeletePassword(key);
          await deleteHistory(
            ids,
            key,
            (n) =>
              ids.length > 400 && (btn.textContent = `Deleting ${nf.format(n)} of ${nf.format(ids.length)}…`),
          );
          d.close();
          toast(`${nf.format(ids.length)} ${ids.length === 1 ? 'record' : 'records'} deleted`);
          done();
        });
      };
    },
  );
}
