// Admin page: Money, History, Recycle bin, Staff, Settings and (owner only) Security.

import { S } from '../../core/state.js';
import { segs, wireSegs } from '../../components/tabs.js';
import { moneyView } from './money.js';
import { historyView } from './history.js';
import { staffView } from './staff.js';
import { settingsView } from './settings.js';
import { $ } from '../../core/helpers.js';
import { securityView } from './security.js';
import { binView } from './recycle-bin.js';
import { drawBadge, markHistorySeen } from '../../data/history-badge.js';

export function adminView(m) {
  const owner = S.me?.owner === true,
    sub = S.sub.admin === 'security' && !owner ? 'money' : S.sub.admin || 'money';
  m.innerHTML = `<div class="head"><h1>Admin</h1></div>${segs(
    'admin',
    [
      ['money', 'Money'],
      ['history', 'History'],
      ['bin', 'Recycle bin'],
      ['staff', 'Staff'],
      ['settings', 'Settings'],
      ...(owner ? [['security', 'Security']] : []),
    ],
    sub,
  )}<div id="adm"></div>`;
  wireSegs('admin');
  if (sub === 'history') markHistorySeen();
  drawBadge();
  ({
    money: moneyView,
    history: historyView,
    staff: staffView,
    settings: settingsView,
    security: securityView,
    bin: binView,
  })[sub]($('#adm'));
}
