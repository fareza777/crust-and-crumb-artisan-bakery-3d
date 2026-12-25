import './ui/styles.css';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { BakeryScene } from './engine/BakeryScene';
import { GameController, getCraftGestureForRecipe } from './game/GameController';
import { HudController } from './ui/HudController';
import { playDualSplashSequence } from './ui/SplashController';
import { asmrAudio } from './audio/asmrAudio';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('bakery-canvas') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud-root') as HTMLElement;
  const modalRoot = document.getElementById('modal-root') as HTMLElement;
  const splashRoot = document.getElementById('splash-root') as HTMLElement;

  // Dismiss native Android 12+ splash immediately so our dual sequential splashes take over cleanly
  if (Capacitor.isNativePlatform()) {
    SplashScreen.hide().catch(() => {});
  }

  let scene!: BakeryScene;
  let hud!: HudController;

  const game = new GameController({
    onStateChanged: () => {
      if (hud) hud.renderHud();
      if (scene && game.save) {
        scene.syncUpgrades(game.save.upgrades);
        scene.syncCounterDough(game.save.activeRecipeId, game.doughShapeProgress, true);
        scene.syncOvenDecks(game.ovenDecks);
        scene.syncShowcase(game.showcase);
        scene.setRushMode(game.rushSecondsLeft > 0);
        scene.setVanPresent(game.hasVanOrder());
      }
    },
    onFloatingCallout: (callout) => {
      if (!hud) return;
      let pt: { x: number; y: number } | undefined;
      if (scene) {
        if (callout.anchor === 'counter') pt = scene.getCounterScreenAnchor();
        else if (callout.anchor === 'oven') pt = scene.getOvenScreenAnchor();
        else if (callout.anchor === 'showcase') pt = scene.getShowcaseScreenAnchor();
      }
      hud.showCallout(callout, pt);
    },
    onOfflineEarnings: (report) => {
      // Queue until splash finishes
      pendingOfflineReport = report;
    },
    onDaySummary: (report) => {
      hud?.showDaySummaryModal(report);
    },
    onPeelAction: (dir, glazed) => {
      scene?.playPeelSlide(dir, glazed);
    },
    onSteamBurst: () => {
      scene?.triggerOvenSteamBurst();
    },
    onOrderDispatched: (recipeId, isVan, vanDeparting) => {
      scene?.triggerOrderBoxWrap(recipeId, isVan, vanDeparting);
    },
    onBranchChanged: (branch) => {
      scene?.applyBranchSkin(branch);
    },
    onThemeChanged: (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'dark' ? '#181A26' : '#FBF3E4');
      scene?.setTheme(theme);
    },
    onDecorChanged: (decor) => {
      scene?.applyWorkshopDecor(decor);
    },
    onDayProgressChanged: (progress01) => {
      scene?.setDayProgress(progress01);
    },
  });

  let pendingOfflineReport: Parameters<HudController['showOfflineModal']>[0] | null = null;

  scene = new BakeryScene(canvas, {
    onDoughDragProgress: (delta, worldPos, dragVec) => {
      asmrAudio.unlock();
      game.onDoughDrag(delta, dragVec);
      const gKind = getCraftGestureForRecipe(game.save.activeRecipeId).kind;
      scene.triggerFlourPuff(worldPos, gKind === 'drizzle' || gKind === 'pipe');
    },
    onOvenDeckTap: (deckIdx) => {
      asmrAudio.unlock();
      game.pullFromOven(deckIdx);
    },
    onShowcaseTap: () => {
      asmrAudio.unlock();
      game.dispatchOrder();
    },
    onDeliveryVanTap: () => {
      asmrAudio.unlock();
      const vanOrder = game.orders.find((o) => o.isVanOrder);
      game.dispatchOrder(vanOrder?.id);
    },
    onSlideToOvenGesture: () => {
      asmrAudio.unlock();
      game.slideDoughIntoOven();
    },
  });

  hud = new HudController(hudRoot, modalRoot, game, (rid) => scene.getPastryTemplate(rid));

  // Load 3D Blender GLB diorama + 80 pastries + 5 raw doughs + Cycles lightmaps + save state in parallel behind Splash 1!
  const preloadPromise = Promise.all([game.init(), scene.loadAssets()]).then(() => {
    scene.syncUpgrades(game.save.upgrades);
    scene.applyBranchSkin(game.getCurrentBranch());
    scene.applyWorkshopDecor(game.save.decor);
    scene.setTheme(game.save.settings.theme);
    scene.syncCounterDough(game.save.activeRecipeId, game.doughShapeProgress, true);
    scene.syncOvenDecks(game.ovenDecks);
    scene.syncShowcase(game.showcase);
    scene.syncCafeBarState(game.save.activeDrinkId, game.drinkBrewing, Boolean(game.readyDrinkId));
    scene.setVanPresent(game.hasVanOrder());
    hud.renderHud();
  });

  // Unlock ASMR audio cleanly on first touch anywhere
  const unlockOnce = () => {
    asmrAudio.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });

  // Safe background/resume handling for Android & Web
  document.addEventListener('visibilitychange', () => {
    const visible = document.visibilityState === 'visible';
    asmrAudio.handleVisibility(visible);
    if (!visible && game.save) {
      game.requestSave(true);
    }
  });

  if (Capacitor.isNativePlatform()) {
    CapApp.addListener('appStateChange', ({ isActive }) => {
      asmrAudio.handleVisibility(isActive);
      if (!isActive && game.save) game.requestSave(true);
    });
    CapApp.addListener('backButton', () => {
      hud.closeModal();
    });
  }

  // Play Dual Sequential Splashes: 1. Crust & Crumb Emblem -> 2. F7 Developer Official Silent Video
  await playDualSplashSequence(splashRoot, preloadPromise);

  // Show interactive onboarding on first launch, or Offline Bakery Earnings on returning launch
  if (!game.save.onboardingDone) {
    hud.showOnboardingIfNeeded();
  } else if (pendingOfflineReport) {
    hud.showOfflineModal(pendingOfflineReport);
    pendingOfflineReport = null;
  }

  // Main 60 FPS Simulation Tick synchronized with Three.js render loop
  let lastTs = performance.now();
  const simTick = (now: number) => {
    requestAnimationFrame(simTick);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    game.update(dt);
    scene.syncCounterDough(game.save.activeRecipeId, game.doughShapeProgress, true);
    scene.syncOvenDecks(game.ovenDecks);
    scene.syncCafeBarState(game.save.activeDrinkId, game.drinkBrewing, Boolean(game.readyDrinkId));
    scene.setRushMode(game.rushSecondsLeft > 0);
    scene.setVanPresent(game.hasVanOrder());
    hud.updateLiveGauges(scene.getOvenDeckScreenPositions());
  };
  requestAnimationFrame(simTick);
}

bootstrap().catch((err) => {
  console.error('[Crust & Crumb] Fatal bootstrap error:', err);
});
