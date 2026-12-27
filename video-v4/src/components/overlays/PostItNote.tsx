import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from '../../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../../lib/safe';
import { PostItSpec } from '../../lib/schema';
import { POSTIT_YELLOW } from '../../lib/theme';

export const PostItNote: React.FC<{ spec: PostItSpec; delayFrames: number }> = ({
  spec,
  delayFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = frame - delayFrames;
  if (localFrame < 0) {
    return null;
  }

  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 11.5, stiffness: 190, mass: 0.65 },
  });

  const rot = interpolate(pop, [0, 1], [spec.rotateDeg - 11, spec.rotateDeg]);
  const scale = interpolate(pop, [0, 1], [0.42, 1]);
  const topPx = spec.vertical === 'upper' ? 492 : 910;
  const leftPx = spec.side === 'center-left' ? SAFE_ZONE.leftRail + 24 : SAFE_ZONE.leftRail;

  return (
    <div
      style={{
        position: 'absolute',
        left: leftPx,
        top: topPx,
        width: 312,
        transform: `scale(${scale}) rotate(${rot}deg)`,
        transformOrigin: 'top center',
        zIndex: 18,
        pointerEvents: 'none',
      }}
    >
      {/* Translucent Scotch Tape Strip */}
      <div
        style={{
          position: 'absolute',
          top: -17,
          left: '50%',
          width: 128,
          height: 34,
          transform: 'translateX(-50%) rotate(2.4deg)',
          background:
            'linear-gradient(90deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.52) 50%, rgba(255,255,255,0.24) 100%)',
          border: '1px solid rgba(255,255,255,0.42)',
          boxShadow: '0 3px 8px rgba(0,0,0,0.22)',
          borderRadius: 3,
          zIndex: 2,
        }}
      />

      {/* Taped Yellow Post-it Paper */}
      <div
        style={{
          background: `linear-gradient(165deg, #FEF08A 0%, ${POSTIT_YELLOW} 58%, #FACC15 100%)`,
          border: '3px solid #0F172A',
          borderRadius: '6px 6px 18px 6px',
          padding: '22px 22px 20px 22px',
          boxShadow: '10px 14px 0px rgba(8, 12, 22, 0.88), 0 22px 38px rgba(0, 0, 0, 0.62)',
          color: '#0B0F19',
        }}
      >
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 32,
            lineHeight: 1.05,
            letterSpacing: 1.1,
            color: '#0B0F19',
            borderBottom: '3px solid rgba(11, 15, 25, 0.85)',
            paddingBottom: 8,
            marginBottom: 11,
            textTransform: 'uppercase',
          }}
        >
          {stripEmojis(spec.heading)}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {spec.lines.map((ln, idx) => {
            const lineEntry = spring({
              frame: Math.max(0, localFrame - 6 - idx * 5),
              fps,
              config: { damping: 14, stiffness: 220 },
            });
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  opacity: lineEntry,
                  transform: `translateX(${(1 - lineEntry) * -14}px)`,
                }}
              >
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 21,
                    fontWeight: 800,
                    backgroundColor: '#0B0F19',
                    color: POSTIT_YELLOW,
                    borderRadius: 6,
                    padding: '2px 7px',
                    lineHeight: 1.15,
                  }}
                >
                  {idx + 1}
                </span>
                <span
                  style={{
                    fontFamily: FONT_CONDENSED,
                    fontSize: 31,
                    letterSpacing: 0.8,
                    lineHeight: 1.02,
                    color: '#0B0F19',
                    textTransform: 'uppercase',
                  }}
                >
                  {stripEmojis(ln)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
