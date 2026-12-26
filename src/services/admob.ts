import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  type AdMobBannerSize,
  type AdOptions,
  type BannerAdOptions,
  type RewardAdOptions,
} from '@capacitor-community/admob';

/**
 * Centralized Google Play / AdMob Policy-Compliant Configuration.
 * Uses official Google Test Ad Unit IDs by default.
 * Flip USE_PRODUCTION_ADS = true and fill PRODUCTION_IDS before uploading signed Play Store release.
 */
export const AD_CONFIG = {
  USE_PRODUCTION_ADS: false,
  INTERSTITIAL_COOLDOWN_MS: 120_000, // Minimum 2 minutes between natural-break interstitials
  TEST_IDS: {
    androidAppId: 'ca-app-pub-3940256099942544~3347511713',
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  PRODUCTION_IDS: {
    androidAppId: 'ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX',
    banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  },
};

function getAdIds() {
  return AD_CONFIG.USE_PRODUCTION_ADS ? AD_CONFIG.PRODUCTION_IDS : AD_CONFIG.TEST_IDS;
}

class AdMobService {
  private initialized = false;
  private bannerVisible = false;
  private removeAds = false;
  private lastInterstitialAt = 0;
  private measuredBannerHeightPx = 64;

  public async init(removeAdsPurchased: boolean, showBannerImmediately = false): Promise<void> {
    this.removeAds = removeAdsPurchased;
    this.updateBannerSlotDom();

    if (!Capacitor.isNativePlatform()) {
      this.initialized = true;
      return;
    }

    try {
      await AdMob.initialize({
        initializeForTesting: !AD_CONFIG.USE_PRODUCTION_ADS,
      });
      await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (info: AdMobBannerSize) => {
        if (info && info.height > 0) {
          this.measuredBannerHeightPx = Math.max(60, Math.ceil(info.height) + 4);
          if (!this.removeAds && this.bannerVisible) {
            document.documentElement.style.setProperty('--banner-height', `${this.measuredBannerHeightPx}px`);
          }
        } else if (info && info.height === 0 && !this.bannerVisible) {
          document.documentElement.style.setProperty('--banner-height', '0px');
        }
      });
      this.initialized = true;
      if (!this.removeAds && showBannerImmediately) {
        await this.showSafeBanner();
      }
    } catch {
      this.initialized = false;
    }
  }

  public setRemoveAds(purchased: boolean): void {
    this.removeAds = purchased;
    this.updateBannerSlotDom();
    if (purchased) {
      void this.hideBanner();
    } else if (this.initialized) {
      void this.showSafeBanner();
    }
  }

  private updateBannerSlotDom(): void {
    const slot = document.getElementById('ad-banner-slot');
    if (!slot) return;
    if (this.removeAds || !this.bannerVisible) {
      if (this.removeAds) slot.classList.add('ads-removed');
      slot.innerHTML = '';
      document.documentElement.style.setProperty('--banner-height', this.removeAds ? '0px' : '0px');
    } else {
      slot.classList.remove('ads-removed');
      document.documentElement.style.setProperty('--banner-height', `${this.measuredBannerHeightPx}px`);
      if (!Capacitor.isNativePlatform()) {
        slot.innerHTML = `<div class="ad-slot-placeholder"><span>AdMob Adaptive Banner · Clears Android Navigation Bar</span></div>`;
      } else {
        slot.innerHTML = '';
      }
    }
  }

  public async showSafeBanner(): Promise<void> {
    if (this.removeAds) return;
    this.bannerVisible = true;
    this.updateBannerSlotDom();
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      const options: BannerAdOptions = {
        adId: getAdIds().banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: !AD_CONFIG.USE_PRODUCTION_ADS,
      };
      await AdMob.showBanner(options);
    } catch {
      // Keep UI clean if offline
    }
  }

  public async hideBanner(): Promise<void> {
    this.bannerVisible = false;
    this.updateBannerSlotDom();
    if (!Capacitor.isNativePlatform()) return;
    try {
      await AdMob.hideBanner();
    } catch {
      // ignore
    }
  }

  /**
   * Policy-compliant Natural-Break Interstitial (ONLY End-of-Day Summary or Branch Unlock)
   * with strict 120s cooldown and permanently bypassed when Remove Ads IAP is owned.
   */
  public async showNaturalBreakInterstitial(): Promise<void> {
    if (this.removeAds) return;
    const now = Date.now();
    if (now - this.lastInterstitialAt < AD_CONFIG.INTERSTITIAL_COOLDOWN_MS) return;
    this.lastInterstitialAt = now;

    if (!Capacitor.isNativePlatform()) return;
    try {
      const options: AdOptions = {
        adId: getAdIds().interstitial,
        isTesting: !AD_CONFIG.USE_PRODUCTION_ADS,
      };
      await AdMob.prepareInterstitial(options);
      await AdMob.showInterstitial();
    } catch {
      // Never block gameplay on ad failure
    }
  }

  /**
   * 100% Opt-In Rewarded Ad (remains available even after Remove Ads IAP!).
   * Returns true if player earned the reward.
   */
  public async showRewardedAd(label: string): Promise<boolean> {
    if (Capacitor.isNativePlatform()) {
      try {
        const options: RewardAdOptions = {
          adId: getAdIds().rewarded,
          isTesting: !AD_CONFIG.USE_PRODUCTION_ADS,
        };
        await AdMob.prepareRewardVideoAd(options);
        const reward = await AdMob.showRewardVideoAd();
        return Boolean(reward && reward.amount > 0);
      } catch {
        return false;
      }
    }

    // Interactive web preview confirmation (no blocking alerts)
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'reward-sim-backdrop';
      overlay.innerHTML = `
        <div class="reward-sim-card">
          <div class="reward-sim-badge">OPT-IN REWARDED AD (TEST MODE)</div>
          <h3>${label}</h3>
          <p class="justified-copy">On Android with Google Play Services, this triggers the official AdMob Rewarded Video unit. Claim your reward below in preview mode.</p>
          <div class="reward-sim-actions">
            <button class="craft-btn-sec" id="rsim-cancel">Cancel</button>
            <button class="craft-btn-pri" id="rsim-claim">Claim Reward</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      overlay.querySelector('#rsim-cancel')?.addEventListener('click', () => {
        overlay.remove();
        resolve(false);
      });
      overlay.querySelector('#rsim-claim')?.addEventListener('click', () => {
        overlay.remove();
        resolve(true);
      });
    });
  }
}

export const adMobService = new AdMobService();
