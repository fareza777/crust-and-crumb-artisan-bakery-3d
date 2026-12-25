import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';

/**
 * Custom Native Android Capacitor Bridge for:
 *  - Google Play Billing Library 7.1.1 (Non-consumable Remove Ads IAP @ USD 4.99)
 *  - Google Play In-App Review API 2.0.2 (Native Rate App flow)
 */
interface F7NativePlayPlugin {
  purchaseRemoveAds(opts: { productId: string }): Promise<{ purchased: boolean; message?: string }>;
  restorePurchases(opts: { productId: string }): Promise<{ purchased: boolean; message?: string }>;
  requestInAppReview(): Promise<{ launched: boolean }>;
}

const F7NativePlay = registerPlugin<F7NativePlayPlugin>('F7NativePlay');

export const REMOVE_ADS_PRODUCT_ID = 'remove_ads_forever';
export const REMOVE_ADS_PRICE_LABEL = 'USD 4.99';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.f7developer.crustandcrumb';

export async function purchaseRemoveAdsIap(): Promise<{ purchased: boolean; message: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await F7NativePlay.purchaseRemoveAds({ productId: REMOVE_ADS_PRODUCT_ID });
      return {
        purchased: Boolean(res?.purchased),
        message: res?.message || (res?.purchased ? 'Remove Ads activated permanently!' : 'Purchase cancelled.'),
      };
    } catch {
      return { purchased: false, message: 'Google Play Billing is unavailable on this device.' };
    }
  }
  // Web preview simulation for testing IAP toggle cleanly
  return {
    purchased: true,
    message: 'Remove Ads (USD 4.99) activated in preview mode! Banner & Interstitial ads removed.',
  };
}

export async function restorePurchasesIap(alreadyOwned: boolean): Promise<{ purchased: boolean; message: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await F7NativePlay.restorePurchases({ productId: REMOVE_ADS_PRODUCT_ID });
      return {
        purchased: Boolean(res?.purchased),
        message: res?.purchased
          ? 'Your Remove Ads purchase has been restored!'
          : 'No previous Remove Ads purchase found on this Google account.',
      };
    } catch {
      return { purchased: alreadyOwned, message: 'Unable to contact Google Play Billing right now.' };
    }
  }
  return {
    purchased: alreadyOwned,
    message: alreadyOwned
      ? 'Remove Ads entitlement verified and active.'
      : 'No prior purchase found in local storage.',
  };
}

export async function requestPlayStoreReview(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await F7NativePlay.requestInAppReview();
      if (res?.launched) return 'Thank you for rating Crust & Crumb!';
    } catch {
      // Fallback below
    }
  }
  try {
    window.open(PLAY_STORE_URL, '_blank', 'noopener');
  } catch {
    // ignore
  }
  return 'Opening Google Play review page — thank you for your support!';
}

export async function shareBakeryGame(stats: { totalBaked: number; branchName: string }): Promise<string> {
  const title = 'Crust & Crumb: Artisan Bakery 3D';
  const text = `I have baked ${stats.totalBaked} halal artisan loaves & pastries at ${stats.branchName} in Crust & Crumb: Artisan Bakery 3D by F7 Developer!`;
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({
        title,
        text,
        url: PLAY_STORE_URL,
        dialogTitle: 'Share Crust & Crumb',
      });
      return 'Shared!';
    }
    if (navigator.share) {
      await navigator.share({ title, text, url: PLAY_STORE_URL });
      return 'Shared!';
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(`${text} ${PLAY_STORE_URL}`);
      return 'Share message copied to clipboard!';
    }
  } catch {
    return 'Share cancelled.';
  }
  return 'Ready to share!';
}

export function triggerHaptic(enabled: boolean, strength: 'light' | 'medium' | 'heavy' = 'light'): void {
  if (!enabled) return;
  if (Capacitor.isNativePlatform()) {
    const style =
      strength === 'heavy'
        ? ImpactStyle.Heavy
        : strength === 'medium'
          ? ImpactStyle.Medium
          : ImpactStyle.Light;
    Haptics.impact({ style }).catch(() => {});
  } else if ('vibrate' in navigator) {
    try {
      navigator.vibrate(strength === 'heavy' ? 28 : strength === 'medium' ? 16 : 9);
    } catch {
      // ignore
    }
  }
}
