import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {
  F7BrandPill,
  FONTS,
  FloatingPastryProp,
  GooglePlayBadge,
  KineticSwipeArrow,
  PhoneFrame,
  PillBadge,
  SparkleField,
  SunburstRays,
  displayTitleStyle,
  goldTitleStyle,
} from './components/DesignTokens';

/**
 * 24-second (720 frames @ 30fps) Flagship Widescreen 16:9 (1920x1080) Remotion Promo Trailer
 * for Google Play Store Main Video & YouTube — dedicated split-stage editorial layout!
 * Audio: 100% Pure Bakery ASMR Foley (ZERO music / ZERO musical instruments — Prinsip Salaf!)
 */
export const PromoTrailerLandscape: React.FC = () => {
  const frame = useCurrentFrame();
  const rayRot = frame * 0.28;

  return (
    <AbsoluteFill style={{ background: '#261106', overflow: 'hidden' }}>
      <Audio src={staticFile('audio/bakery_asmr_trailer.wav')} volume={1} />

      {/* SCENE 1 (0..82): Widescreen Sunlit Panorama Hook */}
      <Sequence from={0} durationInFrames={82}>
        <HookIntroLandscape rayRot={rayRot} />
      </Sequence>

      {/* SCENE 2-4 (78..448): True 16:9 Split Stage — Massive Kinetic Copy Left + Real Live 3D Gameplay Phone Right! */}
      <Sequence from={78} durationInFrames={370}>
        <LiveGameplayLandscape rayRot={rayRot} />
      </Sequence>

      {/* SCENE 5 (444..558): 80+ Halal Pastries Widescreen Showcase */}
      <Sequence from={444} durationInFrames={114}>
        <PastriesLandscape rayRot={rayRot} />
      </Sequence>

      {/* SCENE 6 (555..639): Day & Twilight Dual-Phone Split */}
      <Sequence from={555} durationInFrames={84}>
        <DayTwilightLandscape rayRot={rayRot} />
      </Sequence>

      {/* SCENE 7 (636..720): Widescreen Google Play + F7 Developer Grand Finale */}
      <Sequence from={636} durationInFrames={84}>
        <EndCardLandscape rayRot={rayRot} />
      </Sequence>
    </AbsoluteFill>
  );
};

const HookIntroLandscape: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const bgScale = interpolate(frame, [0, 82], [1.14, 1.03]);
  const iconPop = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 11, stiffness: 150 } });
  const t1 = spring({ frame: Math.max(0, frame - 12), fps, config: { damping: 12, stiffness: 165 } });
  const t2 = spring({ frame: Math.max(0, frame - 26), fps, config: { damping: 11, stiffness: 160 } });
  const flashOut = interpolate(frame, [68, 82], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ background: '#261106' }}>
      <Img
        src={staticFile('art/feature_bg.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${bgScale})`,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(95deg, rgba(32, 13, 4, 0.94) 0%, rgba(44, 19, 6, 0.78) 44%, rgba(36, 15, 5, 0.25) 75%, rgba(28, 12, 4, 0.35) 100%)',
        }}
      />
      <SunburstRays opacity={0.22} color="#FFE488" rotateDeg={rayRot} centerY="50%" />
      <SparkleField count={32} seed={15} />

      <div
        style={{
          position: 'absolute',
          left: 110,
          top: 0,
          bottom: 0,
          width: 960,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 18,
          zIndex: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, transform: `scale(${iconPop})`, transformOrigin: 'left center' }}>
          <Img
            src={staticFile('art/app_icon.png')}
            style={{
              width: 128,
              height: 128,
              borderRadius: 30,
              border: '4px solid #FFE074',
              boxShadow: '0 18px 40px rgba(0,0,0,0.65)',
            }}
          />
          <PillBadge text="100% HALAL · PURE 3D BAKERY ASMR" fontSize={22} />
        </div>

        <div
          style={{
            ...displayTitleStyle,
            fontSize: 118,
            transform: `translateX(${(1 - t1) * -90}px)`,
            opacity: t1,
          }}
        >
          FEEL THE CRUST.
        </div>
        <div
          style={{
            ...goldTitleStyle,
            fontSize: 124,
            marginTop: -12,
            transform: `translateX(${(1 - t2) * -100}px)`,
            opacity: t2,
          }}
        >
          BAKE IT GOLDEN!
        </div>

        <div
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 30,
            letterSpacing: '0.18em',
            color: '#FFF2CE',
            textTransform: 'uppercase',
            opacity: t2,
          }}
        >
          CRUST &amp; CRUMB: ARTISAN BAKERY 3D
        </div>
      </div>

      <AbsoluteFill style={{ background: '#FFF2C8', opacity: flashOut }} />
    </AbsoluteFill>
  );
};

const LiveGameplayLandscape: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();

  const beat = f < 116 ? 0 : f < 252 ? 1 : 2;
  const beatFrame = beat === 0 ? f : beat === 1 ? f - 116 : f - 252;
  const titlePop = spring({ frame: beatFrame, fps, config: { damping: 12, stiffness: 160 } });
  const phonePop = spring({ frame: f, fps, config: { damping: 14, stiffness: 110 } });

  const beatCopy = [
    {
      pill: 'STEP 1 · 1-FINGER ARTISAN CRAFT',
      top: 'SCORE & SHAPE',
      gold: 'REAL 3D DOUGH!',
      sub: 'Slash crisp baker’s ears on flour-dusted Calacatta marble',
      tag: 'SWIPE TO SCORE!',
    },
    {
      pill: 'STEP 2 · TRUE PHYSICAL TRANSFER',
      top: 'SLIDE INTO A',
      gold: 'BRICK HEARTH!',
      sub: 'Wooden peel carries your dough straight into wood-fired stone',
      tag: 'LIVE 3D OVEN SPRING!',
    },
    {
      pill: 'STEP 3 · GOLDEN SWEET SPOT',
      top: 'NAIL THE',
      gold: 'GOLDEN PEAK!',
      sub: 'Pull steaming golden loaves into luxury ribbon-wrapped gift boxes',
      tag: '3x GOLDEN RUSH!',
    },
  ][beat];

  const bgGrad =
    beat === 0
      ? 'linear-gradient(125deg, #4B230E 0%, #99501D 52%, #D98B32 100%)'
      : beat === 1
        ? 'linear-gradient(125deg, #431507 0%, #A93E14 52%, #E47624 100%)'
        : 'linear-gradient(125deg, #542806 0%, #BA6E12 52%, #F2BA3A 100%)';

  const dialPop = beat === 2 ? spring({ frame: Math.max(0, beatFrame - 8), fps, config: { damping: 10, stiffness: 165 } }) : 0;
  const needleDeg = interpolate(beatFrame, [0, 48], [-110, 56], { extrapolateRight: 'clamp' });
  const flashIn = interpolate(f, [0, 10], [1, 0], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ background: bgGrad }}>
      <Img
        src={staticFile('art/feature_bg_blur.jpg')}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.18 }}
      />
      <SunburstRays opacity={0.22} color="#FFF0A8" rotateDeg={rayRot} centerY="50%" />
      <SparkleField count={28} seed={beat + 31} />

      {/* LEFT EDITORIAL COLUMN: Bold Kinetic Hook Copy + Animated Visual Proof */}
      <div
        style={{
          position: 'absolute',
          left: 100,
          top: 0,
          bottom: 0,
          width: 980,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'flex-start',
          zIndex: 12,
          transform: `translateX(${(1 - titlePop) * -70}px)`,
          opacity: titlePop,
        }}
      >
        <PillBadge text={beatCopy.pill} fontSize={23} />
        <div style={{ ...displayTitleStyle, fontSize: 94, marginTop: 20 }}>{beatCopy.top}</div>
        <div style={{ ...goldTitleStyle, fontSize: 100, marginTop: 4 }}>{beatCopy.gold}</div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 700,
            fontSize: 32,
            color: '#FFF6E2',
            marginTop: 20,
            maxWidth: 840,
            lineHeight: 1.3,
            textShadow: '0 3px 14px rgba(24, 10, 3, 0.7)',
          }}
        >
          {beatCopy.sub}
        </div>

        {/* Highlight kinetic action row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 26, marginTop: 36 }}>
          <div
            style={{
              padding: '16px 32px',
              borderRadius: 24,
              background: 'linear-gradient(180deg, #FFE268, #C97614)',
              border: '4px solid #FFF9D4',
              boxShadow: '0 16px 36px rgba(0,0,0,0.52)',
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 34,
              color: '#3A1706',
            }}
          >
            {beatCopy.tag}
          </div>

          {beat === 2 && (
            <div
              style={{
                width: 170,
                height: 170,
                position: 'relative',
                transform: `scale(${dialPop})`,
                filter: 'drop-shadow(0 14px 26px rgba(0,0,0,0.62))',
              }}
            >
              <Img src={staticFile('art/oven_timer_dial.png')} style={{ width: '100%', height: '100%' }} />
              <Img
                src={staticFile('art/oven_timer_needle.png')}
                style={{ position: 'absolute', left: '18%', top: '18%', width: '64%', height: '64%', transform: `rotate(${needleDeg}deg)` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* RIGHT HERO STAGE: Tilted Flagship Smartphone Playing REAL Live 3D Gameplay! */}
      <div
        style={{
          position: 'absolute',
          right: 170,
          top: '50%',
          transform: `translateY(-50%) translateX(${(1 - phonePop) * 180}px)`,
          zIndex: 8,
        }}
      >
        <PhoneFrame width={485} height={970} rotateZ={beat === 0 ? -3.2 : beat === 1 ? 2.6 : 0}>
          <OffthreadVideo
            src={staticFile('captures/gameplay_live.mp4')}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </PhoneFrame>
      </div>

      {beat === 0 && (
        <>
          <KineticSwipeArrow x={1500} y={640} scale={1.15} rotate={-22} />
          <FloatingPastryProp src="art/p_country_sourdough.png" size={240} x={1150} y={860} rotate={-14} delay={6} />
          <FloatingPastryProp src="art/p_butter_croissant.png" size={220} x={1790} y={240} rotate={16} delay={12} />
        </>
      )}
      {beat === 1 && (
        <>
          <FloatingPastryProp src="art/p_artisan_baguette.png" size={235} x={1150} y={840} rotate={-22} delay={122} />
          <FloatingPastryProp src="art/p_braided_challah.png" size={220} x={1790} y={810} rotate={14} delay={128} />
        </>
      )}
      {beat === 2 && (
        <>
          <FloatingPastryProp src="art/p_cinnamon_swirl.png" size={235} x={1160} y={845} rotate={-12} delay={258} />
          <FloatingPastryProp src="art/p_pistachio_tart.png" size={225} x={1790} y={240} rotate={14} delay={262} />
        </>
      )}

      <AbsoluteFill style={{ background: '#FFF2C8', opacity: flashIn, pointerEvents: 'none' }} />
    </AbsoluteFill>
  );
};

const PastriesLandscape: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 12, stiffness: 150 } });

  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 68% 50%, #753D18 0%, #2B1306 72%, #170802 100%)' }}>
      <SunburstRays opacity={0.26} color="#FFE280" rotateDeg={rayRot} centerY="50%" />
      <SparkleField count={32} seed={55} />

      <div
        style={{
          position: 'absolute',
          left: 100,
          top: 0,
          bottom: 0,
          width: 860,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'flex-start',
          zIndex: 14,
          transform: `scale(${0.86 + 0.14 * pop})`,
          opacity: pop,
        }}
      >
        <PillBadge text="8 ARTISAN TIERS · 100% HALAL" fontSize={23} />
        <div style={{ ...displayTitleStyle, fontSize: 104, marginTop: 22 }}>UNLOCK &amp; BAKE</div>
        <div style={{ ...goldTitleStyle, fontSize: 116, marginTop: 4 }}>80+ PASTRIES!</div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 700,
            fontSize: 30,
            color: '#FFF5DC',
            marginTop: 18,
            lineHeight: 1.32,
          }}
        >
          Sourdough boules, flaky croissants, honey baklava, pistachio tarts, celebration cakes &amp; 360° 3D Studio inspection!
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 30 }}>
          <PillBadge text="ZERO ALCOHOL" fontSize={20} bg="linear-gradient(180deg, #3D9446, #205B28)" border="#C4F8AE" />
          <PillBadge text="ZERO GACHA" fontSize={20} />
        </div>
      </div>

      {/* Right Studio Hero Medallion + Orbiting 3D Pastries */}
      <div
        style={{
          position: 'absolute',
          right: 140,
          top: '50%',
          transform: `translateY(-50%) scale(${pop})`,
          width: 720,
          height: 720,
          borderRadius: 68,
          overflow: 'hidden',
          border: '6px solid #F7C948',
          boxShadow: '0 32px 70px rgba(0,0,0,0.75)',
          zIndex: 6,
        }}
      >
        <Img src={staticFile('art/hero_pastries.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>

      <FloatingPastryProp src="art/p_butter_croissant.png" size={220} x={1050} y={190} rotate={-16} delay={6} />
      <FloatingPastryProp src="art/p_pistachio_tart.png" size={220} x={1810} y={200} rotate={15} delay={12} />
      <FloatingPastryProp src="art/p_kunafa_nest.png" size={225} x={1055} y={870} rotate={-10} delay={16} />
      <FloatingPastryProp src="art/p_saffron_milk_cake.png" size={225} x={1805} y={880} rotate={14} delay={20} />
    </AbsoluteFill>
  );
};

const DayTwilightLandscape: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 13, stiffness: 140 } });

  return (
    <AbsoluteFill style={{ background: 'linear-gradient(125deg, #C87B28 0%, #8E4A1C 48%, #1C2342 52%, #0D1122 100%)' }}>
      <SunburstRays opacity={0.18} color="#FFE490" rotateDeg={rayRot} centerY="50%" />
      <SparkleField count={30} seed={81} />

      <div
        style={{
          position: 'absolute',
          left: 95,
          top: 0,
          bottom: 0,
          width: 780,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'flex-start',
          zIndex: 14,
          transform: `scale(${0.86 + 0.14 * pop})`,
        }}
      >
        <PillBadge text="5 DREAM BAKERIES · 12 HALAL DRINKS" fontSize={21} />
        <div style={{ ...displayTitleStyle, fontSize: 98, marginTop: 22 }}>SUNLIT DAY &amp;</div>
        <div style={{ ...goldTitleStyle, fontSize: 104, marginTop: 4 }}>COZY TWILIGHT!</div>
        <div style={{ marginTop: 28 }}>
          <PillBadge text="PURE BAKERY ASMR · ZERO MUSIC" fontSize={23} bg="linear-gradient(180deg, #D98622, #8B440E)" />
        </div>
      </div>

      {/* Dual Angled Light + Dark Mode Smartphones Side-by-Side */}
      <div style={{ position: 'absolute', right: 470, top: 82, transform: `translateY(${(1 - pop) * 140}px)`, zIndex: 6 }}>
        <PhoneFrame width={430} height={860} rotateZ={-5.5}>
          <Img src={staticFile('captures/cap_05_full_light.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </PhoneFrame>
      </div>
      <div style={{ position: 'absolute', right: 95, top: 145, transform: `translateY(${(1 - pop) * -140}px)`, zIndex: 8 }}>
        <PhoneFrame width={430} height={860} rotateZ={5.5}>
          <Img src={staticFile('captures/cap_09_dark_mode.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </PhoneFrame>
      </div>
    </AbsoluteFill>
  );
};

const EndCardLandscape: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const iconPop = spring({ frame: f, fps, config: { damping: 11, stiffness: 145 } });
  const titlePop = spring({ frame: Math.max(0, f - 10), fps, config: { damping: 12, stiffness: 145 } });
  const ctaPop = spring({ frame: Math.max(0, f - 20), fps, config: { damping: 11, stiffness: 155 } });
  const pulse = 1 + Math.sin(f * 0.22) * 0.035;

  return (
    <AbsoluteFill style={{ background: '#1F0E05' }}>
      <Img
        src={staticFile('art/feature_bg_blur.jpg')}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.36 }}
      />
      <AbsoluteFill
        style={{
          background: 'radial-gradient(circle at 50% 50%, rgba(128, 62, 16, 0.52) 0%, rgba(26, 11, 4, 0.94) 76%)',
        }}
      />
      <SunburstRays opacity={0.32} color="#FFE488" rotateDeg={rayRot} centerY="50%" />
      <SparkleField count={38} seed={108} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 84,
          padding: '0 120px',
        }}
      >
        <Img
          src={staticFile('art/app_icon.png')}
          style={{
            width: 380,
            height: 380,
            borderRadius: 84,
            border: '7px solid #FFE278',
            boxShadow: '0 34px 76px rgba(0,0,0,0.8), 0 0 90px rgba(255, 206, 80, 0.5)',
            transform: `scale(${iconPop})`,
            flexShrink: 0,
          }}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            transform: `translateX(${(1 - titlePop) * 60}px)`,
            opacity: titlePop,
          }}
        >
          <div style={{ ...displayTitleStyle, fontSize: 108 }}>CRUST &amp; CRUMB</div>
          <div
            style={{
              ...goldTitleStyle,
              fontSize: 44,
              letterSpacing: '0.2em',
              marginTop: 8,
            }}
          >
            ARTISAN BAKERY 3D
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 28, marginTop: 42, transform: `scale(${ctaPop * pulse})`, transformOrigin: 'left center' }}>
            <GooglePlayBadge scale={1.38} />
            <F7BrandPill scale={1.2} />
          </div>

          <div style={{ marginTop: 28, opacity: ctaPop }}>
            <PillBadge text="PLAY FREE · 100% HALAL · ZERO MUSIC · PURE ASMR" fontSize={20} />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
