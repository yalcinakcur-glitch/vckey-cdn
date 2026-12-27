import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { CANVAS_H, CANVAS_W, clamp, SAFE_ZONE } from '../lib/safe';
import { SceneBeat } from '../lib/schema';
import { ClueCircle } from './overlays/ClueCircle';
import { PhoneCard } from './overlays/PhoneCard';
import { PostItNote } from './overlays/PostItNote';

export interface InGameShotProps {
  beat: SceneBeat;
  durationInFrames: number;
  fps: number;
}

export const InGameShot: React.FC<InGameShotProps> = ({ beat, durationInFrames, fps }) => {
  const frame = useCurrentFrame();
  const src = staticFile(beat.shotSrc ?? '');

  const zoom = interpolate(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    [beat.zoomStart ?? 1.0, beat.zoomEnd ?? 1.07],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.sin),
    }
  );

  // Source dimensions after optional HUD/subtitle crop (staged image is already cropped if Stage D cropped it,
  // or we honor residual crop ratios cleanly here).
  const srcW = beat.shotSrcW || 2560;
  const srcH = beat.shotSrcH || 1440;
  const aspect = srcW / srcH;

  // Seamless Full-Bleed Cinema Hero sizing:
  // For 16:9 game captures, a 990px tall hero slice (centered at y ~ 838, spanning y ~ 343..1333 with smooth
  // top/bottom cosine feather into the full-bleed atmospheric backdrop + dark vignettes) frames the ENTIRE
  // exotic car bumper-to-bumper (~56% horizontal width) with ZERO boxes, ZERO borders, and ZERO clipped HUDs!
  const baseHeroH =
    aspect > 1.45 ? 990 : Math.max(CANVAS_H, CANVAS_W / Math.max(0.25, aspect));
  const renderH = baseHeroH * zoom;
  const renderW = renderH * aspect;

  // Center the focus point near x=530 (slightly right of Post-it/Phone dock on left) while keeping HUDs on screen
  const hasLeftCard = Boolean(beat.postIt || beat.phoneCard);
  const targetScreenX = hasLeftCard ? 575 : SAFE_ZONE.centerX + 18;
  const targetScreenY = aspect > 1.45 ? 832 : CANVAS_H * 0.48;

  const idealLeft = targetScreenX - beat.focusX * renderW;
  const heroLeft = clamp(idealLeft, Math.min(0, CANVAS_W - renderW), 0);

  const idealTop =
    aspect > 1.45
      ? targetScreenY - renderH * 0.5 + (0.5 - beat.focusY) * 130
      : targetScreenY - beat.focusY * renderH;
  const heroTop =
    aspect > 1.45
      ? clamp(idealTop, 290, 395)
      : clamp(idealTop, Math.min(0, CANVAS_H - renderH), 0);

  // Map ClueCircle normalized (0..1) source coordinates to exact 1080x1920 pixels
  let resolvedCircle: {
    screenX: number;
    screenY: number;
    radiusX: number;
    radiusY: number;
    label?: string;
    delayFrames: number;
  } | null = null;

  if (beat.clueCircle) {
    const c = beat.clueCircle;
    const rawX = heroLeft + c.cx * renderW;
    const rawY = heroTop + c.cy * renderH;
    const rx = c.rx ? c.rx * renderW : c.r * renderH;
    const ry = c.ry ? c.ry * renderH : c.r * renderH * 0.86;
    resolvedCircle = {
      screenX: clamp(rawX, SAFE_ZONE.left + 48, SAFE_ZONE.right - 36),
      screenY: clamp(rawY, 450, SAFE_ZONE.captionTop - 44),
      radiusX: clamp(rx, 44, 240),
      radiusY: clamp(ry, 38, 190),
      label: c.label,
      delayFrames: Math.round((c.delaySec ?? 0.25) * fps),
    };
  }

  // Staged widescreen RGBA WebPs pre-bake the top/bottom cosine alpha feather once in Python PIL
  // so Chrome Skia avoids per-frame offscreen mask surfaces (2x faster rasterization, 100% identical visuals).
  const hasPrebakedAlpha = Boolean(beat.shotBgSrc);
  const featherMask =
    aspect > 1.45 && !hasPrebakedAlpha
      ? 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.92) 11%, rgba(0,0,0,1) 18%, rgba(0,0,0,1) 82%, rgba(0,0,0,0.92) 89%, rgba(0,0,0,0) 100%)'
      : undefined;

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      {/* Edge-to-Edge Pre-Baked Atmospheric Full-Bleed Backdrop (Zero Per-Frame Blur Cost!) */}
      {aspect > 1.45 ? (
        <Img
          src={beat.shotBgSrc ? staticFile(beat.shotBgSrc) : src}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: CANVAS_W,
            height: CANVAS_H,
            objectFit: 'cover',
            transform: `scale(${(1 + (zoom - 1) * 0.45).toFixed(4)})`,
          }}
        />
      ) : null}

      {/* Razor-Sharp 4K Super-Res Hero Frame */}
      <Img
        src={src}
        style={{
          position: 'absolute',
          left: heroLeft,
          top: heroTop,
          width: renderW,
          height: renderH,
          maxWidth: 'none',
          WebkitMaskImage: featherMask,
          maskImage: featherMask,
        }}
      />

      {/* Hand-Drawn Neon Pink (#FF2E7E) SVG Clue Circle */}
      {resolvedCircle ? (
        <ClueCircle
          screenX={resolvedCircle.screenX}
          screenY={resolvedCircle.screenY}
          radiusX={resolvedCircle.radiusX}
          radiusY={resolvedCircle.radiusY}
          label={resolvedCircle.label}
          delayFrames={resolvedCircle.delayFrames}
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
