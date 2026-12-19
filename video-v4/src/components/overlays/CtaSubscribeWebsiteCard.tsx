import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveGamerFonts } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { CtaCardSpec } from '../../lib/schema';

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
  const gf = getActiveGamerFonts();
  const localFrame = Math.max(0, frame - delayFrames);

  const entry = spring({
    frame: localFrame,
    fps,
    config: { damping: 13.5, stiffness: 195, mass: 0.68 },
  });

  const pulse = 0.76 + 0.24 * Math.sin(frame / 7.5);
  const subline = stripEmojis(
    spec?.subline ?? '16K 3D MAP • ALL EASTER EGGS & 100% TRACKER'
  ).toUpperCase();

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        top: 968,
        transform: `translateY(${(1 - entry) * 32}px) scale(${(0.93 + 0.07 * entry).toFixed(4)})`,
        opacity: entry,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 10,
        zIndex: 24,
        pointerEvents: 'none',
      }}
    >
      {/* 100% Frameless Gamer SUBSCRIBE + SAVE & SHARE Callout */}
      <div
        style={{
          fontFamily: gf.display,
          fontSize: Math.round(48 * gf.sizeScale),
          lineHeight: 1.0,
          letterSpacing: 1.5,
          WebkitTextStroke: '9px #040710',
          paintOrder: 'stroke fill',
          textShadow: `0 0 ${Math.round(26 * pulse)}px rgba(255, 46, 126, 0.72), 0 8px 20px rgba(0, 0, 0, 0.96)`,
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ color: '#FF2E7E' }}>SUBSCRIBE</span>
        <span style={{ color: '#FFFFFF' }}>  •  </span>
        <span style={{ color: '#FFD60A' }}>SAVE & SHARE</span>
      </div>

      {/* 100% Frameless VICECITYKEY.COM Website Callout */}
      <div
        style={{
          fontFamily: gf.display,
          fontSize: Math.round(52 * gf.sizeScale),
          lineHeight: 1.0,
          letterSpacing: 1.8,
          color: '#38EFFF',
          WebkitTextStroke: '10px #040710',
          paintOrder: 'stroke fill',
          textShadow: `0 0 ${Math.round(28 * pulse)}px rgba(56, 239, 255, 0.75), 0 8px 22px rgba(0, 0, 0, 0.96)`,
          whiteSpace: 'nowrap',
        }}
      >
        VICECITYKEY.COM
      </div>

      <div
        style={{
          fontFamily: gf.hud,
          fontStyle: gf.hudStyle,
          fontWeight: 700,
          fontSize: 25,
          letterSpacing: 1.2,
          color: '#34D399',
          WebkitTextStroke: '6.5px #040710',
          paintOrder: 'stroke fill',
          textShadow: '0 5px 14px rgba(0, 0, 0, 0.96)',
          whiteSpace: 'nowrap',
        }}
      >
        {subline}
      </div>
    </div>
  );
};
