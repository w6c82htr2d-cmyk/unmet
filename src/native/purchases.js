// Unmet+ through Apple's in-app purchase (StoreKit 2). Names, prices and currency always come from
// the App Store, so changing a price in App Store Connect needs no new version of the app.
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';

export const PRODUCTS = { monthly: 'unmet_plus_monthly', yearly: 'unmet_plus_yearly' };
const planOf = (id) => Object.keys(PRODUCTS).find((k) => PRODUCTS[k] === id) || null;

let entitlement = null; // { plan, until, renews } | null
const listeners = new Set();

export function getEntitlement() { return entitlement; }
export function onEntitlementChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// Picks the live subscription out of Apple's list. Pure, for tests.
export function currentPlan(purchases, now = Date.now()) {
  const live = purchases
    .filter((p) => planOf(p.productIdentifier) && !p.revocationDate && !p.isUpgraded)
    .filter((p) => p.isActive !== false && (!p.expirationDate || new Date(p.expirationDate).getTime() > now || p.subscriptionState === 'inGracePeriod'))
    .sort((a, b) => new Date(b.expirationDate || 0) - new Date(a.expirationDate || 0))[0];
  return live ? { plan: planOf(live.productIdentifier), until: live.expirationDate || null, renews: live.willCancel !== true } : null;
}

export async function refreshEntitlement() {
  const { purchases } = await NativePurchases.getPurchases({ onlyCurrentEntitlements: true });
  const before = JSON.stringify(entitlement);
  entitlement = currentPlan(purchases);
  if (before !== JSON.stringify(entitlement)) listeners.forEach((fn) => fn(entitlement));
  return entitlement;
}

export async function loadPlans() {
  const { products } = await NativePurchases.getProducts({ productIdentifiers: Object.values(PRODUCTS), productType: PURCHASE_TYPE.SUBS });
  const plans = {};
  products.forEach((p) => { const k = planOf(p.identifier); if (k) plans[k] = { price: p.price, label: p.priceString }; });
  return plans;
}

// 'active' | 'cancelled' | 'pending'. Throws when the purchase failed.
export async function buy(plan) {
  try {
    await NativePurchases.purchaseProduct({ productIdentifier: PRODUCTS[plan], productType: PURCHASE_TYPE.SUBS });
  } catch (e) {
    const msg = e?.message || '';
    if (/cancel/i.test(msg)) return 'cancelled';
    if (/pending/i.test(msg)) return 'pending';
    throw e;
  }
  if (!(await refreshEntitlement())) throw new Error('purchase not active');
  return 'active';
}

export async function restore() {
  await NativePurchases.restorePurchases();
  return refreshEntitlement();
}

export async function manage() {
  await NativePurchases.manageSubscriptions();
  await refreshEntitlement().catch(() => {});
}

export function watchPurchases() {
  // Renewals, approvals and refunds can arrive at any time.
  NativePurchases.addListener('transactionUpdated', () => { refreshEntitlement().catch(() => {}); });
  refreshEntitlement().catch(() => {});
}
