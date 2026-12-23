// Deleting history records for good. Firebase itself checks the password on every delete.

import { serverTimestamp } from '../../firebase/firebase.js';
import { D, tx } from '../core/database.js';
import { S } from '../core/state.js';
import { stop } from '../core/helpers.js';

const pass = (t, key) => t.set(D('deleteRequests', S.user.uid), { key, at: serverTimestamp() });

export async function checkDeletePassword(key) {
  try {
    await tx(async (t) => pass(t, key));
  } catch (e) {
    if (String(e?.code).includes('permission-denied')) stop('Wrong password. Nothing was deleted.');
    throw e;
  }
}

export async function deleteHistory(ids, key, progress) {
  for (let i = 0; i < ids.length; i += 400) {
    await tx(async (t) => {
      pass(t, key);
      ids.slice(i, i + 400).forEach((id) => t.delete(D('history', id)));
    });
    progress?.(Math.min(ids.length, i + 400));
  }
}
