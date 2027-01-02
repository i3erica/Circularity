import { Capacitor, registerPlugin } from '@capacitor/core';

export const STOREKIT_PRODUCT_IDS = {
  monthly: 'com.i3erica.circularity.supporter.monthly',
  yearly: 'com.i3erica.circularity.supporter.yearly',
  lifetime: 'com.i3erica.circularity.supporter.lifetime',
} as const;

export type StoreKitProductId =
  (typeof STOREKIT_PRODUCT_IDS)[keyof typeof STOREKIT_PRODUCT_IDS];

export interface StoreKitProduct {
  id: StoreKitProductId | string;
  displayName: string;
  description: string;
  displayPrice: string;
  type: 'subscription' | 'lifetime' | 'consumable' | 'non_renewable' | 'other';
  periodUnit?: string;
  periodValue?: number;
}

export interface StoreKitPurchaseResult {
  status: 'purchased' | 'pending' | 'cancelled' | 'unavailable' | 'error';
  productId?: string;
  supporter: boolean;
  activeProductIds?: string[];
  error?: string;
}

export interface StoreKitEntitlementsResult {
  supporter: boolean;
  activeProductIds: string[];
}

interface StoreKitNativePlugin {
  getProducts(options?: {
    productIds?: string[];
  }): Promise<{ products: StoreKitProduct[] }>;
  purchase(options: { productId: string }): Promise<StoreKitPurchaseResult>;
  restorePurchases(): Promise<StoreKitEntitlementsResult>;
  getActiveEntitlements(): Promise<StoreKitEntitlementsResult>;
  addListener(
    eventName: 'entitlementsUpdated',
    listenerFunc: (data: StoreKitEntitlementsResult) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const NativeStoreKit = registerPlugin<StoreKitNativePlugin>('StoreKit');

export const FALLBACK_STOREKIT_PRODUCTS: readonly StoreKitProduct[] = [
  {
    id: STOREKIT_PRODUCT_IDS.monthly,
    displayName: 'Supporter Monthly',
    description: 'All themes, trails & audio packs. Cancel anytime.',
    displayPrice: '$0.99 / mo',
    type: 'subscription',
    periodUnit: 'month',
    periodValue: 1,
  },
  {
    id: STOREKIT_PRODUCT_IDS.yearly,
    displayName: 'Supporter Yearly',
    description: 'Save ~33% — all themes, trails & audio packs.',
    displayPrice: '$7.99 / yr',
    type: 'subscription',
    periodUnit: 'year',
    periodValue: 1,
  },
  {
    id: STOREKIT_PRODUCT_IDS.lifetime,
    displayName: 'Supporter Lifetime',
    description: 'One-time unlock forever. Zero subscriptions.',
    displayPrice: '$4.99',
    type: 'lifetime',
  },
];

export function isNativeIos(): boolean {
  try {
    return (
      typeof Capacitor !== 'undefined' &&
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'ios'
    );
  } catch {
    return false;
  }
}

export async function loadStoreKitProducts(): Promise<StoreKitProduct[]> {
  if (!isNativeIos()) return [];
  try {
    const res = await NativeStoreKit.getProducts({
      productIds: Object.values(STOREKIT_PRODUCT_IDS),
    });
    if (Array.isArray(res?.products) && res.products.length > 0) {
      return res.products;
    }
    return [...FALLBACK_STOREKIT_PRODUCTS];
  } catch {
    return [...FALLBACK_STOREKIT_PRODUCTS];
  }
}

export async function purchaseStoreKitProduct(
  productId: string,
): Promise<StoreKitPurchaseResult> {
  if (!isNativeIos()) {
    return {
      status: 'unavailable',
      supporter: false,
      error: 'StoreKit is only available in the iOS App Store build.',
    };
  }
  try {
    return await NativeStoreKit.purchase({ productId });
  } catch (err) {
    return {
      status: 'error',
      supporter: false,
      error: err instanceof Error ? err.message : 'Purchase failed.',
    };
  }
}

export async function restoreStoreKitPurchases(): Promise<{
  ok: boolean;
  supporter: boolean;
  activeProductIds: string[];
  error?: string;
}> {
  if (!isNativeIos()) {
    return {
      ok: false,
      supporter: false,
      activeProductIds: [],
      error: 'StoreKit is only available in the iOS App Store build.',
    };
  }
  try {
    const res = await NativeStoreKit.restorePurchases();
    return {
      ok: true,
      supporter: Boolean(res?.supporter),
      activeProductIds: Array.isArray(res?.activeProductIds)
        ? res.activeProductIds
        : [],
    };
  } catch (err) {
    return {
      ok: false,
      supporter: false,
      activeProductIds: [],
      error:
        err instanceof Error
          ? err.message
          : 'Could not restore App Store purchases.',
    };
  }
}

export async function checkStoreKitEntitlements(): Promise<StoreKitEntitlementsResult> {
  if (!isNativeIos()) {
    return { supporter: false, activeProductIds: [] };
  }
  try {
    const res = await NativeStoreKit.getActiveEntitlements();
    return {
      supporter: Boolean(res?.supporter),
      activeProductIds: Array.isArray(res?.activeProductIds)
        ? res.activeProductIds
        : [],
    };
  } catch {
    return { supporter: false, activeProductIds: [] };
  }
}

export async function listenStoreKitEntitlements(
  callback: (result: StoreKitEntitlementsResult) => void,
): Promise<() => void> {
  if (!isNativeIos()) return () => {};
  try {
    const handle = await NativeStoreKit.addListener(
      'entitlementsUpdated',
      callback,
    );
    return () => {
      void handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}
