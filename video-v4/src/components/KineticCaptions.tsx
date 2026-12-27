import React, { useMemo } from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_DISPLAY } from '../lib/fonts';
import { SAFE_ZONE, stripEmojis } from '../lib/safe';
import { WordTiming } from '../lib/schema';
import { NEON_PINK } from '../lib/theme';

interface CaptionGroup {
  words: WordTiming[];
  startMs: number;
  endMs: number;
}

function groupWordsIntoPages(words: WordTiming[]): CaptionGroup[] {
  const cleaned = words
    .map((w) => ({ ...w, text: stripEmojis(w.text) }))
    .filter((w) => w.text.length > 0);

  const groups: CaptionGroup[] = [];
  let bucket: WordTiming[] = [];
  let charLen = 0;

  const flush = () => {
    if (bucket.length === 0) return;
    groups.push({
      words: bucket,
      startMs: bucket[0].startMs,
      endMs: bucket[bucket.length - 1].endMs,
    });
    bucket = [];
    charLen = 0;
  };

  for (const w of cleaned) {
    const prev = bucket[bucket.length - 1];
    const gapMs = prev ? w.startMs - prev.endMs : 0;
    const nextChars = charLen + (bucket.length > 0 ? 1 : 0) + w.text.length;
    const prevEndedSentence = prev ? /[.!?]$/.test(prev.text) : false;

    if (
      bucket.length >= 3 ||
      (bucket.length >= 1 && (nextChars > 17 || gapMs > 360 || prevEndedSentence))
    ) {
      flush();
    }
    bucket.push(w);
    charLen += (bucket.length > 1 ? 1 : 0) + w.text.length;
  }
  flush();
  return groups;
}

export const KineticCaptions: React.FC<{ words: WordTiming[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nowMs = (frame / fps) * 1000;

  const groups = useMemo(() => groupWordsIntoPages(words), [words]);

  const activeGroup = groups.find(
    (g) => nowMs >= g.startMs - 45 && nowMs <= g.endMs + 140
  );
  if (!activeGroup) {
    return null;
  }

  const groupStartFrame = Math.round((activeGroup.startMs / 1000) * fps);
  const groupEnter = spring({
    frame: Math.max(0, frame - groupStartFrame),
    fps,
    config: { damping: 15, stiffness: 250, mass: 0.55 },
  });

  const totalChars = activeGroup.words.reduce((acc, w) => acc + w.text.length + 1, 0);
  const fontSize = totalChars > 18 ? 66 : totalChars > 14 ? 76 : 86;

  // Determine which single word is currently active
  let activeWordIdx = activeGroup.words.findIndex(
    (w) => nowMs >= w.startMs - 20 && nowMs < w.endMs + 25
  );
  if (activeWordIdx === -1) {
    for (let i = activeGroup.words.length - 1; i >= 0; i--) {
      if (nowMs >= activeGroup.words[i].startMs) {
        activeWordIdx = i;
        break;
      }
    }
    if (activeWordIdx === -1) activeWordIdx = 0;
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        width: SAFE_ZONE.maxWidth,
        margin: '0 auto',
        top: SAFE_ZONE.captionTop,
        height: SAFE_ZONE.captionBottom - SAFE_ZONE.captionTop,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        transform: `translateY(${(1 - groupEnter) * 14}px)`,
        opacity: groupEnter,
        zIndex: 35,
        pointerEvents: 'none',
      }}
    >
      {/* Borderless Tall-Narrow Anton Captions — ZERO Black Background Box! */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'nowrap',
          alignItems: 'baseline',
          justifyContent: 'center',
          gap: 28,
          maxWidth: SAFE_ZONE.maxWidth,
        }}
      >
        {activeGroup.words.map((w, idx) => {
          const isActive = idx === activeWordIdx;
          const wordStartFrame = Math.round((w.startMs / 1000) * fps);
          const pop = isActive
            ? spring({
                frame: Math.max(0, frame - wordStartFrame),
                fps,
                config: { damping: 11, stiffness: 280, mass: 0.5 },
              })
            : 0;
          const scale = isActive ? 1 + 0.09 * pop : 1;

          return (
            <span
              key={`${w.startMs}-${idx}`}
              style={{
                display: 'inline-block',
                padding: '0 3px',
                fontFamily: FONT_DISPLAY,
                fontSize,
                lineHeight: 1.04,
                letterSpacing: 1.6,
                textTransform: 'uppercase',
                color: isActive ? NEON_PINK : '#FFFFFF',
                transform: `scale(${scale.toFixed(3)})`,
                transformOrigin: 'center 70%',
                WebkitTextStroke: '11px #050811',
                paintOrder: 'stroke fill',
                textShadow: isActive
                  ? '0 0 26px rgba(255, 46, 126, 0.78), 0 8px 22px rgba(0, 0, 0, 0.96)'
                  : '0 8px 22px rgba(0, 0, 0, 0.95)',
                whiteSpace: 'nowrap',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};
