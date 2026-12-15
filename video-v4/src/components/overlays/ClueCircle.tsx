import React from 'react';
import { evolvePath } from '@remotion/paths';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_CONDENSED } from '../../lib/fonts';
import { clamp, SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { NEON_PINK } from '../../lib/theme';

export interface ClueCircleResolvedProps {
  screenX: number;
  screenY: number;
  endScreenX?: number;
  endScreenY?: number;
  radiusX: number;
  radiusY: number;
  label?: string;
  delayFrames: number;
  holdFrames?: number;
  avoidLeftCard?: boolean;
  seed?: number;
}

function buildHandDrawnLoopPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number
): string {
  const steps = 68;
  const totalAngle = Math.PI * 2.72; // 1.36 revolutions for authentic hand-sketched overshoot
  const startAngle = -Math.PI * 0.62;
  const pts: Array<[number, number]> = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const theta = startAngle + u * totalAngle;
    const loopDrift = u > 0.72 ? (u - 0.72) * 14 : 0;
    const wobbleX =
      Math.sin(theta * 3 + seed) * (rx * 0.045) +
      Math.cos(theta * 5 - seed * 0.7) * (rx * 0.022);
    const wobbleY =
      Math.cos(theta * 2 + seed * 1.3) * (ry * 0.048) +
      Math.sin(theta * 4 + seed) * (ry * 0.02);

    const x = cx + (rx + loopDrift + wobbleX) * Math.cos(theta);
    const y = cy + (ry - loopDrift * 0.4 + wobbleY) * Math.sin(theta);
    pts.push([Number(x.toFixed(2)), Number(y.toFixed(2))]);
  }

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i][0]} ${pts[i][1]}`;
  }
  return d;
}

export const ClueCircle: React.FC<ClueCircleResolvedProps> = ({
  screenX,
  screenY,
  endScreenX,
  endScreenY,
  radiusX,
  radiusY,
  label,
  delayFrames,
  holdFrames,
  avoidLeftCard = false,
  seed = 1.7,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = frame - delayFrames;
  const resolvedHold = Math.max(24, holdFrames ?? Math.round(1.55 * fps));
  const FADE_OUT_FRAMES = 14;
  if (localFrame < 0 || localFrame >= resolvedHold + FADE_OUT_FRAMES) {
    return null;
  }

  const drawProgress = interpolate(localFrame, [0, 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const trackProgress = interpolate(localFrame, [0, resolvedHold], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const curX = screenX + ((endScreenX ?? screenX) - screenX) * trackProgress;
  const curY = screenY + ((endScreenY ?? screenY) - screenY) * trackProgress;

  const exitProgress = interpolate(
    localFrame,
    [resolvedHold, resolvedHold + FADE_OUT_FRAMES],
    [0, 1],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.in(Easing.cubic),
    }
  );
  const exitOpacity = 1 - exitProgress;
  const exitScale = 1 + exitProgress * 0.08;

  const pulse = 1 + Math.sin(localFrame / 7.5) * 0.025;
  const rx = Math.max(38, radiusX * pulse);
  const ry = Math.max(34, radiusY * pulse);
  const pathD = buildHandDrawnLoopPath(curX, curY, rx, ry, seed);
  const evolved = evolvePath(drawProgress, pathD);

  const tagScale = spring({
    frame: Math.max(0, localFrame - 7),
    fps,
    config: { damping: 13, stiffness: 210, mass: 0.6 },
  });

  const cleanLabel = label ? stripEmojis(label).toUpperCase() : '';
  const placeTagAbove = curY + ry + 68 > SAFE_ZONE.captionTop - 16;
  const rawTagY = placeTagAbove ? curY - ry - 58 : curY + ry + 18;
  const tagY = clamp(rawTagY, 468, SAFE_ZONE.captionTop - 64);
  const approxHalfTagW = Math.min(240, Math.max(135, (cleanLabel.length + 8) * 9.2));
  const minTagX = avoidLeftCard
    ? Math.max(392 + approxHalfTagW, SAFE_ZONE.left + approxHalfTagW)
    : SAFE_ZONE.left + approxHalfTagW;
  const maxTagX = Math.max(minTagX, SAFE_ZONE.right - approxHalfTagW);
  const tagX = clamp(curX, minTagX, maxTagX);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: exitOpacity,
        transform: `scale(${exitScale.toFixed(4)})`,
        transformOrigin: `${curX}px ${curY}px`,
        zIndex: 14,
        pointerEvents: 'none',
      }}
    >
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <path
          d={pathD}
          fill="none"
          stroke={NEON_PINK}
          strokeWidth={26}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.24}
          strokeDasharray={evolved.strokeDasharray}
          strokeDashoffset={evolved.strokeDashoffset}
        />
        <path
          d={pathD}
          fill="none"
          stroke={NEON_PINK}
          strokeWidth={10.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.98}
          strokeDasharray={evolved.strokeDasharray}
          strokeDashoffset={evolved.strokeDashoffset}
        />
        <path
          d={pathD}
          fill="none"
          stroke="#FFE4F1"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.88}
          strokeDasharray={evolved.strokeDasharray}
          strokeDashoffset={evolved.strokeDashoffset}
        />
      </svg>

      {cleanLabel && localFrame >= 8 ? (
        <div
          style={{
            position: 'absolute',
            left: tagX,
            top: tagY,
            transform: `translateX(-50%) scale(${tagScale})`,
            backgroundColor: 'rgba(12, 10, 20, 0.86)',
            border: `2.5px solid ${NEON_PINK}`,
            boxShadow: `0 0 22px rgba(255, 46, 126, 0.62), 0 8px 18px rgba(0, 0, 0, 0.72)`,
            borderRadius: 999,
            padding: '7px 22px 5px 22px',
            fontFamily: FONT_CONDENSED,
            fontSize: 34,
            letterSpacing: 1.6,
            lineHeight: 1,
            color: '#FFFFFF',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: NEON_PINK, marginRight: 8 }}>TARGET:</span>
          {cleanLabel}
        </div>
      ) : null}
    </div>
  );
};
