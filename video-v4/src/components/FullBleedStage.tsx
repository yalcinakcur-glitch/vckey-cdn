import React from 'react';
import { AbsoluteFill, Img, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_DISPLAY, FONT_MONO } from '../lib/fonts';
import { SAFE_ZONE } from '../lib/safe';
import { NEON_CYAN, NEON_PINK } from '../lib/theme';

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

  // Format v5 rule: Top-left ViceCityKey badge + VICECITYKEY.COM sub-badge MUST be 100% continuously visible from frame 0 to final frame
  const settle = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 220, mass: 0.6 },
  });
  const livePulse = 0.72 + 0.28 * Math.sin(frame / 10);
  const cleanDomain = websiteDomain.toUpperCase();
  const dotIdx = cleanDomain.lastIndexOf('.');
  const domainMain = dotIdx > 0 ? cleanDomain.slice(0, dotIdx) : cleanDomain;
  const domainTld = dotIdx > 0 ? cleanDomain.slice(dotIdx) : '';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#050811',
        overflow: 'hidden',
      }}
    >
      {/* Full-Bleed Scene Layer (Zero Outer Frame / Zero Light-Blue Box) */}
      <AbsoluteFill>{children}</AbsoluteFill>

      {/* Top Soft Dark Cinematic Vignette */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 540,
          background:
            'linear-gradient(180deg, rgba(4, 7, 15, 0.86) 0%, rgba(4, 7, 15, 0.62) 48%, rgba(4, 7, 15, 0.18) 80%, rgba(4, 7, 15, 0) 100%)',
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
            'linear-gradient(0deg, rgba(4, 7, 15, 0.90) 0%, rgba(4, 7, 15, 0.68) 46%, rgba(4, 7, 15, 0.22) 78%, rgba(4, 7, 15, 0) 100%)',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      />

      {/* Top-Left Persistent Brand Stack: ViceCityKey Badge + Mandatory VICECITYKEY.COM Sub-Badge (100% of Frames) */}
      <div
        style={{
          position: 'absolute',
          top: 120,
          left: 44,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 6,
          transform: `scale(${(0.97 + 0.03 * settle).toFixed(4)})`,
          transformOrigin: 'top left',
          opacity: 1,
          zIndex: 34,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            height: 66,
            padding: '0 20px 0 12px',
            borderRadius: 19,
            background:
              'linear-gradient(135deg, rgba(11, 18, 35, 0.90) 0%, rgba(6, 10, 20, 0.84) 100%)',
            border: '1.5px solid rgba(255, 255, 255, 0.36)',
            boxShadow: '0 10px 26px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
            display: 'flex',
            alignItems: 'center',
            gap: 11,
          }}
        >
          <Img
            src={staticFile(logoSrc)}
            style={{
              width: 44,
              height: 44,
              objectFit: 'contain',
              filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.65))',
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 29,
                lineHeight: 0.98,
                letterSpacing: 1.1,
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <span style={{ color: '#FFFFFF' }}>VICE</span>
              <span style={{ color: NEON_CYAN }}>CITY</span>
              <span style={{ color: NEON_PINK }}>KEY</span>
            </div>
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 11.5,
                fontWeight: 800,
                letterSpacing: 1.25,
                color: 'rgba(226, 232, 240, 0.92)',
                marginTop: 2,
              }}
            >
              16K 3D GTA 6 MAP
            </div>
          </div>
        </div>

        {/* Mandatory Persistent Website Address Sub-Badge Immediately Underneath Logo (Frame 0 .. End) */}
        <div
          style={{
            height: 36,
            padding: '0 15px 0 12px',
            borderRadius: 11,
            background:
              'linear-gradient(90deg, rgba(5, 11, 23, 0.95) 0%, rgba(11, 22, 42, 0.92) 100%)',
            border: `1.8px solid ${NEON_CYAN}`,
            boxShadow: `0 0 ${Math.round(16 * livePulse)}px rgba(34, 211, 238, 0.42), 0 6px 16px rgba(0, 0, 0, 0.68)`,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              backgroundColor: NEON_PINK,
              boxShadow: `0 0 10px ${NEON_PINK}`,
              opacity: 0.78 + 0.22 * livePulse,
            }}
          />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 17.5,
              fontWeight: 900,
              letterSpacing: 1.75,
              lineHeight: 1,
              color: '#FFFFFF',
              textShadow: '0 0 10px rgba(34, 211, 238, 0.45)',
            }}
          >
            {domainMain}
            <span style={{ color: NEON_CYAN }}>{domainTld}</span>
          </span>
        </div>
      </div>

      {/* Format v5.1 Small Ultra-Transparent Center Watermark (100% of Frames, Never Hurts Watchability) */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '51%',
          transform: 'translate(-50%, -50%)',
          fontFamily: FONT_MONO,
          fontSize: 27,
          fontWeight: 800,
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

      {/* Optional Multi-Platform Safe-Zone Debug Overlay (Off in Production) */}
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
