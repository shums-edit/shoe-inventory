// History tab.

import { $, esc, showTime, today } from '../../core/helpers.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { getDocs, limit, orderBy, query, startAfter, where } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';

export function historyView(b) {
  const types = ['Purchase', 'Sale', 'Payment', 'Discount', 'Return', 'Cancel', 'Edit', 'Delete', 'Staff', 'Settings'];
  b.innerHTML = `<div class="grid" style="margin-bottom:14px"><label class="f"><span>From</span><input type="date" id="hf" max="${today()}"></label><label class="f"><span>To</span><input type="date" id="ht" max="${today()}"></label><label class="f"><span>Action</span><select id="hy"><option value="">All actions</option>${types.map((t) => `<option>${t}</option>`).join('')}</select></label></div><div id="hl"></div>`;
  let docs,
    last,
    end,
    run = 0;
  const draw = () => {
    const y = $('#hy').value,
      r = docs.filter((d) => !y || d.type === y);
    $('#hl').innerHTML =
      (r.length
        ? `<div class="list-rows">${r.map((h) => `<div class="li"><span class="full"><span class="pill">${esc(h.type)}</span> ${esc(h.text)}</span><span class="small muted full">${showTime(h.at)}, by ${esc(h.byName)}</span></div>`).join('')}</div>`
        : `<div class="empty"><p>${end ? 'Nothing recorded here.' : 'Nothing in the latest records. Load older ones below.'}</p></div>`) +
      (end ? '' : '<button class="btn wide" id="more" style="margin-top:10px">Show older records</button>');
    const m = $('#more');
    if (m) m.onclick = () => busy(m, load);
  };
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
    docs.push(...s.docs.map((d) => d.data()));
    last = s.docs.at(-1) || last;
    end = s.size < 100;
    draw();
  };
  const start = () => {
    run++;
    docs = [];
    last = null;
    end = false;
    $('#hl').innerHTML = '<div class="empty">Loading…</div>';
    load().catch((e) => toast(friendly(e), true));
  };
  $('#hf').onchange = $('#ht').onchange = start;
  $('#hy').onchange = draw;
  start();
}
