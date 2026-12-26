// What the app remembers while it is open: who is signed in, settings, live stock.

export const APP_NAME = 'Nine Inches';
export const CATEGORIES = ['Ladies', 'Gents', 'Kids'];

export const DEFAULTS = {
  shopName: '',
  address: '',
  phone: '',
  gstOn: false,
  gstin: '',
  hsn: '',
  gstRate: 5,
  lowLimit: 5,
  billPrefix: 'INV-',
  note: '',
  // Printed at the bottom of every bill, one per line. The admin changes these in Settings.
  terms: [
    'Goods once sold will not be taken back or exchanged.',
    'Please check the goods, sizes and quantity at the time of delivery.',
    'Please clear the balance amount on time.',
    'This is a computer-generated invoice.',
  ].join('\n'),
  // Sizes for each category. The admin changes these in Settings.
  sizeSets: {
    Ladies: ['4 to 8', '5 to 9', 'Oversize', 'Cut size'],
    Gents: ['5 to 9', '6 to 10', '6 to 11'],
    Kids: ['1/4', '10/13', 'Small size'],
  },
};

export const S = {
  user: null,
  me: null,
  settings: { ...DEFAULTS },
  items: [],
  brands: [],
  colours: [],
  clients: [],
  manufacturers: [],
  view: 'inventory',
  sub: {},
  subs: [],
  viewSubs: [],
  ready: new Set(),
  unseen: 0,
};

export const isAdmin = () => S.me?.role === 'admin';

export const shopName = () => S.settings.shopName || APP_NAME;

export const catSizes = (cat) => S.settings.sizeSets?.[cat] || DEFAULTS.sizeSets[cat] || [];

// Sizes in the order the admin wrote them in Settings, then any older sizes after.
export const orderSizes = (cat, keys) => {
  const set = catSizes(cat),
    have = [...new Set(keys)];
  return [...set.filter((s) => have.includes(s)), ...have.filter((s) => !set.includes(s))];
};

// A shoe whose purchases were all deleted stays as an empty record; it is hidden everywhere.
export const liveItems = () => S.items.filter((i) => i.purchased > 0);
export const isOwner = () => isAdmin() && S.me?.owner === true;
