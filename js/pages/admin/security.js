// Security tab: only the owner sees it. Sets the 10-digit password needed to delete history.

import { pwField } from '../../components/fields.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { $ } from '../../core/helpers.js';
import { PASSWORD_LENGTH, validPassword } from '../../core/password.js';
import { passwordIsSet, setDeletePassword } from '../../data/security-actions.js';

export async function securityView(b) {
  b.innerHTML = '<div class="empty">Loading…</div>';
  let set;
  try {
    set = await passwordIsSet();
  } catch (e) {
    b.innerHTML = `<div class="empty"><p>${friendly(e)}</p></div>`;
    return;
  }
  if (!b.isConnected) return;
  b.innerHTML = `<form class="panel" novalidate style="max-width:520px"><h2>History delete password</h2>
    <p class="muted" style="margin-bottom:14px">${set ? 'A password is set. Enter a new one to change it. The old password stops working straight away.' : 'No password yet, so nobody can delete history. Set one below.'}</p>
    <p class="small muted" style="margin-bottom:14px">Only your account sees this tab. Admins who know the password can delete history, but they can't change it.</p>
    <div class="grid"><label class="f"><span>New password (${PASSWORD_LENGTH} digits)</span>${pwField('p1', 'new-password')}</label><label class="f"><span>Type it again</span>${pwField('p2', 'new-password')}</label></div>
    <div class="err" role="alert"></div><button class="btn go" style="margin-top:14px">${set ? 'Change password' : 'Set password'}</button></form>`;
  const f = $('form', b);
  [f.p1, f.p2].forEach((i) => {
    i.inputMode = 'numeric';
    i.maxLength = PASSWORD_LENGTH;
    i.minLength = PASSWORD_LENGTH;
    i.oninput = () => (i.value = i.value.replace(/\D/g, '').slice(0, PASSWORD_LENGTH));
  });
  f.onsubmit = (e) => {
    e.preventDefault();
    const er = $('.err', f);
    er.textContent = !validPassword(f.p1.value)
      ? `The password must be exactly ${PASSWORD_LENGTH} digits.`
      : f.p1.value !== f.p2.value
        ? "The two passwords don't match."
        : '';
    if (er.textContent) return;
    busy($('.go', f), async () => {
      await setDeletePassword(f.p1.value);
      toast(set ? 'Password changed' : 'Password set');
      securityView(b);
    });
  };
}
