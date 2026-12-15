import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { FONT_MONO } from '../lib/fonts';
import { CANVAS_H, CANVAS_W, clamp, SAFE_ZONE, stripEmojis } from '../lib/safe';
import { SceneBeat } from '../lib/schema';
import { NEON_CYAN, NEON_PINK } from '../lib/theme';
import { ClueCircle } from './overlays/ClueCircle';
import { PhoneCard } from './overlays/PhoneCard';
import { PostItNote } from './overlays/PostItNote';

export interface SpeedRampGameplaySceneProps {
  beat: SceneBeat;
  durationInFrames: number;
  fps: number;
  enableAnalogGlitchFx?: boolean;
}

export const SpeedRampGameplayScene: React.FC<SpeedRampGameplaySceneProps> = ({
  beat,
  durationInFrames,
  fps,
  enableAnalogGlitchFx = false,
}) => {
  const frame = useCurrentFrame();
  const progress = clamp(frame / Math.max(1, durationInFrames - 1), 0, 1);

  const heroRect = beat.videoHeroRect ?? {
    left: 0,
    top: 0,
    width: CANVAS_W,
    height: CANVAS_H,
  };
  const hasLeftCard = Boolean(beat.postIt || beat.phoneCard);

  let resolvedCircle: {
    screenX: number;
    screenY: number;
    endScreenX: number;
    endScreenY: number;
    radiusX: number;
    radiusY: number;
    label?: string;
    delayFrames: number;
    holdFrames: number;
  } | null = null;

  if (beat.clueCircle) {
    const c = beat.clueCircle;
    const rawX = heroRect.left + c.cx * heroRect.width;
    const rawY = heroRect.top + c.cy * heroRect.height;
    const rawEndX = heroRect.left + (c.endCx ?? c.cx) * heroRect.width;
    const rawEndY = heroRect.top + (c.endCy ?? c.cy) * heroRect.height;
    const minSide = Math.min(heroRect.width, heroRect.height);
    const rx = c.rx ? c.rx * heroRect.width : c.r * minSide;
    const ry = c.ry ? c.ry * heroRect.height : c.r * minSide * 0.88;
    const delayFrames = Math.round((c.delaySec ?? 0.35) * fps);
    const holdFrames = Math.min(
      Math.round((c.holdSec ?? 1.55) * fps),
      Math.max(24, durationInFrames - delayFrames - 14)
    );
    resolvedCircle = {
      screenX: clamp(rawX, SAFE_ZONE.left + 52, SAFE_ZONE.right - 44),
      screenY: clamp(rawY, 455, SAFE_ZONE.captionTop - 48),
      endScreenX: clamp(rawEndX, SAFE_ZONE.left + 52, SAFE_ZONE.right - 44),
      endScreenY: clamp(rawEndY, 455, SAFE_ZONE.captionTop - 48),
      radiusX: clamp(rx, 46, 236),
      radiusY: clamp(ry, 40, 196),
      label: c.label,
      delayFrames,
      holdFrames,
    };
  }

  // Upgrade B: Tactical Analog Static + Micro-Glitch FX layer (zIndex: 8, strictly below headers/captions/cards)
  const isEntryGlitch = enableAnalogGlitchFx && frame < 12;
  const isClueLockGlitch =
    enableAnalogGlitchFx &&
    Boolean(resolvedCircle) &&
    frame >= (resolvedCircle?.delayFrames ?? 9999) &&
    frame < (resolvedCircle?.delayFrames ?? 9999) + 10;
  const isCadenceGlitch = enableAnalogGlitchFx && frame >= 18 && frame % 87 < 6;
  const glitchBurstActive = isEntryGlitch || isClueLockGlitch || isCadenceGlitch;
  const glitchIntensity = isEntryGlitch ? 1.0 : isClueLockGlitch ? 0.92 : isCadenceGlitch ? 0.72 : 0;

  // Format v5.1: ZERO slow-motion (<1.0x BANNED!) — natural 1.00x real-time 60 FPS + gentle 1.15x-1.32x approach ONLY
  const activePhase = beat.speedRampPhases?.find(
    (p) => progress >= p.startProgress && progress <= p.endProgress + 0.001
  );
  const currentSpeed = Math.max(1.0, Math.min(1.35, activePhase?.speed ?? 1.0));
  const isBrisk = currentSpeed >= 1.12;

  const rawCustomBadge = stripEmojis(activePhase?.label ?? beat.speedBadge ?? '')
    .replace(/\b0\.[0-9]+X\b/gi, '')
    .replace(/\bSLOW[-\s]?MO(TION)?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const badgeText = (
    rawCustomBadge || (isBrisk ? `${currentSpeed.toFixed(2).replace(/0$/, '')}X APPROACH` : 'LIVE IN-GAME • 60 FPS')
  ).toUpperCase();

  const badgeIn = spring({
    frame: Math.max(0, frame - 3),
    fps,
    config: { damping: 15, stiffness: 210 },
  });
  const badgeColor = isBrisk ? NEON_CYAN : NEON_PINK;
  const pulse = 0.76 + 0.24 * Math.sin(frame / 7);

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      {/* Natural 1.00x-1.32x, Muted, Watermark-Free 60 FPS 1080x1920 Gameplay Stream */}
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: CANVAS_W,
            height: CANVAS_H,
            objectFit: 'cover',
          }}
        />
      ) : null}

      {/* Tactical Analog CRT Scanlines & Deterministic Micro-Glitch Tear Layer (zIndex: 8, below all text/HUD) */}
      {enableAnalogGlitchFx ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 8,
            pointerEvents: 'none',
            overflow: 'hidden',
          }}
        >
          {/* Subtle CRT scanline shimmer */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, rgba(0,0,0,0.20) 2px, rgba(0,0,0,0.20) 4px)',
              backgroundPosition: `0px ${(frame * 2) % 8}px`,
              opacity: glitchBurstActive ? 0.52 : 0.30,
            }}
          />

          {/* Deterministic 6-frame horizontal glitch tear bars + neon crimson/cyan edge static spikes */}
          {glitchBurstActive ? (
            <>
              {[0, 1, 2, 3].map((idx) => {
                const hSeed = Math.sin((frame + 1) * 19.7 + idx * 13.3);
                const ySeed = Math.cos((frame + 1) * 11.1 + idx * 7.9);
                const topPx = Math.round(heroRect.top + ((ySeed + 1) * 0.45 + 0.05) * heroRect.height);
                const barH = 4 + Math.round(Math.abs(hSeed) * 14);
                const offsetX = Math.round(hSeed * 28);
                const isPink = idx % 2 === 0;
                return (
                  <div
                    key={idx}
                    style={{
                      position: 'absolute',
                      left: offsetX,
                      right: -offsetX,
                      top: topPx,
                      height: barH,
                      background: isPink
                        ? `linear-gradient(90deg, rgba(255,46,126,${(0.42 * glitchIntensity).toFixed(2)}) 0%, rgba(255,255,255,${(0.18 * glitchIntensity).toFixed(2)}) 38%, rgba(0,240,255,${(0.32 * glitchIntensity).toFixed(2)}) 100%)`
                        : `linear-gradient(90deg, rgba(0,240,255,${(0.36 * glitchIntensity).toFixed(2)}) 0%, rgba(255,46,126,${(0.28 * glitchIntensity).toFixed(2)}) 64%, rgba(255,255,255,${(0.15 * glitchIntensity).toFixed(2)}) 100%)`,
                      mixBlendMode: 'screen',
                      opacity: 0.78 * glitchIntensity,
                    }}
                  />
                );
              })}
              {/* Brief neon crimson / cyan lateral edge static spikes */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxShadow: `inset 14px 0 34px rgba(255, 46, 126, ${(0.34 * glitchIntensity).toFixed(2)}), inset -14px 0 34px rgba(0, 240, 255, ${(0.34 * glitchIntensity).toFixed(2)})`,
                }}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {/* Tactical In-Game Telemetry Pill (Top-Right inside Multi-Platform Safe-Zone) */}
      <div
        style={{
          position: 'absolute',
          right: CANVAS_W - SAFE_ZONE.right,
          top: 456,
          transform: `scale(${(0.88 + 0.12 * badgeIn).toFixed(4)})`,
          opacity: badgeIn,
          backgroundColor: 'rgba(6, 10, 20, 0.88)',
          border: `1.8px solid ${badgeColor}`,
          borderRadius: 999,
          padding: '6px 15px',
          boxShadow: !isBrisk
            ? `0 0 ${Math.round(18 * pulse)}px rgba(255, 46, 126, 0.50), 0 8px 18px rgba(0, 0, 0, 0.72)`
            : '0 8px 18px rgba(0, 0, 0, 0.70)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          zIndex: 17,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: 9,
            height: 9,
            borderRadius: '50%',
            backgroundColor: badgeColor,
            boxShadow: `0 0 10px ${badgeColor}`,
            opacity: !isBrisk ? pulse : 0.92,
          }}
        />
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 15.5,
            fontWeight: 800,
            letterSpacing: 1.2,
            color: '#FFFFFF',
          }}
        >
          {badgeText}
        </span>
      </div>

      {/* Hand-Drawn Neon Pink (#FF2E7E) SVG Clue Circle (Auto-Dismissing & Target-Tracking) */}
      {resolvedCircle ? (
        <ClueCircle
          screenX={resolvedCircle.screenX}
          screenY={resolvedCircle.screenY}
          endScreenX={resolvedCircle.endScreenX}
          endScreenY={resolvedCircle.endScreenY}
          radiusX={resolvedCircle.radiusX}
          radiusY={resolvedCircle.radiusY}
          label={resolvedCircle.label}
          delayFrames={resolvedCircle.delayFrames}
          holdFrames={resolvedCircle.holdFrames}
          avoidLeftCard={hasLeftCard}
        />
      ) : null}

      {/* Spring-Animated Taped Yellow Post-it Code/Clue Note */}
      {beat.postIt ? (
        <PostItNote
          spec={beat.postIt}
          delayFrames={Math.round((beat.postIt.delaySec ?? 0.45) * fps)}
        />
      ) : null}

      {/* Spring-Animated Tilted In-Game WAiNK / GPS Phone Card */}
      {beat.phoneCard ? (
        <PhoneCard
          spec={beat.phoneCard}
          delayFrames={Math.round((beat.phoneCard.delaySec ?? 0.35) * fps)}
        />
      ) : null}
    </AbsoluteFill>
  );
};
