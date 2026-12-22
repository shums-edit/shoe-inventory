// Shortcuts for reading and saving in Firestore, and for writing to History.

import { collection, db, doc, runTransaction, serverTimestamp } from '../../firebase/firebase.js';
import { stop } from './helpers.js';
import { S } from './state.js';

export const C = (n) => collection(db, n),
  D = (n, id) => (id ? doc(db, n, id) : doc(C(n)));

export const tx = (fn) => {
  if (!navigator.onLine) stop('No internet connection. Nothing was saved.');
  return runTransaction(db, fn);
};

export const log = (t, type, text) =>
  t.set(D('history'), { type, text, by: S.user.uid, byName: S.me.name, at: serverTimestamp() });

export const stamp = () => ({ by: S.user.uid, byName: S.me.name, createdAt: serverTimestamp() });
