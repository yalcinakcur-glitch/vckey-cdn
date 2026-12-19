import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveGamerFonts } from '../lib/fonts';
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
  const gf = getActiveGamerFonts();

  const activeIdx = headers.findIndex((h) => tSec >= h.startSec && tSec < h.endSec);
  const active =
    activeIdx >= 0
      ? headers[activeIdx]
      : tSec >= (headers[headers.length - 1]?.endSec ?? 0)
        ? headers[headers.length - 1]
        : headers[0];

  if (!active) return null;

  const cueStartFrame = Math.round(active.startSec * fps);
  const localFrame = Math.max(0, frame - cueStartFrame);

  const entry = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 215, mass: 0.62 },
  });
  const subEntry = spring({
    frame: Math.max(0, localFrame - 4),
    fps,
    config: { damping: 13, stiffness: 230, mass: 0.58 },
  });

  const tone = TONE_PALETTES[active.tone];
  const subTone = TONE_PALETTES[active.pillTone ?? active.tone];
  const cleanL1 = stripEmojis(active.line1).toUpperCase();
  const cleanL2 = stripEmojis(active.line2).toUpperCase();
  const cleanSub = active.pillText ? stripEmojis(active.pillText).toUpperCase() : '';

  const baseL1 = cleanL1.length > 22 ? 42 : 48;
  const baseL2 = cleanL2.length > 22 ? 54 : cleanL2.length > 17 ? 62 : 68;
  const line1Size = Math.round(baseL1 * gf.sizeScale);
  const line2Size = Math.round(baseL2 * gf.sizeScale);
  const breathe = 0.82 + 0.18 * Math.sin(frame / 9);

  return (
    <div
      style={{
        position: 'absolute',
        top: 232,
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        transform: `translateY(${(1 - entry) * 20}px)`,
        opacity: entry,
        zIndex: 28,
        pointerEvents: 'none',
      }}
    >
      {/* Line 1 — 100% Frameless Gamer White */}
      <div
        style={{
          fontFamily: gf.display,
          fontSize: line1Size,
          lineHeight: 1.0,
          letterSpacing: 1.4,
          color: '#FFFFFF',
          WebkitTextStroke: '8px #040710',
          paintOrder: 'stroke fill',
          textShadow: '0 6px 18px rgba(0, 0, 0, 0.94)',
          whiteSpace: 'nowrap',
        }}
      >
        {cleanL1}
      </div>

      {/* Line 2 — 100% Frameless Semantically Colored Neon Gamer Display */}
      <div
        style={{
          fontFamily: gf.display,
          fontSize: line2Size,
          lineHeight: 0.98,
          letterSpacing: 1.2,
          color: tone.line2,
          marginTop: 4,
          WebkitTextStroke: '10px #040710',
          paintOrder: 'stroke fill',
          textShadow: `0 0 ${Math.round(28 * breathe)}px ${tone.glow}, 0 8px 22px rgba(0, 0, 0, 0.95)`,
          whiteSpace: 'nowrap',
        }}
      >
        {cleanL2}
      </div>

      {/* Sub-Callout — 100% Frameless Gamer HUD Callout (ZERO Pill Box!) */}
      {cleanSub ? (
        <div
          style={{
            marginTop: 10,
            transform: `scale(${(0.84 + 0.16 * subEntry).toFixed(3)})`,
            opacity: subEntry,
            fontFamily: gf.hud,
            fontStyle: gf.hudStyle,
            fontWeight: 700,
            fontSize: 30,
            letterSpacing: 1.6,
            lineHeight: 1.05,
            color: subTone.line2,
            WebkitTextStroke: '7px #040710',
            paintOrder: 'stroke fill',
            textShadow: `0 0 ${Math.round(22 * breathe)}px ${subTone.glow}, 0 6px 16px rgba(0, 0, 0, 0.95)`,
            whiteSpace: 'nowrap',
          }}
        >
          {`// ${cleanSub} //`}
        </div>
      ) : null}
    </div>
  );
};
