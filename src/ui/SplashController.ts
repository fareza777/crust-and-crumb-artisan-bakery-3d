import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';

/**
 * Dual Sequential Splash Screen Controller (F7 Developer Global Standard):
 *  1. First Splash: "Crust & Crumb: Artisan Bakery 3D" sunlit bakery crest emblem (100% uncropped on all ratios!)
 *  2. Second Splash: Official "F7 Developer" brand splash using silent portrait video + official final-frame backdrop
 *     from G:\My Drive\F7 Developer - Content\F7 Brand (strictly silent per Prinsip Salaf).
 *
 * Keeps native Android splash locked until Splash 1 emblem is decoded -> ZERO gray/blank flash!
 * Runs BEFORE the 3D render loop starts so both splashes animate at silky 60 FPS on mid-range Android!
 */
export async function playDualSplashSequence(
  root: HTMLElement,
  preloadPromise: Promise<void>
): Promise<void> {
  root.classList.remove('hidden');

  // Pre-decode Splash 1 emblem image BEFORE hiding Android native splash -> zero blank frame!
  const emblemSrc = './assets/brand/splash_game_emblem.jpg';
  await preloadImage(emblemSrc);

  // ==================== SPLASH 1: CRUST & CRUMB GAME EMBLEM ====================
  root.innerHTML = `
    <div class="splash-layer game-splash" id="splash-game" style="opacity:1">
      <div class="splash-emblem-frame">
        <img src="${emblemSrc}" alt="Crust & Crumb: Artisan Bakery 3D" />
      </div>
      <div class="splash-game-footer">
        <div class="splash-bar-track"><div class="splash-bar-fill" id="splash-bar-fill"></div></div>
        <div class="splash-caption" id="splash-caption">Warming Brick Stone Oven...</div>
      </div>
      <div class="splash-skip-hint hidden" id="splash1-hint">Tap to continue</div>
    </div>
  `;

  // Now dismiss native Android 12+ splash smoothly with Splash 1 already painted on screen!
  if (Capacitor.isNativePlatform()) {
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    SplashScreen.hide({ fadeOutDuration: 180 }).catch(() => {});
  }

  const fillEl = root.querySelector('#splash-bar-fill') as HTMLElement | null;
  const captionEl = root.querySelector('#splash-caption') as HTMLElement | null;
  const hint1El = root.querySelector('#splash1-hint') as HTMLElement | null;

  let progress = 18;
  if (fillEl) fillEl.style.width = `${progress}%`;
  const progTimer = window.setInterval(() => {
    progress = Math.min(92, progress + 9);
    if (fillEl) fillEl.style.width = `${progress}%`;
  }, 190);

  let assetsReady = false;
  preloadPromise.finally(() => {
    assetsReady = true;
    clearInterval(progTimer);
    if (fillEl) fillEl.style.width = '100%';
    if (captionEl) captionEl.textContent = 'Freshly Baked & Ready!';
    if (hint1El) hint1El.classList.remove('hidden');
  });

  // Also warm-decode F7 poster image in background so Splash 2 has zero flash
  const f7PosterSrc = './assets/brand/f7_splash_portrait_final.png';
  void preloadImage(f7PosterSrc);

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const layer = root.querySelector('#splash-game') as HTMLElement;
    layer?.addEventListener('pointerdown', () => {
      if (assetsReady) finish();
    });
    // Guarantee minimum 2.0s clean showcase of Game Splash, then transition once assets are loaded
    window.setTimeout(() => {
      preloadPromise.finally(() => window.setTimeout(finish, 360));
    }, 2000);
  });

  // Smooth cross-fade out of Game Splash
  const gameSplash = root.querySelector('#splash-game') as HTMLElement | null;
  if (gameSplash) gameSplash.style.opacity = '0';
  await sleep(360);

  // ==================== SPLASH 2: F7 DEVELOPER OFFICIAL SILENT BRAND SPLASH ====================
  root.innerHTML = `
    <div class="splash-layer f7-splash" id="splash-f7" style="opacity:0">
      <img class="f7-poster-bg" src="${f7PosterSrc}" alt="F7 Developer" />
      <video
        id="f7-splash-video"
        muted
        playsinline
        webkit-playsinline
        preload="auto"
        poster="${f7PosterSrc}"
      >
        <source src="./assets/brand/f7_splash_portrait_silent.mp4" type="video/mp4" />
        <source src="./assets/brand/f7_splash_portrait_silent.webm" type="video/webm" />
      </video>
      <div class="splash-skip-hint">Tap to skip</div>
    </div>
  `;

  const f7Layer = root.querySelector('#splash-f7') as HTMLElement;
  const video = root.querySelector('#f7-splash-video') as HTMLVideoElement;
  video.muted = true;
  video.defaultMuted = true;

  requestAnimationFrame(() => {
    f7Layer.style.opacity = '1';
  });

  const f7ShownAt = performance.now();

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(safetyTimer);
      resolve();
    };

    // Allow manual tap-to-skip after 650ms so accidental double-taps from Splash 1 never skip F7 brand!
    f7Layer.addEventListener('pointerdown', () => {
      if (performance.now() - f7ShownAt > 650) finish();
    });

    video.addEventListener('ended', () => {
      // Hold final crisp F7 Developer crest briefly before fading into bakery!
      window.setTimeout(finish, 420);
    });

    video.addEventListener('error', () => {
      // Poster image is already beautifully visible behind <video>; hold 2.2s smoothly!
      video.style.display = 'none';
      window.setTimeout(finish, 2200);
    });

    // Official F7 Brand README: 4.0s ident + 5.2s safety ceiling
    const safetyTimer = window.setTimeout(finish, 5200);

    const playAttempt = video.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        // Autoplay blocked fallback: show crisp official F7 portrait poster cleanly for 2.2s
        video.style.display = 'none';
        window.setTimeout(finish, 2200);
      });
    }
  });

  f7Layer.style.opacity = '0';
  await sleep(360);
  root.innerHTML = '';
  root.classList.add('hidden');
}

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(resolve);
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}
