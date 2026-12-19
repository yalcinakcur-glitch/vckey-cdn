import React from 'react';
import { AbsoluteFill, Img, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveGamerFonts } from '../lib/fonts';
import { SAFE_ZONE } from '../lib/safe';

export interface FullBleedStageProps {
  logoSrc: string;
  websiteDomain?: string;
  showSafeZoneDebug?: boolean;
  children: React.ReactNode;
}

export const FullBleedStage: React.FC<FullBleedStageProps> = ({
  logoSrc,
  websiteDomain = 'VICECITYKEY.COM',
  showSafeZoneDebug = false,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const gf = getActiveGamerFonts();

  const settle = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 220, mass: 0.6 },
  });
  const cleanDomain = websiteDomain.toUpperCase();

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      <AbsoluteFill>{children}</AbsoluteFill>

      {/* Top Soft Dark Cinematic Vignette */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 520,
          background:
            'linear-gradient(180deg, rgba(4, 7, 15, 0.88) 0%, rgba(4, 7, 15, 0.60) 46%, rgba(4, 7, 15, 0.16) 80%, rgba(4, 7, 15, 0) 100%)',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      />

      {/* Bottom Soft Dark Cinematic Vignette */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 660,
          background:
            'linear-gradient(0deg, rgba(4, 7, 15, 0.90) 0%, rgba(4, 7, 15, 0.66) 46%, rgba(4, 7, 15, 0.20) 78%, rgba(4, 7, 15, 0) 100%)',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      />

      {/* USER LOCKED BRAND MARK: Pure Black Circle Behind Key Icon ONLY + 100% Frameless VICECITYKEY / VICECITYKEY.COM */}
      <div
        style={{
          position: 'absolute',
          top: 118,
          left: 44,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          transform: `scale(${(0.97 + 0.03 * settle).toFixed(4)})`,
          transformOrigin: 'top left',
          zIndex: 34,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            backgroundColor: '#000000',
            border: '1.5px solid rgba(36, 46, 66, 0.85)',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Img
            src={staticFile(logoSrc)}
            style={{
              width: 44,
              height: 44,
              objectFit: 'contain',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div
            style={{
              fontFamily: "'Russo One', 'Anton', sans-serif",
              fontSize: 33,
              lineHeight: 0.98,
              letterSpacing: 1.2,
              WebkitTextStroke: '6px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 5px 14px rgba(0, 0, 0, 0.95)',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span style={{ color: '#FFFFFF' }}>VICE</span>
            <span style={{ color: '#38EFFF' }}>CITY</span>
            <span style={{ color: '#FF2E7E' }}>KEY</span>
          </div>
          <div
            style={{
              fontFamily: gf.hud,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 19,
              lineHeight: 1.05,
              letterSpacing: 1.6,
              color: '#38EFFF',
              marginTop: 3,
              WebkitTextStroke: '4.5px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 0 14px rgba(56, 239, 255, 0.45), 0 4px 10px rgba(0, 0, 0, 0.95)',
            }}
          >
            {cleanDomain}
          </div>
        </div>
      </div>

      {/* Subtle Ultra-Transparent Center Watermark (x=540px, opacity=0.14) */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '51%',
          transform: 'translate(-50%, -50%)',
          fontFamily: gf.hud,
          fontSize: 27,
          fontWeight: 700,
          letterSpacing: '0.14em',
          color: '#FFFFFF',
          opacity: 0.14,
          textShadow: '0 1px 4px rgba(0, 0, 0, 0.45)',
          whiteSpace: 'nowrap',
          userSelect: 'none',
          pointerEvents: 'none',
          zIndex: 25,
        }}
      >
        {cleanDomain.toLowerCase()}
      </div>

      {showSafeZoneDebug ? (
        <div
          style={{
            position: 'absolute',
            left: SAFE_ZONE.left,
            top: SAFE_ZONE.top,
            width: SAFE_ZONE.maxWidth,
            height: SAFE_ZONE.bottom - SAFE_ZONE.top,
            border: '2px dashed rgba(34, 211, 238, 0.75)',
            zIndex: 99,
            pointerEvents: 'none',
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
