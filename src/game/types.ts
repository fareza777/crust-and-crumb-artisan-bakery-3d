export type ThemeMode = 'light' | 'dark';
export type LanguageCode = 'en' | 'id';
export type OvenTempMode = 'crisp_240' | 'gentle_180';

export type RecipeTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface RecipeDef {
  id: string;
  name: string;
  tier: RecipeTier;
  tierName: string;
  unlockCost: number;
  basePrice: number;
  bakeSeconds: number;
  branchReq: number; // 0..4
  crustHex: string;
  glazeHex: string;
  lore: string;
}

export type StationUpgradeId =
  | 'stone_oven'
  | 'dough_mixer'
  | 'proofing_cabinet'
  | 'glaze_sprayer'
  | 'glass_showcase'
  | 'boxing_chute'
  | 'drive_thru_van'
  | 'clockwork_press'
  | 'peel_rail';

export interface StationUpgradeDef {
  id: StationUpgradeId;
  name: string;
  shortDesc: string;
  lore: string;
  maxLevel: number;
  baseCost: number;
  costMult: number;
  icon: string;
  effectLabel: (level: number) => string;
}

export interface BranchDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  unlockCoins: number;
  unlockMastered: number;
  prestigeMultiplier: number;
  specialtyRecipeId: string;
  wallColorLight: string;
  wallColorDark: string;
  trimColor: string;
  floorTileA: string;
  floorTileB: string;
  awningColor: string;
  sunColorLight: string;
  lore: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  metric:
    | 'totalBaked'
    | 'perfectBakes'
    | 'ordersServed'
    | 'totalCoinsEarned'
    | 'recipesUnlocked'
    | 'maxCombo'
    | 'branchesOpened'
    | 'contractsCompleted'
    | 'upgradesBought';
  target: number;
  rewardCoins: number;
  rewardStars: number;
}

export interface DailyRewardDef {
  day: number;
  title: string;
  coins: number;
  stars: number;
  rushBoosts: number;
}

export interface CateringContract {
  id: string;
  title: string;
  recipeId: string;
  requiredCount: number;
  progress: number;
  requirePerfect: boolean;
  rewardCoins: number;
  rewardStars: number;
  isDailyChallenge?: boolean;
  completed: boolean;
  claimed: boolean;
}

export interface OvenDeckState {
  deckIndex: number;
  recipeId: string | null;
  progress: number; // 0.0 -> 1.45 (Sweet spot centered around 0.88..1.06)
  arrivingTimer?: number; // Holds bake start while wooden peel physically carries dough into brick hearth
  scoreQuality: number; // 0..1 from 1-finger dough shaping/scoring
  bakeDuration: number;
  state: 'empty' | 'baking' | 'burned';
  sweetStart: number;
  sweetEnd: number;
  steamed: boolean; // True when player triggered the Artisan Steam Vent Lever (+20% crisp crust bonus!)
  proofed: boolean; // True when pre-proofed inside the Warm Proofing Cabinet (+40% rise, +30% value!)
  idealTempMatch: boolean; // True when Oven Temp Mode matched the recipe's ideal temperature (+20%!)
}

export interface ProofingSlotState {
  slotIndex: number;
  recipeId: string | null;
  progress: number; // 0..1 (~4s to reach golden proofed!)
  ready: boolean;
}

export interface DecorSelection {
  metalware: string;
  floor: string;
  counter: string;
  awning: string;
}

export interface BranchRecord {
  bestDayCoins: number;
  bestCombo: number;
  daysCleared: number;
}

export interface ShowcaseItem {
  uid: string;
  recipeId: string;
  quality: 'perfect' | 'good';
  value: number;
  glazed: boolean;
  masteryShimmer?: boolean; // 3-Star+ Mastery Signature Glaze Shimmer!
  placedAt: number;
}

export interface OrderTicket {
  id: string;
  recipeId: string;
  quantity: number;
  delivered: number;
  isVanOrder: boolean;
  isHamper?: boolean; // 3-in-1 Artisan Assortment Hamper (2.5x bonus!)
  hamperRecipes?: string[];
  wantsDrinkId?: string; // Optional Cafe Bar drink pairing (+50% bonus!)
  rewardBonus: number;
  expiresAt: number;
  durationMs: number;
  label: string;
}

export interface RecipeMastery {
  bakedCount: number;
  perfectCount: number;
}

export interface GameSettings {
  theme: ThemeMode;
  language: LanguageCode;
  sfxEnabled: boolean;
  ambientEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface GameStats {
  totalBaked: number;
  perfectBakes: number;
  ordersServed: number;
  totalCoinsEarned: number;
  maxCombo: number;
  contractsCompleted: number;
  upgradesBought: number;
  dayNumber: number;
  dayOrdersServed: number;
  dayCoinsEarned: number;
}

export interface SaveStateV1 {
  schemaVersion: 1;
  savedAt: number;
  coins: number;
  stars: number;
  activeRecipeId: string;
  featuredMenuIds: string[]; // Up to 3 curated active recipes for Today's Showcase Menu!
  ovenTempMode: OvenTempMode;
  unlockedDrinks: string[];
  activeDrinkId: string;
  unlockedDecor: string[];
  decor: DecorSelection;
  branchRecords: Record<number, BranchRecord>;
  currentBranchIndex: number;
  unlockedBranches: number[];
  unlockedRecipes: string[];
  recipeMastery: Record<string, RecipeMastery>;
  upgrades: Record<StationUpgradeId, number>;
  achievementsClaimed: string[];
  dailyRewardDay: number; // 0..6 next index
  lastDailyClaimDate: string; // YYYY-MM-DD
  onboardingDone: boolean;
  onboardingVersion?: number;
  removeAdsPurchased: boolean;
  rushBoostTokens: number;
  settings: GameSettings;
  stats: GameStats;
  contracts: CateringContract[];
  dailyChallengeDate: string;
}
