// Manufacturer codes: the part of a shoe code before the hyphen. "111-429" belongs to manufacturer 111.

import { clean, key } from './helpers.js';
import { S } from './state.js';

// A code must look like 111-429 or SD-12: letters or numbers, a hyphen, then the rest.
export const validCode = (c) => /^[A-Za-z0-9]+-[A-Za-z0-9][A-Za-z0-9 ./-]*$/.test(clean(c));

export const mfrCodeOf = (c) => (clean(c).includes('-') ? clean(c).split('-')[0].toUpperCase() : '');

// The saved manufacturer for a manufacturer code, if any.
export const mfrByCode = (code) => (code ? S.manufacturers.find((m) => m.id === key(code)) : null);

// Shoes are grouped by manufacturer code; shoes with only a name are grouped by that name.
export const groupKey = (x) => {
  const code = x.mfrCode || mfrCodeOf(x.code);
  return code ? 'c:' + key(code) : x.manufacturer ? 'n:' + key(x.manufacturer) : 'none';
};

export const groupName = (x) => {
  const code = x.mfrCode || mfrCodeOf(x.code);
  return mfrByCode(code)?.name || x.manufacturer || '';
};

export const groupLabel = (x) => {
  const code = x.mfrCode || mfrCodeOf(x.code),
    name = groupName(x);
  return name && code ? `${name} · ${code}` : code ? `Code ${code}` : name || 'No manufacturer';
};
