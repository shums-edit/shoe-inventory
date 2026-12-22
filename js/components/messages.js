// Pop-up messages, error wording and button loading state.

import { $, Stop } from '../core/helpers.js';

export let toastTimer;

export function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = bad ? 'bad' : '';
  try {
    t.hidePopover();
  } catch {}
  try {
    t.showPopover();
  } catch {}
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => {
      try {
        t.hidePopover();
      } catch {}
    },
    bad ? 6500 : 3500,
  );
}

export function friendly(e) {
  if (e instanceof Stop) return e.message;
  console.error(e);
  const c = e?.code || '';
  if (c.includes('permission-denied'))
    return 'You are not allowed to do this. If the app was just set up, check that the security rules are published.';
  if (c.includes('unavailable') || c.includes('network')) return 'No internet connection. Nothing was saved.';
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return 'Email or password is wrong.';
  if (c.includes('invalid-email')) return 'Enter a valid email address.';
  if (c.includes('too-many-requests')) return 'Too many tries. Wait a few minutes and try again.';
  if (c.includes('email-already-in-use'))
    return 'This email already has a login. Use a different email, or turn the old login back on below.';
  if (c.includes('weak-password')) return 'Password must be at least 6 characters.';
  if (c.includes('resource-exhausted'))
    return "Today's free Firebase limit is used up. Try again tomorrow or upgrade the plan.";
  return 'Something went wrong. Please try again.';
}

export async function busy(btn, fn) {
  if (btn?.disabled) return;
  const old = btn?.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Please wait…';
  }
  try {
    return await fn();
  } catch (e) {
    toast(friendly(e), true);
  } finally {
    if (btn?.isConnected) {
      btn.disabled = false;
      btn.textContent = old;
    }
  }
}

export const root = $('#app');
