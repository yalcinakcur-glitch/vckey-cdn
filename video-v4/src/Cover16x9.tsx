import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { z } from 'zod';
import { ensureV4FontsLoaded, FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from './lib/fonts';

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

  const topX = 60.5;
  const botX = 51.5;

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
      {/* Left: Pure Real HD Gameplay Frame */}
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
            objectPosition: '50% 45%',
            filter: 'contrast(1.06) saturate(1.12)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(4,7,14,0.68) 0%, rgba(4,7,14,0.08) 38%, rgba(4,7,14,0.22) 60%, rgba(4,7,14,0.88) 100%)',
          }}
        />
      </AbsoluteFill>

      {/* Right: Live 16K 3D Clean-Feed Map Frame */}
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
            transform: 'translateX(14%) scale(1.15)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(4,7,14,0.52) 0%, rgba(4,7,14,0.0) 35%, rgba(4,7,14,0.0) 70%, rgba(4,7,14,0.78) 100%)',
          }}
        />
      </AbsoluteFill>

      {/* Glowing Diagonal Neon Laser Split */}
      <svg
        width={1280}
        height={720}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }}
      >
        <line
          x1={(topX / 100) * 1280}
          y1={0}
          x2={(botX / 100) * 1280}
          y2={720}
          stroke={accentColor}
          strokeWidth={18}
          opacity={0.48}
        />
        <line
          x1={(topX / 100) * 1280}
          y1={0}
          x2={(botX / 100) * 1280}
          y2={720}
          stroke="#FFFFFF"
          strokeWidth={5}
          opacity={0.96}
        />
      </svg>

      {/* Top-Left Brand Badge + Persistent Domain */}
      <div
        style={{
          position: 'absolute',
          top: 26,
          left: 32,
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 6,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 16px',
            borderRadius: 12,
            backgroundColor: 'rgba(7, 11, 20, 0.78)',
            border: '1.5px solid rgba(255, 255, 255, 0.22)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
          }}
        >
          <Img src={staticFile(logoSrc)} style={{ width: 32, height: 32, objectFit: 'contain' }} />
          <span
            style={{
              fontFamily: FONT_CONDENSED,
              fontSize: 30,
              letterSpacing: '0.06em',
              color: '#FFFFFF',
              lineHeight: 1,
            }}
          >
            VICECITYKEY
          </span>
        </div>
        <div
          style={{
            padding: '4px 12px',
            borderRadius: 8,
            backgroundColor: 'rgba(7, 11, 20, 0.78)',
            border: `1.5px solid ${accentColor}`,
            fontFamily: FONT_MONO,
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: '0.12em',
            color: '#FFFFFF',
          }}
        >
          VICECITYKEY.COM
        </div>
      </div>

      {/* Top-Right 16K 3D Map Pill */}
      <div
        style={{
          position: 'absolute',
          top: 26,
          right: 32,
          zIndex: 10,
          padding: '8px 18px',
          borderRadius: 999,
          backgroundColor: 'rgba(7, 11, 20, 0.84)',
          border: `2px solid ${accentColor}`,
          boxShadow: `0 0 22px ${accentColor}55`,
          fontFamily: FONT_MONO,
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: '0.08em',
          color: '#FFFFFF',
        }}
      >
        LIVE 16K 3D MAP PIN
      </div>

      {/* Bottom-Left High-CTR 2-Line Display Headline + Reward Pill */}
      <div
        style={{
          position: 'absolute',
          left: 34,
          bottom: 28,
          maxWidth: 720,
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 8,
        }}
      >
        <div
          style={{
            padding: '6px 18px',
            borderRadius: 999,
            backgroundColor: accentColor,
            color: '#070B14',
            fontFamily: FONT_MONO,
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: '0.08em',
            boxShadow: `0 6px 24px ${accentColor}88`,
          }}
        >
          {pillText}
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 64,
            lineHeight: 0.96,
            letterSpacing: '0.02em',
            color: '#FFFFFF',
            textShadow: '0 6px 22px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.95)',
          }}
        >
          {headlineLine1}
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 68,
            lineHeight: 0.96,
            letterSpacing: '0.02em',
            color: accentColor,
            textShadow: '0 6px 22px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.95)',
          }}
        >
          {headlineLine2}
        </div>
      </div>

      {/* Subtle Center Watermark */}
      <div
        style={{
          position: 'absolute',
          right: 32,
          bottom: 26,
          zIndex: 10,
          fontFamily: FONT_MONO,
          fontSize: 15,
          fontWeight: 800,
          letterSpacing: '0.14em',
          color: 'rgba(255,255,255,0.72)',
          textShadow: '0 2px 8px rgba(0,0,0,0.9)',
        }}
      >
        ALL SECRETS & 100% TRACKER
      </div>
    </AbsoluteFill>
  );
};
