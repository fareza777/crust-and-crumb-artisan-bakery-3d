# Crust & Crumb: Artisan Bakery 3D (v2.0)

**Flagship Android Portrait 3D Hypercasual Bakery Simulation Game** crafted by **F7 Developer** using **Blender 4.5 Cycles PBR/GI Lightmap Baking**, **Three.js (WebGL2)**, **Nano Banana 3 Custom Physical Craft UI, Icons & Postcards**, and **Capacitor Android** (Google Play APK + AAB).

---

## Visual #1 Craft Pipeline

- **Blender 4.5 Modeling & Cycles Lightmap/AO Baking (`tools/blender/`):**
  - Full miniature sunlit artisan patisserie diorama (`public/assets/models/bakery_diorama.glb`) featuring honey-oak counters, flour-dusted Carrara marble pastry slab, multi-deck firebrick stone oven with glowing charred-oak ember logs and GLSL heat-shimmer, wooden baker's peel, spiral planetary dough mixer, warm proofing cabinet, slanted crystal showcase with under-shelf LED lighting, fluted brass trays & white lace paper doilies, halal brass espresso bar, mechanical clockwork press & brass peel rail, hanging antique brass lanterns, living sunlit outside street backdrop with drifting clouds/stars & warm antique streetlamp, and a miniature vintage delivery van.
  - Real Cycles Soft Global Illumination Lightmap (`bakery_lightmap.png`) and Ambient Occlusion (`bakery_ao.png`) baked onto a dedicated `UVLightmap` (`TEXCOORD_1`) atlas.
  - **80 Distinct Sculpted 3D Halal Pastries & Breads** (`public/assets/models/pastries_pack.glb`) plus **5 Sculpted Interactive Raw Dough Meshes** (`public/assets/models/raw_dough_shapes.glb`) for live scoring, rolling, twisting, piping, and drizzling.
- **Three.js Real-Time Tactile Shaders & 360° Studio Viewer (`src/engine/`):**
  - **Live Oven Rise & Maillard Browning Shader (`OvenBakeShader.ts`):** Raw pale dough visibly puffs upward, expands (`+22%` extra rise when proofed!), cracks along deeper player-scored slashes, pops live 3D micro-garnish toppings onto the marble dough, and transitions smoothly through physical Maillard browning colors to glossy butter-glaze and artisan steam-crust sheen.
  - **World-Space Triplanar Firebrick Masonry & Custom Warm Bakery PMREM IBL:** Crisp mortar & arch soot shading plus glare-free warm studio reflections.
  - **360° Interactive 3D Pastry Studio Turntable (`PastryTurntable.ts`):** Inspect any unlocked pastry in real 3D on a fluted brass & Carrara marble rotating pedestal directly from the Artisan Ledger.
  - **Pooled WebGL2 Particle VFX (`BakeryParticles.ts`):** Floating sunlit flour dust motes catching diagonal window sunbeams, flour puffs on knead/score, curling chimney & oven steam, café carafe wisps, butter-glaze sparkle sweeps, and golden wheat confetti.
- **100% Custom Physical Bakery Craft GUI, 80 Pastry Icons, 12 Halal Drink Icons & 5 Postcards (`public/assets/ui/`, `public/assets/icons/`, `public/assets/postcards/`):**
  - Zero generic UI templates and zero third-party icon packs. Every wood header plaque, brass coin pill, scalloped parchment order ticket, caramelized wood button, embossed brass analog oven-timer dial + animated needle, walnut bottom dock, wax seal, 20 custom UI icons, 80 bespoke halal pastry icons, 12 halal craft drink icons, 5 watercolor architectural branch postcards, Adaptive App Icon, and Splash Emblem were custom-crafted via Nano Banana 3 & Blender 4.5 Cycles.

---

## Deep Tactile Gameplay Loop & Content (v2.0)

- **0-Second 1-Finger Hook:** Drag 1 finger across dough on the marble slab using tier-specific bakery gestures (*Slash*, *Roll*, *Twist*, *Pipe*, *Drizzle*) -> optionally rest dough in the **Warm Proofing Cabinet** (`+40%` oven rise & `+30%` value) -> match the **2-Mode Oven Temperature** (`240°C Crisp` vs `180°C Gentle`, `+20%` ideal match) -> pull at the **Golden-Crust Sweet Spot** (with Steam Vent `+20%` crust sheen) -> display on brass trays & lace doilies -> serve single orders, **VIP 3-in-1 Artisan Assortment Hampers (`2.5x`)**, Express Delivery Vans, and **+50% Halal Café Pairing Drinks**.
- **80 100% Halal Recipes across 8 Tiers:** Rustic Breads, Flaky Viennoiserie, Honey & Date Pastries, Cream & Pistachio Tarts, Layered Celebration Cakes, Master Artisan Specialties, **Tier 7 Heritage & Eid Bakebook**, and **Tier 8 Autumn Orchard & Spice**.
- **12 100% Halal Craft Drinks (`Halal Café Pairing Bar`):** Cardamom Arabic Qahwa, Single-Origin Espresso, Honey Oat Cortado, Pistachio Cream Latte, Moroccan Mint Tea, Saffron Karak Chai, Date Caramel Macchiato, Matcha Oat Velvet, Rosewater Cold Brew, Ginger Honey Infusion, Spiced Cacao Mocha, and Turkish Sand Coffee.
- **9 Tactile 3D Station Upgrades:** Multi-Deck Stone Oven (1–4 decks), Planetary Dough Mixer, Warm Proofing Cabinet, Butter-Glaze Sprayer, Refrigerated Glass Showcase, Automated Ribbon-Boxing Chute, Express Delivery Window & Van, plus 2 pure-mechanical **Clockwork Dough Press** & **Mechanical Brass Peel Rail** upgrades (strictly zero humans/robots per Prinsip Salaf).
- **Workshop Interior Decor Customizer (100% Deterministic Star Unlocks, Zero Gacha):** Swap real 3D Metalware (*Antique Brass, Burnished Hearth Copper, Conservatory Rose-Gold*), Floor Tiles, Marble Countertop Slabs, and Striped Awnings live in the diorama.
- **Bakery Scrapbook & Hall of Hearth Records:** Collect watercolor architectural postcards for all 5 franchise branches (*Sunlit Village Oven -> Harbor Patisserie -> Alpine Timber Bakery -> Courtyard Boulangerie -> Grand Conservatory Flagship*) and track personal best coin runs, max combos, and fastest service records per branch.

---

## Strict Principles & F7 Developer Global Standards

- **Prinsip Salaf:** 100% halal artisan bakery goods, non-alcoholic craft drinks, tools, mechanical stations, ovens, and delivery vans. Strictly zero humans, animals, faces/eyes, alcohol ingredients, gambling/gacha, or musical instruments. Audio is 100% procedural Web Audio **ASMR Bakery Foley & Cozy Ambient** (`src/audio/asmrAudio.ts`).
- **Dual Sequential Splash Screens:**
  1. *Crust & Crumb: Artisan Bakery 3D* sunlit bakery emblem splash.
  2. Official *F7 Developer* silent brand ident (`public/assets/brand/f7_splash_portrait_silent.mp4`).
- **UI/UX & Bilingual Support:** Default **English** (with instant **Bahasa Indonesia** toggle in Settings), default **Light Mode** (*Sunlit Morning Patisserie*) with cozy **Dark Mode** (*Candle-Lantern Twilight Bakery*), clear typography, and `text-align: justify` across onboarding, recipe lore, branch postcards, privacy policy, and About F7 Developer.
- **Mandatory Features:** Interactive Onboarding, Adaptive App Icon, Settings (Theme, Language EN/ID, SFX/Ambient toggles, Haptics, Restore Purchases, Privacy Policy), About, Google Play In-App Review (Rate), Android Share Sheet, 18 Achievements, 7-Day Daily Rewards, Offline Bakery Earnings (with optional 2x Rewarded Ad), and Crash-Safe Versioned Auto-Save.
- **Monetization:** Policy-compliant Google AdMob (centralized `AD_CONFIG` in `src/services/admob.ts` with safe-area banner clearance, natural-break interstitials with cooldown, and 100% opt-in rewarded boosts) plus non-consumable **Remove Ads IAP at USD 4.99** (`remove_ads_forever`) powered by Google Play Billing Library 7.1.1.

---

## Development & Android Build

```bash
# Install dependencies
npm install

# Run local web dev server
npm run dev

# Type-check & build production web bundle
npm run build

# Sync web assets into Android Capacitor project
npx cap sync android

# Build Android Debug APK, Release APK, and Google Play AAB
cd android
./gradlew assembleDebug assembleRelease bundleRelease
```

### Regenerating 3D Assets (Optional, requires Blender 4.5 + Python Pillow)
```bash
blender --background --python tools/blender/build_bakery_diorama.py
blender --factory-startup --background --python tools/blender/build_raw_dough_shapes.py
blender --factory-startup --background --python tools/blender/build_pastries_60.py -- pastries
blender --factory-startup --background --python tools/blender/render_v2_cycles_art.py
python tools/assets/slice_assets.py
python tools/assets/slice_v2_assets.py
```

---

Crafted with care by **F7 Developer**.
