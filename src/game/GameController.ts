import { RECIPES, RECIPE_MAP } from '../data/recipes';
import { ACHIEVEMENTS, BRANCHES, DAILY_REWARDS, STATION_UPGRADES } from '../data/progression';
import { CAFE_DRINK_MAP, DECOR_ITEMS } from '../data/v2Content';
import type {
  AchievementDef,
  BranchDef,
  DecorSelection,
  LanguageCode,
  OrderTicket,
  OvenDeckState,
  OvenTempMode,
  ProofingSlotState,
  SaveStateV1,
  ShowcaseItem,
  StationUpgradeId,
  ThemeMode,
} from './types';
import { getTodayDateStr, loadSaveState, persistSaveState } from '../services/storage';
import { asmrAudio } from '../audio/asmrAudio';
import { adMobService } from '../services/admob';
import { triggerHaptic } from '../services/nativeBridge';

export type CraftGestureKind = 'score' | 'roll' | 'drizzle' | 'pipe' | 'craft';

export interface CraftGestureInfo {
  kind: CraftGestureKind;
  shortPrompt: string;
  ctaIdle: string;
  ctaActive: string;
  bonusName: string;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  tone: 'gold' | 'perfect' | 'coin' | 'warn';
  anchor: 'counter' | 'oven' | 'showcase' | 'top';
}

export interface OfflineEarningsReport {
  elapsedMinutes: number;
  coinsEarned: number;
  loavesSold: number;
}

export interface DaySummaryReport {
  dayNumber: number;
  ordersServed: number;
  coinsEarned: number;
  perfectStreak: number;
}

export interface PeelActionPayload {
  dir: 'push' | 'pull';
  deckIndex: number;
  recipeId: string;
  scoreQuality?: number;
  showcaseUid?: string;
  showcaseSlotIndex?: number;
  glazed?: boolean;
  burned?: boolean;
}

export interface GameUiCallbacks {
  onStateChanged: () => void;
  onFloatingCallout: (callout: FloatingCallout) => void;
  onOfflineEarnings: (report: OfflineEarningsReport) => void;
  onDaySummary: (report: DaySummaryReport) => void;
  onPeelAction: (payload: PeelActionPayload) => void;
  onSteamBurst: () => void;
  onOrderDispatched: (recipeId: string, servedUid: string, isVan: boolean, vanDeparting: boolean) => void;
  onBranchChanged: (branch: BranchDef) => void;
  onThemeChanged: (theme: ThemeMode) => void;
  onDecorChanged: (decor: DecorSelection) => void;
  onDayProgressChanged: (progress01: number) => void;
}

export function getIdealOvenTempForRecipe(recipeId: string): OvenTempMode {
  const tier = RECIPE_MAP[recipeId]?.tier ?? 1;
  // Rustic Breads (1), Viennoiserie (2), Master Artisan (6), Autumn Bakes (8) -> 240°C Crisp Hearth
  // Honey & Date (3), Tarts (4), Layered Cakes (5), Heritage & Eid (7) -> 180°C Gentle Patisserie
  return tier === 3 || tier === 4 || tier === 5 || tier === 7 ? 'gentle_180' : 'crisp_240';
}

export function getCraftGestureForRecipe(recipeId: string): CraftGestureInfo {
  const tier = RECIPE_MAP[recipeId]?.tier ?? 1;
  switch (tier) {
    case 1:
      return {
        kind: 'score',
        shortPrompt: 'Slash to Score',
        ctaIdle: 'Score Dough',
        ctaActive: 'Finish Slash',
        bonusName: 'Razor Ear Score +25%',
      };
    case 2:
      return {
        kind: 'roll',
        shortPrompt: 'Swipe Up to Roll',
        ctaIdle: 'Roll Layers',
        ctaActive: 'Curl Crescent',
        bonusName: 'Flaky Lamination +25%',
      };
    case 3:
      return {
        kind: 'drizzle',
        shortPrompt: 'Swirl Honey Glaze',
        ctaIdle: 'Drizzle Honey',
        ctaActive: 'Keep Swirling',
        bonusName: 'Honey Sheen +25%',
      };
    case 4:
    case 5:
      return {
        kind: 'pipe',
        shortPrompt: 'Circle to Pipe',
        ctaIdle: 'Pipe Cream',
        ctaActive: 'Swirl Crown',
        bonusName: 'Velvet Piping +25%',
      };
    default:
      return {
        kind: 'craft',
        shortPrompt: 'Sweep Artisan Glaze',
        ctaIdle: 'Artisan Finish',
        ctaActive: 'Complete Crown',
        bonusName: 'Master Craft +25%',
      };
  }
}

/**
 * Core Tactile Bakery Simulation Loop & Deep Progression Controller.
 * Includes:
 *  - Tier-specific 1-finger mini-craft gestures with precision bonus
 *  - Interactive Artisan Steam Vent Lever (+20% blistered crust bonus)
 *  - Today's 3-Slot Curated Showcase Menu + +35% Multi-Tier Pairing Bonus
 *  - Timed Day Waves (Dawn Warmup -> Morning Rush -> Golden Hour VIP) + Dynamic Sun Sweep
 *  - 3★ Signature Glaze Shimmer & 5★ Master Artisan (+25% permanent franchise value)
 */
export class GameController {
  public save!: SaveStateV1;
  private cb: GameUiCallbacks;

  public doughShapeProgress = 0; // 0..1 on marble slab
  public doughPrecisionBonus = false;
  public ovenDecks: OvenDeckState[] = [];
  public proofingSlots: ProofingSlotState[] = [];
  public showcase: ShowcaseItem[] = [];
  public orders: OrderTicket[] = [];

  // Halal Cafe Pairing Bar live state
  public drinkBrewing = false;
  public drinkBrewProgress = 0;
  public readyDrinkId: string | null = null;

  // Morning Sun Rush Combo & Pairing Loop
  public comboCount = 0;
  public rushMeter = 0; // 0..100
  public rushSecondsLeft = 0;
  private lastServedTier = 0;

  private orderSpawnTimer = 0;
  private autoBoxTimer = 0;
  private autoPeelTimer = 0;
  private saveDebounce = 0;
  private calloutSeq = 1;
  private lastSquishSfx = 0;
  private readonly ordersPerDay = 8;

  constructor(cb: GameUiCallbacks) {
    this.cb = cb;
    for (let i = 0; i < 4; i++) {
      this.ovenDecks.push({
        deckIndex: i,
        recipeId: null,
        progress: 0,
        scoreQuality: 0,
        bakeDuration: 4.5,
        state: 'empty',
        sweetStart: 0.84,
        sweetEnd: 1.08,
        steamed: false,
        proofed: false,
        idealTempMatch: true,
      });
    }
    for (let i = 0; i < 2; i++) {
      this.proofingSlots.push({ slotIndex: i, recipeId: null, progress: 0, ready: false });
    }
  }

  public async init(): Promise<void> {
    this.save = await loadSaveState();

    // Ensure featuredMenuIds always contains activeRecipeId and valid unlocked recipes
    if (!this.save.featuredMenuIds || this.save.featuredMenuIds.length === 0) {
      this.save.featuredMenuIds = [this.save.activeRecipeId];
    }
    if (!this.save.featuredMenuIds.includes(this.save.activeRecipeId)) {
      this.save.featuredMenuIds = [this.save.activeRecipeId, ...this.save.featuredMenuIds].slice(0, 3);
    }

    asmrAudio.setSfxEnabled(this.save.settings.sfxEnabled);
    asmrAudio.setAmbientEnabled(this.save.settings.ambientEnabled);
    this.cb.onThemeChanged(this.save.settings.theme);
    this.cb.onBranchChanged(this.getCurrentBranch());
    this.cb.onDecorChanged(this.save.decor);
    this.cb.onDayProgressChanged(this.getDayWaveInfo().progress01);

    await adMobService.init(this.save.removeAdsPurchased);
    this.ensureContracts();

    this.spawnOrderTicket(false);
    this.spawnOrderTicket(false);

    this.checkOfflineEarnings();
    this.cb.onStateChanged();
  }

  public getCurrentBranch(): BranchDef {
    return BRANCHES[this.save.currentBranchIndex] || BRANCHES[0];
  }

  public getDayWaveInfo(): { label: string; progress01: number; isRushWave: boolean; isGoldenHour: boolean } {
    const served = this.save ? this.save.stats.dayOrdersServed : 0;
    const progress01 = Math.min(1, served / this.ordersPerDay);
    if (served >= 6) return { label: 'Golden Hour VIP', progress01, isRushWave: true, isGoldenHour: true };
    if (served >= 3) return { label: 'Morning Rush', progress01, isRushWave: true, isGoldenHour: false };
    return { label: 'Dawn Warmup', progress01, isRushWave: false, isGoldenHour: false };
  }

  public getActiveDeckCount(): number {
    return Math.min(4, 1 + Math.floor(this.save.upgrades.stone_oven / 2));
  }

  public getShowcaseCapacity(): number {
    return 6 + this.save.upgrades.glass_showcase * 3;
  }

  public getRushMultiplier(): number {
    if (this.rushSecondsLeft > 0) {
      return Math.min(5, 2 + Math.floor(this.comboCount / 4));
    }
    if (this.comboCount >= 3) return 1.5;
    return 1.0;
  }

  public getRecipeMasteryStars(recipeId: string): number {
    const m = this.save.recipeMastery[recipeId];
    if (!m) return 0;
    if (m.perfectCount >= 30) return 5;
    if (m.perfectCount >= 18) return 4;
    if (m.perfectCount >= 10) return 3;
    if (m.perfectCount >= 4) return 2;
    if (m.perfectCount >= 1) return 1;
    return 0;
  }

  public getMasteredRecipeCount(): number {
    return Object.keys(this.save.recipeMastery).filter((id) => this.getRecipeMasteryStars(id) >= 1).length;
  }

  public getUpgradeCost(id: StationUpgradeId): number {
    const def = STATION_UPGRADES.find((u) => u.id === id)!;
    const lvl = this.save.upgrades[id];
    return Math.round(def.baseCost * Math.pow(def.costMult, lvl));
  }

  public getOfflineCoinsPerMinute(): number {
    const branchMult = this.getCurrentBranch().prestigeMultiplier;
    const activeRecipe = RECIPE_MAP[this.save.activeRecipeId] || RECIPES[0];
    const vanMult = 1 + this.save.upgrades.drive_thru_van * 0.30;
    const chuteMult = 1 + this.save.upgrades.boxing_chute * 0.22;
    return Math.max(8, Math.round(activeRecipe.basePrice * 0.45 * branchMult * vanMult * chuteMult));
  }

  private checkOfflineEarnings(): void {
    const elapsedMs = Date.now() - this.save.savedAt;
    const elapsedMin = Math.floor(elapsedMs / 60_000);
    if (elapsedMin >= 2 && this.save.stats.totalBaked >= 1) {
      const cappedMin = Math.min(480, elapsedMin);
      const rate = this.getOfflineCoinsPerMinute();
      const coinsEarned = Math.round(cappedMin * rate);
      const loavesSold = Math.max(1, Math.round(cappedMin * (0.6 + this.save.upgrades.drive_thru_van * 0.25)));
      if (coinsEarned > 0) {
        this.cb.onOfflineEarnings({ elapsedMinutes: cappedMin, coinsEarned, loavesSold });
      }
    }
  }

  public collectOfflineEarnings(coins: number): void {
    this.addCoins(coins);
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.emitCallout(`+${formatCoins(coins)}`, 'Offline Bakery Sales', 'coin', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public isWaitingForFirstServe(): boolean {
    if (!this.isHandsOnTutorialActive()) return false;
    const activeDecks = this.getActiveDeckCount();
    const anyOvenBusy = this.ovenDecks.slice(0, activeDecks).some((d) => d.state !== 'empty');
    return anyOvenBusy || this.showcase.length > 0;
  }

  public isAnyDeckArriving(): boolean {
    const activeDecks = this.getActiveDeckCount();
    return this.ovenDecks.slice(0, activeDecks).some((d) => d.state === 'baking' && (d.arrivingTimer || 0) > 0);
  }

  // ==================== CORE 1-FINGER TIER-SPECIFIC CRAFT LOOP ====================

  public onDoughDrag(delta: number, dragVec?: { dx: number; dy: number }): void {
    if (this.isWaitingForFirstServe()) {
      return;
    }
    if (this.doughShapeProgress >= 1.0) return;

    const gesture = getCraftGestureForRecipe(this.save.activeRecipeId);
    let gestureFitMult = 1.0;

    // Reward matching the recipe's tactile 1-finger gesture cleanly!
    if (dragVec && (Math.abs(dragVec.dx) > 1 || Math.abs(dragVec.dy) > 1)) {
      if (gesture.kind === 'score' && Math.abs(dragVec.dx) > 2 && Math.abs(dragVec.dy) > 2) {
        gestureFitMult = 1.25;
        this.doughPrecisionBonus = true;
      } else if (gesture.kind === 'roll' && dragVec.dy < -2) {
        gestureFitMult = 1.3;
        this.doughPrecisionBonus = true;
      } else if (gesture.kind === 'drizzle' || gesture.kind === 'pipe' || gesture.kind === 'craft') {
        gestureFitMult = 1.2;
        this.doughPrecisionBonus = true;
      }
    }

    const mixerBoost = 1 + this.save.upgrades.dough_mixer * 0.15;
    this.doughShapeProgress = Math.min(1.0, this.doughShapeProgress + delta * mixerBoost * gestureFitMult);

    const now = performance.now();
    if (now - this.lastSquishSfx > 140) {
      this.lastSquishSfx = now;
      if (gesture.kind === 'pipe' || gesture.kind === 'drizzle') {
        asmrAudio.playCreamSwirl();
      } else if (this.doughShapeProgress > 0.62) {
        asmrAudio.playScoreSlice();
      } else {
        asmrAudio.playDoughSquish();
      }
      triggerHaptic(this.save.settings.hapticsEnabled, 'light');
    }

    if (this.doughShapeProgress >= 1.0) {
      this.emitCallout(
        this.doughPrecisionBonus ? gesture.bonusName : 'READY FOR OVEN!',
        'Sliding onto Brick Hearth',
        this.doughPrecisionBonus ? 'perfect' : 'gold',
        'counter'
      );
      if (this.findFirstEmptyDeck() !== -1) {
        window.setTimeout(() => {
          if (this.doughShapeProgress >= 1.0) {
            this.slideDoughIntoOven();
          }
        }, 230);
      }
    }
    this.cb.onStateChanged();
  }

  public findFirstEmptyDeck(): number {
    const activeDecks = this.getActiveDeckCount();
    for (let i = 0; i < activeDecks; i++) {
      if (this.ovenDecks[i].state === 'empty') return i;
    }
    return -1;
  }

  public slideDoughIntoOven(fromProofSlotIndex = -1): boolean {
    let recipeId = this.save.activeRecipeId;
    let isProofed = false;
    let scoreQ = this.doughPrecisionBonus ? 1.0 : Math.min(0.95, Math.max(0.6, this.doughShapeProgress));

    if (fromProofSlotIndex >= 0) {
      const slot = this.proofingSlots[fromProofSlotIndex];
      if (!slot || !slot.recipeId || !slot.ready) return false;
      recipeId = slot.recipeId;
      isProofed = true;
      scoreQ = 1.0;
    } else if (this.doughShapeProgress < 0.35) {
      this.onDoughDrag(0.38);
      return false;
    }

    const deckIdx = this.findFirstEmptyDeck();
    if (deckIdx === -1) {
      this.emitCallout('ALL DECKS FULL', 'Pull a baking loaf first!', 'warn', 'oven');
      return false;
    }

    const recipe = RECIPE_MAP[recipeId] || RECIPES[0];
    const heatSpeed = 1 + this.save.upgrades.stone_oven * 0.09;
    const idealMatch = getIdealOvenTempForRecipe(recipe.id) === this.save.ovenTempMode;
    const prooferWiden = this.save.upgrades.proofing_cabinet * 0.025 + (idealMatch ? 0.04 : 0);

    const deck = this.ovenDecks[deckIdx];
    deck.recipeId = recipe.id;
    deck.progress = 0.0;
    deck.arrivingTimer = 0.66; // Bake begins the exact moment wooden peel sets dough onto brick hearth
    deck.scoreQuality = scoreQ;
    deck.bakeDuration = Math.max(2.4, recipe.bakeSeconds / heatSpeed);
    deck.sweetStart = Math.max(0.68, 0.84 - prooferWiden);
    deck.sweetEnd = Math.min(1.24, 1.08 + prooferWiden);
    deck.state = 'baking';
    deck.steamed = false;
    deck.proofed = isProofed;
    deck.idealTempMatch = idealMatch;

    if (fromProofSlotIndex >= 0) {
      const slot = this.proofingSlots[fromProofSlotIndex];
      slot.recipeId = null;
      slot.progress = 0;
      slot.ready = false;
      this.emitCallout('PROOFED LOAF!', '+40% Oven Spring · +30% Value', 'perfect', 'oven');
    } else {
      this.doughShapeProgress = 0;
      this.doughPrecisionBonus = false;
    }

    asmrAudio.playPeelSlide();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.cb.onPeelAction({
      dir: 'push',
      deckIndex: deckIdx,
      recipeId: recipe.id,
      scoreQuality: scoreQ,
    });
    this.cb.onStateChanged();
    return true;
  }

  /** Interactive Warm Proofing Cabinet: Stash shaped dough to ferment for +30% value & +40% oven spring! */
  public stashDoughInProofer(): boolean {
    const emptySlot = this.proofingSlots.find((s) => !s.recipeId);
    if (!emptySlot) {
      const readySlot = this.proofingSlots.find((s) => s.ready);
      if (readySlot) return this.slideDoughIntoOven(readySlot.slotIndex);
      this.emitCallout('PROOFER FULL', 'Wait for golden proof aura!', 'warn', 'counter');
      return false;
    }
    if (this.doughShapeProgress < 0.30) {
      this.onDoughDrag(0.5);
    }
    emptySlot.recipeId = this.save.activeRecipeId;
    emptySlot.progress = 0;
    emptySlot.ready = false;
    this.doughShapeProgress = 0;
    this.doughPrecisionBonus = false;
    asmrAudio.playDoughSquish();
    triggerHaptic(this.save.settings.hapticsEnabled, 'light');
    this.emitCallout('PROOFING...', '4s Warm Fermentation (+30%)', 'gold', 'counter');
    this.cb.onStateChanged();
    return true;
  }

  /** Interactive 2-Mode Oven Temperature Brass Toggle (240°C Crisp Hearth vs 180°C Gentle Patisserie) */
  public toggleOvenTempMode(): void {
    this.save.ovenTempMode = this.save.ovenTempMode === 'crisp_240' ? 'gentle_180' : 'crisp_240';
    asmrAudio.playUiWoodTap();
    triggerHaptic(this.save.settings.hapticsEnabled, 'light');
    const isIdeal = getIdealOvenTempForRecipe(this.save.activeRecipeId) === this.save.ovenTempMode;
    this.emitCallout(
      this.save.ovenTempMode === 'crisp_240' ? '240°C CRISP HEARTH' : '180°C GENTLE PATISSERIE',
      isIdeal ? 'Ideal Match for Active Recipe (+20%!)' : 'Switch anytime per tier',
      isIdeal ? 'perfect' : 'gold',
      'oven'
    );
    this.requestSave();
    this.cb.onStateChanged();
  }

  /** Halal Artisan Coffee & Tea Pairing Bar (12 Non-Alcoholic Drinks · +50% Cafe Pairing Bonus!) */
  public brewActiveDrink(): boolean {
    if (this.drinkBrewing || this.readyDrinkId) return false;
    this.drinkBrewing = true;
    this.drinkBrewProgress = 0;
    asmrAudio.playSteamHiss();
    triggerHaptic(this.save.settings.hapticsEnabled, 'light');
    this.cb.onStateChanged();
    return true;
  }

  public selectOrUnlockDrink(drinkId: string): { ok: boolean; msg: string } {
    const def = CAFE_DRINK_MAP[drinkId];
    if (!def) return { ok: false, msg: 'Drink not found.' };
    if (this.save.unlockedDrinks.includes(drinkId)) {
      this.save.activeDrinkId = drinkId;
      asmrAudio.playUiWoodTap();
      this.requestSave(true);
      this.cb.onStateChanged();
      return { ok: true, msg: `Selected ${def.name}!` };
    }
    if (this.save.coins < def.unlockCost) {
      return { ok: false, msg: `Need ${formatCoins(def.unlockCost)} coins.` };
    }
    this.save.coins -= def.unlockCost;
    this.save.unlockedDrinks.push(drinkId);
    this.save.activeDrinkId = drinkId;
    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    this.emitCallout('NEW HALAL DRINK!', def.name, 'perfect', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
    return { ok: true, msg: `Unlocked ${def.name}!` };
  }

  /** Workshop Interior Decor Customizer (100% Star-Unlocked, Zero Gacha!) */
  public selectOrUnlockDecor(decorId: string): { ok: boolean; msg: string } {
    const def = DECOR_ITEMS.find((d) => d.id === decorId);
    if (!def) return { ok: false, msg: 'Decor not found.' };
    const owned = this.save.unlockedDecor.includes(decorId);
    if (!owned) {
      if (this.save.stars < def.starCost) {
        return { ok: false, msg: `Need ${def.starCost} Mastery Stars.` };
      }
      this.save.stars -= def.starCost;
      this.save.unlockedDecor.push(decorId);
    }
    this.save.decor[def.category] = decorId;
    asmrAudio.playOvenBell();
    this.cb.onDecorChanged(this.save.decor);
    this.requestSave(true);
    this.cb.onStateChanged();
    return { ok: true, msg: `Applied ${def.name}!` };
  }

  public setLanguage(lang: LanguageCode): void {
    this.save.settings.language = lang;
    asmrAudio.playUiWoodTap();
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  /** Interactive Artisan Steam Vent Lever — trigger at 32%..74% bake for +20% Blistered Crust Bonus! */
  public canTriggerSteamVent(): boolean {
    const activeDecks = this.getActiveDeckCount();
    return this.ovenDecks
      .slice(0, activeDecks)
      .some((d) => d.state === 'baking' && !d.steamed && d.progress >= 0.32 && d.progress <= 0.78);
  }

  public triggerSteamVent(): boolean {
    const activeDecks = this.getActiveDeckCount();
    let count = 0;
    for (let i = 0; i < activeDecks; i++) {
      const d = this.ovenDecks[i];
      if (d.state === 'baking' && !d.steamed && d.progress >= 0.28 && d.progress <= 0.82) {
        d.steamed = true;
        count += 1;
      }
    }
    if (count === 0) return false;

    asmrAudio.playSteamHiss();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.cb.onSteamBurst();
    this.emitCallout('ARTISAN STEAM!', '+20% Crisp Blistered Crust Bonus', 'perfect', 'oven');
    this.cb.onStateChanged();
    return true;
  }

  /** Pull loaf from Brick Stone Oven at Golden-Crust Sweet Spot */
  public pullFromOven(preferredDeckIndex = -1): void {
    const activeDecks = this.getActiveDeckCount();
    let target: OvenDeckState | null = null;

    if (preferredDeckIndex >= 0 && preferredDeckIndex < activeDecks) {
      const d = this.ovenDecks[preferredDeckIndex];
      if (d.state !== 'empty') target = d;
    }

    if (!target) {
      const busy = this.ovenDecks.slice(0, activeDecks).filter((d) => d.state !== 'empty');
      if (busy.length === 0) {
        if (this.doughShapeProgress >= 0.35) this.slideDoughIntoOven();
        return;
      }
      busy.sort((a, b) => {
        const aInSweet = a.progress >= a.sweetStart && a.progress <= a.sweetEnd ? 1 : 0;
        const bInSweet = b.progress >= b.sweetStart && b.progress <= b.sweetEnd ? 1 : 0;
        if (aInSweet !== bInSweet) return bInSweet - aInSweet;
        return b.progress - a.progress;
      });
      target = busy[0];
    }

    if (!target || !target.recipeId) return;
    const recipe = RECIPE_MAP[target.recipeId] || RECIPES[0];

    if (target.state === 'burned' || target.progress > target.sweetEnd + 0.14) {
      const burnedDeckIdx = target.deckIndex;
      const burnedRecipeId = target.recipeId;
      target.state = 'empty';
      target.recipeId = null;
      target.progress = 0;
      target.arrivingTimer = 0;
      target.steamed = false;
      this.comboCount = 0;
      this.rushMeter = Math.max(0, this.rushMeter - 35);
      asmrAudio.playBurnSizzle();
      triggerHaptic(this.save.settings.hapticsEnabled, 'heavy');
      this.emitCallout('CHARRED!', 'Combo Reset · Pull in Gold Zone', 'warn', 'oven');
      this.cb.onPeelAction({
        dir: 'pull',
        deckIndex: burnedDeckIdx,
        recipeId: burnedRecipeId,
        glazed: false,
        burned: true,
      });
      this.cb.onStateChanged();
      return;
    }

    if ((target.arrivingTimer || 0) > 0 || target.progress < 0.48) {
      this.emitCallout('STILL RISING!', 'Wait for Golden-Crust Zone', 'warn', 'oven');
      return;
    }

    if (this.showcase.length >= this.getShowcaseCapacity()) {
      this.emitCallout('SHOWCASE FULL!', 'Tap an Order Ticket to Dispatch', 'warn', 'showcase');
      return;
    }

    const isPerfect = target.progress >= target.sweetStart && target.progress <= target.sweetEnd;
    const wasSteamed = target.steamed;
    const wasProofed = target.proofed;
    const wasIdealTemp = target.idealTempMatch;
    const hadPrecision = target.scoreQuality >= 0.99;
    const isGlazed = this.save.upgrades.glaze_sprayer >= 1;

    const branchMult = this.getCurrentBranch().prestigeMultiplier;
    const mixerMult = 1 + this.save.upgrades.dough_mixer * 0.08;
    const prooferPerfectMult = isPerfect ? 1.85 + this.save.upgrades.proofing_cabinet * 0.06 : 1.0;
    const glazeMult = isGlazed ? 1 + this.save.upgrades.glaze_sprayer * 0.18 : 1.0;
    const steamMult = wasSteamed ? 1.20 : 1.0;
    const proofMult = wasProofed ? 1.30 : 1.0;
    const tempMult = wasIdealTemp ? 1.20 : 1.0;
    const precisionMult = hadPrecision ? 1.25 : 1.0;

    // 3★ Mastery Signature Shimmer & 5★ Master Artisan (+25% permanent franchise bonus!)
    const masteryStars = this.getRecipeMasteryStars(recipe.id);
    const masteryMult = 1 + masteryStars * 0.12 + (masteryStars >= 5 ? 0.25 : 0);
    const rushMult = this.getRushMultiplier();

    const value = Math.round(
      recipe.basePrice *
        branchMult *
        mixerMult *
        prooferPerfectMult *
        glazeMult *
        steamMult *
        proofMult *
        tempMult *
        precisionMult *
        masteryMult *
        rushMult
    );

    const pulledDeckIdx = target.deckIndex;
    const pulledRecipeId = recipe.id;
    target.state = 'empty';
    target.recipeId = null;
    target.progress = 0;
    target.arrivingTimer = 0;
    target.steamed = false;
    target.proofed = false;

    const newShowcaseUid = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newSlotIdx = this.showcase.length;
    this.showcase.push({
      uid: newShowcaseUid,
      recipeId: pulledRecipeId,
      quality: isPerfect ? 'perfect' : 'good',
      value,
      glazed: isGlazed || wasSteamed,
      masteryShimmer: masteryStars >= 3,
      placedAt: Date.now(),
    });

    this.save.stats.totalBaked += 1;
    if (!this.save.recipeMastery[pulledRecipeId]) {
      this.save.recipeMastery[pulledRecipeId] = { bakedCount: 0, perfectCount: 0 };
    }
    this.save.recipeMastery[pulledRecipeId].bakedCount += 1;

    if (isPerfect) {
      this.save.stats.perfectBakes += 1;
      this.save.recipeMastery[pulledRecipeId].perfectCount += 1;
      this.comboCount += 1;
      if (this.comboCount > this.save.stats.maxCombo) {
        this.save.stats.maxCombo = this.comboCount;
      }
      const bRec = this.ensureBranchRecord(this.save.currentBranchIndex);
      if (this.comboCount > bRec.bestCombo) bRec.bestCombo = this.comboCount;
      this.rushMeter = Math.min(100, this.rushMeter + 26);
      if (this.rushMeter >= 100 && this.rushSecondsLeft <= 0) {
        this.activateMorningSunRush(16);
      }
      asmrAudio.playOvenBell();
      asmrAudio.playCrustCrackle();
      if (isGlazed) asmrAudio.playGlazeSpray();
      triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
      this.emitCallout(
        `GOLDEN CRUST! ${this.comboCount > 1 ? `${this.comboCount}x` : ''}`,
        `${wasSteamed ? 'Steam Crisp · ' : ''}${recipe.name} · +${formatCoins(value)}`,
        'perfect',
        'oven'
      );
    } else {
      this.comboCount = 0;
      asmrAudio.playCrustCrackle();
      triggerHaptic(this.save.settings.hapticsEnabled, 'light');
      this.emitCallout('BAKED!', `${recipe.name}`, 'gold', 'oven');
    }

    this.advanceContracts(pulledRecipeId, isPerfect);
    this.cb.onPeelAction({
      dir: 'pull',
      deckIndex: pulledDeckIdx,
      recipeId: pulledRecipeId,
      showcaseUid: newShowcaseUid,
      showcaseSlotIndex: newSlotIdx,
      glazed: isGlazed || isPerfect || wasSteamed,
      burned: false,
    });
    this.requestSave();
    this.cb.onStateChanged();
  }

  public activateMorningSunRush(seconds = 16): void {
    this.rushSecondsLeft = Math.max(this.rushSecondsLeft, seconds);
    this.rushMeter = 100;
    asmrAudio.playOvenBell();
    triggerHaptic(this.save.settings.hapticsEnabled, 'heavy');
    this.emitCallout('MORNING SUN RUSH!', `${this.getRushMultiplier()}x Golden Crumb Multiplier!`, 'perfect', 'top');
    this.cb.onStateChanged();
  }

  public useRushBoostToken(): boolean {
    if (this.save.rushBoostTokens <= 0) return false;
    this.save.rushBoostTokens -= 1;
    this.comboCount = Math.max(this.comboCount, 4);
    this.activateMorningSunRush(20);
    this.requestSave(true);
    return true;
  }

  /** Step 4: Tap Order Ticket / Delivery Van / Showcase -> 3D Pastry-to-Box Arc + Ribbon Wrap + Pairing Bonus! */
  public dispatchOrder(orderId?: string): boolean {
    if (this.showcase.length === 0) {
      this.emitCallout('BAKE FIRST!', 'Fill the glass showcase with warm pastries', 'warn', 'showcase');
      return false;
    }

    let order = orderId ? this.orders.find((o) => o.id === orderId) : undefined;
    if (!order) {
      order =
        this.orders.find((o) => this.showcase.some((it) => it.recipeId === o.recipeId)) ||
        this.orders[0];
    }

    if (!order) {
      const item = this.showcase.shift()!;
      this.addCoins(item.value);
      this.save.stats.ordersServed += 1;
      this.save.stats.dayOrdersServed += 1;
      this.save.stats.dayCoinsEarned += item.value;
      asmrAudio.playPaperWrap();
      asmrAudio.playBoxSnap();
      asmrAudio.playCashDrawer();
      this.cb.onOrderDispatched(item.recipeId, item.uid, false, false);
      this.cb.onDayProgressChanged(this.getDayWaveInfo().progress01);
      this.emitCallout(`+${formatCoins(item.value)}`, 'Counter Box Wrapped!', 'coin', 'showcase');
      this.checkDayEnd();
      this.requestSave();
      this.cb.onStateChanged();
      return true;
    }

    let itemIdx = this.showcase.findIndex((it) => it.recipeId === order!.recipeId);
    const exactMatch = itemIdx !== -1;
    if (itemIdx === -1) itemIdx = 0;

    const item = this.showcase.splice(itemIdx, 1)[0];
    order.delivered += 1;

    // Multi-Tier Pairing Bonus (+35%), Halal Cafe Drink Pairing (+50%), & 3-in-1 Hamper Bonus (2.5x)!
    const servedTier = RECIPE_MAP[item.recipeId]?.tier ?? 1;
    const isPairingBonus = this.lastServedTier > 0 && this.lastServedTier !== servedTier;
    this.lastServedTier = servedTier;

    const cafePaired = Boolean(this.readyDrinkId);
    const pairedDrinkName = this.readyDrinkId ? CAFE_DRINK_MAP[this.readyDrinkId]?.name : '';
    if (cafePaired) {
      this.readyDrinkId = null;
    }

    const showcaseTipMult = 1 + this.save.upgrades.glass_showcase * 0.05;
    const vanBonusMult = order.isVanOrder ? 1.35 + this.save.upgrades.drive_thru_van * 0.25 : 1.0;
    const matchMult = exactMatch ? 1.2 : 0.85;
    const pairMult = isPairingBonus ? 1.35 : 1.0;
    const cafeMult = cafePaired ? 1.50 : 1.0;
    const hamperMult = order.isHamper ? 2.50 : 1.0;
    let earned = Math.round(item.value * showcaseTipMult * vanBonusMult * matchMult * pairMult * cafeMult);

    asmrAudio.playPaperWrap();
    asmrAudio.playBoxSnap();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');

    const orderCompleted = order.delivered >= order.quantity;
    if (orderCompleted) {
      earned += Math.round(order.rewardBonus * hamperMult);
      this.orders = this.orders.filter((o) => o.id !== order!.id);
      this.save.stats.ordersServed += 1;
      this.save.stats.dayOrdersServed += 1;
      if (exactMatch && this.rushSecondsLeft <= 0) {
        this.rushMeter = Math.min(100, this.rushMeter + 12);
      }
      asmrAudio.playCashDrawer();
      this.cb.onOrderDispatched(item.recipeId, item.uid, order.isVanOrder || Boolean(order.isHamper), order.isVanOrder || Boolean(order.isHamper));
      this.cb.onDayProgressChanged(this.getDayWaveInfo().progress01);
      const subLabel = order.isHamper
        ? 'VIP 3-in-1 Hamper (2.5x!)'
        : cafePaired
          ? `Café Pairing +50% · ${pairedDrinkName}`
          : isPairingBonus
            ? 'Artisan Pairing +35%!'
            : order.isVanOrder
              ? 'Express Van Dispatched!'
              : 'Order Box Ribbon-Wrapped!';
      this.emitCallout(`+${formatCoins(earned)}`, subLabel, cafePaired || order.isHamper || isPairingBonus ? 'perfect' : 'coin', 'showcase');
      this.checkDayEnd();
    } else {
      this.cb.onOrderDispatched(item.recipeId, item.uid, order.isVanOrder, false);
      this.emitCallout(
        `+${formatCoins(earned)}`,
        `${order.delivered}/${order.quantity} ${order.isHamper ? 'Hamper Packed' : `Boxed for ${order.label}`}`,
        'gold',
        'showcase'
      );
    }

    this.addCoins(earned);
    this.save.stats.dayCoinsEarned += earned;
    this.requestSave();
    this.cb.onStateChanged();
    return true;
  }

  private ensureBranchRecord(branchIdx: number) {
    if (!this.save.branchRecords[branchIdx]) {
      this.save.branchRecords[branchIdx] = { bestDayCoins: 0, bestCombo: 0, daysCleared: 0 };
    }
    return this.save.branchRecords[branchIdx];
  }

  private checkDayEnd(): void {
    if (this.save.stats.dayOrdersServed >= this.ordersPerDay) {
      const bRec = this.ensureBranchRecord(this.save.currentBranchIndex);
      if (this.save.stats.dayCoinsEarned > bRec.bestDayCoins) {
        bRec.bestDayCoins = this.save.stats.dayCoinsEarned;
      }
      bRec.daysCleared += 1;

      const report: DaySummaryReport = {
        dayNumber: this.save.stats.dayNumber,
        ordersServed: this.save.stats.dayOrdersServed,
        coinsEarned: this.save.stats.dayCoinsEarned,
        perfectStreak: this.save.stats.maxCombo,
      };
      this.save.stats.dayNumber += 1;
      this.save.stats.dayOrdersServed = 0;
      this.save.stats.dayCoinsEarned = 0;
      this.cb.onDayProgressChanged(0);
      this.requestSave(true);
      this.cb.onDaySummary(report);
    }
  }

  // ==================== TICK SIMULATION LOOP ====================

  public update(dt: number): void {
    let dirty = false;
    const activeDecks = this.getActiveDeckCount();
    const prevSteamReady = this.canTriggerSteamVent();

    for (let i = 0; i < activeDecks; i++) {
      const deck = this.ovenDecks[i];
      if (deck.state !== 'baking') continue;
      if ((deck.arrivingTimer || 0) > 0) {
        deck.arrivingTimer = Math.max(0, (deck.arrivingTimer || 0) - dt);
        if (deck.arrivingTimer === 0) dirty = true;
        continue;
      }
      const prevInSweet = deck.progress >= deck.sweetStart && deck.progress <= deck.sweetEnd;
      deck.progress += dt / deck.bakeDuration;
      const nowInSweet = deck.progress >= deck.sweetStart && deck.progress <= deck.sweetEnd;

      if (!prevInSweet && nowInSweet) {
        asmrAudio.playOvenBell();
        triggerHaptic(this.save.settings.hapticsEnabled, 'light');
        dirty = true;
      }

      const inTutorial = this.isHandsOnTutorialActive();
      if ((this.rushSecondsLeft > 0 || inTutorial) && deck.progress > deck.sweetEnd - 0.04) {
        deck.progress = deck.sweetEnd - 0.04;
      } else if (deck.progress >= 1.32) {
        deck.state = 'burned';
        deck.progress = 1.32;
        asmrAudio.playBurnSizzle();
        dirty = true;
      }
    }

    if (prevSteamReady !== this.canTriggerSteamVent()) {
      dirty = true;
    }

    if (this.rushSecondsLeft > 0) {
      this.rushSecondsLeft = Math.max(0, this.rushSecondsLeft - dt);
      this.rushMeter = (this.rushSecondsLeft / 16) * 100;
      if (this.rushSecondsLeft === 0) dirty = true;
    }

    // Warm Proofing Cabinet fermentation tick (4.0s to golden proofed!)
    for (const slot of this.proofingSlots) {
      if (slot.recipeId && !slot.ready) {
        slot.progress = Math.min(1, slot.progress + dt / 4.0);
        if (slot.progress >= 1) {
          slot.ready = true;
          asmrAudio.playOvenBell();
          dirty = true;
        }
      }
    }

    // Halal Cafe Pairing Bar brewing tick
    if (this.drinkBrewing) {
      const dDef = CAFE_DRINK_MAP[this.save.activeDrinkId];
      const brewSec = dDef ? dDef.brewSeconds : 2.2;
      this.drinkBrewProgress = Math.min(1, this.drinkBrewProgress + dt / brewSec);
      if (this.drinkBrewProgress >= 1) {
        this.drinkBrewing = false;
        this.readyDrinkId = this.save.activeDrinkId;
        asmrAudio.playOvenBell();
        this.emitCallout('DRINK READY!', `${dDef?.name || 'Artisan Drink'} · Next Order +50%`, 'perfect', 'showcase');
        dirty = true;
      }
    }

    // Clockwork Brass Dough Press pure mechanical auto-shaping
    if (this.save.upgrades.clockwork_press >= 1 && this.doughShapeProgress < 1.0 && !this.isWaitingForFirstServe()) {
      this.doughShapeProgress = Math.min(1.0, this.doughShapeProgress + dt * this.save.upgrades.clockwork_press * 0.16);
    }

    // Mechanical Peel Rail Loader auto-slides proofed or shaped dough into open oven deck!
    if (this.save.upgrades.peel_rail >= 1 && this.findFirstEmptyDeck() !== -1) {
      this.autoPeelTimer += dt;
      const interval = Math.max(1.2, 4.2 - this.save.upgrades.peel_rail * 0.6);
      if (this.autoPeelTimer >= interval) {
        const readyProof = this.proofingSlots.find((s) => s.ready);
        if (readyProof) {
          this.autoPeelTimer = 0;
          this.slideDoughIntoOven(readyProof.slotIndex);
        } else if (this.doughShapeProgress >= 0.98) {
          this.autoPeelTimer = 0;
          this.slideDoughIntoOven();
        }
      }
    }

    if (this.save.upgrades.boxing_chute >= 1 && this.showcase.length > 0 && this.orders.length > 0) {
      this.autoBoxTimer += dt;
      const interval = Math.max(2.2, 7.5 - this.save.upgrades.boxing_chute * 0.9);
      if (this.autoBoxTimer >= interval) {
        this.autoBoxTimer = 0;
        this.dispatchOrder();
      }
    }

    // Spawn orders faster during Morning Rush & Golden Hour VIP waves!
    const wave = this.getDayWaveInfo();
    const maxOrders = this.save.upgrades.drive_thru_van >= 1 || wave.isGoldenHour ? 3 : 2;
    this.orderSpawnTimer += dt;
    const spawnCadence = this.rushSecondsLeft > 0 ? 2.8 : wave.isRushWave ? 4.0 : 5.5;
    if (this.orders.length < maxOrders && this.orderSpawnTimer >= spawnCadence) {
      this.orderSpawnTimer = 0;
      const wantVan =
        (this.save.upgrades.drive_thru_van >= 1 || wave.isGoldenHour) &&
        !this.orders.some((o) => o.isVanOrder) &&
        this.orders.length >= 1;
      this.spawnOrderTicket(wantVan);
      dirty = true;
    }

    if (this.saveDebounce > 0) {
      this.saveDebounce -= dt;
      if (this.saveDebounce <= 0) persistSaveState(this.save);
    }

    if (dirty) this.cb.onStateChanged();
  }

  private spawnOrderTicket(isVan: boolean): void {
    const pool =
      this.save.featuredMenuIds.length > 0 ? this.save.featuredMenuIds : [this.save.activeRecipeId];
    const recipeId = pool[Math.floor(Math.random() * pool.length)] || 'country_sourdough';
    const recipe = RECIPE_MAP[recipeId] || RECIPES[0];

    // VIP 3-in-1 Artisan Assortment Hamper on Van / Golden Hour when >= 2 recipes unlocked!
    const isHamper = isVan && this.save.unlockedRecipes.length >= 2 && !this.orders.some((o) => o.isHamper);
    const quantity = isHamper ? 3 : isVan ? 2 + Math.min(2, Math.floor(this.save.upgrades.drive_thru_van / 3)) : 1;
    const branchMult = this.getCurrentBranch().prestigeMultiplier;
    const rewardBonus = Math.round(recipe.basePrice * quantity * (isHamper ? 0.95 : isVan ? 0.65 : 0.25) * branchMult);
    const durationMs = isVan ? 95_000 : 75_000;

    this.orders.push({
      id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      recipeId,
      quantity,
      delivered: 0,
      isVanOrder: isVan,
      isHamper,
      hamperRecipes: isHamper ? pool.slice(0, 3) : undefined,
      wantsDrinkId: this.save.activeDrinkId,
      rewardBonus,
      expiresAt: Date.now() + durationMs,
      durationMs,
      label: isHamper ? '3-in-1 VIP Hamper' : isVan ? 'Express Delivery Van' : 'Order Tray',
    });
  }

  public hasVanOrder(): boolean {
    return this.orders.some((o) => o.isVanOrder);
  }

  // ==================== TODAY'S 3-SLOT SHOWCASE MENU & PROGRESSION ====================

  public toggleFeaturedMenu(recipeId: string): { ok: boolean; msg: string } {
    if (!this.save.unlockedRecipes.includes(recipeId)) {
      return { ok: false, msg: 'Unlock this recipe first.' };
    }
    const idx = this.save.featuredMenuIds.indexOf(recipeId);
    if (idx !== -1) {
      if (this.save.featuredMenuIds.length <= 1) {
        return { ok: false, msg: 'Keep at least 1 recipe on Today’s Menu.' };
      }
      this.save.featuredMenuIds.splice(idx, 1);
      if (this.save.activeRecipeId === recipeId) {
        this.save.activeRecipeId = this.save.featuredMenuIds[0];
      }
      asmrAudio.playUiWoodTap();
      this.requestSave(true);
      this.cb.onStateChanged();
      return { ok: true, msg: 'Removed from Today’s Menu.' };
    }

    if (this.save.featuredMenuIds.length >= 3) {
      this.save.featuredMenuIds.shift();
    }
    this.save.featuredMenuIds.push(recipeId);
    this.save.activeRecipeId = recipeId;
    this.doughShapeProgress = 0;
    asmrAudio.playUiWoodTap();
    this.requestSave(true);
    this.cb.onStateChanged();
    return { ok: true, msg: `Added ${RECIPE_MAP[recipeId]?.name} to Today’s Menu!` };
  }

  public selectOrUnlockRecipe(recipeId: string): { ok: boolean; msg: string } {
    const recipe = RECIPE_MAP[recipeId];
    if (!recipe) return { ok: false, msg: 'Recipe not found.' };

    if (this.save.unlockedRecipes.includes(recipeId)) {
      this.save.activeRecipeId = recipeId;
      if (!this.save.featuredMenuIds.includes(recipeId)) {
        if (this.save.featuredMenuIds.length >= 3) this.save.featuredMenuIds.pop();
        this.save.featuredMenuIds.unshift(recipeId);
      }
      this.doughShapeProgress = 0;
      this.doughPrecisionBonus = false;
      asmrAudio.playUiWoodTap();
      this.requestSave(true);
      this.cb.onStateChanged();
      return { ok: true, msg: `Now baking ${recipe.name}!` };
    }

    if (!this.save.unlockedBranches.includes(recipe.branchReq)) {
      const reqBranch = BRANCHES[recipe.branchReq];
      return { ok: false, msg: `Open ${reqBranch.name} first!` };
    }

    if (this.save.coins < recipe.unlockCost) {
      return { ok: false, msg: `Need ${formatCoins(recipe.unlockCost)} coins.` };
    }

    this.save.coins -= recipe.unlockCost;
    this.save.unlockedRecipes.push(recipeId);
    this.save.activeRecipeId = recipeId;
    if (this.save.featuredMenuIds.length < 3) {
      this.save.featuredMenuIds.push(recipeId);
    } else {
      this.save.featuredMenuIds[2] = recipeId;
    }
    this.doughShapeProgress = 0;
    this.doughPrecisionBonus = false;
    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.emitCallout('NEW RECIPE!', recipe.name, 'perfect', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
    return { ok: true, msg: `Unlocked ${recipe.name}!` };
  }

  public buyStationUpgrade(id: StationUpgradeId, freeFromRewardedAd = false): { ok: boolean; msg: string } {
    const def = STATION_UPGRADES.find((u) => u.id === id);
    if (!def) return { ok: false, msg: 'Station not found.' };
    const currentLvl = this.save.upgrades[id];
    if (currentLvl >= def.maxLevel) return { ok: false, msg: 'Already at Master Artisan Level!' };

    const cost = this.getUpgradeCost(id);
    if (!freeFromRewardedAd) {
      if (this.save.coins < cost) return { ok: false, msg: `Need ${formatCoins(cost)} coins.` };
      this.save.coins -= cost;
    }

    this.save.upgrades[id] = currentLvl + 1;
    this.save.stats.upgradesBought += 1;
    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.emitCallout('STATION UPGRADED!', `${def.name} Lv.${currentLvl + 1}`, 'perfect', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
    return { ok: true, msg: `${def.name} upgraded to Level ${currentLvl + 1}!` };
  }

  public openOrSwitchBranch(branchIndex: number): { ok: boolean; msg: string; newlyOpened?: boolean } {
    const branch = BRANCHES[branchIndex];
    if (!branch) return { ok: false, msg: 'Branch not found.' };

    if (this.save.unlockedBranches.includes(branchIndex)) {
      this.save.currentBranchIndex = branchIndex;
      asmrAudio.playUiWoodTap();
      this.cb.onBranchChanged(branch);
      this.requestSave(true);
      this.cb.onStateChanged();
      return { ok: true, msg: `Switched to ${branch.name}!` };
    }

    const mastered = this.getMasteredRecipeCount();
    if (mastered < branch.unlockMastered) {
      return { ok: false, msg: `Master ${branch.unlockMastered} recipes first (${mastered}/${branch.unlockMastered}).` };
    }
    if (this.save.coins < branch.unlockCoins) {
      return { ok: false, msg: `Need ${formatCoins(branch.unlockCoins)} coins.` };
    }

    this.save.coins -= branch.unlockCoins;
    this.save.unlockedBranches.push(branchIndex);
    this.save.currentBranchIndex = branchIndex;

    if (!this.save.unlockedRecipes.includes(branch.specialtyRecipeId)) {
      this.save.unlockedRecipes.push(branch.specialtyRecipeId);
    }
    this.save.activeRecipeId = branch.specialtyRecipeId;
    if (!this.save.featuredMenuIds.includes(branch.specialtyRecipeId)) {
      this.save.featuredMenuIds = [branch.specialtyRecipeId, ...this.save.featuredMenuIds].slice(0, 3);
    }

    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'heavy');
    this.cb.onBranchChanged(branch);
    this.emitCallout('NEW BRANCH OPENED!', `${branch.name} · ${branch.prestigeMultiplier}x Prestige`, 'perfect', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();

    void adMobService.showNaturalBreakInterstitial();
    return { ok: true, msg: `Welcome to ${branch.name}!`, newlyOpened: true };
  }

  // ==================== DETERMINISTIC VIP CONTRACTS & DAILY CHALLENGE ====================

  private ensureContracts(): void {
    const today = getTodayDateStr();
    if (this.save.dailyChallengeDate !== today) {
      this.save.dailyChallengeDate = today;
      this.save.contracts = this.save.contracts.filter((c) => !c.isDailyChallenge);
      const dailyRecipe = this.save.unlockedRecipes[this.save.unlockedRecipes.length - 1] || 'country_sourdough';
      const rDef = RECIPE_MAP[dailyRecipe] || RECIPES[0];
      this.save.contracts.unshift({
        id: `daily_${today}`,
        title: `Daily Bake Challenge · ${rDef.name}`,
        recipeId: rDef.id,
        requiredCount: 5,
        progress: 0,
        requirePerfect: true,
        rewardCoins: Math.round(rDef.basePrice * 16 * this.getCurrentBranch().prestigeMultiplier),
        rewardStars: 8,
        isDailyChallenge: true,
        completed: false,
        claimed: false,
      });
    }

    const activeVip = this.save.contracts.filter((c) => !c.isDailyChallenge && !c.claimed);
    const needed = 3 - activeVip.length;
    for (let i = 0; i < needed; i++) {
      const idx = (this.save.stats.contractsCompleted + i) % this.save.unlockedRecipes.length;
      const rid = this.save.unlockedRecipes[idx] || 'country_sourdough';
      const rDef = RECIPE_MAP[rid] || RECIPES[0];
      const count = 3 + ((this.save.stats.contractsCompleted + i) % 4);
      const needPerf = i % 2 === 1;
      this.save.contracts.push({
        id: `vip_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        title: needPerf ? `VIP Golden-Crust Tray` : `Neighborhood Bakery Crate`,
        recipeId: rid,
        requiredCount: count,
        progress: 0,
        requirePerfect: needPerf,
        rewardCoins: Math.round(rDef.basePrice * count * (needPerf ? 3.5 : 2.2) * this.getCurrentBranch().prestigeMultiplier),
        rewardStars: needPerf ? 5 : 3,
        completed: false,
        claimed: false,
      });
    }
  }

  private advanceContracts(recipeId: string, isPerfect: boolean): void {
    let anyDone = false;
    for (const c of this.save.contracts) {
      if (c.claimed || c.completed) continue;
      if (c.recipeId !== recipeId) continue;
      if (c.requirePerfect && !isPerfect) continue;
      c.progress = Math.min(c.requiredCount, c.progress + 1);
      if (c.progress >= c.requiredCount) {
        c.completed = true;
        anyDone = true;
      }
    }
    if (anyDone) {
      this.emitCallout('CONTRACT READY!', 'Open Contracts to claim deterministic reward', 'perfect', 'top');
    }
  }

  public claimContract(contractId: string): boolean {
    const c = this.save.contracts.find((x) => x.id === contractId);
    if (!c || !c.completed || c.claimed) return false;
    c.claimed = true;
    this.addCoins(c.rewardCoins);
    this.save.stars += c.rewardStars;
    this.save.stats.contractsCompleted += 1;
    this.save.contracts = this.save.contracts.filter((x) => x.isDailyChallenge || !x.claimed);
    this.ensureContracts();
    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.emitCallout(`+${formatCoins(c.rewardCoins)}`, `+${c.rewardStars} Stars · Contract Complete`, 'coin', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
    return true;
  }

  // ==================== ACHIEVEMENTS & 7-DAY DAILY REWARDS ====================

  public getAchievementProgress(a: AchievementDef): number {
    switch (a.metric) {
      case 'totalBaked': return this.save.stats.totalBaked;
      case 'perfectBakes': return this.save.stats.perfectBakes;
      case 'ordersServed': return this.save.stats.ordersServed;
      case 'totalCoinsEarned': return this.save.stats.totalCoinsEarned;
      case 'recipesUnlocked': return this.save.unlockedRecipes.length;
      case 'maxCombo': return this.save.stats.maxCombo;
      case 'branchesOpened': return this.save.unlockedBranches.length;
      case 'contractsCompleted': return this.save.stats.contractsCompleted;
      case 'upgradesBought': return this.save.stats.upgradesBought;
    }
  }

  public getUnclaimedAchievementCount(): number {
    return ACHIEVEMENTS.filter(
      (a) => !this.save.achievementsClaimed.includes(a.id) && this.getAchievementProgress(a) >= a.target
    ).length;
  }

  public claimAchievement(id: string): boolean {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a || this.save.achievementsClaimed.includes(id)) return false;
    if (this.getAchievementProgress(a) < a.target) return false;

    this.save.achievementsClaimed.push(id);
    this.addCoins(a.rewardCoins);
    this.save.stars += a.rewardStars;
    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'medium');
    this.emitCallout(`+${formatCoins(a.rewardCoins)}`, `${a.title} Claimed!`, 'perfect', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
    return true;
  }

  public canClaimDailyReward(): boolean {
    return this.save.lastDailyClaimDate !== getTodayDateStr();
  }

  public claimDailyReward(doubled = false): boolean {
    if (!this.canClaimDailyReward()) return false;
    const def = DAILY_REWARDS[this.save.dailyRewardDay % DAILY_REWARDS.length];
    const mult = doubled ? 2 : 1;
    const coins = def.coins * mult;
    const stars = def.stars * mult;
    const tokens = def.rushBoosts * mult;

    this.addCoins(coins);
    this.save.stars += stars;
    this.save.rushBoostTokens += tokens;
    this.save.lastDailyClaimDate = getTodayDateStr();
    this.save.dailyRewardDay = (this.save.dailyRewardDay + 1) % DAILY_REWARDS.length;

    asmrAudio.playOvenBell();
    asmrAudio.playCashDrawer();
    triggerHaptic(this.save.settings.hapticsEnabled, 'heavy');
    this.emitCallout(`+${formatCoins(coins)}`, `Day ${def.day} Daily Reward${doubled ? ' (2x!)' : ''}`, 'perfect', 'top');
    this.requestSave(true);
    this.cb.onStateChanged();
    return true;
  }

  public setTheme(theme: ThemeMode): void {
    this.save.settings.theme = theme;
    this.cb.onThemeChanged(theme);
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public setSfxEnabled(enabled: boolean): void {
    this.save.settings.sfxEnabled = enabled;
    asmrAudio.setSfxEnabled(enabled);
    if (enabled) asmrAudio.playUiWoodTap();
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.save.settings.ambientEnabled = enabled;
    asmrAudio.setAmbientEnabled(enabled);
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.save.settings.hapticsEnabled = enabled;
    if (enabled) triggerHaptic(true, 'light');
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public setRemoveAdsPurchased(purchased: boolean): void {
    this.save.removeAdsPurchased = purchased;
    adMobService.setRemoveAds(purchased);
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public isHandsOnTutorialActive(): boolean {
    return !this.save.onboardingDone || (this.save.onboardingVersion || 0) < 6;
  }

  public restartHandsOnTutorial(): void {
    this.save.onboardingDone = false;
    this.save.onboardingVersion = 0;
    this.doughShapeProgress = 0;
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  public completeOnboarding(): void {
    this.save.onboardingDone = true;
    this.save.onboardingVersion = 6;
    this.requestSave(true);
    this.cb.onStateChanged();
  }

  private addCoins(amount: number): void {
    this.save.coins += amount;
    this.save.stats.totalCoinsEarned += amount;
  }

  private emitCallout(
    text: string,
    subtext: string | undefined,
    tone: FloatingCallout['tone'],
    anchor: FloatingCallout['anchor']
  ): void {
    this.cb.onFloatingCallout({ id: this.calloutSeq++, text, subtext, tone, anchor });
  }

  public requestSave(immediate = false): void {
    if (immediate) {
      this.saveDebounce = 0;
      persistSaveState(this.save);
    } else {
      this.saveDebounce = 1.2;
    }
  }
}

export function formatCoins(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.floor(n).toLocaleString('en-US');
}
