// Starts the app and decides whether to show sign-in or the pages.

import { auth, configured, onAuthStateChanged, onSnapshot, signOut } from '../firebase/firebase.js';
import { friendly, root } from './components/messages.js';
import { DEFAULTS, S } from './core/state.js';
import { $, $$ } from './core/helpers.js';
import { resetBill } from './pages/sale/new-bill.js';
import { loginView } from './pages/login.js';
import { D } from './core/database.js';
import { shell, startApp } from './pages/layout.js';

if (!configured) {
  root.innerHTML = `<div class="login"><div class="panel"><h1>Connect Firebase</h1><p style="margin-top:10px">The app is ready, but it isn't connected to a Firebase project yet.</p><p style="margin-top:10px">Open <code>firebase/firebase-config.js</code> and replace the values that start with <code>PASTE</code>.</p></div></div>`;
} else {
  root.innerHTML = '<div class="login"><p style="color:#fff">Loading…</p></div>';
  let loginMsg = '',
    offMe;
  onAuthStateChanged(auth, (u) => {
    offMe?.();
    S.subs.forEach((f) => f());
    S.viewSubs.forEach((f) => f());
    Object.assign(S, {
      user: u,
      me: null,
      subs: [],
      viewSubs: [],
      items: [],
      brands: [],
      colours: [],
      clients: [],
      manufacturers: [],
      settings: { ...DEFAULTS },
      view: 'inventory',
      sub: {},
      ready: new Set(),
    });
    try {
      $('#toast').hidePopover();
    } catch {}
    resetBill();
    $$('dialog').forEach((d) => d.close());
    if (!u) {
      loginView(loginMsg);
      loginMsg = '';
      return;
    }
    offMe = onSnapshot(
      D('users', u.uid),
      (s) => {
        if (!s.exists() && s.metadata?.fromCache) return;
        const d = s.data();
        if (!d || d.active !== true) {
          loginMsg = d
            ? 'This login has been turned off. Ask the admin.'
            : 'This login has no access yet. The admin must add it in Staff.';
          signOut(auth);
          return;
        }
        const first = !S.me,
          changed = S.me && S.me.role !== d.role;
        S.me = d;
        if (first) startApp();
        else if (changed) shell();
      },
      (e) => {
        loginMsg = friendly(e);
        signOut(auth);
      },
    );
  });
}
