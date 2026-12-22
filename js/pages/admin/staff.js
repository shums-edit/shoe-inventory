// Staff tab: add staff, remove access, password reset.

import { pwField } from '../../components/fields.js';
import { $, $$, clean, esc, stop } from '../../core/helpers.js';
import { busy, friendly, toast } from '../../components/messages.js';
import {
  auth,
  createUserWithEmailAndPassword,
  deleteApp,
  deleteUser,
  getAuth,
  initializeApp,
  onSnapshot,
  sendPasswordResetEmail,
  serverTimestamp,
  signOut,
} from '../../../firebase/firebase.js';
import { firebaseConfig } from '../../../firebase/firebase-config.js';
import { C, D, log, tx } from '../../core/database.js';
import { S } from '../../core/state.js';
import { confirmDlg } from '../../components/dialog.js';

export function staffView(b) {
  b.innerHTML = `<div class="two"><section><h2 style="margin-bottom:10px">Logins</h2><div id="sf"></div></section><form class="panel" novalidate><h2>Add staff</h2><div class="grid"><label class="f"><span>Name</span><input name="name" maxlength="40"></label><label class="f"><span>Email</span><input name="email" type="email" autocomplete="off"></label><label class="f"><span>Password</span>${pwField('pass', 'new-password')}</label></div><div class="err" role="alert"></div><button class="btn go" style="margin-top:14px">Add staff</button></form></div>`;
  const f = $('form', b);
  f.onsubmit = (e) => {
    e.preventDefault();
    const name = clean(f.name.value),
      email = f.email.value.trim().toLowerCase(),
      er = $('.err', f);
    er.textContent = !name
      ? 'Enter the name.'
      : !/^\S+@\S+\.\S+$/.test(email)
        ? 'Enter a valid email address.'
        : f.pass.value.length < 6
          ? 'Password must be at least 6 characters.'
          : '';
    if (er.textContent) return;
    busy($('.go', f), async () => {
      if (!navigator.onLine) stop('No internet connection. Nothing was saved.');
      const a2 = initializeApp(firebaseConfig, 'staff' + Date.now()); // second connection, so the admin stays signed in
      try {
        const cr = await createUserWithEmailAndPassword(getAuth(a2), email, f.pass.value);
        try {
          await tx(async (t) => {
            t.set(D('users', cr.user.uid), {
              name,
              email,
              role: 'staff',
              active: true,
              createdAt: serverTimestamp(),
            });
            log(t, 'Staff', `Added staff ${name} (${email})`);
          });
        } catch (x) {
          await deleteUser(cr.user).catch(() => {});
          throw x;
        }
      } finally {
        await signOut(getAuth(a2)).catch(() => {});
        await deleteApp(a2).catch(() => {});
      }
      f.reset();
      toast(`${name} can now sign in`);
    });
  };
  S.viewSubs.push(
    onSnapshot(
      C('users'),
      (s) => {
        const l = $('#sf');
        if (!l) return;
        const us = s.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, c) => a.role.localeCompare(c.role) || String(a.name).localeCompare(c.name));
        l.innerHTML = `<div class="list-rows">${us.map((u) => `<div class="li"><b>${esc(u.name)}</b><span class="right"><span class="pill ${u.active ? 'good' : 'bad'}">${u.active ? (u.role === 'admin' ? 'Admin' : 'Staff') : 'Turned off'}</span></span><span class="small muted full">${esc(u.email || '')}</span>${u.role === 'admin' ? '' : `<div class="row full"><button class="btn sm" data-reset="${u.id}">Send password reset</button><button class="btn sm ${u.active ? 'danger' : ''}" data-tog="${u.id}">${u.active ? 'Remove access' : 'Give access again'}</button></div>`}</div>`).join('')}</div>`;
        const get = (id) => us.find((u) => u.id === id);
        $$('[data-reset]', l).forEach(
          (x) =>
            (x.onclick = () =>
              busy(x, async () => {
                const u = get(x.dataset.reset);
                await sendPasswordResetEmail(auth, u.email);
                toast(`Reset link sent to ${u.email}`);
              })),
        );
        $$('[data-tog]', l).forEach(
          (x) =>
            (x.onclick = async () => {
              const u = get(x.dataset.tog);
              if (
                u.active &&
                !(await confirmDlg(
                  `Remove access for ${u.name}?`,
                  'They will be signed out straight away. Their old entries stay in the records.',
                  'Remove access',
                  true,
                ))
              )
                return;
              busy(x, () =>
                tx(async (t) => {
                  t.update(D('users', u.id), { active: !u.active });
                  log(t, 'Staff', `${u.active ? 'Removed access for' : 'Gave access again to'} ${u.name}`);
                }),
              );
            }),
        );
      },
      (e) => toast(friendly(e), true),
    ),
  );
}
