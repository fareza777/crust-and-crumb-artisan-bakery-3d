import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import {
  F7BrandPill,
  FONTS,
  FloatingPastryProp,
  KineticSwipeArrow,
  PhoneFrame,
  PillBadge,
  SparkleField,
  SunburstRays,
  displayTitleStyle,
  goldTitleStyle,
} from './components/DesignTokens';

export interface PlayStoreSlideSpec {
  id: string;
  filename: string;
  eyebrow: string;
  headlineTop: string;
  headlineGold: string;
  subline: string;
  bgGradient: string;
  rayColor: string;
  capture: string;
  secondaryCapture?: string;
  phoneRotate: number;
  variant: 'score' | 'oven' | 'sweetspot' | 'boxwrap' | 'recipes' | 'studio3d' | 'daynight' | 'empire';
}

export const PLAYSTORE_SLIDES: PlayStoreSlideSpec[] = [
  {
    id: 'PlayStore-01',
    filename: '01_score_and_shape.png',
    eyebrow: 'TACTILE 1-FINGER CRAFT',
    headlineTop: 'SCORE & SHAPE',
    headlineGold: 'REAL 3D DOUGH!',
    subline: 'Slash crisp baker’s ears with flour clouds & live scoring',
    bgGradient: 'linear-gradient(165deg, #5A2E14 0%, #9E5520 44%, #D98B32 82%, #47210D 100%)',
    rayColor: '#FFE89E',
    capture: 'captures/cap_01_score.png',
    phoneRotate: -3.2,
    variant: 'score',
  },
  {
    id: 'PlayStore-02',
    filename: '02_real_brick_oven.png',
    eyebrow: 'TRUE PHYSICAL BAKING',
    headlineTop: 'SLIDE INTO THE',
    headlineGold: 'BRICK HEARTH!',
    subline: 'Wooden peel scoops your dough straight into wood-fired stone',
    bgGradient: 'linear-gradient(165deg, #4B1909 0%, #A93E14 48%, #E47624 84%, #3A1207 100%)',
    rayColor: '#FFC46B',
    capture: 'captures/cap_02_peel.png',
    phoneRotate: 3.0,
    variant: 'oven',
  },
  {
    id: 'PlayStore-03',
    filename: '03_golden_sweet_spot.png',
    eyebrow: 'LIVE OVEN SPRING SHADER',
    headlineTop: 'NAIL THE',
    headlineGold: 'GOLDEN CRUST!',
    subline: 'Watch loaves rise, blister & brown to perfection — never burn!',
    bgGradient: 'linear-gradient(165deg, #623209 0%, #C47514 45%, #F2B938 82%, #4A2206 100%)',
    rayColor: '#FFF3B0',
    capture: 'captures/cap_03_oven_gold.png',
    phoneRotate: 0,
    variant: 'sweetspot',
  },
  {
    id: 'PlayStore-04',
    filename: '04_wrap_and_serve.png',
    eyebrow: 'SATISFYING ORDER FLOW',
    headlineTop: 'WRAP & SERVE',
    headlineGold: 'LUXURY BOXES!',
    subline: 'Fill brass showcases, tie satin ribbons & load Express Vans',
    bgGradient: 'linear-gradient(165deg, #1E4429 0%, #3E7B42 44%, #B58832 86%, #24381E 100%)',
    rayColor: '#DFFFB8',
    capture: 'captures/cap_04_showcase_box.png',
    phoneRotate: -2.8,
    variant: 'boxwrap',
  },
  {
    id: 'PlayStore-05',
    filename: '05_80_halal_recipes.png',
    eyebrow: '8 ARTISAN TIERS · 100% HALAL',
    headlineTop: 'BAKE 80+ REAL',
    headlineGold: 'HALAL PASTRIES!',
    subline: 'Sourdough, croissants, honey baklava, pistachio tarts & cakes',
    bgGradient: 'linear-gradient(165deg, #2D160A 0%, #6D3716 46%, #B86E28 84%, #241007 100%)',
    rayColor: '#FFD97A',
    capture: 'captures/cap_06_recipes_ledger.png',
    phoneRotate: 2.5,
    variant: 'recipes',
  },
  {
    id: 'PlayStore-06',
    filename: '06_360_3d_studio.png',
    eyebrow: 'BLENDER-CRAFTED 3D ART',
    headlineTop: 'INSPECT IN',
    headlineGold: '360° 3D STUDIO!',
    subline: 'Spin sculpted pastries & earn 5-Star Golden Mastery Shimmer',
    bgGradient: 'linear-gradient(165deg, #472814 0%, #8C5529 44%, #E3AF54 84%, #381C0C 100%)',
    rayColor: '#FFF1BD',
    capture: 'captures/cap_07_3d_studio.png',
    phoneRotate: -2.2,
    variant: 'studio3d',
  },
  {
    id: 'PlayStore-07',
    filename: '07_day_and_twilight.png',
    eyebrow: 'LIGHT & DARK THEMES',
    headlineTop: 'SUNLIT DAY &',
    headlineGold: 'COZY TWILIGHT!',
    subline: 'Switch from golden morning sunbeams to candle-lantern glow',
    bgGradient: 'linear-gradient(135deg, #C87B28 0%, #8E4A1C 47%, #1B213B 53%, #0E1224 100%)',
    rayColor: '#FFE08A',
    capture: 'captures/cap_05_full_light.png',
    secondaryCapture: 'captures/cap_09_dark_mode.png',
    phoneRotate: -5,
    variant: 'daynight',
  },
  {
    id: 'PlayStore-08',
    filename: '08_dream_bakery_empire.png',
    eyebrow: '5 FRANCHISES · PURE ASMR',
    headlineTop: 'BUILD YOUR',
    headlineGold: 'DREAM BAKERY!',
    subline: 'Upgrade stone ovens, 12 Halal Café drinks & pure bakery ASMR',
    bgGradient: 'linear-gradient(165deg, #2A1409 0%, #7C4219 46%, #CC832C 84%, #1F0E06 100%)',
    rayColor: '#FFE69C',
    capture: 'captures/cap_08_branches.png',
    phoneRotate: 2.2,
    variant: 'empire',
  },
];

export const PlayStoreScreenshot: React.FC<{ slide: PlayStoreSlideSpec }> = ({ slide }) => {
  return (
    <AbsoluteFill style={{ background: slide.bgGradient, overflow: 'hidden' }}>
      {/* Soft architectural bakery diorama backdrop texture */}
      <Img
        src={staticFile('art/feature_bg_blur.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: slide.variant === 'daynight' ? 0.14 : 0.24,
        }}
      />

      <SunburstRays opacity={0.22} color={slide.rayColor} centerY="58%" rotateDeg={8} />
      <SparkleField count={26} seed={slide.id.length * 13} animate={false} />

      {/* Top Bold Editorial Hook Typography Block */}
      <div
        style={{
          position: 'absolute',
          top: 56,
          left: 44,
          right: 44,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          zIndex: 12,
        }}
      >
        <PillBadge text={slide.eyebrow} fontSize={23} />
        <div
          style={{
            ...displayTitleStyle,
            fontSize: 92,
            marginTop: 22,
          }}
        >
          {slide.headlineTop}
        </div>
        <div
          style={{
            ...goldTitleStyle,
            fontSize: 98,
            marginTop: 4,
          }}
        >
          {slide.headlineGold}
        </div>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 700,
            fontSize: 31,
            color: '#FFF6E2',
            marginTop: 18,
            maxWidth: 920,
            lineHeight: 1.28,
            textShadow: '0 3px 14px rgba(24, 10, 3, 0.72)',
          }}
        >
          {slide.subline}
        </div>
      </div>

      {/* Main Centerpiece Phone(s) */}
      {slide.variant === 'daynight' && slide.secondaryCapture ? (
        <>
          <div style={{ position: 'absolute', left: 56, top: 530, zIndex: 5 }}>
            <PhoneFrame width={540} height={1080} rotateZ={-6.5}>
              <Img
                src={staticFile(slide.capture)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </PhoneFrame>
          </div>
          <div style={{ position: 'absolute', right: 56, top: 615, zIndex: 7 }}>
            <PhoneFrame width={540} height={1080} rotateZ={6.2}>
              <Img
                src={staticFile(slide.secondaryCapture)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </PhoneFrame>
          </div>
          <PillBadge
            text="SUNLIT MORNING"
            fontSize={22}
            bg="linear-gradient(180deg, #E89D2A, #B56214)"
            style={{ position: 'absolute', left: 74, top: 1645, zIndex: 15 }}
          />
          <PillBadge
            text="TWILIGHT LANTERNS"
            fontSize={22}
            bg="linear-gradient(180deg, #27325C, #12172E)"
            border="#FFD76A"
            style={{ position: 'absolute', right: 64, top: 1730, zIndex: 15 }}
          />
        </>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 525,
            transform: 'translateX(-50%)',
            zIndex: 6,
          }}
        >
          <PhoneFrame width={664} height={1328} rotateZ={slide.phoneRotate}>
            <Img
              src={staticFile(slide.capture)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </PhoneFrame>
        </div>
      )}

      {/* Bespoke Dynamic Foreground Callouts & Popping 3D Pastries per Slide! */}
      {slide.variant === 'score' && (
        <>
          <KineticSwipeArrow x={575} y={1285} scale={1.35} rotate={-22} />
          <FloatingPastryProp src="art/p_country_sourdough.png" size={275} x={140} y={1450} rotate={-14} animate={false} />
          <FloatingPastryProp src="art/p_butter_croissant.png" size={265} x={935} y={1360} rotate={16} animate={false} />
          <div
            style={{
              position: 'absolute',
              right: 54,
              top: 600,
              padding: '16px 26px',
              borderRadius: 24,
              background: 'linear-gradient(180deg, #FFE166, #D88A1E)',
              border: '4px solid #FFF7CF',
              boxShadow: '0 16px 34px rgba(0,0,0,0.55)',
              transform: 'rotate(7deg)',
              zIndex: 16,
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 32,
              color: '#3B1806',
            }}
          >
            SWIPE TO SCORE!
          </div>
        </>
      )}

      {slide.variant === 'oven' && (
        <>
          <KineticSwipeArrow x={485} y={1185} scale={1.25} rotate={-74} />
          <FloatingPastryProp src="art/p_artisan_baguette.png" size={260} x={135} y={1340} rotate={-26} animate={false} />
          <FloatingPastryProp src="art/p_braided_challah.png" size={250} x={940} y={1480} rotate={14} animate={false} />
          <div
            style={{
              position: 'absolute',
              left: 46,
              top: 635,
              padding: '15px 24px',
              borderRadius: 22,
              background: 'linear-gradient(180deg, #E85B1E, #9C290B)',
              border: '4px solid #FFD885',
              boxShadow: '0 16px 34px rgba(0,0,0,0.58)',
              transform: 'rotate(-7deg)',
              zIndex: 16,
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 30,
              color: '#FFF6DE',
            }}
          >
            240°C WOOD HEARTH
          </div>
        </>
      )}

      {slide.variant === 'sweetspot' && (
        <>
          {/* Giant Popping Brass Oven Timer Dial right in the Golden Sweet Spot */}
          <div
            style={{
              position: 'absolute',
              right: 44,
              top: 565,
              width: 248,
              height: 248,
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
                transform: 'rotate(56deg)',
              }}
            />
          </div>
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: 1365,
              padding: '16px 26px',
              borderRadius: 24,
              background: 'linear-gradient(180deg, #FFE268, #C97614)',
              border: '4px solid #FFF9D4',
              boxShadow: '0 18px 36px rgba(0,0,0,0.6)',
              transform: 'rotate(-6deg)',
              zIndex: 18,
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 34,
              color: '#3B1806',
            }}
          >
            3x GOLDEN RUSH!
          </div>
          <FloatingPastryProp src="art/p_cinnamon_swirl.png" size={255} x={930} y={1450} rotate={12} animate={false} />
          <FloatingPastryProp src="art/ui_star.png" size={125} x={140} y={690} rotate={-14} animate={false} />
        </>
      )}

      {slide.variant === 'boxwrap' && (
        <>
          <div
            style={{
              position: 'absolute',
              right: 46,
              top: 585,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '14px 24px',
              borderRadius: 24,
              background: 'linear-gradient(180deg, #3D9446, #215F2A)',
              border: '4px solid #C8F9B2',
              boxShadow: '0 16px 34px rgba(0,0,0,0.55)',
              transform: 'rotate(6deg)',
              zIndex: 18,
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 34,
              color: '#FFFFFF',
            }}
          >
            <Img src={staticFile('art/ui_coin.png')} style={{ width: 44, height: 44 }} />
            <span>+150% TIP!</span>
          </div>
          <FloatingPastryProp src="art/p_pistachio_tart.png" size={275} x={142} y={1435} rotate={-12} animate={false} />
          <FloatingPastryProp src="art/p_pistachio_baklava.png" size={255} x={945} y={1365} rotate={15} animate={false} />
        </>
      )}

      {slide.variant === 'recipes' && (
        <>
          <FloatingPastryProp src="art/p_butter_croissant.png" size={250} x={120} y={660} rotate={-18} animate={false} />
          <FloatingPastryProp src="art/p_pistachio_tart.png" size={245} x={960} y={690} rotate={15} animate={false} />
          <FloatingPastryProp src="art/p_kunafa_nest.png" size={250} x={128} y={1150} rotate={-10} animate={false} />
          <FloatingPastryProp src="art/p_saffron_milk_cake.png" size={250} x={950} y={1180} rotate={12} animate={false} />
          <FloatingPastryProp src="art/p_cinnamon_babka_wreath.png" size={255} x={155} y={1590} rotate={-15} animate={false} />
          <FloatingPastryProp src="art/p_country_sourdough.png" size={255} x={925} y={1590} rotate={14} animate={false} />
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: 58,
              transform: 'translateX(-50%)',
              zIndex: 20,
            }}
          >
            <PillBadge
              text="80+ RECIPES · ZERO ALCOHOL · ZERO GACHA"
              fontSize={24}
              bg="linear-gradient(180deg, #E89B24, #A95712)"
              border="#FFF4C2"
              color="#FFFDF6"
            />
          </div>
        </>
      )}

      {slide.variant === 'studio3d' && (
        <>
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: 615,
              padding: '16px 26px',
              borderRadius: 24,
              background: 'linear-gradient(180deg, #FFE166, #C97D1A)',
              border: '4px solid #FFF7CF',
              boxShadow: '0 16px 34px rgba(0,0,0,0.55)',
              transform: 'rotate(-7deg)',
              zIndex: 18,
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: 32,
              color: '#3A1806',
            }}
          >
            360° SPIN VIEW
          </div>
          <FloatingPastryProp src="art/p_almond_croissant.png" size={265} x={940} y={1360} rotate={14} animate={false} />
          <FloatingPastryProp src="art/p_strawberry_shortcake.png" size={255} x={135} y={1470} rotate={-12} animate={false} />
          <div
            style={{
              position: 'absolute',
              right: 52,
              top: 1580,
              zIndex: 18,
            }}
          >
            <PillBadge text="5★ MASTERY SHIMMER" fontSize={22} />
          </div>
        </>
      )}

      {slide.variant === 'daynight' && (
        <>
          <FloatingPastryProp src="art/p_kunafa_nest.png" size={220} x={540} y={1560} rotate={8} animate={false} />
        </>
      )}

      {slide.variant === 'empire' && (
        <>
          <div
            style={{
              position: 'absolute',
              left: 44,
              right: 44,
              bottom: 130,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              flexWrap: 'wrap',
              zIndex: 18,
            }}
          >
            <PillBadge text="5 BAKERIES" fontSize={20} bg="linear-gradient(180deg, #D98524, #8D4412)" />
            <PillBadge text="12 HALAL DRINKS" fontSize={20} bg="linear-gradient(180deg, #3B7D3F, #1F4E24)" border="#B6F4A8" />
            <PillBadge text="PURE ASMR" fontSize={20} />
          </div>
          <Img
            src={staticFile('art/app_icon.png')}
            style={{
              position: 'absolute',
              right: 46,
              top: 1380,
              width: 210,
              height: 210,
              borderRadius: 46,
              border: '5px solid #FFE278',
              boxShadow: '0 22px 44px rgba(0,0,0,0.68)',
              zIndex: 20,
            }}
          />
          <F7BrandPill scale={1.15} style={{ position: 'absolute', left: '50%', bottom: 42, transform: 'translateX(-50%)', zIndex: 20 }} />
        </>
      )}
    </AbsoluteFill>
  );
};
