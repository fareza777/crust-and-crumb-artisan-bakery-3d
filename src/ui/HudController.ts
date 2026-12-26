import { RECIPES, RECIPE_MAP, TIER_NAMES } from '../data/recipes';
import { ACHIEVEMENTS, BRANCHES, DAILY_REWARDS, STATION_UPGRADES } from '../data/progression';
import { CAFE_DRINKS, CAFE_DRINK_MAP, DECOR_ITEMS, POSTCARDS, type DecorCategory } from '../data/v2Content';
import { t } from '../data/i18n';
import {
  formatCoins,
  getCraftGestureForRecipe,
  getIdealOvenTempForRecipe,
  type DaySummaryReport,
  type FloatingCallout,
  type GameController,
  type OfflineEarningsReport,
} from '../game/GameController';
import { PastryTurntable } from '../engine/PastryTurntable';
import type * as THREE from 'three';
import type { RecipeTier } from '../game/types';
import { asmrAudio } from '../audio/asmrAudio';
import { adMobService } from '../services/admob';
import {
  purchaseRemoveAdsIap,
  REMOVE_ADS_PRICE_LABEL,
  requestPlayStoreReview,
  restorePurchasesIap,
  shareBakeryGame,
} from '../services/nativeBridge';

type ModalKind =
  | null
  | 'recipes'
  | 'upgrades'
  | 'branches'
  | 'contracts'
  | 'cafe'
  | 'decor'
  | 'scrapbook'
  | 'turntable'
  | 'shop'
  | 'daily'
  | 'achievements'
  | 'settings'
  | 'about'
  | 'privacy'
  | 'onboarding'
  | 'offline'
  | 'day_summary';

export class HudController {
  private hudRoot: HTMLElement;
  private modalRoot: HTMLElement;
  private calloutLayer: HTMLElement;
  private deckRingsLayer: HTMLElement;
  private game: GameController;
  private getPastryTemplateFn: (recipeId: string) => THREE.Object3D | null;
  private onPauseScene?: (paused: boolean) => void;
  private getWorldAnchors?: () => {
    dough: { x: number; y: number };
    oven: { x: number; y: number };
    showcase: { x: number; y: number };
  };

  private activeModal: ModalKind = null;
  private recipeTierTab: RecipeTier = 1;
  private decorTab: DecorCategory = 'metalware';
  private scrapbookTab: 'postcards' | 'records' = 'postcards';
  private inspectRecipeId: string = 'country_sourdough';
  private activeTurntable: PastryTurntable | null = null;
  private onboardingStep = 0;
  private pendingOffline: OfflineEarningsReport | null = null;
  private pendingDaySummary: DaySummaryReport | null = null;
  private toastMessage = '';
  private toastTimer = 0;

  // Live DOM refs updated smoothly at 30 Hz without re-rendering full HUD
  private dialNeedleEl: HTMLImageElement | null = null;
  private dialBtnEl: HTMLButtonElement | null = null;
  private dialStatusEl: HTMLElement | null = null;
  private shapeFillEl: HTMLElement | null = null;
  private rushMiniFillEl: HTMLElement | null = null;
  private ctaBtnEl: HTMLButtonElement | null = null;

  constructor(
    hudRoot: HTMLElement,
    modalRoot: HTMLElement,
    game: GameController,
    getPastryTemplateFn: (recipeId: string) => THREE.Object3D | null,
    onPauseScene?: (paused: boolean) => void,
    getWorldAnchors?: () => {
      dough: { x: number; y: number };
      oven: { x: number; y: number };
      showcase: { x: number; y: number };
    }
  ) {
    this.hudRoot = hudRoot;
    this.modalRoot = modalRoot;
    this.game = game;
    this.getPastryTemplateFn = getPastryTemplateFn;
    this.onPauseScene = onPauseScene;
    this.getWorldAnchors = getWorldAnchors;

    this.calloutLayer = document.createElement('div');
    this.calloutLayer.className = 'callout-layer';
    document.body.appendChild(this.calloutLayer);

    this.deckRingsLayer = document.createElement('div');
    this.deckRingsLayer.className = 'deck-rings-layer';
    document.body.appendChild(this.deckRingsLayer);
  }

  public showOnboardingIfNeeded(): void {
    if ((!this.game.save.onboardingDone || (this.game.save.onboardingVersion || 0) < 4) && !this.activeModal) {
      this.onboardingStep = 0;
      this.openModal('onboarding');
    }
  }

  public showOfflineModal(report: OfflineEarningsReport): void {
    this.pendingOffline = report;
    this.openModal('offline');
  }

  public showDaySummaryModal(report: DaySummaryReport): void {
    this.pendingDaySummary = report;
    this.openModal('day_summary');
  }

  public openModal(kind: ModalKind): void {
    this.activeModal = kind;
    // Pause background 3D WebGL scene when opaque full-screen modals (or 3D Turntable) are open for silky 60 FPS on mobile!
    // Keep 3D bakery LIVE during interactive spotlight onboarding & hide AdMob banner so onboarding has ZERO overlap!
    this.onPauseScene?.(Boolean(kind && kind !== 'onboarding'));
    if (kind === 'onboarding') {
      void adMobService.hideBanner();
    }
    // Re-render HUD immediately so gameplay overlays like .gesture-coach hide cleanly behind onboarding/modals!
    this.renderHud();
    this.renderModal();
  }

  public closeModal(): void {
    asmrAudio.playUiWoodTap();
    const wasOnboarding = this.activeModal === 'onboarding';
    if (this.activeTurntable) {
      this.activeTurntable.dispose();
      this.activeTurntable = null;
    }
    this.activeModal = null;
    this.onPauseScene?.(false);
    if (wasOnboarding) {
      const slot = document.getElementById('ad-banner-slot');
      if (slot) slot.style.display = '';
      if (!this.game.save.removeAdsPurchased) {
        void adMobService.showSafeBanner();
      }
    }
    this.renderHud();
    this.renderModal();
  }

  public showCallout(c: FloatingCallout, screenPos?: { x: number; y: number }): void {
    const el = document.createElement('div');
    el.className = `floating-callout tone-${c.tone}`;
    let x = window.innerWidth * 0.5;
    let y = window.innerHeight * 0.42;
    if (screenPos && window.innerWidth > 420) {
      x = Math.max(135, Math.min(window.innerWidth - 135, screenPos.x));
      y = Math.max(115, Math.min(window.innerHeight - 195, screenPos.y));
    } else if (screenPos) {
      x = window.innerWidth * 0.5;
      y = Math.max(125, Math.min(window.innerHeight - 195, screenPos.y));
    } else if (c.anchor === 'top') {
      y = 148;
    }
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = `
      <div class="floating-callout-main">${c.text}</div>
      ${c.subtext ? `<div class="floating-callout-sub">${c.subtext}</div>` : ''}
    `;
    this.calloutLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1400);
  }

  private flashNotice(msg: string): void {
    this.toastMessage = msg;
    window.clearTimeout(this.toastTimer);
    this.showCallout({ id: Date.now(), text: msg, tone: 'gold', anchor: 'top' });
    this.toastTimer = window.setTimeout(() => {
      this.toastMessage = '';
    }, 2400);
  }

  /** Fast live needle + 3D-projected floating per-deck Golden-Crust rings update (zero HUD thrash!) */
  public updateLiveGauges(deckPositions?: { deckIndex: number; x: number; y: number }[]): void {
    if (!this.game.save) return;
    const activeDecks = this.game.getActiveDeckCount();
    const busy = this.game.ovenDecks.slice(0, activeDecks).filter((d) => d.state !== 'empty');

    let primary = busy[0] || null;
    if (busy.length > 1) {
      primary = [...busy].sort((a, b) => b.progress - a.progress)[0];
    }

    if (this.dialNeedleEl && this.dialBtnEl && this.dialStatusEl) {
      if (!primary) {
        this.dialNeedleEl.style.transform = 'rotate(-125deg)';
        this.dialBtnEl.classList.remove('in-sweet-spot', 'is-burned');
        this.dialStatusEl.textContent = 'OVEN READY';
      } else {
        const deg = -125 + Math.min(1.32, primary.progress) * 198;
        this.dialNeedleEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;

        const inSweet = primary.progress >= primary.sweetStart && primary.progress <= primary.sweetEnd;
        const burned = primary.state === 'burned' || primary.progress > primary.sweetEnd + 0.14;
        this.dialBtnEl.classList.toggle('in-sweet-spot', inSweet);
        this.dialBtnEl.classList.toggle('is-burned', burned);
        if (burned) {
          this.dialStatusEl.textContent = 'CLEAR CHAR!';
        } else if (inSweet) {
          this.dialStatusEl.textContent = 'PULL GOLDEN!';
        } else if ((primary.arrivingTimer || 0) > 0) {
          this.dialStatusEl.textContent = 'LOADING...';
        } else {
          this.dialStatusEl.textContent = `RISING ${Math.min(99, Math.round(primary.progress * 100))}%`;
        }
        if (this.ctaBtnEl && this.ctaBtnEl.dataset.cta === 'wait_oven') {
          this.ctaBtnEl.textContent =
            (primary.arrivingTimer || 0) > 0
              ? 'Loading...'
              : `Baking ${Math.min(99, Math.round(primary.progress * 100))}%`;
        }
      }
    }

    if (this.shapeFillEl) {
      this.shapeFillEl.style.width = `${Math.round(this.game.doughShapeProgress * 100)}%`;
    }
    if (this.rushMiniFillEl) {
      this.rushMiniFillEl.style.width = `${Math.round(this.game.rushMeter)}%`;
    }

    // Update 3D-projected floating Golden-Crust progress rings above each active busy oven deck!
    if (deckPositions && !this.activeModal) {
      const circ = 2 * Math.PI * 18;
      let html = '';
      for (const pos of deckPositions) {
        if (pos.deckIndex >= activeDecks) continue;
        const d = this.game.ovenDecks[pos.deckIndex];
        if (!d || d.state === 'empty') continue;
        const inSweet = d.progress >= d.sweetStart && d.progress <= d.sweetEnd;
        const burned = d.state === 'burned' || d.progress > d.sweetEnd + 0.14;
        const dashOffset = circ * (1 - Math.min(1, d.progress / Math.max(0.8, d.sweetStart)));
        const strokeCol = burned ? '#FF5942' : inSweet ? '#FFE066' : '#F4B44B';
        html += `
          <button class="deck-float-ring ${inSweet ? 'in-sweet' : ''} ${burned ? 'is-burned' : ''}"
            style="left:${Math.round(pos.x)}px;top:${Math.round(pos.y)}px"
            data-float-deck="${d.deckIndex}">
            <svg viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,240,200,0.2)" stroke-width="3.5" />
              <circle cx="22" cy="22" r="18" fill="none" stroke="${strokeCol}" stroke-width="3.5"
                stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" stroke-linecap="round" />
            </svg>
            <span>${burned ? '!' : inSweet ? 'GOLD' : `${Math.round(d.progress * 100)}%`}</span>
          </button>
        `;
      }
      if (html !== this.deckRingsLayer.dataset.prevHtml) {
        this.deckRingsLayer.dataset.prevHtml = html;
        this.deckRingsLayer.innerHTML = html;
        this.deckRingsLayer.querySelectorAll<HTMLElement>('[data-float-deck]').forEach((el) => {
          el.addEventListener('click', () => {
            asmrAudio.unlock();
            this.game.pullFromOven(Number(el.dataset.floatDeck));
          });
        });
      }
    } else if (this.deckRingsLayer.innerHTML !== '') {
      this.deckRingsLayer.dataset.prevHtml = '';
      this.deckRingsLayer.innerHTML = '';
    }
  }

  public renderHud(): void {
    const s = this.game.save;
    if (!s) return;

    const lang = s.settings.language || 'en';
    const branch = this.game.getCurrentBranch();
    const wave = this.game.getDayWaveInfo();
    const activeRecipe = RECIPE_MAP[s.activeRecipeId] || RECIPES[0];
    const activeDrink = CAFE_DRINK_MAP[s.activeDrinkId] || CAFE_DRINKS[0];
    const gesture = getCraftGestureForRecipe(activeRecipe.id);
    const idealTemp = getIdealOvenTempForRecipe(activeRecipe.id);
    const tempMatched = s.ovenTempMode === idealTemp;
    const dailyReady = this.game.canClaimDailyReward();
    const achUnclaimed = this.game.getUnclaimedAchievementCount();
    const readyContracts = s.contracts.filter((c) => c.completed && !c.claimed).length;
    const activeDecks = this.game.getActiveDeckCount();
    const busyCount = this.game.ovenDecks.slice(0, activeDecks).filter((d) => d.state !== 'empty').length;
    const steamReady = this.game.canTriggerSteamVent();

    // Proofing Cabinet status pill
    const readyProof = this.game.proofingSlots.find((p) => p.ready);
    const activeProof = this.game.proofingSlots.find((p) => p.recipeId && !p.ready);
    const proofLabel = readyProof
      ? t(lang, 'loadProofed')
      : activeProof
        ? `${t(lang, 'proofing')} ${Math.round(activeProof.progress * 100)}%`
        : t(lang, 'proofDough');

    // Halal Cafe Pairing Bar pill status
    const cafeLabel = this.game.readyDrinkId
      ? t(lang, 'drinkReady')
      : this.game.drinkBrewing
        ? `${Math.round(this.game.drinkBrewProgress * 100)}%...`
        : t(lang, 'brewDrink');

    // Smart primary action button on foreground bar matching the EXACT physical 3D baking stage!
    const inTut = this.game.isHandsOnTutorialActive();
    const isId = lang === 'id';
    const isArriving = this.game.isAnyDeckArriving();
    const waitingFirstServe = this.game.isWaitingForFirstServe();
    let ctaLabel = gesture.ctaIdle;
    let ctaAction = 'shape';
    let ctaTone: 'normal' | 'gold' | 'serve' | 'warn' | 'wait' = 'normal';
    const anyInSweet = this.game.ovenDecks
      .slice(0, activeDecks)
      .some((d) => d.state === 'baking' && d.progress >= d.sweetStart && d.progress <= d.sweetEnd);
    const anyBurned = this.game.ovenDecks.slice(0, activeDecks).some((d) => d.state === 'burned');

    if (anyInSweet) {
      ctaLabel = isId ? 'Tarik Emas!' : 'Pull Golden!';
      ctaAction = 'pull';
      ctaTone = 'gold';
    } else if (anyBurned) {
      ctaLabel = isId ? 'Bersihkan' : 'Clear Oven';
      ctaAction = 'pull';
      ctaTone = 'warn';
    } else if (this.game.showcase.length > 0 && this.game.orders.length > 0) {
      ctaLabel = isId ? 'Bungkus!' : 'Wrap & Serve';
      ctaAction = 'serve';
      ctaTone = 'serve';
    } else if (isArriving || (waitingFirstServe && busyCount > 0)) {
      const pDeck = this.game.ovenDecks.slice(0, activeDecks).find((d) => d.state === 'baking');
      ctaLabel = isArriving
        ? isId
          ? 'Masuk Oven...'
          : 'Loading...'
        : `${isId ? 'Panggang' : 'Baking'} ${Math.min(99, Math.round((pDeck?.progress || 0) * 100))}%`;
      ctaAction = 'wait_oven';
      ctaTone = 'wait';
    } else if (this.game.doughShapeProgress >= 0.95 && this.game.findFirstEmptyDeck() !== -1) {
      ctaLabel = isId ? 'Masuk Oven' : 'Slide In Oven';
      ctaAction = 'slide';
      ctaTone = 'gold';
    } else {
      ctaLabel = this.game.doughShapeProgress > 0.05 ? gesture.ctaActive : gesture.ctaIdle;
      ctaAction = 'shape';
      ctaTone = inTut ? 'gold' : 'normal';
    }

    // Current live 4-step bakery flow state (1=Shape, 2=Into Oven, 3=Bake & Pull Gold, 4=Serve)
    const activeStep: 1 | 2 | 3 | 4 =
      this.game.showcase.length > 0 && this.game.orders.length > 0
        ? 4
        : anyInSweet || (busyCount > 0 && !isArriving)
          ? 3
          : this.game.doughShapeProgress >= 0.95 || isArriving
            ? 2
            : 1;

    // Hide AdMob banner slot cleanly during hands-on first bake
    const bannerSlot = document.getElementById('ad-banner-slot');
    if (bannerSlot) bannerSlot.style.display = inTut ? 'none' : '';

    // Hands-On Live 4-Step Visual Coach Strip (ZERO walls of text, 1-to-1 synced with 3D transfers!)
    const stepLabels = isId ? ['Bentuk', 'Masuk Oven', 'Tarik Emas', 'Bungkus'] : ['Shape', 'Into Oven', 'Pull Gold', 'Box & Serve'];
    const tutPrompt =
      activeStep === 1
        ? isId
          ? 'USAP ADONAN DI MARMER ↗'
          : 'SWIPE DOUGH ON MARBLE ↗'
        : activeStep === 2
          ? isArriving
            ? isId
              ? 'SEKOP MEMBAWA KE OVEN 🔥'
              : 'PEEL SLIDING INTO OVEN 🔥'
            : isId
              ? 'GESER ATAS / KETUK MASUK OVEN 🔥'
              : 'FLICK UP OR TAP "SLIDE IN OVEN" 🔥'
          : activeStep === 3
            ? anyInSweet
              ? isId
                ? 'MATANG EMAS! KETUK "TARIK EMAS!" ✨'
                : 'GOLDEN! TAP "PULL GOLDEN!" ✨'
              : isId
                ? 'LIHAT ROTI MENGEMBANG DI OVEN ⏱'
                : 'WATCH LOAF RISE IN BRICK OVEN ⏱'
            : isId
              ? 'KETUK ROTI DI ETALASE / TIKET 🎁'
              : 'TAP SHOWCASE LOAF OR ORDER 🎁';

    const tutBannerHtml = inTut
      ? `
        <div class="tut-live-strip ${activeStep === 3 && anyInSweet ? 'is-gold' : activeStep === 4 ? 'is-serve' : ''}">
          <div class="tut-steps-row">
            ${stepLabels
              .map(
                (lbl, idx) =>
                  `<span class="tut-step-chip ${idx + 1 < activeStep ? 'is-done' : idx + 1 === activeStep ? 'is-cur' : ''}">${
                    idx + 1 < activeStep ? '✓' : idx + 1
                  } ${lbl}</span>`
              )
              .join('<span class="tut-arrow">›</span>')}
          </div>
          <div class="tut-prompt-row">
            <span class="tut-prompt-text">${tutPrompt}</span>
            <button class="tut-skip-btn" data-tut-skip="1">${isId ? 'Lewati' : 'Skip'}</button>
          </div>
        </div>
      `
      : '';

    // Persistent ultra-slim 4-step workflow bar during normal gameplay so players ALWAYS know the next step!
    const liveFlowBarHtml = !inTut
      ? `
        <div class="live-flow-bar">
          ${stepLabels
            .map(
              (lbl, idx) =>
                `<span class="flow-chip ${idx + 1 === activeStep ? (activeStep === 4 ? 'is-serve' : 'is-active') : ''}">${idx + 1}. ${lbl}</span>`
            )
            .join('<span class="flow-sep">›</span>')}
        </div>
      `
      : '';

    const doughAnchor = this.getWorldAnchors?.().dough;
    const liveSwipeCueHtml =
      inTut && activeStep === 1 && !this.activeModal
        ? `<div class="live-dough-swipe" style="left:${Math.round(doughAnchor ? doughAnchor.x : window.innerWidth * 0.42)}px;top:${Math.round(doughAnchor ? doughAnchor.y + 12 : window.innerHeight * 0.60)}px" aria-hidden="true"><span class="onb-swipe-trail"></span><span class="onb-swipe-dot"></span></div>`
        : '';

    const ordersHtml = this.game.orders
      .map((o, oIdx) => {
        const r = RECIPE_MAP[o.recipeId] || RECIPES[0];
        const canServe = this.game.showcase.length > 0;
        const exactMatch = this.game.showcase.some((it) => it.recipeId === o.recipeId);
        const tutHighlight = inTut && activeStep === 4 && oIdx === 0;
        return `
          <button class="order-ticket ${o.isVanOrder ? 'van-ticket' : ''} ${canServe && exactMatch ? 'ready-pulse' : ''} ${tutHighlight ? 'tut-focus-ring' : ''} ${!canServe ? 'disabled-ticket' : ''}" data-order-id="${o.id}">
            <span class="order-ticket-tag">${o.isHamper ? '3-IN-1 HAMPER' : o.isVanOrder ? 'EXPRESS VAN' : 'ORDER TRAY'}</span>
            <img class="order-pastry-img" src="./assets/icons/pastries/${r.id}.png" alt="${r.name}" />
            <span class="order-ticket-qty">${o.delivered}/${o.quantity} · +${formatCoins(o.rewardBonus)}</span>
            <span class="order-ticket-cta ${canServe ? 'is-ready-serve' : ''}">${canServe ? (isId ? 'SAJIKAN!' : 'SERVE!') : isId ? 'Panggang' : 'Bake'}</span>
          </button>
        `;
      })
      .join('');

    const featuredMenuHtml =
      s.featuredMenuIds.length > 1
        ? `<div class="featured-menu-bar">${s.featuredMenuIds
            .map((rid) => {
              const r = RECIPE_MAP[rid];
              if (!r) return '';
              const isAct = rid === s.activeRecipeId;
              return `
                <button class="menu-slot-chip ${isAct ? 'active' : ''}" data-quick-recipe="${rid}" title="Switch to ${r.name}">
                  <img src="./assets/icons/pastries/${rid}.png" alt="${r.name}" />
                  <span>${r.name.split(' ')[0]}</span>
                </button>
              `;
            })
            .join('')}</div>`
        : '';

    const deckChipsHtml = this.game.ovenDecks
      .slice(0, activeDecks)
      .map((d) => {
        const cls =
          d.state === 'burned'
            ? 'burned'
            : d.state === 'baking' && d.progress >= d.sweetStart && d.progress <= d.sweetEnd
              ? 'sweet'
              : d.state === 'baking'
                ? 'baking'
                : '';
        return `<button class="deck-chip ${cls}" data-deck="${d.deckIndex}" title="Oven Deck ${d.deckIndex + 1}">${d.deckIndex + 1}</button>`;
      })
      .join('');

    const rushBannerHtml =
      this.game.rushSecondsLeft > 0
        ? `<div class="rush-banner-wrap"><span class="rush-banner-text">MORNING SUN RUSH · ${this.game.getRushMultiplier()}x · ${Math.ceil(this.game.rushSecondsLeft)}s</span></div>`
        : '';

    this.hudRoot.innerHTML = `
      <div class="hud-top-bar">
        <div class="hud-top-row">
          <button class="branch-plaque" data-open="branches">
            <img class="plaque-icon" src="./assets/icons/ui/branches.png" alt="Branch" />
            <div class="branch-plaque-text">
              <span class="branch-plaque-name artisan-display">${branch.name}</span>
              <span class="branch-plaque-meta">Day ${s.stats.dayNumber} · ${wave.label} · ${this.game.showcase.length}/${this.game.getShowcaseCapacity()}</span>
            </div>
          </button>

          <div class="currency-stack">
            <button class="brass-pill" data-open="shop" title="Artisan Coins">
              <img src="./assets/icons/ui/coin.png" alt="Coins" />
              <span class="artisan-num">${formatCoins(s.coins)}</span>
            </button>
            <button class="brass-pill compact" data-open="achievements" title="Mastery Stars">
              <img src="./assets/icons/ui/star.png" alt="Stars" />
              <span class="artisan-num">${s.stars}</span>
            </button>
          </div>
        </div>

        <div class="hud-quick-row">
          <div class="orders-top-rail">${ordersHtml}</div>
          ${
            !inTut
              ? `<div class="quick-stamps">
            <button class="stamp-btn" data-open="daily" title="${t(lang, 'dailyRewards')}">
              <img src="./assets/icons/ui/daily_gift.png" alt="Daily Rewards" />
              ${dailyReady ? `<span class="stamp-badge">!</span>` : ''}
            </button>
            <button class="stamp-btn" data-open="scrapbook" title="${t(lang, 'scrapbook')}">
              <img src="./assets/icons/ui/scrapbook.png" alt="Scrapbook" />
            </button>
            <button class="stamp-btn" data-open="decor" title="${t(lang, 'decor')}">
              <img src="./assets/icons/ui/decor_palette.png" alt="Decor" />
            </button>
            <button class="stamp-btn" data-action="toggle-theme" title="${t(lang, 'themeLabel')}">
              <img src="./assets/icons/ui/theme_toggle.png" alt="Theme" />
            </button>
            <button class="stamp-btn" data-open="settings" title="${t(lang, 'settings')}">
              <img src="./assets/icons/ui/settings.png" alt="Settings" />
              ${achUnclaimed > 0 ? `<span class="stamp-badge">${achUnclaimed}</span>` : ''}
            </button>
          </div>`
              : ''
          }
        </div>
        ${tutBannerHtml}
        ${rushBannerHtml}
      </div>

      <div class="hud-mid-stage">
        <div class="left-station-rail">
          ${
            !inTut
              ? `<button class="side-craft-pill ${readyProof ? 'is-ready' : ''}" data-action="proof-dough" title="Warm Proofing Cabinet">
            <img src="./assets/icons/ui/recipes.png" alt="Proofer" />
            <span>${proofLabel}</span>
          </button>
          <button class="side-craft-pill ${this.game.readyDrinkId ? 'is-ready' : ''}" data-action="brew-drink" title="Halal Café Pairing Bar (+50%)">
            <img src="./assets/icons/drinks/${activeDrink.id}.png" alt="${activeDrink.name}" />
            <span>${cafeLabel}</span>
          </button>
          <button class="side-craft-pill" data-open="cafe" title="${t(lang, 'cafe')}">
            <img src="./assets/icons/ui/cafe_bar.png" alt="Cafe Menu" />
            <span>12 ${t(lang, 'cafe')}</span>
          </button>`
              : ''
          }
        </div>

        <div class="oven-dial-column">
          <button class="oven-dial-widget ${inTut && activeStep === 3 ? 'tut-focus-ring' : ''}" id="hud-oven-dial" data-action="pull-oven" title="Tap in Golden-Crust Sweet Spot">
            <img class="oven-dial-needle" id="hud-oven-needle" src="./assets/ui/oven_timer_needle.png" alt="Oven Timer Needle" />
            <span class="oven-dial-status" id="hud-oven-status">${t(lang, 'ovenReady')}</span>
          </button>
          ${!inTut ? `<div class="oven-decks-strip">${deckChipsHtml}</div>` : ''}
          ${
            !inTut
              ? `<button class="side-craft-pill ${tempMatched ? 'is-ideal' : ''}" data-action="toggle-temp" title="Match Recipe Ideal Bake Temperature (+20%)">
            <img src="./assets/icons/ui/temp_dial.png" alt="Temp" />
            <span>${s.ovenTempMode === 'crisp_240' ? t(lang, 'crispTemp') : t(lang, 'gentleTemp')}</span>
          </button>
          ${steamReady ? `<button class="steam-lever-btn" id="hud-steam-lever" data-action="steam-vent">${t(lang, 'steamCrust')}</button>` : ''}
          <div class="rush-mini-gauge" data-open="contracts" title="Morning Sun Rush Meter">
            <div class="rush-mini-label">
              <span>${this.game.comboCount > 0 ? `${this.game.comboCount}x COMBO` : 'SUN RUSH'}</span>
              <span>${Math.round(this.game.rushMeter)}%</span>
            </div>
            <div class="rush-mini-track">
              <div class="rush-mini-fill" id="hud-rush-fill" style="width:${Math.round(this.game.rushMeter)}%"></div>
            </div>
          </div>`
              : ''
          }
        </div>
      </div>

      <div class="hud-bottom-cluster">
        ${!inTut ? featuredMenuHtml : ''}
        ${liveFlowBarHtml}
        <div class="counter-action-strip">
          <button class="active-recipe-pill" ${inTut ? 'disabled' : 'data-open="recipes"'}>
            <img src="./assets/icons/pastries/${activeRecipe.id}.png" alt="${activeRecipe.name}" />
            <div class="active-recipe-meta">
              <span class="active-recipe-name">${activeRecipe.name}</span>
              <div class="shape-progress-row">
                <div class="shape-track">
                  <div class="shape-fill" id="hud-shape-fill" style="width:${Math.round(this.game.doughShapeProgress * 100)}%"></div>
                </div>
                <span class="shape-hint-text">${gesture.shortPrompt}</span>
              </div>
            </div>
          </button>
          <button class="craft-btn-pri cta-${ctaTone}" id="hud-main-cta" data-cta="${ctaAction}" ${ctaAction === 'wait_oven' ? 'disabled' : ''}>${ctaLabel}</button>
        </div>

        ${
          !inTut
            ? `<nav class="bottom-wood-dock" aria-label="Bakery Stations Navigation">
          <button class="dock-item" data-open="recipes">
            <img src="./assets/icons/ui/recipes.png" alt="Recipes" />
            <span>${t(lang, 'recipes')}</span>
          </button>
          <button class="dock-item" data-open="upgrades">
            <img src="./assets/icons/ui/upgrades.png" alt="Stations" />
            <span>${t(lang, 'stations')}</span>
          </button>
          <button class="dock-item" data-open="branches">
            <img src="./assets/icons/ui/branches.png" alt="Branches" />
            <span>${t(lang, 'branches')}</span>
          </button>
          <button class="dock-item" data-open="contracts">
            <img src="./assets/icons/ui/contracts.png" alt="Contracts" />
            <span>${t(lang, 'contracts')}</span>
            ${readyContracts > 0 ? `<span class="dock-dot"></span>` : ''}
          </button>
          <button class="dock-item" data-open="shop">
            <img src="./assets/icons/ui/vip_remove_ads.png" alt="VIP Shop" />
            <span>${s.removeAdsPurchased ? t(lang, 'vip') : t(lang, 'noAds')}</span>
          </button>
        </nav>`
            : ''
        }
      </div>
      ${liveSwipeCueHtml}
    `;

    // Cache live gauge DOM handles
    this.dialNeedleEl = this.hudRoot.querySelector('#hud-oven-needle');
    this.dialBtnEl = this.hudRoot.querySelector('#hud-oven-dial');
    this.dialStatusEl = this.hudRoot.querySelector('#hud-oven-status');
    this.shapeFillEl = this.hudRoot.querySelector('#hud-shape-fill');
    this.rushMiniFillEl = this.hudRoot.querySelector('#hud-rush-fill');
    this.ctaBtnEl = this.hudRoot.querySelector('#hud-main-cta');

    this.wireHudListeners();
    this.updateLiveGauges();

    if (this.activeModal) {
      this.renderModal();
    }
  }

  private wireHudListeners(): void {
    this.hudRoot.querySelectorAll<HTMLElement>('[data-open]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.unlock();
        asmrAudio.playUiWoodTap();
        this.openModal(el.dataset.open as ModalKind);
      });
    });

    this.hudRoot.querySelector('[data-action="toggle-theme"]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      asmrAudio.playUiWoodTap();
      const next = this.game.save.settings.theme === 'light' ? 'dark' : 'light';
      this.game.setTheme(next);
    });

    this.hudRoot.querySelector('[data-action="pull-oven"]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      this.game.pullFromOven(-1);
    });

    this.hudRoot.querySelector('[data-action="steam-vent"]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      this.game.triggerSteamVent();
    });

    this.hudRoot.querySelector('[data-action="toggle-temp"]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      this.game.toggleOvenTempMode();
    });

    this.hudRoot.querySelector('[data-action="proof-dough"]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      const ready = this.game.proofingSlots.find((p) => p.ready);
      if (ready) this.game.slideDoughIntoOven(ready.slotIndex);
      else this.game.stashDoughInProofer();
    });

    this.hudRoot.querySelector('[data-action="brew-drink"]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      if (this.game.readyDrinkId) {
        this.flashNotice('Next order automatically receives +50% Café Pairing!');
      } else {
        this.game.brewActiveDrink();
      }
    });

    this.hudRoot.querySelectorAll<HTMLElement>('[data-quick-recipe]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.unlock();
        this.game.selectOrUnlockRecipe(el.dataset.quickRecipe!);
      });
    });

    this.hudRoot.querySelectorAll<HTMLElement>('[data-deck]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.unlock();
        this.game.pullFromOven(Number(el.dataset.deck));
      });
    });

    this.hudRoot.querySelectorAll<HTMLElement>('[data-order-id]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.unlock();
        this.game.dispatchOrder(el.dataset.orderId);
      });
    });

    this.hudRoot.querySelector('[data-tut-skip]')?.addEventListener('click', () => {
      asmrAudio.unlock();
      asmrAudio.playUiWoodTap();
      this.game.completeOnboarding();
      if (!this.game.save.removeAdsPurchased) {
        void adMobService.showSafeBanner();
      }
    });

    this.hudRoot.querySelector<HTMLElement>('[data-cta]')?.addEventListener('click', (e) => {
      asmrAudio.unlock();
      const act = (e.currentTarget as HTMLElement).dataset.cta;
      if (act === 'pull') this.game.pullFromOven(-1);
      else if (act === 'slide') this.game.slideDoughIntoOven();
      else if (act === 'serve') this.game.dispatchOrder();
      else if (act === 'wait_oven') return;
      else this.game.onDoughDrag(0.38);
    });
  }

  // ==================== ALL BESPOKE ARTISAN MODALS ====================

  private renderModal(): void {
    if (this.activeTurntable) {
      this.activeTurntable.dispose();
      this.activeTurntable = null;
    }
    if (!this.activeModal) {
      this.modalRoot.innerHTML = '';
      return;
    }

    let html = '';
    switch (this.activeModal) {
      case 'recipes':
        html = this.buildRecipesModal();
        break;
      case 'upgrades':
        html = this.buildUpgradesModal();
        break;
      case 'branches':
        html = this.buildBranchesModal();
        break;
      case 'contracts':
        html = this.buildContractsModal();
        break;
      case 'cafe':
        html = this.buildCafeModal();
        break;
      case 'decor':
        html = this.buildDecorModal();
        break;
      case 'scrapbook':
        html = this.buildScrapbookModal();
        break;
      case 'turntable':
        html = this.buildTurntableModal();
        break;
      case 'shop':
        html = this.buildShopModal();
        break;
      case 'daily':
        html = this.buildDailyModal();
        break;
      case 'achievements':
        html = this.buildAchievementsModal();
        break;
      case 'settings':
        html = this.buildSettingsModal();
        break;
      case 'about':
        html = this.buildAboutModal();
        break;
      case 'privacy':
        html = this.buildPrivacyModal();
        break;
      case 'onboarding':
        html = this.buildOnboardingModal();
        break;
      case 'offline':
        html = this.buildOfflineModal();
        break;
      case 'day_summary':
        html = this.buildDaySummaryModal();
        break;
    }

    this.modalRoot.innerHTML = `<div class="modal-backdrop" id="modal-backdrop">${html}</div>`;
    this.wireModalListeners();
  }

  private wrapModal(title: string, icon: string, bodyHtml: string, tabsHtml = '', allowClose = true): string {
    return `
      <div class="bakery-modal" role="dialog" aria-modal="true">
        <div class="modal-header-wood">
          <div class="modal-header-title artisan-display">
            <img src="./assets/icons/ui/${icon}.png" alt="" />
            <span>${title}</span>
          </div>
          ${allowClose ? `<button class="modal-close-seal" data-close-modal="1" aria-label="Close">✕</button>` : ''}
        </div>
        ${tabsHtml}
        <div class="modal-body">${bodyHtml}</div>
      </div>
    `;
  }

  private buildRecipesModal(): string {
    const s = this.game.save;
    const lang = s.settings.language || 'en';
    const tiers: RecipeTier[] = [1, 2, 3, 4, 5, 6, 7, 8];
    const tabsHtml = `
      <div class="modal-tabs">
        ${tiers
          .map(
            (tNum) =>
              `<button class="modal-tab-btn ${this.recipeTierTab === tNum ? 'active' : ''}" data-tier-tab="${tNum}">T${tNum} · ${TIER_NAMES[tNum].split(' ')[0]}</button>`
          )
          .join('')}
      </div>
    `;

    const list = RECIPES.filter((r) => r.tier === this.recipeTierTab);
    const cards = list
      .map((r) => {
        const unlocked = s.unlockedRecipes.includes(r.id);
        const active = s.activeRecipeId === r.id;
        const onMenu = s.featuredMenuIds.includes(r.id);
        const stars = this.game.getRecipeMasteryStars(r.id);
        const starStr = '★'.repeat(stars) + '☆'.repeat(5 - stars);
        const perkBadge = stars >= 5 ? '5★ +25% Master' : stars >= 3 ? '3★ Glaze Shimmer' : getIdealOvenTempForRecipe(r.id) === 'crisp_240' ? 'Ideal 240°C' : 'Ideal 180°C';
        const branchOk = s.unlockedBranches.includes(r.branchReq);
        const reqBranch = BRANCHES[r.branchReq];

        return `
          <div class="craft-card compact-card ${active ? 'highlighted' : ''}">
            <div class="craft-card-top">
              <img class="craft-card-icon" src="./assets/icons/pastries/${r.id}.png" alt="${r.name}" ${unlocked ? `data-inspect-3d="${r.id}" style="cursor:pointer"` : ''} />
              <div class="craft-card-info">
                <span class="craft-card-title">${r.name}</span>
                <div class="stat-chips-row">
                  <span class="stat-chip chip-coin">+${formatCoins(r.basePrice)}</span>
                  <span class="stat-chip">${r.bakeSeconds.toFixed(1)}s</span>
                  <span class="stat-chip">${perkBadge}</span>
                </div>
                <span class="stars-row" title="3★ Shimmer · 5★ +25% Permanent Bonus">${starStr}</span>
              </div>
            </div>
            <div class="craft-card-actions">
              <div style="display:flex;gap:6px">
                ${
                  unlocked
                    ? `<button class="craft-btn-sec" data-pin-menu="${r.id}">${onMenu ? 'Menu ✓' : '+ Menu'}</button>
                       <button class="craft-btn-sec" data-inspect-3d="${r.id}">${t(lang, 'inspect3d')}</button>`
                    : `<span style="font-size:11px;font-weight:700;color:var(--ink-secondary)">Menu: ${s.featuredMenuIds.length}/3</span>`
                }
              </div>
              ${
                active
                  ? `<button class="craft-btn-sec" disabled>Baking</button>`
                  : unlocked
                    ? `<button class="craft-btn-pri" data-select-recipe="${r.id}">Bake</button>`
                    : !branchOk
                      ? `<button class="craft-btn-sec" disabled>${reqBranch.name}</button>`
                      : `<button class="craft-btn-pri" data-select-recipe="${r.id}" ${s.coins < r.unlockCost ? 'disabled' : ''}>Unlock · ${formatCoins(r.unlockCost)}</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    return this.wrapModal(`Artisan Ledger (${s.unlockedRecipes.length}/80)`, 'recipes', cards, tabsHtml);
  }

  private buildCafeModal(): string {
    const s = this.game.save;
    const cards = CAFE_DRINKS.map((d) => {
      const owned = s.unlockedDrinks.includes(d.id);
      const active = s.activeDrinkId === d.id;
      return `
        <div class="craft-card compact-card ${active ? 'highlighted' : ''}">
          <div class="craft-card-top">
            <img class="craft-card-icon" src="./assets/icons/drinks/${d.id}.png" alt="${d.name}" />
            <div class="craft-card-info">
              <span class="craft-card-title">${d.name}</span>
              <div class="stat-chips-row">
                <span class="stat-chip chip-green">100% Halal</span>
                <span class="stat-chip chip-coin">+50% Order</span>
                <span class="stat-chip">${d.brewSeconds.toFixed(1)}s</span>
              </div>
            </div>
          </div>
          <div class="craft-card-actions" style="justify-content:flex-end">
            ${
              active
                ? `<button class="craft-btn-pri" data-brew-and-close="1">Brew Now</button>`
                : owned
                  ? `<button class="craft-btn-pri" data-select-drink="${d.id}">Select</button>`
                  : `<button class="craft-btn-pri" data-select-drink="${d.id}" ${s.coins < d.unlockCost ? 'disabled' : ''}>Unlock · ${formatCoins(d.unlockCost)}</button>`
            }
          </div>
        </div>
      `;
    }).join('');
    return this.wrapModal(`Halal Café Pairing Bar (${s.unlockedDrinks.length}/12)`, 'cafe_bar', cards);
  }

  private buildDecorModal(): string {
    const s = this.game.save;
    const cats: { id: DecorCategory; label: string }[] = [
      { id: 'metalware', label: 'Metalware' },
      { id: 'floor', label: 'Floor' },
      { id: 'counter', label: 'Counter' },
      { id: 'awning', label: 'Awning' },
    ];
    const tabsHtml = `
      <div class="modal-tabs">
        ${cats.map((c) => `<button class="modal-tab-btn ${this.decorTab === c.id ? 'active' : ''}" data-decor-tab="${c.id}">${c.label}</button>`).join('')}
      </div>
    `;
    const items = DECOR_ITEMS.filter((d) => d.category === this.decorTab);
    const cards = items
      .map((item) => {
        const owned = s.unlockedDecor.includes(item.id);
        const equipped = s.decor[item.category] === item.id;
        return `
          <div class="craft-card compact-card ${equipped ? 'highlighted' : ''}">
            <div class="craft-card-top">
              <div class="decor-swatch" style="background:${item.secondaryHex ? `linear-gradient(135deg, ${item.previewHex} 50%, ${item.secondaryHex} 50%)` : item.previewHex}"></div>
              <div class="craft-card-info">
                <span class="craft-card-title">${item.name}</span>
                <div class="stat-chips-row">
                  <span class="stat-chip">${owned ? 'Owned · Instant 3D' : `${item.starCost}★ Deterministic`}</span>
                </div>
              </div>
              ${
                equipped
                  ? `<button class="craft-btn-sec" disabled>Equipped ✓</button>`
                  : owned
                    ? `<button class="craft-btn-pri" data-select-decor="${item.id}">Apply</button>`
                    : `<button class="craft-btn-pri" data-select-decor="${item.id}" ${s.stars < item.starCost ? 'disabled' : ''}>${item.starCost}★</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');
    return this.wrapModal(`Workshop Decor (${s.stars}★)`, 'decor_palette', cards, tabsHtml);
  }

  private buildScrapbookModal(): string {
    const s = this.game.save;
    const tabsHtml = `
      <div class="modal-tabs" style="grid-template-columns:repeat(2,1fr)">
        <button class="modal-tab-btn ${this.scrapbookTab === 'postcards' ? 'active' : ''}" data-sb-tab="postcards">Postcards (5 Branches)</button>
        <button class="modal-tab-btn ${this.scrapbookTab === 'records' ? 'active' : ''}" data-sb-tab="records">Hall of Hearth Records</button>
      </div>
    `;

    let body = '';
    if (this.scrapbookTab === 'postcards') {
      body = POSTCARDS.map((pc) => {
        const unlocked = s.unlockedBranches.includes(pc.branchIndex);
        return `
          <div class="craft-card ${unlocked ? 'highlighted' : ''}">
            <img class="postcard-img ${unlocked ? '' : 'locked-pc'}" src="${pc.image}" alt="${pc.title}" />
            <div class="craft-card-title">${pc.title}</div>
            <div class="craft-card-sub">${pc.subtitle} ${unlocked ? '· Collected ✓' : '· Open Branch to Collect'}</div>
            <p class="justified-copy" style="margin:0">${pc.journalNote}</p>
          </div>
        `;
      }).join('');
    } else {
      body = BRANCHES.map((b) => {
        const rec = s.branchRecords[b.index] || { bestDayCoins: 0, bestCombo: 0, daysCleared: 0 };
        const owned = s.unlockedBranches.includes(b.index);
        return `
          <div class="craft-card ${owned ? 'highlighted' : ''}">
            <div class="craft-card-title">${b.name}</div>
            <div class="craft-card-sub">${owned ? `Days Cleared: ${rec.daysCleared} · Prestige ${b.prestigeMultiplier}x` : 'Branch Locked'}</div>
            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:var(--ink-primary)">
              <span>Best Day Revenue: ${formatCoins(rec.bestDayCoins)}</span>
              <span>Best Combo: ${rec.bestCombo}x</span>
            </div>
          </div>
        `;
      }).join('');
    }

    return this.wrapModal('Bakery Scrapbook & Records', 'scrapbook', body, tabsHtml);
  }

  private buildTurntableModal(): string {
    const r = RECIPE_MAP[this.inspectRecipeId] || RECIPES[0];
    const m = this.game.save.recipeMastery[r.id] || { bakedCount: 0, perfectCount: 0 };
    const stars = this.game.getRecipeMasteryStars(r.id);
    const starStr = '★'.repeat(stars) + '☆'.repeat(5 - stars);
    const ideal = getIdealOvenTempForRecipe(r.id) === 'crisp_240' ? '240°C Crisp Hearth' : '180°C Gentle Patisserie';
    const body = `
      <div class="turntable-stage">
        <canvas id="turntable-canvas"></canvas>
        <div class="turntable-hint">Drag 1 Finger to Spin 360°</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div class="craft-card-title" style="font-size:16px">${r.name}</div>
          <div class="craft-card-sub">${r.tierName} · Ideal: ${ideal}</div>
        </div>
        <span class="stars-row" style="font-size:15px">${starStr}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:var(--ink-secondary)">
        <span>Total Baked: ${m.bakedCount}</span>
        <span>Golden-Crust Perfects: ${m.perfectCount}</span>
        <span>Base: ${formatCoins(r.basePrice)}</span>
      </div>
      <p class="justified-copy" style="margin:0">${r.lore}</p>
      <div class="craft-card-actions" style="justify-content:space-between">
        <button class="craft-btn-sec" data-open-modal="recipes">Back to Ledger</button>
        <button class="craft-btn-pri" data-select-recipe="${r.id}">Bake Now</button>
      </div>
    `;
    return this.wrapModal('3D Pastry Studio Viewer', 'recipes', body);
  }

  private buildUpgradesModal(): string {
    const s = this.game.save;
    const cards = STATION_UPGRADES.map((u) => {
      const lvl = s.upgrades[u.id];
      const maxed = lvl >= u.maxLevel;
      const cost = this.game.getUpgradeCost(u.id);
      return `
        <div class="craft-card compact-card">
          <div class="craft-card-top">
            <img class="craft-card-icon" src="${u.icon}" alt="${u.name}" />
            <div class="craft-card-info">
              <span class="craft-card-title">${u.name}</span>
              <div class="stat-chips-row">
                <span class="stat-chip chip-coin">Lv.${lvl}/${u.maxLevel}</span>
                <span class="stat-chip chip-green">${u.effectLabel(lvl)}</span>
              </div>
            </div>
          </div>
          <div class="craft-card-actions">
            ${
              u.id === 'stone_oven' && !maxed
                ? `<button class="craft-btn-sec" data-reward-action="free-oven-upgrade">Free +1 (Ad)</button>`
                : `<span style="font-size:11px;font-weight:700;color:var(--ink-secondary)">${u.shortDesc}</span>`
            }
            ${
              maxed
                ? `<button class="craft-btn-sec" disabled>MAX</button>`
                : `<button class="craft-btn-pri" data-buy-upgrade="${u.id}" ${s.coins < cost ? 'disabled' : ''}>${formatCoins(cost)}</button>`
            }
          </div>
        </div>
      `;
    }).join('');
    return this.wrapModal('Bakery Station Upgrades', 'upgrades', cards);
  }

  private buildBranchesModal(): string {
    const s = this.game.save;
    const mastered = this.game.getMasteredRecipeCount();
    const cards = BRANCHES.map((b) => {
      const owned = s.unlockedBranches.includes(b.index);
      const active = s.currentBranchIndex === b.index;
      const spec = RECIPE_MAP[b.specialtyRecipeId];
      const canUnlock = s.coins >= b.unlockCoins && mastered >= b.unlockMastered;
      return `
        <div class="craft-card compact-card ${active ? 'highlighted' : ''}">
          <div class="craft-card-top">
            <img class="craft-card-icon" src="./assets/icons/pastries/${b.specialtyRecipeId}.png" alt="${b.name}" />
            <div class="craft-card-info">
              <span class="craft-card-title">${b.name}</span>
              <div class="stat-chips-row">
                <span class="stat-chip chip-coin">${b.prestigeMultiplier}x Coins</span>
                <span class="stat-chip">${spec?.name || b.subtitle}</span>
              </div>
            </div>
          </div>
          <div class="craft-card-actions">
            <span style="font-size:11px;font-weight:700;color:var(--ink-secondary)">${
              owned ? b.subtitle : `Mastered ${mastered}/${b.unlockMastered}`
            }</span>
            ${
              active
                ? `<button class="craft-btn-sec" disabled>Active</button>`
                : owned
                  ? `<button class="craft-btn-pri" data-switch-branch="${b.index}">Visit</button>`
                  : `<button class="craft-btn-pri" data-switch-branch="${b.index}" ${!canUnlock ? 'disabled' : ''}>Open · ${formatCoins(b.unlockCoins)}</button>`
            }
          </div>
        </div>
      `;
    }).join('');
    return this.wrapModal('Franchise Bakery Branches', 'branches', cards);
  }

  private buildContractsModal(): string {
    const s = this.game.save;
    const rushCard = `
      <div class="craft-card highlighted">
        <div class="craft-card-top">
          <img class="craft-card-icon" src="./assets/icons/ui/star.png" alt="Morning Sun Rush" />
          <div class="craft-card-info">
            <span class="craft-card-title">Morning Sun Rush Boost</span>
            <span class="craft-card-sub">Tokens Owned: ${s.rushBoostTokens} · Zero-Burn Golden Crumb Multiplier</span>
          </div>
        </div>
        <div class="craft-card-actions">
          <button class="craft-btn-sec" data-reward-action="rush-boost">Instant Rush (Ad)</button>
          <button class="craft-btn-pri" data-use-rush-token="1" ${s.rushBoostTokens <= 0 ? 'disabled' : ''}>Use Token (${s.rushBoostTokens})</button>
        </div>
      </div>
    `;

    const contractCards = s.contracts
      .map((c) => {
        const r = RECIPE_MAP[c.recipeId] || RECIPES[0];
        const pct = Math.min(100, Math.round((c.progress / c.requiredCount) * 100));
        return `
          <div class="craft-card ${c.completed && !c.claimed ? 'highlighted' : ''}">
            <div class="craft-card-top">
              <img class="craft-card-icon" src="./assets/icons/pastries/${r.id}.png" alt="${r.name}" />
              <div class="craft-card-info">
                <span class="craft-card-title">${c.title}</span>
                <span class="craft-card-sub">${c.requirePerfect ? 'Perfect Golden-Crust' : 'Any Quality'} ${r.name} (${c.progress}/${c.requiredCount})</span>
              </div>
            </div>
            <div class="progress-bar-wrap"><div class="progress-bar-inner" style="width:${pct}%"></div></div>
            <div class="craft-card-actions">
              <span style="font-size:11.5px;font-weight:800;color:var(--accent-crust)">Reward: ${formatCoins(c.rewardCoins)} Coins + ${c.rewardStars} Stars</span>
              ${
                c.claimed
                  ? `<button class="craft-btn-sec" disabled>Claimed Today</button>`
                  : c.completed
                    ? `<button class="craft-btn-pri" data-claim-contract="${c.id}">Claim Reward</button>`
                    : `<button class="craft-btn-sec" data-select-recipe="${r.id}">Bake Recipe</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    return this.wrapModal('VIP Contracts & Challenges', 'contracts', rushCard + contractCards);
  }

  private buildShopModal(): string {
    const s = this.game.save;
    const body = `
      <div class="craft-card highlighted">
        <div class="craft-card-top">
          <img class="craft-card-icon" src="./assets/icons/ui/vip_remove_ads.png" alt="Remove Ads" />
          <div class="craft-card-info">
            <span class="craft-card-title">Remove Ads Forever</span>
            <span class="craft-card-sub">One-Time Non-Consumable · ${REMOVE_ADS_PRICE_LABEL}</span>
          </div>
        </div>
        <div class="stat-chips-row">
          <span class="stat-chip chip-green">No Banners</span>
          <span class="stat-chip chip-green">No Interstitials</span>
          <span class="stat-chip">Restore Anytime</span>
        </div>
        <div class="craft-card-actions">
          <button class="craft-btn-sec" data-iap-action="restore">Restore Purchases</button>
          ${
            s.removeAdsPurchased
              ? `<button class="craft-btn-sec" disabled>Owned & Active</button>`
              : `<button class="craft-btn-pri" data-iap-action="buy">Buy · ${REMOVE_ADS_PRICE_LABEL}</button>`
          }
        </div>
      </div>

      <div class="craft-card">
        <div class="craft-card-top">
          <img class="craft-card-icon" src="./assets/icons/ui/oven.png" alt="Rewarded Boosts" />
          <div class="craft-card-info">
            <span class="craft-card-title">100% Opt-In Artisan Boosts</span>
            <span class="craft-card-sub">Deterministic Rewards · Zero Gambling or Gacha</span>
          </div>
        </div>
        <div class="stat-chips-row">
          <span class="stat-chip chip-coin">Instant Morning Rush</span>
          <span class="stat-chip chip-green">Free Oven Level +1</span>
        </div>
        <div class="craft-card-actions">
          <button class="craft-btn-sec" data-reward-action="rush-boost">Morning Rush (Ad)</button>
          <button class="craft-btn-pri" data-reward-action="free-oven-upgrade">Free Oven Lv+1 (Ad)</button>
        </div>
      </div>
    `;
    return this.wrapModal('Artisan VIP & Shop', 'vip_remove_ads', body);
  }

  private buildDailyModal(): string {
    const s = this.game.save;
    const canClaim = this.game.canClaimDailyReward();
    const curDayIdx = s.dailyRewardDay % DAILY_REWARDS.length;
    const curDef = DAILY_REWARDS[curDayIdx];

    const cells = DAILY_REWARDS.map((d, idx) => {
      const claimed = idx < curDayIdx || (!canClaim && idx === curDayIdx);
      const isCur = canClaim && idx === curDayIdx;
      return `
        <div class="daily-cell ${d.day === 7 ? 'day-7' : ''} ${isCur ? 'is-current' : ''} ${claimed ? 'is-claimed' : ''}">
          <span style="font-size:10px;font-weight:800;color:var(--ink-secondary)">DAY ${d.day}</span>
          <img src="./assets/icons/ui/${d.day === 7 ? 'daily_gift' : 'coin'}.png" alt="" />
          <span style="font-size:11.5px;font-weight:800;color:var(--ink-primary)">${formatCoins(d.coins)}</span>
          <span style="font-size:10px;color:var(--accent-crust)">+${d.stars}★${d.rushBoosts > 0 ? ` · ${d.rushBoosts} Rush` : ''}</span>
        </div>
      `;
    }).join('');

    const body = `
      <div class="stat-chips-row" style="justify-content:center">
        <span class="stat-chip chip-coin">Guaranteed Coins &amp; Stars</span>
        <span class="stat-chip chip-green">Zero Gacha · 7-Day Cycle</span>
      </div>
      <div class="daily-grid">${cells}</div>
      <div class="craft-card-actions" style="justify-content:center;margin-top:4px">
        ${
          canClaim
            ? `
              <button class="craft-btn-sec" data-claim-daily="1">Collect Day ${curDef.day}</button>
              <button class="craft-btn-pri" data-reward-action="daily-2x">Claim 2x (Ad)</button>
            `
            : `<button class="craft-btn-sec" disabled>Come Back Tomorrow!</button>`
        }
      </div>
    `;
    return this.wrapModal('7-Day Daily Rewards', 'daily_gift', body);
  }

  private buildAchievementsModal(): string {
    const s = this.game.save;
    const cards = ACHIEVEMENTS.map((a) => {
      const prog = this.game.getAchievementProgress(a);
      const pct = Math.min(100, Math.round((prog / a.target) * 100));
      const claimed = s.achievementsClaimed.includes(a.id);
      const ready = prog >= a.target && !claimed;
      return `
        <div class="craft-card ${ready ? 'highlighted' : ''}">
          <div class="craft-card-top">
            <img class="craft-card-icon" src="./assets/icons/ui/achievements.png" alt="" />
            <div class="craft-card-info">
              <span class="craft-card-title">${a.title}</span>
              <span class="craft-card-sub">${a.description}</span>
            </div>
          </div>
          <div class="progress-bar-wrap"><div class="progress-bar-inner" style="width:${pct}%"></div></div>
          <div class="craft-card-actions">
            <span style="font-size:11px;font-weight:700;color:var(--ink-secondary)">${Math.min(prog, a.target)} / ${a.target} · +${formatCoins(a.rewardCoins)} &amp; ${a.rewardStars}★</span>
            ${
              claimed
                ? `<button class="craft-btn-sec" disabled>Claimed</button>`
                : ready
                  ? `<button class="craft-btn-pri" data-claim-ach="${a.id}">Claim</button>`
                  : `<button class="craft-btn-sec" disabled>In Progress</button>`
            }
          </div>
        </div>
      `;
    }).join('');
    return this.wrapModal(`Artisan Achievements (${s.achievementsClaimed.length}/${ACHIEVEMENTS.length})`, 'achievements', cards);
  }

  private buildSettingsModal(): string {
    const cfg = this.game.save.settings;
    const lang = cfg.language || 'en';
    const body = `
      <div class="setting-row">
        <div class="setting-left">
          <img src="./assets/icons/ui/theme_toggle.png" alt="" />
          <div>
            <div class="craft-card-title">${t(lang, 'themeLabel')}</div>
            <div style="font-size:11px;color:var(--ink-secondary)">${cfg.theme === 'light' ? t(lang, 'themeLight') : t(lang, 'themeDark')}</div>
          </div>
        </div>
        <button class="toggle-pill" data-setting="theme">${cfg.theme === 'light' ? 'Light' : 'Dark'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-left">
          <img src="./assets/icons/ui/recipes.png" alt="" />
          <div>
            <div class="craft-card-title">${t(lang, 'languageLabel')}</div>
            <div style="font-size:11px;color:var(--ink-secondary)">${lang === 'en' ? 'English (Default)' : 'Bahasa Indonesia'}</div>
          </div>
        </div>
        <button class="toggle-pill" data-setting="language">${lang === 'en' ? 'English' : 'Indonesia'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-left">
          <img src="./assets/icons/ui/bell_sound.png" alt="" />
          <div>
            <div class="craft-card-title">${t(lang, 'sfxLabel')}</div>
            <div style="font-size:11px;color:var(--ink-secondary)">Dough squish, crust crackle &amp; bell (Zero music)</div>
          </div>
        </div>
        <button class="toggle-pill ${cfg.sfxEnabled ? '' : 'off'}" data-setting="sfx">${cfg.sfxEnabled ? 'ON' : 'OFF'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-left">
          <img src="./assets/icons/ui/oven.png" alt="" />
          <div>
            <div class="craft-card-title">${t(lang, 'ambientLabel')}</div>
            <div style="font-size:11px;color:var(--ink-secondary)">Warm street breeze &amp; ember crackle</div>
          </div>
        </div>
        <button class="toggle-pill ${cfg.ambientEnabled ? '' : 'off'}" data-setting="ambient">${cfg.ambientEnabled ? 'ON' : 'OFF'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-left">
          <img src="./assets/icons/ui/upgrades.png" alt="" />
          <div>
            <div class="craft-card-title">${t(lang, 'hapticsLabel')}</div>
            <div style="font-size:11px;color:var(--ink-secondary)">Vibration feedback on score &amp; pull</div>
          </div>
        </div>
        <button class="toggle-pill ${cfg.hapticsEnabled ? '' : 'off'}" data-setting="haptics">${cfg.hapticsEnabled ? 'ON' : 'OFF'}</button>
      </div>

      <div class="craft-card-actions" style="justify-content:space-between;margin-top:4px">
        <button class="craft-btn-sec" data-open-modal="achievements">
          <img src="./assets/icons/ui/achievements.png" alt="" style="width:18px;height:18px" /> ${t(lang, 'achievements')}
        </button>
        <button class="craft-btn-sec" data-native-action="rate">
          <img src="./assets/icons/ui/rate.png" alt="" style="width:18px;height:18px" /> ${t(lang, 'rateApp')}
        </button>
      </div>

      <div class="craft-card-actions" style="justify-content:space-between">
        <button class="craft-btn-sec" data-native-action="share">
          <img src="./assets/icons/ui/share.png" alt="" style="width:18px;height:18px" /> ${t(lang, 'share')}
        </button>
        <button class="craft-btn-sec" data-iap-action="restore">${t(lang, 'restorePurchases')}</button>
      </div>

      <div class="craft-card-actions" style="justify-content:space-between">
        <button class="craft-btn-sec" data-open-modal="about">${t(lang, 'about')}</button>
        <button class="craft-btn-sec" data-open-modal="privacy">${t(lang, 'privacy')}</button>
      </div>

      <div class="craft-card-actions" style="justify-content:center">
        <button class="craft-btn-sec" data-replay-onboarding="1">${t(lang, 'replayGuide')}</button>
      </div>
    `;
    return this.wrapModal(t(lang, 'settings'), 'settings', body);
  }

  private buildAboutModal(): string {
    const body = `
      <div style="display:flex;align-items:center;gap:12px;padding:4px 0">
        <img src="./assets/brand/app_icon_master.png" alt="Crust & Crumb" style="width:66px;height:66px;border-radius:16px;border:2px solid #D9A441" />
        <div>
          <div class="craft-card-title" style="font-size:16px">Crust &amp; Crumb: Artisan Bakery 3D</div>
          <div class="craft-card-sub">Version 2.3.0 · Crafted by F7 Developer</div>
        </div>
      </div>
      <p class="justified-copy" style="margin:0">
        Crust &amp; Crumb: Artisan Bakery 3D is a tactile 3D bakery simulation crafted with Blender baked lighting, real-time WebGL2 dough-browning shaders, and bespoke hand-painted artisan craft visuals. Designed around warm sunlit serenity, every single bread, croissant, tart, and celebration cake celebrates wholesome halal baking heritage without background music, invasive interruptions, or chance-based gacha mechanics.
      </p>
      <p class="justified-copy" style="margin:0">
        Engineered by F7 Developer with crash-safe local auto-save, offline counter sales progression, comfortable Light and Dark themes, and responsive one-finger portrait controls built to run smoothly across Android devices.
      </p>
      <div class="craft-card-actions" style="justify-content:space-between">
        <button class="craft-btn-sec" data-open-modal="settings">Back to Settings</button>
        <button class="craft-btn-pri" data-native-action="rate">Rate on Google Play</button>
      </div>
    `;
    return this.wrapModal('About F7 Developer', 'branches', body);
  }

  private buildPrivacyModal(): string {
    const body = `
      <p class="justified-copy" style="margin:0">
        F7 Developer respects your privacy. All game progress, unlocked recipes, station upgrades, and audio or theme preferences are stored locally on your device using Android storage and Preferences. We do not require account registration and do not sell personal data.
      </p>
      <p class="justified-copy" style="margin:0">
        When ads are active, Google AdMob may process device advertising identifiers strictly in accordance with Google Play Families and Ads policies to deliver non-intrusive banner, natural-break interstitial, or user-initiated rewarded advertisements. Purchasing the one-time Remove Ads upgrade permanently disables banner and interstitial ad requests.
      </p>
      <div class="craft-card-actions" style="justify-content:flex-end">
        <button class="craft-btn-pri" data-open-modal="settings">Understood</button>
      </div>
    `;
    return this.wrapModal('Privacy Policy', 'contracts', body);
  }

  private buildOnboardingModal(): string {
    const isId = (this.game.save?.settings.language || 'en') === 'id';
    const steps: {
      icon: string;
      badge: string;
      title: string;
      body: string;
      target: 'dough' | 'oven' | 'dial' | 'orders' | 'boosts' | 'dock';
      swipeHint?: boolean;
      dockCard: 'top' | 'bottom';
    }[] = isId
      ? [
          {
            icon: './assets/icons/pastries/country_sourdough.png',
            badge: 'ADONAN DI MEJA MARMER',
            title: '1. Geser 1 Jari untuk Bentuk & Gores Adonan',
            body: 'Selamat datang di bakeri artisan Anda! Geser 1 jari di atas adonan pada meja marmer ini (atau ketuk tombol Score Dough di bawah) hingga bilah emas terisi 100% dengan kepulan tepung halus.',
            target: 'dough',
            swipeHint: true,
            dockCard: 'top',
          },
          {
            icon: './assets/icons/ui/oven.png',
            badge: 'OVEN BATA KAYU BAKAR',
            title: '2. Masukkan Oven & Cocokkan Suhu (+20%)',
            body: 'Geser ke atas atau ketuk Slide In Oven untuk memasukkan adonan ke oven bata menyala. Cocokkan tombol suhu di kanan (240°C Crisp untuk roti renyah atau 180°C Gentle untuk kue lembut) demi bonus nilai +20%!',
            target: 'oven',
            dockCard: 'bottom',
          },
          {
            icon: './assets/ui/oven_timer_dial.png',
            badge: 'ZONA EMAS GOLDEN-CRUST',
            title: '3. Tarik Tepat di Zona Emas!',
            body: 'Perhatikan jarum kuningan di dial oven ini. Saat jarum menyentuh zona emas berkilau (PULL GOLDEN!), segera ketuk oven atau dial untuk hasil sempurna—jangan tunggu sampai gosong!',
            target: 'dial',
            dockCard: 'bottom',
          },
          {
            icon: './assets/icons/ui/daily_gift.png',
            badge: 'TIKET PESANAN & VAN',
            title: '4. Bungkus Pesanan & Kumpulkan Koin',
            body: 'Roti matang otomatis terpajang di etalase kaca. Ketuk tiket pesanan kertas perkamen yang memantul di atas ini untuk membungkus kotak pita emas dan meraih Koin Artisan serta Bintang!',
            target: 'orders',
            dockCard: 'bottom',
          },
          {
            icon: './assets/icons/drinks/arabic_qahwa.png',
            badge: 'PROOFING +30% & KAFE HALAL +50%',
            title: '5. Rahasia Chef: Proofing & Minuman Halal',
            body: 'Gunakan tombol di sisi kiri ini untuk mengistirahatkan adonan di Proofing Cabinet (+30% harga jual & roti lebih mengembang) serta menyeduh 12 Minuman Kafe Halal seperti Arabic Qahwa untuk bonus +50%!',
            target: 'boosts',
            dockCard: 'bottom',
          },
          {
            icon: './assets/icons/ui/branches.png',
            badge: '80 RESEP, 3D VIEWER & 5 CABANG',
            title: '6. Kembangkan Kerajaan Bakeri Anda!',
            body: 'Buka 80 resep pastry halal (putar setiap kue dalam 360° 3D Studio Viewer!), tingkatkan mesin bakeri, hias interior 3D dengan Bintang, dan buka 5 cabang bakeri dari desa hingga Grand Conservatory!',
            target: 'dock',
            dockCard: 'top',
          },
        ]
      : [
          {
            icon: './assets/icons/pastries/country_sourdough.png',
            badge: 'MARBLE SLAB DOUGH',
            title: '1. Drag 1 Finger to Shape & Score Dough',
            body: 'Welcome to your sunlit artisan patisserie! Drag one finger across the raw dough highlighted on the Carrara marble slab (or tap Score Dough below) until the golden progress bar fills to 100%.',
            target: 'dough',
            swipeHint: true,
            dockCard: 'top',
          },
          {
            icon: './assets/icons/ui/oven.png',
            badge: 'WOOD-FIRED BRICK OVEN',
            title: '2. Slide into Brick Oven & Match Heat (+20%)',
            body: 'Flick upward or tap Slide In Oven to load your dough onto the glowing hearth stones. Match the oven temperature toggle on the right (240°C Crisp vs 180°C Gentle) for an extra +20% Ideal Heat bonus!',
            target: 'oven',
            dockCard: 'bottom',
          },
          {
            icon: './assets/ui/oven_timer_dial.png',
            badge: 'GOLDEN-CRUST SWEET SPOT',
            title: '3. Pull Right in the Golden Zone!',
            body: 'Watch the embossed brass timer needle sweep clockwise. The moment it enters the glowing gold wedge (PULL GOLDEN!), tap the oven or dial to pull a blistered Perfect Golden Crust before it chars!',
            target: 'dial',
            dockCard: 'bottom',
          },
          {
            icon: './assets/icons/ui/daily_gift.png',
            badge: 'ORDER TRAYS & DELIVERY VAN',
            title: '4. Tap Order Trays to Wrap & Earn Coins',
            body: 'Freshly pulled pastries pop onto your crystal glass showcase. Tap pulsing scalloped parchment Order Tickets (and Express Delivery Vans) right here to ribbon-wrap boxes and earn Artisan Coins & Mastery Stars!',
            target: 'orders',
            dockCard: 'bottom',
          },
          {
            icon: './assets/icons/drinks/arabic_qahwa.png',
            badge: 'PROOFER & HALAL CAFÉ',
            title: '5. Pro Baker Boosts: Proofing & Craft Drinks',
            body: 'Tap the left station pills to rest dough inside the Warm Proofing Cabinet (+30% loaf value & taller rise) and brew 12 Halal Craft Drinks (Cardamom Arabic Qahwa, Karak Chai, Matcha) for a +50% order pairing bonus!',
            target: 'boosts',
            dockCard: 'bottom',
          },
          {
            icon: './assets/icons/ui/branches.png',
            badge: '80 RECIPES, 3D STUDIO & 5 BRANCHES',
            title: '6. Expand Your Artisan Bakery Empire!',
            body: 'Use the walnut dock below to unlock 80 halal recipes (inspect every pastry in 360° 3D!), upgrade ovens & mechanical helpers, customize 3D Workshop Decor with Stars, and expand across 5 scenic bakery branches!',
            target: 'dock',
            dockCard: 'top',
          },
        ];

    const idx = Math.max(0, Math.min(steps.length - 1, this.onboardingStep));
    const cur = steps[idx];
    const isLast = idx >= steps.length - 1;
    const rect = this.computeOnboardingHighlightRect(cur.target);

    const cardW = Math.min(376, window.innerWidth - 20);
    const cardLeft = (window.innerWidth - cardW) / 2;
    const arrowLeft = Math.round(Math.max(22, Math.min(cardW - 38, rect.left + rect.width / 2 - cardLeft - 8)));
    const pointerHtml =
      cur.dockCard === 'bottom'
        ? `<div class="onb-card-pointer point-up" style="left:${arrowLeft}px"></div>`
        : `<div class="onb-card-pointer point-down" style="left:${arrowLeft}px"></div>`;

    const slot = document.getElementById('ad-banner-slot');
    if (slot) slot.style.display = this.activeModal === 'onboarding' ? 'none' : '';
    const onbDockBottom = this.activeModal === 'onboarding';
    void onbDockBottom;
    const rx = Math.round(rect.left);
    const ry = Math.round(rect.top);
    const rw = Math.round(rect.width);
    const rh = Math.round(rect.height);

    return `
      <div class="onb-spotlight-root" id="onb-spotlight-root">
        <div class="onb-dim-strip" style="left:0;top:0;right:0;height:${Math.max(0, ry)}px"></div>
        <div class="onb-dim-strip" style="left:0;top:${ry + rh}px;right:0;bottom:0"></div>
        <div class="onb-dim-strip" style="left:0;top:${ry}px;width:${Math.max(0, rx)}px;height:${rh}px"></div>
        <div class="onb-dim-strip" style="left:${rx + rw}px;top:${ry}px;right:0;height:${rh}px"></div>

        <div
          class="onb-spotlight-cutout"
          id="onb-spotlight-cutout"
          style="left:${rx}px;top:${ry}px;width:${rw}px;height:${rh}px"
        >
          ${
            cur.swipeHint
              ? `<div class="onb-swipe-demo" aria-hidden="true"><span class="onb-swipe-trail"></span><span class="onb-swipe-dot"></span></div>`
              : ''
          }
        </div>

        <div class="onb-guide-card dock-${cur.dockCard}">
          ${pointerHtml}
          <div class="onb-card-top">
            <img class="onb-step-icon" src="${cur.icon}" alt="${cur.title}" />
            <div class="onb-card-head">
              <div class="onb-pill-row">
                <span class="onb-step-pill">${isId ? `LANGKAH ${idx + 1}/${steps.length}` : `STEP ${idx + 1}/${steps.length}`}</span>
                <span class="onb-target-pill">${cur.badge}</span>
              </div>
              <div class="onb-step-title">${cur.title}</div>
            </div>
          </div>
          <p class="justified-copy onb-step-body">${cur.body}</p>
          <div class="onboarding-dots">
            ${steps.map((_, i) => `<span class="onboarding-dot ${i === idx ? 'active' : ''}"></span>`).join('')}
          </div>
          <div class="onb-card-actions">
            <button class="craft-btn-sec onb-btn-sm" data-onb-skip="1">${isId ? 'Lewati' : 'Skip'}</button>
            <div style="display:flex;gap:6px">
              ${idx > 0 ? `<button class="craft-btn-sec onb-btn-sm" data-onb-prev="1">${isId ? 'Kembali' : 'Back'}</button>` : ''}
              <button class="craft-btn-pri onb-btn-sm" data-onb-next="1">${isLast ? (isId ? 'Mulai Memanggang!' : 'Start Baking!') : isId ? 'Lanjut →' : 'Next →'}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /** Computes exact zero-overlap viewport highlight rectangle for every interactive Spotlight Onboarding step */
  private computeOnboardingHighlightRect(
    target: 'dough' | 'oven' | 'dial' | 'orders' | 'boosts' | 'dock'
  ): { left: number; top: number; width: number; height: number } {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const pad = 6;

    const fromSelector = (sel: string, extraBottom = 0) => {
      const el = this.hudRoot.querySelector(sel) as HTMLElement | null;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return null;
      return {
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(W - 8, r.width + pad * 2),
        height: Math.min(H - 8, r.height + pad * 2 + extraBottom),
      };
    };

    if (target === 'dial') {
      // Include the "OVEN READY" badge cleanly inside the golden highlight box!
      return fromSelector('#hud-oven-dial', 20) || { left: W - 96, top: H * 0.22, width: 90, height: 108 };
    }
    if (target === 'orders') {
      return fromSelector('.orders-top-rail') || { left: 8, top: 64, width: 152, height: 84 };
    }
    if (target === 'boosts') {
      return fromSelector('.left-station-rail') || { left: 8, top: 156, width: 126, height: 104 };
    }
    if (target === 'dock') {
      return fromSelector('.bottom-dock') || { left: 8, top: H - 120, width: W - 16, height: 62 };
    }

    const anchors = this.getWorldAnchors?.();
    if (target === 'dough') {
      const cx = anchors ? anchors.dough.x : W * 0.42;
      const cy = anchors ? anchors.dough.y + 18 : H * 0.64;
      const boxW = Math.min(168, W * 0.48);
      const boxH = 104;
      // Centered cleanly on the sculpted 3D dough boule, well below top Guide Card (~211px)!
      return {
        left: Math.max(10, Math.min(W - boxW - 10, cx - boxW / 2)),
        top: Math.max(225, Math.min(H - boxH - 145, cy - boxH / 2)),
        width: boxW,
        height: boxH,
      };
    }

    // Brick Stone Oven mouth highlight — framed cleanly below the left station pills & above bottom Guide Card!
    const ox = anchors ? anchors.oven.x + 8 : W * 0.36;
    const oy = anchors ? anchors.oven.y + 26 : H * 0.43;
    const ow = Math.min(156, W * 0.44);
    const oh = 114;
    return {
      left: Math.max(10, Math.min(W - ow - 10, ox - ow / 2)),
      top: Math.max(216, Math.min(H - oh - 255, oy - oh / 2)),
      width: ow,
      height: oh,
    };
  }

  private buildOfflineModal(): string {
    const rep = this.pendingOffline;
    if (!rep) return '';
    const body = `
      <div style="text-align:center">
        <img src="./assets/icons/ui/coin.png" alt="Offline Coins" style="width:68px;height:68px" />
        <div class="craft-card-title" style="font-size:18px;margin-top:4px">+${formatCoins(rep.coinsEarned)} Coins Earned!</div>
        <div class="craft-card-sub">${rep.loavesSold} Artisan Loaves Sold · Away ${rep.elapsedMinutes} min</div>
      </div>
      <p class="justified-copy" style="margin:0">
        While you were away, your automated bakery counter and Express Delivery Van kept freshly baked pastries moving steadily to neighborhood tables. Collect your earnings now or double them with an optional rewarded video.
      </p>
      <div class="craft-card-actions" style="justify-content:space-between">
        <button class="craft-btn-sec" data-offline-claim="1">Collect</button>
        <button class="craft-btn-pri" data-reward-action="offline-2x">Collect 2x (Ad)</button>
      </div>
    `;
    return this.wrapModal('Welcome Back, Baker!', 'daily_gift', body, '', false);
  }

  private buildDaySummaryModal(): string {
    const rep = this.pendingDaySummary;
    if (!rep) return '';
    const bonus = Math.round(rep.coinsEarned * 0.15) + 40;
    const body = `
      <div style="text-align:center">
        <img src="./assets/icons/ui/achievements.png" alt="Day Summary" style="width:68px;height:68px" />
        <div class="craft-card-title" style="font-size:18px">Day ${rep.dayNumber} Complete!</div>
        <div class="craft-card-sub">${rep.ordersServed} Orders Wrapped · ${formatCoins(rep.coinsEarned)} Coins Earned</div>
      </div>
      <p class="justified-copy" style="margin:0">
        Sunlight settles softly across your marble pastry counter after another bustling morning bake. Your crisp golden crusts earned an end-of-day craftsmanship bonus of ${formatCoins(bonus)} coins ready for tomorrow's hearth.
      </p>
      <div class="craft-card-actions" style="justify-content:center">
        <button class="craft-btn-pri" data-close-day-summary="${bonus}">Open Day ${rep.dayNumber + 1}</button>
      </div>
    `;
    return this.wrapModal(`Day ${rep.dayNumber} Ledger`, 'oven', body, '', false);
  }

  private wireModalListeners(): void {
    const root = this.modalRoot;

    root.querySelector('#modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget && this.activeModal !== 'onboarding' && this.activeModal !== 'offline' && this.activeModal !== 'day_summary') {
        this.closeModal();
      }
    });

    root.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });

    root.querySelectorAll<HTMLElement>('[data-open-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.playUiWoodTap();
        this.openModal(el.dataset.openModal as ModalKind);
      });
    });

    root.querySelectorAll<HTMLElement>('[data-tier-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.playUiWoodTap();
        this.recipeTierTab = Number(el.dataset.tierTab) as RecipeTier;
        this.renderModal();
      });
    });

    root.querySelectorAll<HTMLElement>('[data-select-recipe]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = this.game.selectOrUnlockRecipe(el.dataset.selectRecipe!);
        this.flashNotice(res.msg);
        if (res.ok) this.closeModal();
        else this.renderModal();
      });
    });

    root.querySelectorAll<HTMLElement>('[data-pin-menu]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = this.game.toggleFeaturedMenu(el.dataset.pinMenu!);
        this.flashNotice(res.msg);
        this.renderModal();
      });
    });

    root.querySelectorAll<HTMLElement>('[data-inspect-3d]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.playUiWoodTap();
        this.inspectRecipeId = el.dataset.inspect3d!;
        this.openModal('turntable');
      });
    });

    // Mount live 360-degree 3D Pastry Studio Turntable if modal is open!
    if (this.activeModal === 'turntable') {
      const ttCanvas = root.querySelector('#turntable-canvas') as HTMLCanvasElement | null;
      if (ttCanvas) {
        this.activeTurntable = new PastryTurntable(ttCanvas, this.getPastryTemplateFn(this.inspectRecipeId));
      }
    }

    // Halal Cafe Bar actions
    root.querySelectorAll<HTMLElement>('[data-select-drink]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = this.game.selectOrUnlockDrink(el.dataset.selectDrink!);
        this.flashNotice(res.msg);
        this.renderModal();
      });
    });
    root.querySelector('[data-brew-and-close]')?.addEventListener('click', () => {
      this.game.brewActiveDrink();
      this.closeModal();
    });

    // Workshop Decor tabs & unlock/apply
    root.querySelectorAll<HTMLElement>('[data-decor-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.playUiWoodTap();
        this.decorTab = el.dataset.decorTab as DecorCategory;
        this.renderModal();
      });
    });
    root.querySelectorAll<HTMLElement>('[data-select-decor]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = this.game.selectOrUnlockDecor(el.dataset.selectDecor!);
        this.flashNotice(res.msg);
        this.renderModal();
      });
    });

    // Scrapbook / Hall of Hearth Records tabs
    root.querySelectorAll<HTMLElement>('[data-sb-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        asmrAudio.playUiWoodTap();
        this.scrapbookTab = el.dataset.sbTab as 'postcards' | 'records';
        this.renderModal();
      });
    });

    root.querySelectorAll<HTMLElement>('[data-buy-upgrade]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = this.game.buyStationUpgrade(el.dataset.buyUpgrade as any);
        this.flashNotice(res.msg);
        this.renderModal();
      });
    });

    root.querySelectorAll<HTMLElement>('[data-switch-branch]').forEach((el) => {
      el.addEventListener('click', () => {
        const res = this.game.openOrSwitchBranch(Number(el.dataset.switchBranch));
        this.flashNotice(res.msg);
        if (res.ok) this.closeModal();
      });
    });

    root.querySelectorAll<HTMLElement>('[data-claim-contract]').forEach((el) => {
      el.addEventListener('click', () => {
        this.game.claimContract(el.dataset.claimContract!);
        this.renderModal();
      });
    });

    root.querySelector('[data-use-rush-token]')?.addEventListener('click', () => {
      if (this.game.useRushBoostToken()) {
        this.closeModal();
      }
    });

    root.querySelectorAll<HTMLElement>('[data-claim-ach]').forEach((el) => {
      el.addEventListener('click', () => {
        this.game.claimAchievement(el.dataset.claimAch!);
        this.renderModal();
      });
    });

    root.querySelector('[data-claim-daily]')?.addEventListener('click', () => {
      this.game.claimDailyReward(false);
      this.renderModal();
    });

    // Settings toggles
    root.querySelectorAll<HTMLElement>('[data-setting]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.dataset.setting;
        if (key === 'theme') {
          this.game.setTheme(this.game.save.settings.theme === 'light' ? 'dark' : 'light');
        } else if (key === 'language') {
          this.game.setLanguage((this.game.save.settings.language || 'en') === 'en' ? 'id' : 'en');
        } else if (key === 'sfx') {
          this.game.setSfxEnabled(!this.game.save.settings.sfxEnabled);
        } else if (key === 'ambient') {
          this.game.setAmbientEnabled(!this.game.save.settings.ambientEnabled);
        } else if (key === 'haptics') {
          this.game.setHapticsEnabled(!this.game.save.settings.hapticsEnabled);
        }
        this.renderModal();
      });
    });

    root.querySelector('[data-replay-onboarding]')?.addEventListener('click', () => {
      this.closeModal();
      void adMobService.hideBanner();
      this.game.restartHandsOnTutorial();
    });

    // Interactive 6-Step Spotlight Onboarding
    root.querySelector('[data-onb-skip]')?.addEventListener('click', () => {
      this.game.completeOnboarding();
      this.closeModal();
    });
    root.querySelector('[data-onb-prev]')?.addEventListener('click', () => {
      asmrAudio.playUiWoodTap();
      if (this.onboardingStep > 0) {
        this.onboardingStep -= 1;
        this.renderModal();
      }
    });
    root.querySelector('[data-onb-next]')?.addEventListener('click', () => {
      asmrAudio.playUiWoodTap();
      if (this.onboardingStep < 5) {
        this.onboardingStep += 1;
        this.renderModal();
      } else {
        this.game.completeOnboarding();
        this.closeModal();
      }
    });

    // Offline Earnings
    root.querySelector('[data-offline-claim]')?.addEventListener('click', () => {
      if (this.pendingOffline) {
        this.game.collectOfflineEarnings(this.pendingOffline.coinsEarned);
        this.pendingOffline = null;
      }
      this.closeModal();
    });

    // End-of-day Summary (+ policy-compliant natural-break interstitial!)
    root.querySelector<HTMLElement>('[data-close-day-summary]')?.addEventListener('click', (e) => {
      const bonus = Number((e.currentTarget as HTMLElement).dataset.closeDaySummary || 0);
      if (bonus > 0) this.game.collectOfflineEarnings(bonus);
      this.pendingDaySummary = null;
      this.closeModal();
      void adMobService.showNaturalBreakInterstitial();
    });

    // Native Rate & Share
    root.querySelectorAll<HTMLElement>('[data-native-action]').forEach((el) => {
      el.addEventListener('click', async () => {
        asmrAudio.playUiWoodTap();
        const act = el.dataset.nativeAction;
        if (act === 'rate') {
          const msg = await requestPlayStoreReview();
          this.flashNotice(msg);
        } else if (act === 'share') {
          const msg = await shareBakeryGame({
            totalBaked: this.game.save.stats.totalBaked,
            branchName: this.game.getCurrentBranch().name,
          });
          this.flashNotice(msg);
        }
      });
    });

    // Remove Ads USD 4.99 IAP & Restore Purchases
    root.querySelectorAll<HTMLElement>('[data-iap-action]').forEach((el) => {
      el.addEventListener('click', async () => {
        asmrAudio.playUiWoodTap();
        const act = el.dataset.iapAction;
        if (act === 'buy') {
          const res = await purchaseRemoveAdsIap();
          if (res.purchased) this.game.setRemoveAdsPurchased(true);
          this.flashNotice(res.message);
          this.renderModal();
        } else if (act === 'restore') {
          const res = await restorePurchasesIap(this.game.save.removeAdsPurchased);
          if (res.purchased) this.game.setRemoveAdsPurchased(true);
          this.flashNotice(res.message);
          this.renderModal();
        }
      });
    });

    // 100% Opt-in Rewarded Ads (2x Offline, 2x Daily, Instant Morning Sun Rush, Free Express Oven Upgrade)
    root.querySelectorAll<HTMLElement>('[data-reward-action]').forEach((el) => {
      el.addEventListener('click', async () => {
        asmrAudio.playUiWoodTap();
        const kind = el.dataset.rewardAction;
        const labels: Record<string, string> = {
          'offline-2x': 'Double Offline Bakery Earnings (2x)',
          'daily-2x': 'Double Today’s Daily Reward (2x)',
          'rush-boost': 'Instant Morning Sun Rush (20s Zero-Burn)',
          'free-oven-upgrade': 'Free Express Multi-Deck Stone Oven Upgrade',
        };
        const earned = await adMobService.showRewardedAd(labels[kind || ''] || 'Artisan Reward');
        if (!earned) return;

        if (kind === 'offline-2x' && this.pendingOffline) {
          this.game.collectOfflineEarnings(this.pendingOffline.coinsEarned * 2);
          this.pendingOffline = null;
          this.closeModal();
        } else if (kind === 'daily-2x') {
          this.game.claimDailyReward(true);
          this.renderModal();
        } else if (kind === 'rush-boost') {
          this.game.activateMorningSunRush(20);
          this.closeModal();
        } else if (kind === 'free-oven-upgrade') {
          const res = this.game.buyStationUpgrade('stone_oven', true);
          this.flashNotice(res.msg);
          this.renderModal();
        }
      });
    });
  }
}
