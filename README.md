# Crust & Crumb: Artisan Bakery 3D

**Flagship Android Portrait 3D Hypercasual Bakery Simulation Game** crafted by **F7 Developer** using **Blender 4.5 Cycles PBR/GI Lightmap Baking**, **Three.js (WebGL2)**, **Nano Banana 3 Custom Physical Craft UI & Icons**, and **Capacitor Android** (Google Play APK + AAB).

---

## Visual #1 Craft Pipeline

- **Blender 4.5 Modeling & Cycles Lightmap/AO Baking (`tools/blender/`):**
  - Full miniature sunlit artisan patisserie diorama (`public/assets/models/bakery_diorama.glb`) featuring honey-oak counters, flour-dusted Carrara marble pastry slab, multi-deck firebrick stone oven with glowing amber embers, wooden baker's peel, spiral planetary dough mixer, warm proofing cabinet, brass cooling racks, copper butter-glaze sprayer, curved-glass pastry showcase, ribbon-boxing chute, hanging antique brass lanterns, and a miniature vintage delivery van.
  - Real Cycles Soft Global Illumination Lightmap (`bakery_lightmap.png`) and Ambient Occlusion (`bakery_ao.png`) baked onto a dedicated `UVLightmap` (`TEXCOORD_1`) atlas.
  - **60 Distinct Sculpted 3D Halal Pastries & Breads** (`public/assets/models/pastries_pack.glb`) plus a custom interactive **Hero Dough Mesh** (`public/assets/models/hero_dough.glb`) with dome-height and baker's slash vertex attributes.
- **Three.js Real-Time Tactile Shaders (`src/engine/`):**
  - **Live Oven Rise & Maillard Browning Shader (`OvenBakeShader.ts`):** Raw pale dough visibly puffs upward, expands, cracks along player-scored diagonal slashes, and transitions across physical Maillard browning colors from pale cream to honey to glossy golden-brown crust.
  - **Pooled WebGL2 Particle VFX (`BakeryParticles.ts`):** Floating sunlit flour dust motes catching diagonal window sunbeams, flour puffs on dough knead/score, curling steam rising off fresh loaves, butter-glaze sparkle sweeps, and golden wheat confetti.
- **100% Custom Physical Bakery Craft GUI & 60 Bespoke Painted Icons (`public/assets/ui/`, `public/assets/icons/`):**
  - Zero generic UI templates and zero third-party icon packs. Every wood header plaque, brass coin pill, scalloped parchment order ticket, caramelized wood button, embossed brass analog oven-timer dial + animated needle, walnut bottom dock, wax seal, 16 custom UI icons, 60 bespoke halal pastry icons, Adaptive App Icon, and Splash Emblem were custom-generated with Nano Banana 3 and alpha-processed via `tools/assets/slice_assets.py`.

---

## Gameplay Loop & Progression

- **0-Second 1-Finger Hook:** Drag 1 finger across dough on the marble slab to shape & score -> slide into the glowing brick stone oven -> watch it rise and brown live -> pull at the **Golden-Crust Sweet Spot** -> pop into the glass showcase -> tap scalloped order tickets & Express Delivery Vans to ribbon-wrap boxes.
- **60 Halal Recipes across 6 Tiers:** Rustic Breads, Flaky Viennoiserie, Honey & Date Pastries, Cream & Pistachio Tarts, Layered Celebration Cakes, and Master Artisan Specialties.
- **7 Tactile 3D Station Upgrades:** Multi-Deck Stone Oven (1–4 decks), Planetary Dough Mixer, Warm Proofing Cabinet, Butter-Glaze Sprayer, Refrigerated Glass Showcase, Automated Ribbon-Boxing Chute, and Express Delivery Window & Van.
- **Morning Sun Rush Combo Loop:** Chain Perfect Golden-Crust bakes for a zero-burn golden crumb multiplier.
- **5 Expandable Franchise Bakery Branches:** *Sunlit Village Oven -> Harbor Patisserie -> Alpine Timber Bakery -> Courtyard Boulangerie -> Grand Conservatory Flagship*, each dynamically re-skinning the 3D bakery architecture.
- **Deterministic VIP Catering Contracts & Daily Bake Challenges:** 100% skill- and upgrade-driven rewards with zero gambling or paid gacha.

---

## Strict Principles & F7 Developer Global Standards

- **Prinsip Salaf:** 100% halal artisan bakery items, tools, ovens, and delivery vans. Strictly zero humans, animals, faces/eyes, alcohol ingredients, gambling/gacha, or musical instruments. Audio is 100% procedural Web Audio **ASMR Bakery Foley & Cozy Ambient** (`src/audio/asmrAudio.ts`).
- **Dual Sequential Splash Screens:**
  1. *Crust & Crumb: Artisan Bakery 3D* sunlit bakery emblem splash.
  2. Official *F7 Developer* silent brand ident (`public/assets/brand/f7_splash_portrait_silent.mp4`).
- **UI/UX:** Default English, default **Light Mode** (*Sunlit Morning Patisserie*) with cozy **Dark Mode** (*Candle-Lantern Twilight Bakery*) toggle in Settings, clear typography, and `text-align: justify` across onboarding, recipe lore, branch lore, privacy policy, and About F7 Developer.
- **Mandatory Features:** Interactive Onboarding, Adaptive App Icon, Settings (Theme, SFX/Ambient toggles, Haptics, Restore Purchases, Privacy Policy), About, Google Play In-App Review (Rate), Android Share Sheet, 18 Achievements, 7-Day Daily Rewards, Offline Bakery Earnings (with optional 2x Rewarded Ad), and Crash-Safe Versioned Auto-Save.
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
blender --factory-startup --background --python tools/blender/build_pastries_60.py -- dough
blender --factory-startup --background --python tools/blender/build_pastries_60.py -- pastries
python tools/assets/slice_assets.py
```

---

Crafted with care by **F7 Developer**.
