/**
 * Dual Sequential Splash Screen Controller (F7 Developer Global Standard):
 *  1. First Splash: "Crust & Crumb: Artisan Bakery 3D" sunlit bakery crest emblem
 *  2. Second Splash: Official "F7 Developer" brand splash using silent portrait video + final frame fallback
 *     from G:\My Drive\F7 Developer - Content\F7 Brand (strictly silent per Prinsip Salaf).
 */
export async function playDualSplashSequence(
  root: HTMLElement,
  preloadPromise: Promise<void>
): Promise<void> {
  root.classList.remove('hidden');

  // ==================== SPLASH 1: CRUST & CRUMB GAME EMBLEM ====================
  root.innerHTML = `
    <div class="splash-layer game-splash" id="splash-game">
      <img src="./assets/brand/splash_game_emblem.jpg" alt="Crust & Crumb: Artisan Bakery 3D" />
      <div class="splash-game-footer">
        <div class="splash-bar-track"><div class="splash-bar-fill" id="splash-bar-fill"></div></div>
        <div class="splash-caption" id="splash-caption">Warming the Brick Stone Oven...</div>
      </div>
      <div class="splash-skip-hint">Tap to continue</div>
    </div>
  `;

  const fillEl = root.querySelector('#splash-bar-fill') as HTMLElement | null;
  const captionEl = root.querySelector('#splash-caption') as HTMLElement | null;

  let progress = 15;
  if (fillEl) fillEl.style.width = `${progress}%`;
  const progTimer = window.setInterval(() => {
    progress = Math.min(92, progress + 12);
    if (fillEl) fillEl.style.width = `${progress}%`;
  }, 220);

  let assetsReady = false;
  preloadPromise.finally(() => {
    assetsReady = true;
    clearInterval(progTimer);
    if (fillEl) fillEl.style.width = '100%';
    if (captionEl) captionEl.textContent = 'Freshly Baked & Ready!';
  });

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
    // Hold game splash cleanly for 2.1s (and wait for 3D GLB assets if still loading)
    window.setTimeout(() => {
      preloadPromise.finally(() => window.setTimeout(finish, 260));
    }, 1850);
  });

  // Fade out Game Splash smoothly
  const gameSplash = root.querySelector('#splash-game') as HTMLElement | null;
  if (gameSplash) gameSplash.style.opacity = '0';
  await sleep(340);

  // ==================== SPLASH 2: F7 DEVELOPER OFFICIAL SILENT BRAND SPLASH ====================
  root.innerHTML = `
    <div class="splash-layer f7-splash" id="splash-f7" style="opacity:0">
      <video
        id="f7-splash-video"
        muted
        playsinline
        autoplay
        preload="auto"
        poster="./assets/brand/f7_splash_portrait_final.png"
      >
        <source src="./assets/brand/f7_splash_portrait_silent.mp4" type="video/mp4" />
        <source src="./assets/brand/f7_splash_portrait_silent.webm" type="video/webm" />
      </video>
      <div class="splash-skip-hint">Tap to skip</div>
    </div>
  `;

  const f7Layer = root.querySelector('#splash-f7') as HTMLElement;
  const video = root.querySelector('#f7-splash-video') as HTMLVideoElement;

  requestAnimationFrame(() => {
    f7Layer.style.opacity = '1';
  });

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(safetyTimer);
      resolve();
    };

    f7Layer.addEventListener('pointerdown', finish);
    video.addEventListener('ended', () => window.setTimeout(finish, 280));
    video.addEventListener('error', () => window.setTimeout(finish, 1400));

    // Official F7 Brand README: 4.0s ident + 5.0s safety timeout!
    const safetyTimer = window.setTimeout(finish, 4800);

    const playAttempt = video.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        // Fallback smoothly to static official portrait poster frame if autoplay blocked
        window.setTimeout(finish, 1600);
      });
    }
  });

  f7Layer.style.opacity = '0';
  await sleep(380);
  root.innerHTML = '';
  root.classList.add('hidden');
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}
