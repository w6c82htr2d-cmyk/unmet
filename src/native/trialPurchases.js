// Stand-in for Apple's store in the browser trial of the app (mode "trial" in vite.config.js).
// Nothing is charged and nothing leaves the browser. Never part of the iPhone app or the website.
export const PURCHASE_TYPE = { SUBS: 'subs', INAPP: 'inapp' };
const KEY = 'trial_plus'; // not unmet_*, so exports and backups ignore it
const PRODUCTS = [
  { identifier: 'unmet_plus_monthly', price: 21.99, priceString: 'SAR 21.99', days: 30 },
  { identifier: 'unmet_plus_yearly', price: 149.99, priceString: 'SAR 149.99', days: 365 },
];

export const NativePurchases = {
  getProducts: async () => ({ products: PRODUCTS }),
  getPurchases: async () => ({ purchases: JSON.parse(localStorage.getItem(KEY) || '[]') }),
  purchaseProduct: async ({ productIdentifier }) => {
    const { days } = PRODUCTS.find((p) => p.identifier === productIdentifier);
    await new Promise((done) => { setTimeout(done, 800); });
    localStorage.setItem(KEY, JSON.stringify([{ productIdentifier, isActive: true, expirationDate: new Date(Date.now() + days * 864e5).toISOString() }]));
  },
  restorePurchases: async () => {},
  // Apple's own screen would open here. In the trial this ends the pretend plan, so it can be tried again.
  manageSubscriptions: async () => { localStorage.removeItem(KEY); },
  addListener: () => {},
};
