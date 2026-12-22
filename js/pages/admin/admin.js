// Admin page: chooses between Money, History, Staff and Settings.

import { S } from '../../core/state.js';
import { segs, wireSegs } from '../../components/tabs.js';
import { moneyView } from './money.js';
import { historyView } from './history.js';
import { staffView } from './staff.js';
import { settingsView } from './settings.js';
import { $ } from '../../core/helpers.js';

export function adminView(m) {
  const sub = S.sub.admin || 'money';
  m.innerHTML = `<div class="head"><h1>Admin</h1></div>${segs(
    'admin',
    [
      ['money', 'Money'],
      ['history', 'History'],
      ['staff', 'Staff'],
      ['settings', 'Settings'],
    ],
    sub,
  )}<div id="adm"></div>`;
  wireSegs('admin');
  ({ money: moneyView, history: historyView, staff: staffView, settings: settingsView })[sub]($('#adm'));
}
