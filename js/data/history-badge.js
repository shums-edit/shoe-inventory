// The red number on Admin and History: actions by other people since this admin last opened History.

import { getDoc, limit, onSnapshot, query, serverTimestamp, where } from '../../firebase/firebase.js';
import { C, D, tx } from '../core/database.js';
import { $$ } from '../core/helpers.js';
import { S, isAdmin } from '../core/state.js';

let off = null;

export function drawBadge() {
  const n = S.unseen || 0,
    text = n > 99 ? '99+' : String(n);
  $$('[data-go="admin"], [data-seg="history"]').forEach((el) => {
    let b = el.querySelector('.badge');
    if (!n) return b?.remove();
    if (!b) {
      b = document.createElement('span');
      b.className = 'badge';
      el.append(b);
    }
    b.textContent = text;
    b.setAttribute('aria-label', `${text} new in history`);
  });
}

function listen(since) {
  off?.();
  off = onSnapshot(
    query(C('history'), where('at', '>', since), limit(101)),
    (s) => {
      S.unseen = s.docs.filter((d) => d.data().by !== S.user?.uid).length;
      drawBadge();
    },
    () => {},
  );
}

export async function startBadge() {
  S.unseen = 0;
  if (!isAdmin()) return;
  let since = new Date(0);
  try {
    since = (await getDoc(D('seen', S.user.uid))).data()?.at?.toDate?.() || since;
  } catch {}
  listen(since);
  S.subs.push(() => {
    off?.();
    off = null;
  });
}

export async function markHistorySeen() {
  const now = new Date();
  S.unseen = 0;
  drawBadge();
  try {
    await tx(async (t) => t.set(D('seen', S.user.uid), { at: serverTimestamp() }));
  } catch {}
  if (off) listen(now);
}
