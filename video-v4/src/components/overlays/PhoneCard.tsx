import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { PhoneCardSpec } from '../../lib/schema';
import { NEON_PINK } from '../../lib/theme';

export const PhoneCard: React.FC<{ spec: PhoneCardSpec; delayFrames: number }> = ({
  spec,
  delayFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = frame - delayFrames;
  if (localFrame < 0) {
    return null;
  }

  const slide = spring({
    frame: localFrame,
    fps,
    config: { damping: 13, stiffness: 175, mass: 0.72 },
  });

  const translateX = interpolate(slide, [0, 1], [-380, 0]);
  const rotate = interpolate(slide, [0, 1], [-4, 5.5]);
  const radarPulse = 0.65 + 0.35 * Math.sin(localFrame / 6);

  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE_ZONE.leftRail + 12,
        top: 790,
        width: 348,
        transform: `translateX(${translateX}px) rotate(${rotate}deg)`,
        transformOrigin: 'bottom left',
        zIndex: 18,
        pointerEvents: 'none',
      }}
    >
      {/* In-Game Smartphone Bezel */}
      <div
        style={{
          background: 'linear-gradient(160deg, #1E293B 0%, #090D16 100%)',
          borderRadius: 34,
          padding: 10,
          border: `2.5px solid rgba(255,255,255,0.28)`,
          boxShadow: `0 22px 44px rgba(0,0,0,0.78), 0 0 28px ${spec.accentColor}44`,
        }}
      >
        <div
          style={{
            background: 'linear-gradient(180deg, #0B1324 0%, #080C17 100%)',
            borderRadius: 25,
            padding: '16px 18px 18px 18px',
            border: `1.5px solid ${spec.accentColor}66`,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Speaker Notch + App Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
              paddingBottom: 8,
              borderBottom: '1px solid rgba(148,163,184,0.22)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  backgroundColor: NEON_PINK,
                  boxShadow: `0 0 12px ${NEON_PINK}`,
                  opacity: radarPulse,
                }}
              />
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: 0.8,
                  color: spec.accentColor,
                }}
              >
                {stripEmojis(spec.appTitle)}
              </span>
            </div>
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: 14,
                color: '#94A3B8',
                marginLeft: 8,
                whiteSpace: 'nowrap',
              }}
            >
              5G • GPS
            </span>
          </div>

          {/* Pin Title */}
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 34,
              lineHeight: 1.04,
              letterSpacing: 0.9,
              color: '#FFFFFF',
              marginBottom: 6,
              textTransform: 'uppercase',
            }}
          >
            {stripEmojis(spec.pinTitle ?? spec.title ?? 'VERIFIED PIN')}
          </div>

          {/* Region Label */}
          <div
            style={{
              fontFamily: FONT_CONDENSED,
              fontSize: 26,
              letterSpacing: 1.2,
              color: '#CBD5E1',
              marginBottom: 12,
              textTransform: 'uppercase',
            }}
          >
            {stripEmojis(spec.regionLabel ?? spec.subtitle ?? '')}
          </div>

          {/* GPS Coordinate Strip */}
          <div
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              border: `1.5px solid ${spec.accentColor ?? spec.accent ?? '#22D3EE'}88`,
              borderRadius: 12,
              padding: '8px 12px',
              marginBottom: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontFamily: FONT_MONO, fontSize: 17, color: '#94A3B8' }}>MAP PIN</span>
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: 19,
                fontWeight: 800,
                color: '#FFFFFF',
              }}
            >
              {stripEmojis(spec.coordsLabel ?? 'VICECITYKEY.COM')}
            </span>
          </div>

          {/* Status Pill */}
          <div
            style={{
              background: `linear-gradient(90deg, ${spec.accentColor ?? spec.accent ?? '#22D3EE'}33 0%, rgba(255,46,126,0.26) 100%)`,
              border: `1.5px solid ${spec.accentColor ?? spec.accent ?? '#22D3EE'}`,
              borderRadius: 999,
              padding: '6px 14px',
              textAlign: 'center',
              fontFamily: FONT_CONDENSED,
              fontSize: 25,
              letterSpacing: 1.4,
              color: '#FFFFFF',
              textTransform: 'uppercase',
            }}
          >
            {stripEmojis(spec.statusBadge)}
          </div>
        </div>
      </div>
    </div>
  );
};
