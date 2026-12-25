// Sign-in page.

import { friendly, root, toast } from '../components/messages.js';
import { pwField } from '../components/fields.js';
import { $, esc } from '../core/helpers.js';
import { auth, sendPasswordResetEmail, signInWithEmailAndPassword } from '../../firebase/firebase.js';

export function loginView(msg = '') {
  root.innerHTML = `<div class="login"><div class="panel"><div class="login-brand"><img src="assets/logo.png" alt="Nine Inches" width="745" height="140"></div><p class="muted">Sign in to continue</p>
    <form><label class="f"><span>Email</span><input type="email" name="email" autocomplete="username" required></label>
    <label class="f"><span>Password</span>${pwField('pass', 'current-password')}</label>
    <div class="err" role="alert">${esc(msg)}</div><button class="btn go wide">Sign in</button>
    <button type="button" class="link" data-forgot>Forgot password?</button></form></div></div>`;
  const f = $('form', root),
    err = $('.err', f);
  f.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    const b = $('.go', f);
    b.disabled = true;
    try {
      await signInWithEmailAndPassword(auth, f.email.value.trim(), f.pass.value);
    } catch (x) {
      err.textContent = friendly(x);
      b.disabled = false;
    }
  };
  $('[data-forgot]', f).onclick = async () => {
    if (!f.email.value.trim()) {
      err.textContent = 'Enter your email first, then tap Forgot password.';
      return;
    }
    try {
      await sendPasswordResetEmail(auth, f.email.value.trim());
      toast('If this email has a login, a reset link is on its way.');
    } catch (x) {
      err.textContent = friendly(x);
    }
  };
}
