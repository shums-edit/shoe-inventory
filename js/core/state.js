// What the app remembers while it is open: who is signed in, settings, live stock.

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
  sizes: ['6', '7', '8', '9', '10', '11'],
};

export const S = {
  user: null,
  me: null,
  settings: { ...DEFAULTS },
  items: [],
  brands: [],
  colours: [],
  clients: [],
  view: 'inventory',
  sub: {},
  subs: [],
  viewSubs: [],
  ready: new Set(),
};

export const isAdmin = () => S.me?.role === 'admin';
export const isOwner = () => isAdmin() && S.me?.owner === true;
