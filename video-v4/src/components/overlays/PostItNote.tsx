import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveGamerFonts } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { PostItSpec } from '../../lib/schema';

export const PostItNote: React.FC<{ spec: PostItSpec; delayFrames: number }> = ({
  spec,
  delayFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const gf = getActiveGamerFonts();
  const localFrame = frame - delayFrames;
  if (localFrame < 0) return null;

  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 12.5, stiffness: 195, mass: 0.65 },
  });

  const scale = interpolate(pop, [0, 1], [0.65, 1]);
  const topPx = spec.vertical === 'upper' ? 520 : 900;
  const leftPx = SAFE_ZONE.leftRail + 12;

  return (
    <div
      style={{
        position: 'absolute',
        left: leftPx,
        top: topPx,
        transform: `scale(${scale}) rotate(-1.5deg)`,
        transformOrigin: 'top left',
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
        zIndex: 18,
        pointerEvents: 'none',
      }}
    >
      {/* 100% Frameless Gamer Tactical Step Header (ZERO Yellow Box!) */}
      <div
        style={{
          fontFamily: gf.display,
          fontSize: Math.round(37 * gf.sizeScale),
          lineHeight: 1.02,
          letterSpacing: 1.3,
          color: '#FFD60A',
          WebkitTextStroke: '8px #040710',
          paintOrder: 'stroke fill',
          textShadow: '0 0 22px rgba(255, 214, 10, 0.55), 0 6px 16px rgba(0, 0, 0, 0.96)',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}
      >
        {`// ${stripEmojis(spec.heading)}`}
      </div>

      {spec.lines.map((ln, idx) => {
        const lineEntry = spring({
          frame: Math.max(0, localFrame - 5 - idx * 5),
          fps,
          config: { damping: 14, stiffness: 220 },
        });
        return (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 10,
              opacity: lineEntry,
              transform: `translateX(${(1 - lineEntry) * -18}px)`,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                fontFamily: gf.hud,
                fontStyle: 'italic',
                fontWeight: 700,
                fontSize: 29,
                color: '#38EFFF',
                WebkitTextStroke: '6.5px #040710',
                paintOrder: 'stroke fill',
                textShadow: '0 4px 12px rgba(0, 0, 0, 0.95)',
              }}
            >
              {`0${idx + 1}.`}
            </span>
            <span
              style={{
                fontFamily: gf.hud,
                fontStyle: gf.hudStyle,
                fontWeight: 700,
                fontSize: 30,
                letterSpacing: 1.0,
                lineHeight: 1.05,
                color: '#FFFFFF',
                WebkitTextStroke: '7px #040710',
                paintOrder: 'stroke fill',
                textShadow: '0 5px 14px rgba(0, 0, 0, 0.96)',
                textTransform: 'uppercase',
              }}
            >
              {stripEmojis(ln)}
            </span>
          </div>
        );
      })}
    </div>
  );
};
