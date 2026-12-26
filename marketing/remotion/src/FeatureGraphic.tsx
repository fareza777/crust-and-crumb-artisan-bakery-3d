import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import {
  F7BrandPill,
  FONTS,
  PillBadge,
  SparkleField,
  displayTitleStyle,
  goldTitleStyle,
} from './components/DesignTokens';

/**
 * Official Google Play Store Feature Graphic Banner (1024 x 500 px) — 100% English, Prinsip Salaf compliant.
 */
export const FeatureGraphic: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: '#261207', overflow: 'hidden' }}>
      {/* Sunlit Mediterranean 3D Bakery Panorama */}
      <Img
        src={staticFile('art/feature_bg.jpg')}
        style={{
          position: 'absolute',
          width: '106%',
          height: '112%',
          left: '4%',
          top: '-6%',
          objectFit: 'cover',
          objectPosition: '68% 48%',
        }}
      />

      {/* Rich espresso-amber left editorial vignette so typography POPS sharply */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(95deg, rgba(36, 15, 5, 0.94) 0%, rgba(48, 22, 8, 0.84) 36%, rgba(62, 28, 10, 0.34) 58%, rgba(42, 18, 6, 0.04) 100%)',
        }}
      />

      {/* Warm golden diagonal window sun glow */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 64% 44%, rgba(255, 206, 98, 0.24) 0%, transparent 52%)',
        }}
      />

      <SparkleField count={16} seed={7} animate={false} />

      {/* Left Hero Lockup */}
      <div
        style={{
          position: 'absolute',
          left: 42,
          top: 30,
          bottom: 28,
          width: 540,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          zIndex: 5,
        }}
      >
        {/* Top Row: Sharp App Icon + 100% Halal Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Img
            src={staticFile('art/app_icon.png')}
            style={{
              width: 82,
              height: 82,
              borderRadius: 20,
              border: '3px solid #F7C948',
              boxShadow: '0 10px 26px rgba(0,0,0,0.58)',
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <PillBadge
              text="100% HALAL · PURE BAKERY ASMR"
              fontSize={12.5}
              style={{ padding: '6px 14px', borderWidth: 2 }}
            />
            <span
              style={{
                fontFamily: FONTS.sans,
                fontSize: 13.5,
                fontWeight: 800,
                letterSpacing: '0.12em',
                color: '#FFE09A',
                textTransform: 'uppercase',
              }}
            >
              80+ PASTRIES · 5 DREAM BAKERIES
            </span>
          </div>
        </div>

        {/* Massive Embossed Display Title */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div
            style={{
              ...displayTitleStyle,
              fontSize: 70,
              textShadow: '0 5px 0 #3E1C08, 0 12px 24px rgba(15, 6, 1, 0.78)',
            }}
          >
            CRUST &amp;
          </div>
          <div
            style={{
              ...goldTitleStyle,
              fontSize: 76,
              marginTop: -6,
              textShadow: '0 5px 0 #4A2108, 0 12px 26px rgba(15, 6, 1, 0.8)',
            }}
          >
            CRUMB
          </div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 900,
              fontSize: 22,
              letterSpacing: '0.24em',
              color: '#FFF4DA',
              textTransform: 'uppercase',
              marginTop: 6,
              textShadow: '0 2px 10px rgba(0,0,0,0.65)',
            }}
          >
            ARTISAN BAKERY 3D
          </div>
        </div>

        {/* Bottom Action Hook Pills + Official F7 Developer Signature */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {['SCORE', 'BAKE GOLDEN', 'WRAP & SERVE'].map((verb, i) => (
              <span
                key={verb}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  background: i === 1 ? 'linear-gradient(180deg, #F4B93B, #C47118)' : 'rgba(255, 244, 214, 0.14)',
                  border: `1.5px solid ${i === 1 ? '#FFF2B8' : 'rgba(247, 201, 72, 0.55)'}`,
                  color: i === 1 ? '#361606' : '#FFF4DC',
                  fontFamily: FONTS.sans,
                  fontWeight: 900,
                  fontSize: 12,
                  letterSpacing: '0.07em',
                }}
              >
                {verb}
              </span>
            ))}
          </div>
          <F7BrandPill scale={0.78} />
        </div>
      </div>

      {/* Subtle golden outer studio frame rim */}
      <div
        style={{
          position: 'absolute',
          inset: 10,
          borderRadius: 14,
          border: '2px solid rgba(255, 224, 130, 0.32)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
