import './ui/styles.css';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BakeryScene } from './engine/BakeryScene';
import { GameController, getCraftGestureForRecipe } from './game/GameController';
import { HudController } from './ui/HudController';
import { playDualSplashSequence } from './ui/SplashController';
import { adMobService } from './services/admob';
import { asmrAudio } from './audio/asmrAudio';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('bakery-canvas') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud-root') as HTMLElement;
  const modalRoot = document.getElementById('modal-root') as HTMLElement;
  const splashRoot = document.getElementById('splash-root') as HTMLElement;

  let scene!: BakeryScene;
  let hud!: HudController;

  const game = new GameController({
    onStateChanged: () => {
      if (hud) hud.renderHud();
      if (scene && game.save) {
        scene.syncUpgrades(game.save.upgrades);
        scene.syncCounterDough(game.save.activeRecipeId, game.doughShapeProgress, game.isWaitingForFirstServe());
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
      pendingOfflineReport = report;
    },
    onDaySummary: (report) => {
      hud?.showDaySummaryModal(report);
    },
    onPeelAction: (payload) => {
      scene?.playPeelTransfer(payload);
    },
    onSteamBurst: () => {
      scene?.triggerOvenSteamBurst();
    },
    onOrderDispatched: (recipeId, servedUid, isVan, vanDeparting) => {
      scene?.triggerOrderBoxWrap(recipeId, servedUid, isVan, vanDeparting);
      // Completing the first live served loaf finishes the hands-on 4-step tutorial cleanly!
      if (game.isHandsOnTutorialActive()) {
        game.completeOnboarding();
        hud?.showCallout({
          id: Date.now(),
          text: 'FIRST LOAF SERVED!',
          subtext: 'Pro Bakery Stations Unlocked',
          tone: 'perfect',
          anchor: 'top',
        });
        if (!game.save.removeAdsPurchased) {
          void adMobService.showSafeBanner();
        }
      }
    },
    onBranchChanged: (branch) => {
      scene?.applyBranchSkin(branch);
      scene?.requestShadowRefresh();
    },
    onThemeChanged: (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'dark' ? '#181A26' : '#F6ECDB');
      scene?.setTheme(theme);
      scene?.requestShadowRefresh();
    },
    onDecorChanged: (decor) => {
      scene?.applyWorkshopDecor(decor);
    },
    onDayProgressChanged: (progress01) => {
      scene?.setDayProgress(progress01);
      scene?.requestShadowRefresh();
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

  hud = new HudController(
    hudRoot,
    modalRoot,
    game,
    (rid) => scene.getPastryTemplate(rid),
    (isFullModalOpen) => scene.setPaused(isFullModalOpen),
    () => ({
      dough: scene.getCounterScreenAnchor(),
      oven: scene.getOvenScreenAnchor(),
      showcase: scene.getShowcaseScreenAnchor(),
    })
  );

  // Load 3D Blender GLB diorama + 80 pastries + 5 raw doughs + Cycles lightmaps in parallel behind Splash 1!
  // 3D rendering remains PAUSED until Dual Splashes finish so splashes never drop frames on mobile!
  const preloadPromise = Promise.all([game.init(), scene.loadAssets()]).then(() => {
    scene.syncUpgrades(game.save.upgrades);
    scene.applyBranchSkin(game.getCurrentBranch());
    scene.applyWorkshopDecor(game.save.decor);
    scene.setTheme(game.save.settings.theme);
    scene.syncCounterDough(game.save.activeRecipeId, game.doughShapeProgress, game.isWaitingForFirstServe());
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

  let appVisible = true;
  document.addEventListener('visibilitychange', () => {
    appVisible = document.visibilityState === 'visible';
    asmrAudio.handleVisibility(appVisible);
    if (!appVisible && game.save) {
      game.requestSave(true);
    }
  });

  if (Capacitor.isNativePlatform()) {
    CapApp.addListener('appStateChange', ({ isActive }) => {
      appVisible = isActive;
      asmrAudio.handleVisibility(isActive);
      if (!isActive && game.save) game.requestSave(true);
    });
    CapApp.addListener('backButton', () => {
      hud.closeModal();
    });
  }

  // 1. Play Dual Sequential Splashes at full 60 FPS (1. Crust & Crumb Emblem -> 2. F7 Developer Official Silent Video)
  await playDualSplashSequence(splashRoot, preloadPromise);

  // 2. Render first crisp 3D bakery frame immediately!
  scene.setPaused(false);
  scene.renderFrame(0.016);

  // 3. Hands-on 4-Step Interactive First Bake launches seamlessly with ZERO blocking popup & banner-free!
  if (game.isHandsOnTutorialActive()) {
    void adMobService.hideBanner();
    hud.renderHud();
  } else {
    if (!game.save.removeAdsPurchased) {
      void adMobService.showSafeBanner();
    }
    if (pendingOfflineReport) {
      hud.showOfflineModal(pendingOfflineReport);
      pendingOfflineReport = null;
    }
  }

  // 4. Single Unified 60 FPS Simulation + Three.js Render Loop (ZERO duplicate RAF loops!)
  let lastTs = performance.now();
  const unifiedLoop = (now: number) => {
    requestAnimationFrame(unifiedLoop);
    if (!appVisible) return;
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    game.update(dt);
    const activeDecks = game.getActiveDeckCount();
    const busyDecks = game.ovenDecks.slice(0, activeDecks).filter((d) => d.state !== 'empty');
    const anySweet = busyDecks.some((d) => d.state === 'baking' && d.progress >= d.sweetStart && d.progress <= d.sweetEnd);
    const activeStage: 1 | 2 | 3 | 4 =
      game.showcase.length > 0 && game.orders.length > 0
        ? 4
        : anySweet || (busyDecks.length > 0 && !game.isAnyDeckArriving())
          ? 3
          : game.doughShapeProgress >= 0.95 || game.isAnyDeckArriving()
            ? 2
            : 1;
    scene.syncCounterDough(game.save.activeRecipeId, game.doughShapeProgress, game.isWaitingForFirstServe());
    scene.syncOvenDecks(game.ovenDecks);
    scene.syncShowcase(game.showcase);
    scene.syncCafeBarState(game.save.activeDrinkId, game.drinkBrewing, Boolean(game.readyDrinkId));
    scene.setRushMode(game.rushSecondsLeft > 0);
    scene.setOvenSweetGlow(anySweet);
    scene.setActiveGuideStage(activeStage);
    scene.setVanPresent(game.hasVanOrder());
    scene.renderFrame(dt);

    const anyBusyDeck = busyDecks.length > 0;
    hud.updateLiveGauges(anyBusyDeck ? scene.getOvenDeckScreenPositions() : undefined);
  };
  requestAnimationFrame(unifiedLoop);
}

bootstrap().catch((err) => {
  console.error('[Crust & Crumb] Fatal bootstrap error:', err);
});
