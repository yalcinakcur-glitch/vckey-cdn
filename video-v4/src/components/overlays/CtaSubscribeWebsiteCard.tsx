import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { CtaCardSpec } from '../../lib/schema';
import { NEON_CYAN, NEON_EMERALD, NEON_PINK, POSTIT_YELLOW } from '../../lib/theme';

export interface CtaSubscribeWebsiteCardProps {
  spec?: CtaCardSpec;
  delayFrames?: number;
}

export const CtaSubscribeWebsiteCard: React.FC<CtaSubscribeWebsiteCardProps> = ({
  spec,
  delayFrames = 10,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = Math.max(0, frame - delayFrames);

  const entry = spring({
    frame: localFrame,
    fps,
    config: { damping: 13.5, stiffness: 195, mass: 0.68 },
  });

  const pulse = 0.76 + 0.24 * Math.sin(frame / 7.5);
  const subline = stripEmojis(
    spec?.subline ?? 'ALL EASTER EGG PINS & 100% COMPLETION TRACKER'
  ).toUpperCase();
  const domainLine = stripEmojis(
    spec?.domain ?? 'VICECITYKEY.COM • 16K 3D GTA 6 MAP'
  ).toUpperCase();

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        top: 966,
        transform: `translateY(${(1 - entry) * 36}px) scale(${(0.93 + 0.07 * entry).toFixed(4)})`,
        opacity: entry,
        zIndex: 24,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          background: 'linear-gradient(180deg, rgba(8, 14, 28, 0.94) 0%, rgba(5, 9, 19, 0.97) 100%)',
          border: `2.5px solid ${NEON_CYAN}`,
          borderRadius: 22,
          padding: '15px 22px 16px 22px',
          boxShadow: `0 0 ${Math.round(32 * pulse)}px rgba(34, 211, 238, 0.46), 0 18px 36px rgba(0, 0, 0, 0.84)`,
          display: 'flex',
          flexDirection: 'column',
          gap: 11,
        }}
      >
        {/* Top Action Row: SUBSCRIBE + SAVE & SHARE */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          {/* SUBSCRIBE Button Pill */}
          <div
            style={{
              flex: 1,
              height: 54,
              borderRadius: 14,
              background: `linear-gradient(90deg, ${NEON_PINK} 0%, #E11D48 100%)`,
              border: '2px solid rgba(255, 255, 255, 0.78)',
              boxShadow: `0 0 ${Math.round(22 * pulse)}px rgba(255, 46, 126, 0.65)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <path
                d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M13.73 21a2 2 0 0 1-3.46 0"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 31,
                letterSpacing: 1.5,
                color: '#FFFFFF',
                lineHeight: 1,
              }}
            >
              SUBSCRIBE
            </span>
          </div>

          {/* SAVE & SHARE Button Pill */}
          <div
            style={{
              flex: 1.15,
              height: 54,
              borderRadius: 14,
              background: 'linear-gradient(90deg, rgba(14, 34, 54, 0.96) 0%, rgba(9, 26, 44, 0.96) 100%)',
              border: `2px solid ${POSTIT_YELLOW}`,
              boxShadow: `0 0 ${Math.round(18 * pulse)}px rgba(250, 204, 21, 0.42)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            <svg width={23} height={23} viewBox="0 0 24 24" fill="none">
              <path
                d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
                stroke={POSTIT_YELLOW}
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
            <span
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 29,
                letterSpacing: 1.3,
                color: POSTIT_YELLOW,
                lineHeight: 1,
              }}
            >
              SAVE & SHARE
            </span>
          </div>
        </div>

        {/* Website 16K 3D Map + All Easter Eggs & 100% Tracker Destination Strip */}
        <div
          style={{
            background: 'linear-gradient(90deg, rgba(6, 24, 36, 0.95) 0%, rgba(10, 20, 38, 0.95) 100%)',
            border: '1.5px solid rgba(56, 189, 248, 0.55)',
            borderRadius: 14,
            padding: '10px 16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 32,
              lineHeight: 1.02,
              letterSpacing: 1.5,
              color: '#FFFFFF',
              textAlign: 'center',
            }}
          >
            <span style={{ color: NEON_CYAN }}>{domainLine}</span>
          </div>
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 17.5,
              fontWeight: 800,
              letterSpacing: 0.9,
              color: NEON_EMERALD,
              textAlign: 'center',
            }}
          >
            {subline}
          </div>
        </div>
      </div>
    </div>
  );
};
