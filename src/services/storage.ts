import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import type { SaveStateV1, StationUpgradeId } from '../game/types';

const SAVE_KEY_PRIMARY = 'f7_crust_crumb_save_v1';
const SAVE_KEY_BACKUP = 'f7_crust_crumb_save_v1_bak';

export function getTodayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function createDefaultSave(): SaveStateV1 {
  const defaultUpgrades: Record<StationUpgradeId, number> = {
    stone_oven: 0,
    dough_mixer: 0,
    proofing_cabinet: 0,
    glaze_sprayer: 0,
    glass_showcase: 0,
    boxing_chute: 0,
    drive_thru_van: 0,
    clockwork_press: 0,
    peel_rail: 0,
  };

  return {
    schemaVersion: 1,
    savedAt: Date.now(),
    coins: 60,
    stars: 8,
    activeRecipeId: 'country_sourdough',
    featuredMenuIds: ['country_sourdough'],
    ovenTempMode: 'crisp_240',
    unlockedDrinks: ['arabic_qahwa'],
    activeDrinkId: 'arabic_qahwa',
    unlockedDecor: ['metal_brass', 'floor_terracotta', 'counter_carrara', 'awning_terracotta'],
    decor: {
      metalware: 'metal_brass',
      floor: 'floor_terracotta',
      counter: 'counter_carrara',
      awning: 'awning_terracotta',
    },
    branchRecords: {
      0: { bestDayCoins: 0, bestCombo: 0, daysCleared: 0 },
    },
    currentBranchIndex: 0,
    unlockedBranches: [0],
    unlockedRecipes: ['country_sourdough'],
    recipeMastery: {
      country_sourdough: { bakedCount: 0, perfectCount: 0 },
    },
    upgrades: defaultUpgrades,
    achievementsClaimed: [],
    dailyRewardDay: 0,
    lastDailyClaimDate: '',
    onboardingDone: false,
    onboardingVersion: 0,
    removeAdsPurchased: false,
    rushBoostTokens: 1,
    settings: {
      theme: 'light', // Mandatory F7 default Light Mode
      language: 'en', // Mandatory F7 default English
      sfxEnabled: true,
      ambientEnabled: true,
      hapticsEnabled: true,
    },
    stats: {
      totalBaked: 0,
      perfectBakes: 0,
      ordersServed: 0,
      totalCoinsEarned: 0,
      maxCombo: 0,
      contractsCompleted: 0,
      upgradesBought: 0,
      dayNumber: 1,
      dayOrdersServed: 0,
      dayCoinsEarned: 0,
    },
    contracts: [],
    dailyChallengeDate: '',
  };
}

function sanitizeSave(raw: unknown): SaveStateV1 | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SaveStateV1>;
  if (obj.schemaVersion !== 1) return null;

  const def = createDefaultSave();
  return {
    ...def,
    ...obj,
    schemaVersion: 1,
    coins: Number.isFinite(obj.coins) && (obj.coins as number) >= 0 ? Math.floor(obj.coins as number) : def.coins,
    stars: Number.isFinite(obj.stars) && (obj.stars as number) >= 0 ? Math.floor(obj.stars as number) : def.stars,
    unlockedBranches: Array.isArray(obj.unlockedBranches) && obj.unlockedBranches.length > 0 ? obj.unlockedBranches : def.unlockedBranches,
    unlockedRecipes: Array.isArray(obj.unlockedRecipes) && obj.unlockedRecipes.length > 0 ? obj.unlockedRecipes : def.unlockedRecipes,
    featuredMenuIds: Array.isArray(obj.featuredMenuIds) && obj.featuredMenuIds.length > 0 ? obj.featuredMenuIds.slice(0, 3) : [obj.activeRecipeId || def.activeRecipeId],
    ovenTempMode: obj.ovenTempMode === 'gentle_180' ? 'gentle_180' : 'crisp_240',
    unlockedDrinks: Array.isArray(obj.unlockedDrinks) && obj.unlockedDrinks.length > 0 ? obj.unlockedDrinks : def.unlockedDrinks,
    activeDrinkId: obj.activeDrinkId || def.activeDrinkId,
    unlockedDecor: Array.isArray(obj.unlockedDecor) && obj.unlockedDecor.length > 0 ? obj.unlockedDecor : def.unlockedDecor,
    decor: { ...def.decor, ...(obj.decor || {}) },
    branchRecords: obj.branchRecords && typeof obj.branchRecords === 'object' ? obj.branchRecords : def.branchRecords,
    recipeMastery: obj.recipeMastery && typeof obj.recipeMastery === 'object' ? obj.recipeMastery : def.recipeMastery,
    upgrades: { ...def.upgrades, ...(obj.upgrades || {}) },
    settings: { ...def.settings, ...(obj.settings || {}) },
    stats: { ...def.stats, ...(obj.stats || {}) },
    achievementsClaimed: Array.isArray(obj.achievementsClaimed) ? obj.achievementsClaimed : [],
    contracts: Array.isArray(obj.contracts) ? obj.contracts : [],
  };
}

export async function loadSaveState(): Promise<SaveStateV1> {
  const candidates: (string | null)[] = [];
  try {
    candidates.push(localStorage.getItem(SAVE_KEY_PRIMARY));
    candidates.push(localStorage.getItem(SAVE_KEY_BACKUP));
  } catch {
    // ignore
  }
  if (Capacitor.isNativePlatform()) {
    try {
      const pref = await Preferences.get({ key: SAVE_KEY_PRIMARY });
      if (pref.value) candidates.unshift(pref.value);
    } catch {
      // ignore
    }
  }

  for (const str of candidates) {
    if (!str) continue;
    try {
      const parsed = JSON.parse(str);
      const valid = sanitizeSave(parsed);
      if (valid) return valid;
    } catch {
      // Fall through to backup slot if corrupted
    }
  }
  return createDefaultSave();
}

let writeInFlight = false;
export function persistSaveState(state: SaveStateV1): void {
  state.savedAt = Date.now();
  const payload = JSON.stringify(state);
  try {
    const prev = localStorage.getItem(SAVE_KEY_PRIMARY);
    if (prev) localStorage.setItem(SAVE_KEY_BACKUP, prev);
    localStorage.setItem(SAVE_KEY_PRIMARY, payload);
  } catch {
    // quota or private mode
  }

  if (Capacitor.isNativePlatform() && !writeInFlight) {
    writeInFlight = true;
    Preferences.set({ key: SAVE_KEY_PRIMARY, value: payload })
      .catch(() => {})
      .finally(() => {
        writeInFlight = false;
      });
  }
}
