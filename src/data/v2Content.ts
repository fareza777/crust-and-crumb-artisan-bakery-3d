export interface CafeDrinkDef {
  id: string;
  name: string;
  unlockCost: number;
  brewSeconds: number;
  cupHex: string;
  liquidHex: string;
  lore: string;
}

export type DecorCategory = 'metalware' | 'floor' | 'counter' | 'awning';

export interface DecorItemDef {
  id: string;
  category: DecorCategory;
  name: string;
  starCost: number;
  previewHex: string;
  secondaryHex?: string;
  description: string;
}

export interface PostcardDef {
  branchIndex: number;
  branchId: string;
  title: string;
  subtitle: string;
  image: string;
  journalNote: string;
}

/** 12 100% Halal Non-Alcoholic Artisan Craft Drinks for the Brass Espresso & Tea Pairing Bar (+50% Cafe Pairing Bonus!) */
export const CAFE_DRINKS: CafeDrinkDef[] = [
  {
    id: 'arabic_qahwa',
    name: 'Cardamom Arabic Qahwa',
    unlockCost: 0,
    brewSeconds: 2.2,
    cupHex: '#DFB04A',
    liquidHex: '#B88332',
    lore: 'Lightly roasted golden Arabica beans simmered in an antique brass dallah with freshly cracked green cardamom pods and saffron threads.',
  },
  {
    id: 'arabica_espresso',
    name: 'Single-Origin Espresso',
    unlockCost: 120,
    brewSeconds: 2.0,
    cupHex: '#F4EDE1',
    liquidHex: '#3B2012',
    lore: 'Velvety double-shot extraction crowned with hazelnut-colored crema, crafted to balance buttery laminated viennoiserie.',
  },
  {
    id: 'honey_cortado',
    name: 'Honey Oat Cortado',
    unlockCost: 260,
    brewSeconds: 2.3,
    cupHex: '#E8EFF2',
    liquidHex: '#9E6A3A',
    lore: 'Equal parts bold Arabica espresso and steamed creamy oat milk swirled with raw wildflower honey in a fluted glass.',
  },
  {
    id: 'pistachio_latte',
    name: 'Pistachio Cream Latte',
    unlockCost: 480,
    brewSeconds: 2.5,
    cupHex: '#DFD4C3',
    liquidHex: '#84B558',
    lore: 'Silky micro-foamed milk infused with roasted Sicilian pistachio butter and finished with finely crushed emerald nuts.',
  },
  {
    id: 'moroccan_mint_tea',
    name: 'Moroccan Mint Tea',
    unlockCost: 820,
    brewSeconds: 2.1,
    cupHex: '#E6F2EE',
    liquidHex: '#C98F32',
    lore: 'Fragrant gunpowder green tea poured high into a gold-etched glass brimming with fresh spearmint sprigs and warm sweetness.',
  },
  {
    id: 'saffron_karak',
    name: 'Saffron Karak Chai',
    unlockCost: 1400,
    brewSeconds: 2.4,
    cupHex: '#B86943',
    liquidHex: '#D1975C',
    lore: 'Slow-simmered Assam black tea enriched with evaporated milk, crushed cardamom, and fragrant crimson saffron.',
  },
  {
    id: 'rosewater_almond',
    name: 'Rosewater Almond Milk',
    unlockCost: 2400,
    brewSeconds: 2.3,
    cupHex: '#F5DCE0',
    liquidHex: '#F7E7DF',
    lore: 'Steamed house-pressed sweet almond milk perfumed gently with Damascus rosewater and scattered with crimson petals.',
  },
  {
    id: 'kyoto_matcha',
    name: 'Ceremonial Kyoto Matcha',
    unlockCost: 4200,
    brewSeconds: 2.4,
    cupHex: '#C4BBA8',
    liquidHex: '#4E8F36',
    lore: 'Stone-ground emerald green tea hand-whisked inside a warm ceramic chawan bowl into luminous jade micro-foam.',
  },
  {
    id: 'spiced_apple_cider',
    name: 'Warm Spiced Apple Cider',
    unlockCost: 7500,
    brewSeconds: 2.2,
    cupHex: '#F0E6D8',
    liquidHex: '#C46C22',
    lore: 'Pure 100% alcohol-free pressed orchard apple cider steeped warmly with Ceylon cinnamon bark, clove, and star anise.',
  },
  {
    id: 'valrhona_cocoa',
    name: 'Valrhona Artisan Hot Cocoa',
    unlockCost: 13500,
    brewSeconds: 2.6,
    cupHex: '#523426',
    liquidHex: '#2E160D',
    lore: 'Thick European-style melted single-origin halal dark chocolate topped with freshly piped Chantilly cream clouds.',
  },
  {
    id: 'pomegranate_hibiscus',
    name: 'Pomegranate Hibiscus Cooler',
    unlockCost: 24000,
    brewSeconds: 2.1,
    cupHex: '#F2E8EA',
    liquidHex: '#B81C32',
    lore: 'Chilled ruby hibiscus petal brew brightened with pressed pomegranate jewels and a crisp sunlit orange twist.',
  },
  {
    id: 'vanilla_cold_brew',
    name: 'Madagascar Vanilla Cold Brew',
    unlockCost: 42000,
    brewSeconds: 2.2,
    cupHex: '#E8EDF0',
    liquidHex: '#3A2215',
    lore: 'Eighteen-hour slow-steeped Arabica cold brew cascaded over ice with speckled Madagascar vanilla sweet cream.',
  },
];

export const CAFE_DRINK_MAP: Record<string, CafeDrinkDef> = Object.fromEntries(
  CAFE_DRINKS.map((d) => [d.id, d])
);

/** Deterministic Workshop Interior Decor Cosmetics — Unlocked with Mastery Stars (Zero Gacha!) */
export const DECOR_ITEMS: DecorItemDef[] = [
  // Metalware
  { id: 'metal_brass', category: 'metalware', name: 'Antique Brushed Brass', starCost: 0, previewHex: '#D9A443', description: 'Classic warm brushed patisserie brass across racks, rails, and lanterns.' },
  { id: 'metal_copper', category: 'metalware', name: 'Burnished Hearth Copper', starCost: 6, previewHex: '#D47244', description: 'Rich artisanal hammered copper gleaming warmly beside the stone oven.' },
  { id: 'metal_rosegold', category: 'metalware', name: 'Conservatory Rose-Gold', starCost: 14, previewHex: '#D99684', description: 'Refined warm rose-gold metalwork for flagship patisserie showcases.' },

  // Floor Tiles
  { id: 'floor_terracotta', category: 'floor', name: 'Terracotta & Limestone', starCost: 0, previewHex: '#AC5C38', secondaryHex: '#E3CBA8', description: 'Traditional sunlit checkerboard terracotta and warm cream limestone.' },
  { id: 'floor_zellige', category: 'floor', name: 'Moroccan Azure Zellige', starCost: 8, previewHex: '#366E85', secondaryHex: '#F0E9DC', description: 'Glazed Mediterranean cobalt-teal and ivory courtyard ceramic tiles.' },
  { id: 'floor_carrara', category: 'floor', name: 'Carrara & Walnut Parquet', starCost: 16, previewHex: '#5C3A22', secondaryHex: '#F3EDE3', description: 'Checkered polished white marble paired with heritage walnut squares.' },

  // Countertop Marble Slab
  { id: 'counter_carrara', category: 'counter', name: 'Flour-Dusted Carrara', starCost: 0, previewHex: '#F5EFE6', description: 'Cool veined Italian white marble dusted softly with stone-milled flour.' },
  { id: 'counter_travertine', category: 'counter', name: 'Warm Honey Travertine', starCost: 7, previewHex: '#E8D2AE', description: 'Sun-baked sandstone travertine slab radiating golden morning warmth.' },
  { id: 'counter_slate', category: 'counter', name: 'Artisan Hearth Slate', starCost: 15, previewHex: '#464345', description: 'Dramatic velvety dark bakery stone that makes pale dough & flour pop.' },

  // Awning Fabric
  { id: 'awning_terracotta', category: 'awning', name: 'Terracotta Stripes', starCost: 0, previewHex: '#C44F31', description: 'Timeless sunlit terracotta and cream striped patisserie canvas awning.' },
  { id: 'awning_emerald', category: 'awning', name: 'Conservatory Emerald', starCost: 5, previewHex: '#2E6A4E', description: 'Botanical forest-green courtyard linen canopy.' },
  { id: 'awning_saffron', category: 'awning', name: 'Royal Saffron Gold', starCost: 12, previewHex: '#D99526', description: 'Radiant golden saffron woven linen awning.' },
];

export const POSTCARDS: PostcardDef[] = [
  {
    branchIndex: 0,
    branchId: 'village_oven',
    title: 'Sunlit Village Oven',
    subtitle: 'Postcard I · Cobblestone Hearth',
    image: './assets/postcards/village_oven.jpg',
    journalNote: 'Dawn mist still clings to the cobblestones when our first firebrick hearth crackles awake. Golden sourdough boules fill the arched window with warmth long before the village bell rings.',
  },
  {
    branchIndex: 1,
    branchId: 'harbor_patisserie',
    title: 'Harbor Patisserie',
    subtitle: 'Postcard II · Coastal Morning Breeze',
    image: './assets/postcards/harbor_patisserie.jpg',
    journalNote: 'Salt-kissed coastal sunlight streams through azure wooden shutters onto trays of caramelized kouign-amann and flaky croissants while calm turquoise sails drift past the limestone pier.',
  },
  {
    branchIndex: 2,
    branchId: 'alpine_timber',
    title: 'Alpine Timber Bakery',
    subtitle: 'Postcard III · Cedar Mountain Hearth',
    image: './assets/postcards/alpine_timber.jpg',
    journalNote: 'Carved cedar eaves shelter our roaring hearthstone chimney against crisp mountain snow, filling the valley trail with toasted rye, wildflower honey, and spiced cardamom aroma.',
  },
  {
    branchIndex: 3,
    branchId: 'courtyard_boulangerie',
    title: 'Courtyard Boulangerie',
    subtitle: 'Postcard IV · Olive-Tree Atrium',
    image: './assets/postcards/courtyard_boulangerie.jpg',
    journalNote: 'Beneath sun-drenched limestone arches flanked by clay olive urns, rosewater frangipane tarts and saffron layer cakes shimmer on honey-oak tables through the golden afternoon.',
  },
  {
    branchIndex: 4,
    branchId: 'grand_conservatory',
    title: 'Grand Conservatory Flagship',
    subtitle: 'Postcard V · Wrought-Brass Glasshouse',
    image: './assets/postcards/grand_conservatory.jpg',
    journalNote: 'The crowning glasshouse conservatory unites brushed antique brass arches, gleaming Carrara marble pillars, and botanical citrus groves around our finest halal masterwork pastries.',
  },
];
