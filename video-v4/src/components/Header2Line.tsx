import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_DISPLAY, FONT_MONO } from '../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../lib/safe';
import { HeaderCue } from '../lib/schema';
import { TONE_PALETTES } from '../lib/theme';

export interface Header2LineProps {
  headers: HeaderCue[];
}

export const Header2Line: React.FC<Header2LineProps> = ({ headers }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tSec = frame / fps;

  const activeIdx = headers.findIndex((h) => tSec >= h.startSec && tSec < h.endSec);
  const active =
    activeIdx >= 0
      ? headers[activeIdx]
      : tSec >= (headers[headers.length - 1]?.endSec ?? 0)
        ? headers[headers.length - 1]
        : headers[0];

  if (!active) {
    return null;
  }

  const cueStartFrame = Math.round(active.startSec * fps);
  const localFrame = Math.max(0, frame - cueStartFrame);

  const entry = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 210, mass: 0.65 },
  });

  const pillEntry = spring({
    frame: Math.max(0, localFrame - 4),
    fps,
    config: { damping: 12, stiffness: 230, mass: 0.6 },
  });

  const tone = TONE_PALETTES[active.tone];
  const pillTone = TONE_PALETTES[active.pillTone ?? active.tone];
  const cleanL1 = stripEmojis(active.line1).toUpperCase();
  const cleanL2 = stripEmojis(active.line2).toUpperCase();
  const cleanPill = active.pillText ? stripEmojis(active.pillText).toUpperCase() : '';

  const line1Size = cleanL1.length > 22 ? 46 : 52;
  const line2Size = cleanL2.length > 22 ? 64 : cleanL2.length > 17 ? 72 : 78;
  const breathe = 0.82 + 0.18 * Math.sin(frame / 9);

  return (
    <div
      style={{
        position: 'absolute',
        top: 240,
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        transform: `translateY(${(1 - entry) * 22}px)`,
        opacity: entry,
        zIndex: 28,
        pointerEvents: 'none',
      }}
    >
      {/* Line 1 — Crisp Tactical White */}
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: line1Size,
          lineHeight: 1.02,
          letterSpacing: 1.8,
          color: '#FFFFFF',
          WebkitTextStroke: '7px #050811',
          paintOrder: 'stroke fill',
          textShadow: '0 6px 18px rgba(0, 0, 0, 0.92)',
          whiteSpace: 'nowrap',
        }}
      >
        {cleanL1}
      </div>

      {/* Line 2 — Semantically Color-Coded (Yellow Hook / Emerald Money / Cyan Clue / Red Warning) */}
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: line2Size,
          lineHeight: 1.0,
          letterSpacing: 1.5,
          color: tone.line2,
          marginTop: 4,
          WebkitTextStroke: '9px #050811',
          paintOrder: 'stroke fill',
          textShadow: `0 0 ${Math.round(28 * breathe)}px ${tone.glow}, 0 8px 22px rgba(0, 0, 0, 0.94)`,
          whiteSpace: 'nowrap',
        }}
      >
        {cleanL2}
      </div>

      {/* Glowing Reward / Code Pill */}
      {cleanPill ? (
        <div
          style={{
            marginTop: 14,
            transform: `scale(${0.75 + 0.25 * pillEntry})`,
            opacity: pillEntry,
            backgroundColor: pillTone.pillBg,
            border: `2.5px solid ${pillTone.pillBorder}`,
            borderRadius: 999,
            padding: '9px 28px 8px 28px',
            boxShadow: `0 0 ${Math.round(26 * breathe)}px ${pillTone.glow}, inset 0 0 14px ${pillTone.glowSoft}, 0 8px 20px rgba(0, 0, 0, 0.78)`,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: '50%',
              backgroundColor: pillTone.pillBorder,
              boxShadow: `0 0 12px ${pillTone.pillBorder}`,
            }}
          />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: cleanPill.length > 30 ? 21 : cleanPill.length > 24 ? 23.5 : 27,
              fontWeight: 800,
              letterSpacing: cleanPill.length > 28 ? 1.15 : 1.6,
              lineHeight: 1,
              whiteSpace: 'nowrap',
              color: '#FFFFFF',
              textShadow: `0 0 14px ${pillTone.glow}`,
            }}
          >
            {cleanPill}
          </span>
        </div>
      ) : null}
    </div>
  );
};
