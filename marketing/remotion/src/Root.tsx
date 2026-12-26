import React from 'react';
import { Composition, Still } from 'remotion';
import { FeatureGraphic } from './FeatureGraphic';
import { PLAYSTORE_SLIDES, PlayStoreScreenshot } from './PlayStoreScreenshots';
import { PromoTrailerPortrait } from './PromoTrailerPortrait';
import { PromoTrailerLandscape } from './PromoTrailerLandscape';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* 1. Official Google Play Feature Graphic Banner (1024 x 500) */}
      <Still id="FeatureGraphic" component={FeatureGraphic} width={1024} height={500} />

      {/* 2. All 8 Bespoke High-Hook Google Play Store Phone Screenshots (1080 x 1920) */}
      {PLAYSTORE_SLIDES.map((slide) => (
        <Still
          key={slide.id}
          id={slide.id}
          component={() => <PlayStoreScreenshot slide={slide} />}
          width={1080}
          height={1920}
        />
      ))}

      {/* 3. Flagship 24s Portrait 9:16 Promo Video (1080 x 1920 @ 30fps, Pure ASMR Foley) */}
      <Composition
        id="TrailerPortrait"
        component={PromoTrailerPortrait}
        durationInFrames={720}
        fps={30}
        width={1080}
        height={1920}
      />

      {/* 4. Flagship 24s Landscape 16:9 Promo Video (1920 x 1080 @ 30fps, Pure ASMR Foley) */}
      <Composition
        id="TrailerLandscape"
        component={PromoTrailerLandscape}
        durationInFrames={720}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
