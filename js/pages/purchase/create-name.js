// Create new brand or colour, with the duplicate check.

import { openDlg } from '../../components/dialog.js';
import { $, clean, esc, key, plain } from '../../core/helpers.js';

export function askName(what, start, exists, done) {
  openDlg(
    `<h2>Create new ${what}</h2><form><label class="f"><span>${what === 'brand' ? 'Brand name' : 'Colour name'}</span><input name="n" maxlength="40" required value="${esc(start)}"></label><div class="err" role="alert"></div><div class="actions"><button class="btn go">Create ${what}</button></div></form>`,
    (d) => {
      const f = $('form', d),
        err = $('.err', d);
      f.n.focus();
      f.onsubmit = (e) => {
        e.preventDefault();
        const n = clean(f.n.value);
        if (!key(n)) return (err.textContent = 'Enter a name with letters or numbers.');
        if (!plain(n))
          return (err.textContent = 'Use English letters, so the name prints correctly on bills.');
        const dup = exists(key(n));
        if (dup) return (err.textContent = `${dup} already exists. Close this and pick it from the list.`);
        d.close();
        done(n);
      };
    },
  );
}
