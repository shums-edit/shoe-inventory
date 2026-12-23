// Staff tab: add logins (staff or admin), change role, remove access, password reset.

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
import { HIDDEN_LOGINS } from '../../config/hidden-logins.js';

const ROLE = { staff: 'Staff', admin: 'Admin' };
const hidden = (email) =>
  HIDDEN_LOGINS.map((x) => x.trim().toLowerCase()).includes(String(email || '').toLowerCase());

export function staffView(b) {
  b.innerHTML = `<div class="two"><section><h2 style="margin-bottom:10px">Logins</h2><div id="sf"></div></section><form class="panel" novalidate><h2>Add login</h2><div class="grid"><label class="f"><span>Name</span><input name="name" maxlength="40"></label><label class="f"><span>Email</span><input name="email" type="email" autocomplete="off"></label><label class="f"><span>Password</span>${pwField('pass', 'new-password')}</label><label class="f"><span>Role</span><select name="role"><option value="staff">Staff</option><option value="admin">Admin</option></select></label></div><p class="small muted" style="margin-top:8px">Admin can also see Admin, cancel bills, accept returns and edit purchases.</p><div class="err" role="alert"></div><button class="btn go" style="margin-top:14px">Add login</button></form></div>`;
  const f = $('form', b);
  f.onsubmit = (e) => {
    e.preventDefault();
    const name = clean(f.name.value),
      email = f.email.value.trim().toLowerCase(),
      role = f.role.value === 'admin' ? 'admin' : 'staff',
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
              role,
              active: true,
              createdAt: serverTimestamp(),
            });
            log(t, 'Staff', `Added ${ROLE[role].toLowerCase()} ${name} (${email})`);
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
      toast(`${name} can now sign in as ${ROLE[role]}`);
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
          .filter((u) => !hidden(u.email))
          .sort((a, c) => a.role.localeCompare(c.role) || String(a.name).localeCompare(c.name));
        l.innerHTML = us.length
          ? `<div class="list-rows">${us
              .map((u) => {
                const me = u.id === S.user.uid;
                return `<div class="li"><b>${esc(u.name)}${me ? ' <span class="muted">(you)</span>' : ''}</b><span class="right"><span class="pill ${u.active ? 'good' : 'bad'}">${u.active ? ROLE[u.role] || 'Staff' : 'Turned off'}</span></span><span class="small muted full">${esc(u.email || '')}</span>${
                  me
                    ? ''
                    : `<div class="row full"><select class="role-pick" data-role="${u.id}" aria-label="Role for ${esc(u.name)}" style="width:auto;min-height:36px;padding:4px 10px">${Object.entries(
                        ROLE,
                      )
                        .map(
                          ([k, n]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${n}</option>`,
                        )
                        .join(
                          '',
                        )}</select><button class="btn sm" data-reset="${u.id}">Send password reset</button><button class="btn sm ${u.active ? 'danger' : ''}" data-tog="${u.id}">${u.active ? 'Remove access' : 'Give access again'}</button></div>`
                }</div>`;
              })
              .join('')}</div>`
          : '<div class="empty"><p>No other logins yet. Add one with the form.</p></div>';
        const get = (id) => us.find((u) => u.id === id);
        $$('[data-role]', l).forEach(
          (x) =>
            (x.onchange = async () => {
              const u = get(x.dataset.role),
                role = x.value === 'admin' ? 'admin' : 'staff';
              if (
                !(await confirmDlg(
                  `Make ${u.name} ${ROLE[role]}?`,
                  role === 'admin'
                    ? 'They will see Admin, profit totals and History, and can cancel bills, accept returns and edit purchases.'
                    : 'They will no longer see Admin or be able to cancel bills, accept returns or edit purchases.',
                  `Make ${ROLE[role]}`,
                  role === 'admin',
                ))
              ) {
                x.value = u.role;
                return;
              }
              x.disabled = true;
              try {
                await tx(async (t) => {
                  t.update(D('users', u.id), { role });
                  log(t, 'Staff', `Changed ${u.name} from ${ROLE[u.role] || u.role} to ${ROLE[role]}`);
                });
                toast(`${u.name} is now ${ROLE[role]}`);
              } catch (e) {
                x.value = u.role;
                toast(friendly(e), true);
              } finally {
                if (x.isConnected) x.disabled = false;
              }
            }),
        );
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
