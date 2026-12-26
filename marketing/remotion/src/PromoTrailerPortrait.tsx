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
 * 24-second (720 frames @ 30fps) Flagship Portrait 9:16 (1080x1920) Remotion Promo Trailer.
 * Features:
 *  - 0.0-2.6s (0..78): Explosive sunlit flour-puff hook + sharp App Icon + kinetic title slam!
 *  - 2.6-14.8s (78..444): REAL live-captured 3D gameplay video inside a tilted kinetic flagship phone
 *    (Score & Shape -> Wooden Peel Into Brick Oven -> Pull at Golden Peak + Popping Brass Oven Dial!)
 *  - 14.8-18.5s (444..555): Luxury Box Wrap + 80+ 100% Halal Pastries radial explosion!
 *  - 18.5-21.2s (555..636): Sunlit Morning -> Cozy Twilight Lantern dual-phone reveal!
 *  - 21.2-24.0s (636..720): Grand Finale Google Play & F7 Developer End-Card!
 *  - Audio: 100% Pure Bakery ASMR Foley (ZERO music / ZERO musical instruments — Prinsip Salaf!)
 */
export const PromoTrailerPortrait: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Continuous gentle ray rotation
  const rayRot = frame * 0.28;

  return (
    <AbsoluteFill style={{ background: '#261106', overflow: 'hidden' }}>
      <Audio src={staticFile('audio/bakery_asmr_trailer.wav')} volume={1} />

      {/* ==================== SCENE 1: EXPLOSIVE SUNLIT HOOK (0 - 78f / 0.0-2.6s) ==================== */}
      <Sequence from={0} durationInFrames={82}>
        <HookIntroPortrait rayRot={rayRot} />
      </Sequence>

      {/* ==================== SCENE 2-4: LIVE 3D GAMEPLAY FLOW (78 - 446f / 2.6-14.8s) ==================== */}
      <Sequence from={78} durationInFrames={370}>
        <LiveGameplaySectionPortrait rayRot={rayRot} />
      </Sequence>

      {/* ==================== SCENE 5: 80+ HALAL PASTRIES EXPLOSION (444 - 558f / 14.8-18.5s) ==================== */}
      <Sequence from={444} durationInFrames={114}>
        <PastriesShowcasePortrait rayRot={rayRot} />
      </Sequence>

      {/* ==================== SCENE 6: DAY & TWILIGHT DUAL THEME (555 - 639f / 18.5-21.2s) ==================== */}
      <Sequence from={555} durationInFrames={84}>
        <DayTwilightPortrait rayRot={rayRot} />
      </Sequence>

      {/* ==================== SCENE 7: GRAND FINALE GOOGLE PLAY END-CARD (636 - 720f / 21.2-24.0s) ==================== */}
      <Sequence from={636} durationInFrames={84}>
        <EndCardPortrait rayRot={rayRot} />
      </Sequence>
    </AbsoluteFill>
  );
};

const HookIntroPortrait: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const bgScale = interpolate(frame, [0, 82], [1.18, 1.04]);
  const iconPop = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 11, stiffness: 150 } });
  const t1 = spring({ frame: Math.max(0, frame - 12), fps, config: { damping: 12, stiffness: 170 } });
  const t2 = spring({ frame: Math.max(0, frame - 26), fps, config: { damping: 11, stiffness: 165 } });
  const subPop = spring({ frame: Math.max(0, frame - 40), fps, config: { damping: 14, stiffness: 130 } });
  const flashOut = interpolate(frame, [68, 82], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ background: '#2A1206' }}>
      <Img
        src={staticFile('art/feature_bg.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: '66% 50%',
          transform: `scale(${bgScale})`,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(36, 15, 5, 0.84) 0%, rgba(44, 18, 6, 0.52) 45%, rgba(28, 11, 4, 0.90) 100%)',
        }}
      />
      <SunburstRays opacity={0.28} color="#FFE48A" rotateDeg={rayRot} centerY="44%" />
      <SparkleField count={32} seed={11} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 48,
          textAlign: 'center',
        }}
      >
        <Img
          src={staticFile('art/app_icon.png')}
          style={{
            width: 280,
            height: 280,
            borderRadius: 62,
            border: '6px solid #FFE074',
            boxShadow: '0 28px 64px rgba(0,0,0,0.72), 0 0 60px rgba(255, 200, 72, 0.45)',
            transform: `scale(${iconPop}) rotate(${(1 - iconPop) * -14}deg)`,
          }}
        />

        <div
          style={{
            ...displayTitleStyle,
            fontSize: 108,
            marginTop: 44,
            transform: `translateY(${(1 - t1) * 70}px) scale(${0.7 + 0.3 * t1})`,
            opacity: t1,
          }}
        >
          FEEL THE
          <br />
          CRUST.
        </div>

        <div
          style={{
            ...goldTitleStyle,
            fontSize: 114,
            marginTop: 14,
            transform: `translateY(${(1 - t2) * 80}px) scale(${0.65 + 0.35 * t2})`,
            opacity: t2,
          }}
        >
          BAKE IT GOLDEN!
        </div>

        <div style={{ marginTop: 36, opacity: subPop, transform: `scale(${0.8 + 0.2 * subPop})` }}>
          <PillBadge
            text="100% HALAL · PURE 3D BAKERY ASMR"
            fontSize={26}
            bg="linear-gradient(180deg, #D9811E, #8C410C)"
          />
        </div>
      </div>

      {/* Warm flour-gold wipe transition */}
      <AbsoluteFill style={{ background: '#FFF2C8', opacity: flashOut }} />
    </AbsoluteFill>
  );
};

const LiveGameplaySectionPortrait: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame(); // 0..370 local frames (2.6s -> 14.8s global)
  const { fps } = useVideoConfig();

  // 3 distinct synchronized narrative beats over our real live 3D gameplay clip!
  // Beat A (0..116): 1-FINGER SCORE & SHAPE
  // Beat B (116..252): REAL 3D PEEL -> BRICK OVEN RISE
  // Beat C (252..370): NAIL THE GOLDEN SWEET SPOT!
  const beat = f < 116 ? 0 : f < 252 ? 1 : 2;
  const beatFrame = beat === 0 ? f : beat === 1 ? f - 116 : f - 252;
  const titlePop = spring({ frame: beatFrame, fps, config: { damping: 12, stiffness: 165 } });
  const phoneEnter = spring({ frame: f, fps, config: { damping: 14, stiffness: 110 } });

  const phoneRot =
    beat === 0
      ? interpolate(f, [0, 116], [-3.2, -1.2])
      : beat === 1
        ? interpolate(f, [116, 252], [-1.2, 2.4])
        : interpolate(f, [252, 370], [2.4, 0]);

  const videoScale =
    beat === 1
      ? interpolate(f, [116, 170, 252], [1.0, 1.12, 1.08], { extrapolateRight: 'clamp' })
      : beat === 2
        ? interpolate(f, [252, 310, 370], [1.08, 1.03, 1.0], { extrapolateRight: 'clamp' })
        : 1.0;

  const beatCopy = [
    { pill: 'STEP 1 · 1-FINGER CRAFT', top: 'SCORE & SHAPE', gold: 'REAL 3D DOUGH!' },
    { pill: 'STEP 2 · PHYSICAL TRANSFER', top: 'WOODEN PEEL TO', gold: 'BRICK HEARTH!' },
    { pill: 'STEP 3 · GOLDEN SWEET SPOT', top: 'PULL AT THE', gold: 'GOLDEN PEAK!' },
  ][beat];

  const bgGrad =
    beat === 0
      ? 'linear-gradient(165deg, #5A2E14 0%, #A95C22 48%, #DE9136 88%, #3E1C0A 100%)'
      : beat === 1
        ? 'linear-gradient(165deg, #4B1909 0%, #B34214 48%, #E67D24 88%, #361106 100%)'
        : 'linear-gradient(165deg, #613008 0%, #C97A14 48%, #F4BF3E 88%, #471F06 100%)';

  const dialPop = beat === 2 ? spring({ frame: Math.max(0, beatFrame - 8), fps, config: { damping: 10, stiffness: 170 } }) : 0;
  const needleDeg = interpolate(beatFrame, [0, 48], [-110, 56], { extrapolateRight: 'clamp' });
  const flashIn = interpolate(f, [0, 10], [1, 0], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ background: bgGrad }}>
      <SunburstRays opacity={0.22} color="#FFF0A8" rotateDeg={rayRot} centerY="55%" />
      <SparkleField count={26} seed={beat + 21} />

      {/* Dynamic Beat Headline */}
      <div
        style={{
          position: 'absolute',
          top: 60,
          left: 40,
          right: 40,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          zIndex: 12,
          transform: `translateY(${(1 - titlePop) * -45}px) scale(${0.86 + 0.14 * titlePop})`,
          opacity: titlePop,
        }}
      >
        <PillBadge text={beatCopy.pill} fontSize={23} />
        <div style={{ ...displayTitleStyle, fontSize: 88, marginTop: 18 }}>{beatCopy.top}</div>
        <div style={{ ...goldTitleStyle, fontSize: 96, marginTop: 4 }}>{beatCopy.gold}</div>
      </div>

      {/* Flagship Kinetic Smartphone Playing REAL Live 3D WebGL Gameplay Footage! */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 475,
          transform: `translateX(-50%) translateY(${(1 - phoneEnter) * 140}px) scale(${0.88 + 0.12 * phoneEnter})`,
          zIndex: 6,
        }}
      >
        <PhoneFrame width={690} height={1380} rotateZ={phoneRot}>
          <OffthreadVideo
            src={staticFile('captures/gameplay_live.mp4')}
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${videoScale})`,
              transformOrigin: '46% 42%',
            }}
          />
        </PhoneFrame>
      </div>

      {/* Beat-Synced Dynamic Kinetic Callouts */}
      {beat === 0 && (
        <>
          <KineticSwipeArrow
            x={570 + Math.sin(f * 0.25) * 26}
            y={1280 - Math.sin(f * 0.25) * 14}
            scale={1.3}
            rotate={-24}
          />
          <FloatingPastryProp src="art/p_country_sourdough.png" size={240} x={130} y={1450} rotate={-14} delay={6} />
          <FloatingPastryProp src="art/p_butter_croissant.png" size={235} x={950} y={1360} rotate={15} delay={12} />
        </>
      )}

      {beat === 1 && (
        <>
          <FloatingPastryProp src="art/p_artisan_baguette.png" size={235} x={125} y={1360} rotate={-22} delay={122} />
          <FloatingPastryProp src="art/p_braided_challah.png" size={235} x={955} y={1460} rotate={16} delay={128} />
          <div
            style={{
              position: 'absolute',
              left: 48,
              top: 560,
              padding: '15px 24px',
              borderRadius: 22,
              background: 'linear-gradient(180deg, #E85B1E, #9C290B)',
              border: '4px solid #FFD885',
              transform: `rotate(-6deg) scale(${titlePop})`,
              boxShadow: '0 16px 34px rgba(0,0,0,0.58)',
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 30,
              color: '#FFF6DE',
              zIndex: 18,
            }}
          >
            LIVE 3D OVEN SPRING!
          </div>
        </>
      )}

      {beat === 2 && (
        <>
          {/* Animated Brass Oven Timer Dial sweeping right into Gold Sweet Spot! */}
          <div
            style={{
              position: 'absolute',
              right: 40,
              top: 525,
              width: 244,
              height: 244,
              transform: `scale(${dialPop}) rotate(${(1 - dialPop) * 20}deg)`,
              zIndex: 18,
              filter: 'drop-shadow(0 18px 34px rgba(24,10,2,0.72))',
            }}
          >
            <Img src={staticFile('art/oven_timer_dial.png')} style={{ width: '100%', height: '100%' }} />
            <Img
              src={staticFile('art/oven_timer_needle.png')}
              style={{
                position: 'absolute',
                left: '18%',
                top: '18%',
                width: '64%',
                height: '64%',
                transform: `rotate(${needleDeg}deg)`,
              }}
            />
          </div>
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: 1380,
              padding: '16px 26px',
              borderRadius: 24,
              background: 'linear-gradient(180deg, #FFE268, #C97614)',
              border: '4px solid #FFF9D4',
              transform: `rotate(-6deg) scale(${dialPop})`,
              boxShadow: '0 18px 36px rgba(0,0,0,0.6)',
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 34,
              color: '#3B1806',
              zIndex: 18,
            }}
          >
            3x GOLDEN RUSH!
          </div>
          <FloatingPastryProp src="art/p_cinnamon_swirl.png" size={240} x={950} y={1440} rotate={14} delay={258} />
        </>
      )}

      <AbsoluteFill style={{ background: '#FFF2C8', opacity: flashIn, pointerEvents: 'none' }} />
    </AbsoluteFill>
  );
};

const PastriesShowcasePortrait: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 12, stiffness: 155 } });
  const heroScale = interpolate(f, [0, 114], [0.96, 1.07]);

  const ringPastries = [
    { src: 'art/p_butter_croissant.png', x: 160, y: 690, r: -16, d: 6 },
    { src: 'art/p_country_sourdough.png', x: 920, y: 690, r: 14, d: 10 },
    { src: 'art/p_pistachio_tart.png', x: 135, y: 1120, r: -10, d: 14 },
    { src: 'art/p_kunafa_nest.png', x: 945, y: 1120, r: 12, d: 18 },
    { src: 'art/p_saffron_milk_cake.png', x: 185, y: 1550, r: -12, d: 22 },
    { src: 'art/p_pistachio_baklava.png', x: 895, y: 1550, r: 15, d: 26 },
  ];

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 50% 54%, #6E3916 0%, #2B1306 72%, #180902 100%)',
      }}
    >
      <SunburstRays opacity={0.28} color="#FFE280" rotateDeg={rayRot} centerY="55%" />
      <SparkleField count={30} seed={42} />

      <div
        style={{
          position: 'absolute',
          top: 72,
          left: 44,
          right: 44,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          zIndex: 14,
          transform: `scale(${0.82 + 0.18 * pop})`,
          opacity: pop,
        }}
      >
        <PillBadge text="8 ARTISAN TIERS · 100% HALAL" fontSize={24} />
        <div style={{ ...displayTitleStyle, fontSize: 94, marginTop: 22 }}>WRAP &amp; BAKE</div>
        <div style={{ ...goldTitleStyle, fontSize: 104, marginTop: 4 }}>80+ PASTRIES!</div>
      </div>

      {/* Centered Hero 3D Pastries Swirl Medallion */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 585,
          transform: `translateX(-50%) scale(${pop * heroScale})`,
          width: 720,
          height: 720,
          borderRadius: 72,
          overflow: 'hidden',
          border: '6px solid #F7C948',
          boxShadow: '0 34px 72px rgba(0,0,0,0.75), 0 0 80px rgba(255, 198, 72, 0.35)',
          zIndex: 6,
        }}
      >
        <Img src={staticFile('art/hero_pastries.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>

      {ringPastries.map((p, idx) => (
        <FloatingPastryProp key={idx} src={p.src} size={235} x={p.x} y={p.y} rotate={p.r} delay={p.d} />
      ))}

      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 110,
          transform: `translateX(-50%) scale(${pop})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          zIndex: 18,
        }}
      >
        <PillBadge
          text="LUXURY RIBBON BOXES · 360° 3D STUDIO"
          fontSize={24}
          bg="linear-gradient(180deg, #3D9446, #205B28)"
          border="#C4F8AE"
        />
        <PillBadge text="ZERO ALCOHOL · ZERO GACHA" fontSize={22} />
      </div>
    </AbsoluteFill>
  );
};

const DayTwilightPortrait: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pLeft = spring({ frame: f, fps, config: { damping: 13, stiffness: 135 } });
  const pRight = spring({ frame: Math.max(0, f - 10), fps, config: { damping: 13, stiffness: 135 } });

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(135deg, #C87B28 0%, #8E4A1C 48%, #1C2342 52%, #0D1122 100%)',
      }}
    >
      <SunburstRays opacity={0.18} color="#FFE490" rotateDeg={rayRot} centerY="52%" />
      <SparkleField count={28} seed={77} />

      <div
        style={{
          position: 'absolute',
          top: 66,
          left: 44,
          right: 44,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          zIndex: 14,
          transform: `scale(${0.86 + 0.14 * pLeft})`,
        }}
      >
        <PillBadge text="5 DREAM BAKERIES · 12 HALAL DRINKS" fontSize={23} />
        <div style={{ ...displayTitleStyle, fontSize: 88, marginTop: 20 }}>SUNLIT DAY &amp;</div>
        <div style={{ ...goldTitleStyle, fontSize: 94, marginTop: 4 }}>COZY TWILIGHT!</div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 52,
          top: 520,
          transform: `translateX(${(1 - pLeft) * -180}px)`,
          opacity: pLeft,
          zIndex: 6,
        }}
      >
        <PhoneFrame width={540} height={1080} rotateZ={-6}>
          <Img src={staticFile('captures/cap_05_full_light.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </PhoneFrame>
      </div>

      <div
        style={{
          position: 'absolute',
          right: 52,
          top: 615,
          transform: `translateX(${(1 - pRight) * 180}px)`,
          opacity: pRight,
          zIndex: 8,
        }}
      >
        <PhoneFrame width={540} height={1080} rotateZ={6}>
          <Img src={staticFile('captures/cap_09_dark_mode.png')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </PhoneFrame>
      </div>

      <PillBadge
        text="PURE BAKERY ASMR · ZERO MUSIC"
        fontSize={25}
        bg="linear-gradient(180deg, #D98622, #8B440E)"
        style={{ position: 'absolute', left: '50%', bottom: 88, transform: 'translateX(-50%)', zIndex: 18 }}
      />
    </AbsoluteFill>
  );
};

const EndCardPortrait: React.FC<{ rayRot: number }> = ({ rayRot }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const iconPop = spring({ frame: f, fps, config: { damping: 11, stiffness: 145 } });
  const titlePop = spring({ frame: Math.max(0, f - 10), fps, config: { damping: 12, stiffness: 145 } });
  const ctaPop = spring({ frame: Math.max(0, f - 22), fps, config: { damping: 11, stiffness: 155 } });
  const pulse = 1 + Math.sin(f * 0.22) * 0.035;

  return (
    <AbsoluteFill style={{ background: '#1F0E05' }}>
      <Img
        src={staticFile('art/feature_bg_blur.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.36,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(128, 62, 16, 0.55) 0%, rgba(28, 12, 4, 0.94) 76%)',
        }}
      />
      <SunburstRays opacity={0.32} color="#FFE488" rotateDeg={rayRot} centerY="42%" />
      <SparkleField count={34} seed={99} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 48,
          textAlign: 'center',
        }}
      >
        <Img
          src={staticFile('art/app_icon.png')}
          style={{
            width: 340,
            height: 340,
            borderRadius: 76,
            border: '7px solid #FFE278',
            boxShadow: '0 30px 70px rgba(0,0,0,0.78), 0 0 80px rgba(255, 206, 80, 0.5)',
            transform: `scale(${iconPop})`,
          }}
        />

        <div
          style={{
            marginTop: 42,
            transform: `translateY(${(1 - titlePop) * 50}px)`,
            opacity: titlePop,
          }}
        >
          <div style={{ ...displayTitleStyle, fontSize: 104 }}>CRUST &amp;</div>
          <div style={{ ...goldTitleStyle, fontSize: 114, marginTop: -8 }}>CRUMB</div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 900,
              fontSize: 32,
              letterSpacing: '0.26em',
              color: '#FFF4DA',
              marginTop: 14,
              textTransform: 'uppercase',
            }}
          >
            ARTISAN BAKERY 3D
          </div>
        </div>

        <div
          style={{
            marginTop: 52,
            transform: `scale(${ctaPop * pulse})`,
            opacity: ctaPop,
          }}
        >
          <GooglePlayBadge scale={1.45} />
        </div>

        <div style={{ marginTop: 34, opacity: ctaPop }}>
          <PillBadge text="PLAY FREE · 100% HALAL · OFFLINE READY" fontSize={21} />
        </div>

        <div style={{ position: 'absolute', bottom: 72, opacity: ctaPop }}>
          <F7BrandPill scale={1.25} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
