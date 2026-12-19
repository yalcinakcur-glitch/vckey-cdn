import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveGamerFonts } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';

export interface UnlockedHudProps {
  title: string;
  subtitle: string;
  cta: string;
  topPx?: number;
}

export const UnlockedHud: React.FC<UnlockedHudProps> = ({
  title,
  subtitle,
  topPx = 760,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const gf = getActiveGamerFonts();

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 185, mass: 0.68 },
  });

  const barProgress = interpolate(frame, [4, 32], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        top: topPx,
        transform: `translateY(${(1 - cardSpring) * 32}px) scale(${(0.92 + 0.08 * cardSpring).toFixed(3)})`,
        opacity: cardSpring,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        zIndex: 22,
        pointerEvents: 'none',
      }}
    >
      {/* 100% Frameless Gamer Mission Complete Display (ZERO Outer Box!) */}
      <div
        style={{
          fontFamily: gf.display,
          fontSize: Math.round(58 * gf.sizeScale),
          lineHeight: 1.0,
          letterSpacing: 1.6,
          color: '#34D399',
          WebkitTextStroke: '10px #040710',
          paintOrder: 'stroke fill',
          textShadow: '0 0 28px rgba(52, 211, 153, 0.78), 0 8px 22px rgba(0, 0, 0, 0.96)',
          whiteSpace: 'nowrap',
        }}
      >
        {stripEmojis(title).toUpperCase()}
      </div>

      <div
        style={{
          fontFamily: gf.hud,
          fontStyle: gf.hudStyle,
          fontWeight: 700,
          fontSize: 31,
          letterSpacing: 1.5,
          color: '#FFFFFF',
          marginTop: 6,
          WebkitTextStroke: '7px #040710',
          paintOrder: 'stroke fill',
          textShadow: '0 5px 16px rgba(0, 0, 0, 0.96)',
          whiteSpace: 'nowrap',
        }}
      >
        {`${stripEmojis(subtitle).toUpperCase()} • ${Math.round(barProgress)}%`}
      </div>

      {/* Slim Glowing Neon Progress Laser Line (No Box!) */}
      <div
        style={{
          width: 640,
          height: 8,
          borderRadius: 999,
          backgroundColor: 'rgba(4, 7, 16, 0.75)',
          marginTop: 12,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${barProgress}%`,
            height: '100%',
            borderRadius: 999,
            background: 'linear-gradient(90deg, #34D399 0%, #38EFFF 100%)',
            boxShadow: '0 0 18px rgba(56, 239, 255, 0.95)',
          }}
        />
      </div>
    </div>
  );
};
