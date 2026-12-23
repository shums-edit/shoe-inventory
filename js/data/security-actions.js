// Setting the history delete password (owner only). Firebase rules block everyone else.

import { getDoc, serverTimestamp } from '../../firebase/firebase.js';
import { D, log, tx } from '../core/database.js';
import { hashPassword } from '../core/password.js';

export async function passwordIsSet() {
  return (await getDoc(D('security', 'main'))).exists();
}

export async function setDeletePassword(p) {
  const key = await hashPassword(p);
  await tx(async (t) => {
    const ref = D('security', 'main'),
      cur = await t.get(ref),
      old = cur.data()?.key;
    if (old && old !== key) t.delete(D('deleteKeys', old)); // the old password stops working straight away
    t.set(D('deleteKeys', key), { at: serverTimestamp() });
    t.set(ref, { key, changedAt: serverTimestamp() });
    log(t, 'Settings', old ? 'Changed the history delete password' : 'Set the history delete password');
  });
}
