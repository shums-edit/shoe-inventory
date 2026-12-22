// Sale page: chooses between New bill, Sold and Balance due.

import { S } from '../../core/state.js';
import { segs, wireSegs } from '../../components/tabs.js';
import { $ } from '../../core/helpers.js';
import { newBill } from './new-bill.js';
import { soldList } from './sold.js';
import { dueList } from './balance-due.js';

export function saleView(m) {
  const sub = S.sub.sale || 'new';
  m.innerHTML = `<div class="head"><h1>Sale</h1></div>${segs(
    'sale',
    [
      ['new', 'New bill'],
      ['sold', 'Sold'],
      ['due', 'Balance due'],
    ],
    sub,
  )}<div id="sale"></div>`;
  wireSegs('sale');
  const b = $('#sale');
  sub === 'new' ? newBill(b) : sub === 'sold' ? soldList(b) : dueList(b);
}
