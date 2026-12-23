// Turns the 10-digit delete password into a scrambled code (SHA-256), so the real digits are never stored.

import { firebaseConfig } from '../../firebase/firebase-config.js';

export const PASSWORD_LENGTH = 10;
export const validPassword = (p) => new RegExp(`^\\d{${PASSWORD_LENGTH}}$`).test(p);

export async function hashPassword(p) {
  const data = new TextEncoder().encode(`shoe-inventory:${firebaseConfig.projectId}:${p}`);
  // The browser's own tool only works on https pages, so there is a built-in copy for other cases.
  const bytes = crypto.subtle ? new Uint8Array(await crypto.subtle.digest('SHA-256', data)) : sha256(data);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sha256(msg) {
  const K = [],
    H = [];
  const frac = (x) => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
  for (let n = 2, c = 0; c < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
    if (!prime) continue;
    if (c < 8) H.push(frac(n ** 0.5));
    K.push(frac(n ** (1 / 3)));
    c++;
  }
  const len = msg.length,
    total = Math.ceil((len + 9) / 64) * 64,
    m = new Uint8Array(total);
  m.set(msg);
  m[len] = 0x80;
  new DataView(m.buffer).setUint32(total - 4, len * 8);
  const w = new Uint32Array(64),
    rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = new DataView(m.buffer).getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3),
        s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0,
        t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i] + v) >>> 0));
  }
  const out = new Uint8Array(32);
  H.forEach((v, i) => new DataView(out.buffer).setUint32(i * 4, v));
  return out;
}
