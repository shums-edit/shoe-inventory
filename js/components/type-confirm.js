// A box where the person must type CLEAN ALL DATA before something is deleted for good.

import { openDlg } from './dialog.js';
import { busy } from './messages.js';
import { $ } from '../core/helpers.js';

export const CONFIRM_TEXT = 'CLEAN ALL DATA';

export function typeToConfirm(title, body, okText, run) {
  openDlg(
    `<h2>${title}</h2><p>${body}</p><form novalidate><label class="f" style="margin-top:14px"><span>Type <b>${CONFIRM_TEXT}</b> to confirm</span><input name="t" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <div class="err" role="alert"></div><div class="actions"><button class="btn danger fill" disabled>${okText}</button></div></form>`,
    (d) => {
      const f = $('form', d),
        btn = $('.fill', f);
      f.t.focus();
      f.t.oninput = () => (btn.disabled = f.t.value.trim() !== CONFIRM_TEXT);
      f.onsubmit = (e) => {
        e.preventDefault();
        if (f.t.value.trim() !== CONFIRM_TEXT) return;
        busy(btn, async () => {
          await run((t) => (btn.textContent = t));
          d.close();
        });
      };
    },
  );
}
