import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { NEON_CYAN, NEON_EMERALD } from '../../lib/theme';

export interface UnlockedHudProps {
  title: string;
  subtitle: string;
  cta: string;
  topPx?: number;
}

export const UnlockedHud: React.FC<UnlockedHudProps> = ({
  title,
  subtitle,
  cta,
  topPx = 948,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardSpring = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 180, mass: 0.7 },
  });

  const barProgress = interpolate(frame, [4, 34], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const glowPulse = 0.72 + 0.28 * Math.sin(frame / 7);

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        top: topPx,
        transform: `translateY(${(1 - cardSpring) * 40}px) scale(${0.92 + 0.08 * cardSpring})`,
        opacity: cardSpring,
        zIndex: 22,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          background: 'linear-gradient(180deg, rgba(7, 16, 22, 0.92) 0%, rgba(5, 11, 18, 0.96) 100%)',
          border: `2.5px solid ${NEON_EMERALD}`,
          borderRadius: 22,
          padding: topPx < 850 ? '15px 24px 16px 24px' : '20px 28px 22px 28px',
          boxShadow: `0 0 ${Math.round(36 * glowPulse)}px rgba(16, 185, 129, 0.58), 0 18px 40px rgba(0, 0, 0, 0.82)`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* Unlocked Padlock Vector Icon */}
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: 14,
                backgroundColor: 'rgba(16, 185, 129, 0.22)',
                border: `2px solid ${NEON_EMERALD}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 18px rgba(16, 185, 129, 0.5)',
              }}
            >
              <svg width={30} height={30} viewBox="0 0 24 24" fill="none">
                <rect
                  x="4"
                  y="11"
                  width="16"
                  height="10"
                  rx="2.5"
                  stroke="#34D399"
                  strokeWidth="2.4"
                />
                <path
                  d="M8 11V7a4 4 0 0 1 7.6-1.7"
                  stroke="#34D399"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div>
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 58,
                  lineHeight: 0.98,
                  letterSpacing: 2,
                  color: '#FFFFFF',
                  textShadow: '0 0 22px rgba(16, 185, 129, 0.7)',
                  textTransform: 'uppercase',
                }}
              >
                {stripEmojis(title)}
              </div>
              <div
                style={{
                  fontFamily: FONT_CONDENSED,
                  fontSize: 31,
                  letterSpacing: 1.5,
                  color: '#6EE7B7',
                  marginTop: 3,
                  textTransform: 'uppercase',
                }}
              >
                {stripEmojis(subtitle)}
              </div>
            </div>
          </div>

          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 28,
              fontWeight: 800,
              color: '#A7F3D0',
            }}
          >
            {Math.round(barProgress)}%
          </div>
        </div>

        {/* Glowing Game HUD Progress Sweep */}
        <div
          style={{
            width: '100%',
            height: 16,
            borderRadius: 999,
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            border: '1px solid rgba(52, 211, 153, 0.35)',
            overflow: 'hidden',
            marginBottom: 12,
          }}
        >
          <div
            style={{
              width: `${barProgress}%`,
              height: '100%',
              borderRadius: 999,
              background: `linear-gradient(90deg, ${NEON_EMERALD} 0%, #34D399 65%, ${NEON_CYAN} 100%)`,
              boxShadow: '0 0 18px rgba(52, 211, 153, 0.9)',
            }}
          />
        </div>

        {/* Interactive Map Callout Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: FONT_MONO,
            fontSize: 22,
            fontWeight: 800,
            color: '#E2E8F0',
            letterSpacing: 0.9,
          }}
        >
          <span>{stripEmojis(cta)}</span>
          <span style={{ color: NEON_CYAN }}>16K 3D MAP</span>
        </div>
      </div>
    </div>
  );
};
