import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { getActiveGamerFonts } from '../lib/fonts';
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
}) => {
  const frame = useCurrentFrame();
  const gf = getActiveGamerFonts();
  const progress = clamp(frame / Math.max(1, durationInFrames - 1), 0, 1);

  const heroRect = beat.videoHeroRect ?? { left: 0, top: 0, width: CANVAS_W, height: CANVAS_H };
  const hasLeftCard = Boolean(beat.postIt || beat.phoneCard);

  let resolvedCircle: any = null;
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
      Math.round((c.holdSec ?? 1.45) * fps),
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

  const activePhase = beat.speedRampPhases?.find(
    (p) => progress >= p.startProgress && progress <= p.endProgress + 0.001
  );
  const currentSpeed = Math.max(1.0, Math.min(1.35, activePhase?.speed ?? 1.0));
  const isBrisk = currentSpeed >= 1.12;
  const rawCustomBadge = stripEmojis(activePhase?.label ?? beat.speedBadge ?? '')
    .replace(/\b0\.[0-9]+X\b/gi, '')
    .replace(/\bSLOW[-\s]?MO(TION)?\b/gi, '')
    .trim();
  const badgeText = (
    rawCustomBadge || (isBrisk ? `${currentSpeed.toFixed(2).replace(/0$/, '')}X APPROACH` : 'LIVE IN-GAME • 60 FPS')
  ).toUpperCase();

  const badgeIn = spring({ frame: Math.max(0, frame - 3), fps, config: { damping: 15, stiffness: 210 } });
  const badgeColor = isBrisk ? NEON_CYAN : NEON_PINK;

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{ position: 'absolute', left: 0, top: 0, width: CANVAS_W, height: CANVAS_H, objectFit: 'cover' }}
        />
      ) : null}

      {/* 100% Frameless Gamer HUD Telemetry Line (Top-Right, ZERO Pill Box!) */}
      <div
        style={{
          position: 'absolute',
          right: CANVAS_W - SAFE_ZONE.right,
          top: 454,
          opacity: badgeIn,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          zIndex: 17,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            backgroundColor: badgeColor,
            boxShadow: `0 0 12px ${badgeColor}`,
          }}
        />
        <span
          style={{
            fontFamily: gf.hud,
            fontStyle: 'italic',
            fontWeight: 700,
            fontSize: 19,
            letterSpacing: 1.3,
            color: '#FFFFFF',
            WebkitTextStroke: '5px #040710',
            paintOrder: 'stroke fill',
            textShadow: '0 4px 12px rgba(0, 0, 0, 0.95)',
          }}
        >
          {badgeText}
        </span>
      </div>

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

      {beat.postIt ? (
        <PostItNote spec={beat.postIt} delayFrames={Math.round((beat.postIt.delaySec ?? 0.45) * fps)} />
      ) : null}

      {beat.phoneCard ? (
        <PhoneCard spec={beat.phoneCard} delayFrames={Math.round((beat.phoneCard.delaySec ?? 0.45) * fps)} />
      ) : null}
    </AbsoluteFill>
  );
};
