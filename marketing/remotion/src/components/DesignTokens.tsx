import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

export const FONTS = {
  display: "Georgia, 'Palatino Linotype', 'Book Antiqua', serif",
  sans: "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
};

export const COLORS = {
  espresso: '#2A1408',
  espressoDeep: '#180B04',
  walnut: '#5C3116',
  honey: '#D9862B',
  gold: '#F7C948',
  goldBright: '#FFF0A8',
  cream: '#FFF7E8',
  parchment: '#F5E5C8',
  pistachio: '#5EA642',
  terracotta: '#C84B28',
  twilight: '#161929',
};

export const displayTitleStyle: React.CSSProperties = {
  fontFamily: FONTS.display,
  fontWeight: 900,
  letterSpacing: '-0.015em',
  lineHeight: 0.98,
  color: '#FFF9EC',
  textShadow: '0 6px 0 #4A230B, 0 14px 28px rgba(24, 10, 2, 0.62)',
};

export const goldTitleStyle: React.CSSProperties = {
  fontFamily: FONTS.display,
  fontWeight: 900,
  letterSpacing: '-0.015em',
  lineHeight: 0.98,
  color: '#FFE066',
  textShadow: '0 6px 0 #5A2B0C, 0 14px 30px rgba(24, 10, 2, 0.7)',
};

export const PillBadge: React.FC<{
  text: string;
  bg?: string;
  border?: string;
  color?: string;
  fontSize?: number;
  style?: React.CSSProperties;
}> = ({
  text,
  bg = 'linear-gradient(180deg, #5C2F14 0%, #371A0A 100%)',
  border = '#F4C654',
  color = '#FFF3CE',
  fontSize = 26,
  style,
}) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '10px 26px',
      borderRadius: 999,
      background: bg,
      border: `3px solid ${border}`,
      color,
      fontFamily: FONTS.sans,
      fontWeight: 900,
      fontSize,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      boxShadow: '0 10px 24px rgba(24, 10, 3, 0.45)',
      whiteSpace: 'nowrap',
      ...style,
    }}
  >
    {text}
  </div>
);

export const PhoneFrame: React.FC<{
  width: number;
  height: number;
  rotateZ?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ width, height, rotateZ = 0, style, children }) => {
  const bezel = Math.round(width * 0.032);
  const outerR = Math.round(width * 0.115);
  const innerR = Math.round(outerR - bezel * 0.8);

  return (
    <div
      style={{
        width,
        height,
        borderRadius: outerR,
        padding: bezel,
        background: 'linear-gradient(145deg, #5E3A24 0%, #24130A 48%, #472816 100%)',
        boxShadow:
          '0 38px 80px rgba(18, 7, 2, 0.68), 0 0 0 3px rgba(247, 201, 72, 0.65), inset 0 2px 6px rgba(255, 240, 196, 0.45)',
        transform: `rotate(${rotateZ}deg)`,
        position: 'relative',
        flexShrink: 0,
        ...style,
      }}
    >
      {/* Screen inner container */}
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: innerR,
          overflow: 'hidden',
          position: 'relative',
          background: '#1E1108',
        }}
      >
        {children}

        {/* Subtle top camera notch */}
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            width: Math.round(width * 0.24),
            height: Math.round(width * 0.042),
            borderRadius: 999,
            background: 'rgba(18, 10, 6, 0.86)',
            boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.12)',
            zIndex: 10,
          }}
        />

        {/* Diagonal glass specular reflection overlay */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(125deg, rgba(255,252,240,0.16) 0%, rgba(255,252,240,0.03) 28%, transparent 45%, transparent 82%, rgba(255,232,165,0.08) 100%)',
            pointerEvents: 'none',
            zIndex: 9,
          }}
        />
      </div>
    </div>
  );
};

export const SunburstRays: React.FC<{
  opacity?: number;
  color?: string;
  rotateDeg?: number;
  centerY?: string;
}> = ({ opacity = 0.22, color = '#FFE694', rotateDeg = 0, centerY = '48%' }) => {
  const rays = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <svg
      viewBox="-100 -100 200 200"
      preserveAspectRatio="xMidYMid slice"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        opacity,
        pointerEvents: 'none',
      }}
    >
      <defs>
        <radialGradient id="rayFade" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={color} stopOpacity="0.95" />
          <stop offset="55%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform={`translate(0, ${centerY === '50%' ? 0 : 8}) rotate(${rotateDeg})`}>
        {rays.map((deg) => (
          <polygon key={deg} points="0,0 -11,-140 11,-140" fill="url(#rayFade)" transform={`rotate(${deg})`} />
        ))}
      </g>
    </svg>
  );
};

export const SparkleField: React.FC<{
  count?: number;
  seed?: number;
  color?: string;
  animate?: boolean;
}> = ({ count = 20, seed = 1, color = '#FFF0B2', animate = true }) => {
  const frame = useCurrentFrame();
  const items = Array.from({ length: Math.min(count, 20) }, (_, i) => {
    const h1 = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    const h2 = Math.sin((i + 1) * 39.346 + seed * 11.135) * 24634.6345;
    const x = (h1 - Math.floor(h1)) * 100;
    const yBase = (h2 - Math.floor(h2)) * 100;
    const size = 7 + (i % 4) * 4.5;
    const speed = 0.09 + (i % 4) * 0.045;
    const y = animate ? (yBase - frame * speed + 120) % 110 : yBase;
    const pulse = animate ? 0.45 + 0.55 * Math.sin(frame * 0.14 + i * 1.4) : 0.78;
    return { x, y, size, pulse, isStar: i % 3 === 0 };
  });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {items.map((it, idx) =>
        it.isStar ? (
          <svg
            key={idx}
            width={it.size * 2.1}
            height={it.size * 2.1}
            viewBox="0 0 24 24"
            style={{
              position: 'absolute',
              left: `${it.x}%`,
              top: `${it.y}%`,
              opacity: it.pulse * 0.92,
            }}
          >
            <path
              d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z"
              fill={color}
            />
          </svg>
        ) : (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${it.x}%`,
              top: `${it.y}%`,
              width: it.size,
              height: it.size,
              borderRadius: '50%',
              background: color,
              opacity: it.pulse * 0.65,
            }}
          />
        )
      )}
    </AbsoluteFill>
  );
};

export const FloatingPastryProp: React.FC<{
  src: string;
  size: number;
  x: number | string;
  y: number | string;
  rotate?: number;
  delay?: number;
  animate?: boolean;
}> = ({ src, size, x, y, rotate = 0, delay = 0, animate = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = animate
    ? spring({ frame: Math.max(0, frame - delay), fps, config: { damping: 12, stiffness: 140 } })
    : 1;
  const bob = animate ? Math.sin((frame + delay * 2) * 0.08) * 10 : 0;
  const rot = rotate + (animate ? Math.sin((frame + delay) * 0.05) * 4 : 0);

  return (
    <Img
      src={staticFile(src)}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: size,
        height: size,
        objectFit: 'contain',
        transform: `translate(-50%, -50%) translateY(${bob}px) scale(${enter}) rotate(${rot}deg)`,
        filter: 'drop-shadow(0 18px 24px rgba(24, 9, 2, 0.58))',
        pointerEvents: 'none',
        zIndex: 12,
      }}
    />
  );
};

export const KineticSwipeArrow: React.FC<{
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
}> = ({ x, y, scale = 1, rotate = -24 }) => (
  <svg
    width={240 * scale}
    height={120 * scale}
    viewBox="0 0 240 120"
    style={{
      position: 'absolute',
      left: x,
      top: y,
      transform: `translate(-50%, -50%) rotate(${rotate}deg)`,
      filter: 'drop-shadow(0 8px 18px rgba(42, 18, 4, 0.65))',
      pointerEvents: 'none',
    }}
  >
    <defs>
      <linearGradient id="swipeGold" x1="0%" y1="50%" x2="100%" y2="50%">
        <stop offset="0%" stopColor="#FFF5BE" stopOpacity="0.1" />
        <stop offset="55%" stopColor="#FFE168" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
      </linearGradient>
    </defs>
    <path
      d="M 16 86 Q 112 20 208 42"
      fill="none"
      stroke="url(#swipeGold)"
      strokeWidth="16"
      strokeLinecap="round"
    />
    <path
      d="M 184 18 L 222 44 L 180 68"
      fill="none"
      stroke="#FFF9DE"
      strokeWidth="14"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const F7BrandPill: React.FC<{ scale?: number; style?: React.CSSProperties }> = ({ scale = 1, style }) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 10 * scale,
      padding: `${7 * scale}px ${16 * scale}px`,
      borderRadius: 999,
      background: 'rgba(22, 11, 5, 0.82)',
      border: `${2 * scale}px solid rgba(244, 198, 84, 0.72)`,
      boxShadow: '0 8px 20px rgba(0,0,0,0.4)',
      ...style,
    }}
  >
    <Img
      src={staticFile('art/f7_mark.svg')}
      style={{ width: 24 * scale, height: 24 * scale, objectFit: 'contain' }}
    />
    <span
      style={{
        fontFamily: FONTS.sans,
        fontWeight: 900,
        fontSize: 15 * scale,
        letterSpacing: '0.14em',
        color: '#FCE7B2',
        textTransform: 'uppercase',
      }}
    >
      F7 DEVELOPER
    </span>
  </div>
);

export const GooglePlayBadge: React.FC<{ scale?: number }> = ({ scale = 1 }) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 14 * scale,
      padding: `${12 * scale}px ${28 * scale}px`,
      borderRadius: 18 * scale,
      background: 'linear-gradient(180deg, #1E1815 0%, #0E0B0A 100%)',
      border: `${2.5 * scale}px solid #F3C454`,
      boxShadow: '0 14px 32px rgba(0,0,0,0.55)',
    }}
  >
    <svg width={34 * scale} height={34 * scale} viewBox="0 0 32 32">
      <polygon points="4,2 28,16 4,30" fill="#FFE066" />
      <polygon points="4,2 19,16 4,30" fill="#5ED16F" />
      <polygon points="4,2 22,12.5 16,16" fill="#4DB8FF" />
      <polygon points="4,30 22,19.5 16,16" fill="#FF6B52" />
    </svg>
    <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05, textAlign: 'left' }}>
      <span
        style={{
          fontFamily: FONTS.sans,
          fontSize: 12 * scale,
          fontWeight: 700,
          letterSpacing: '0.12em',
          color: '#E6CFA2',
          textTransform: 'uppercase',
        }}
      >
        GET IT ON
      </span>
      <span
        style={{
          fontFamily: FONTS.sans,
          fontSize: 25 * scale,
          fontWeight: 900,
          color: '#FFFFFF',
          letterSpacing: '-0.01em',
        }}
      >
        Google Play
      </span>
    </div>
  </div>
);
