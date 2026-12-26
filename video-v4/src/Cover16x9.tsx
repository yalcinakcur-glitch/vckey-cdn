import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { z } from 'zod';
import { ensureV4FontsLoaded, FONT_BRAND, FONT_CONDENSED, FONT_DISPLAY } from './lib/fonts';

export const Cover16x9PropsSchema = z.object({
  jobId: z.string(),
  heroImgSrc: z.string(),
  map3dImgSrc: z.string(),
  logoSrc: z.string(),
  accentColor: z.string(),
  headlineLine1: z.string(),
  headlineLine2: z.string(),
  pillText: z.string(),
});

export type Cover16x9Props = z.infer<typeof Cover16x9PropsSchema>;

export const Cover16x9: React.FC<Cover16x9Props> = ({
  heroImgSrc,
  map3dImgSrc,
  logoSrc,
  accentColor,
  headlineLine1,
  headlineLine2,
  pillText,
}) => {
  ensureV4FontsLoaded();

  // Documentary 80/20 split: 80% Full-Bleed Real HD Gameplay + 20% Right-Edge Diagonal 16K 3D Map Inset
  const topX = 81.5;
  const botX = 72.5;

  return (
    <AbsoluteFill
      style={{
        width: 1280,
        height: 720,
        backgroundColor: '#050810',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Left 80%: Full-Bleed Real HD Gameplay Clue */}
      <AbsoluteFill
        style={{
          clipPath: `polygon(0% 0%, ${topX}% 0%, ${botX}% 100%, 0% 100%)`,
          WebkitClipPath: `polygon(0% 0%, ${topX}% 0%, ${botX}% 100%, 0% 100%)`,
        }}
      >
        <Img
          src={heroImgSrc ? staticFile(heroImgSrc) : ''}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '46% 45%',
            filter: 'contrast(1.08) saturate(1.14)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(4,7,14,0.62) 0%, rgba(4,7,14,0.06) 34%, rgba(4,7,14,0.18) 58%, rgba(4,7,14,0.90) 100%)',
          }}
        />
      </AbsoluteFill>

      {/* Right 20%: Sleek Diagonal 16K 3D Map Radar Inset */}
      <AbsoluteFill
        style={{
          clipPath: `polygon(${topX}% 0%, 100% 0%, 100% 100%, ${botX}% 100%)`,
          WebkitClipPath: `polygon(${topX}% 0%, 100% 0%, 100% 100%, ${botX}% 100%)`,
        }}
      >
        <Img
          src={map3dImgSrc ? staticFile(map3dImgSrc) : ''}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 50%',
            transform: 'translateX(36%) scale(1.22)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(4,7,14,0.58) 0%, rgba(4,7,14,0.08) 38%, rgba(4,7,14,0.08) 68%, rgba(4,7,14,0.82) 100%)',
          }}
        />
      </AbsoluteFill>

      {/* Glowing Diagonal Neon Laser Split */}
      <svg width={1280} height={720} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }}>
        <line x1={(topX / 100) * 1280} y1={0} x2={(botX / 100) * 1280} y2={720} stroke={accentColor} strokeWidth={16} opacity={0.48} />
        <line x1={(topX / 100) * 1280} y1={0} x2={(botX / 100) * 1280} y2={720} stroke="#FFFFFF" strokeWidth={4.5} opacity={0.96} />
      </svg>

      {/* Top-Left Brand Mark: Pure #000000 Black Circle Behind Key ONLY + 100% Frameless Text */}
      <div
        style={{
          position: 'absolute',
          top: 26,
          left: 30,
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: '50%',
            backgroundColor: '#000000',
            border: '1.5px solid rgba(36, 46, 66, 0.85)',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Img src={staticFile(logoSrc)} style={{ width: 36, height: 36, objectFit: 'contain' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              fontFamily: FONT_BRAND,
              fontSize: 30,
              lineHeight: 0.96,
              letterSpacing: 1.2,
              WebkitTextStroke: '5px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 5px 14px rgba(0,0,0,0.95)',
              display: 'flex',
            }}
          >
            <span style={{ color: '#FFFFFF' }}>VICE</span>
            <span style={{ color: '#38EFFF' }}>CITY</span>
            <span style={{ color: '#FF2E7E' }}>KEY</span>
          </div>
          <div
            style={{
              fontFamily: FONT_CONDENSED,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 17,
              letterSpacing: 1.6,
              color: '#38EFFF',
              marginTop: 2,
              WebkitTextStroke: '4px #040710',
              paintOrder: 'stroke fill',
            }}
          >
            VICECITYKEY.COM
          </div>
        </div>
      </div>

      {/* Top-Right Compact 16K 3D Map Callout */}
      <div
        style={{
          position: 'absolute',
          top: 26,
          right: 22,
          zIndex: 10,
          fontFamily: FONT_CONDENSED,
          fontStyle: 'italic',
          fontWeight: 700,
          fontSize: 22,
          letterSpacing: 1.2,
          color: '#FFFFFF',
          WebkitTextStroke: '5px #040710',
          paintOrder: 'stroke fill',
          textShadow: `0 0 18px ${accentColor}, 0 4px 12px rgba(0,0,0,0.95)`,
          textAlign: 'right',
        }}
      >
        {pillText}
      </div>

      {/* Bottom-Left Giant Frameless High-CTR 2-Line Documentary Hook */}
      <div
        style={{
          position: 'absolute',
          left: 34,
          bottom: 28,
          maxWidth: 910,
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 2,
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 74,
            lineHeight: 0.96,
            letterSpacing: '0.02em',
            color: '#FFFFFF',
            WebkitTextStroke: '10px #040710',
            paintOrder: 'stroke fill',
            textShadow: '0 8px 24px rgba(0,0,0,0.96)',
            whiteSpace: 'nowrap',
          }}
        >
          {headlineLine1}
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 80,
            lineHeight: 0.96,
            letterSpacing: '0.02em',
            color: accentColor,
            WebkitTextStroke: '11px #040710',
            paintOrder: 'stroke fill',
            textShadow: `0 0 28px ${accentColor}77, 0 8px 24px rgba(0,0,0,0.96)`,
            whiteSpace: 'nowrap',
          }}
        >
          {headlineLine2}
        </div>
      </div>
    </AbsoluteFill>
  );
};
