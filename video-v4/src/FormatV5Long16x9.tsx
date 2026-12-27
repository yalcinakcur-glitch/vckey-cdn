import React, { useMemo } from 'react';
import { evolvePath } from '@remotion/paths';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ensureV4FontsLoaded, FONT_BRAND, FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from './lib/fonts';
import { clamp, stripEmojis } from './lib/safe';
import { FormatV4Props, HeaderCue, SceneBeat, WordTiming } from './lib/schema';
import { NEON_CYAN, NEON_EMERALD, NEON_PINK, TONE_PALETTES } from './lib/theme';

const W = 1920;
const H = 1080;
const WIPE_FRAMES = 14;

function normalizePhoneSpec(raw: SceneBeat['phoneCard']) {
  if (!raw) return null;
  const accent = raw.accentColor || raw.accent || NEON_CYAN;
  const pinTitle = raw.pinTitle || raw.title || 'VERIFIED INTEL';
  const sub = raw.subtitle || '';
  const parts = sub.split('•').map((s) => s.trim()).filter(Boolean);
  const regionLabel = raw.regionLabel || parts[0] || 'LEONIDA ARCHIVE';
  const coordsLabel = raw.coordsLabel || parts[1] || 'VICECITYKEY.COM';
  return {
    appTitle: raw.appTitle || 'CASE FILE // VERDICT',
    pinTitle,
    regionLabel,
    coordsLabel,
    statusBadge: raw.statusBadge || 'VERIFIED',
    accentColor: accent,
    delaySec: raw.delaySec ?? 0.55,
  };
}

function buildHandDrawnLoop16x9(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const steps = 64;
  const totalAngle = Math.PI * 2.68;
  const startAngle = -Math.PI * 0.58;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const theta = startAngle + u * totalAngle;
    const loopDrift = u > 0.72 ? (u - 0.72) * 12 : 0;
    const wx = Math.sin(theta * 3 + seed) * (rx * 0.04) + Math.cos(theta * 5 - seed * 0.7) * (rx * 0.02);
    const wy = Math.cos(theta * 2 + seed * 1.3) * (ry * 0.04) + Math.sin(theta * 4 + seed) * (ry * 0.02);
    pts.push([Number((cx + (rx + loopDrift + wx) * Math.cos(theta)).toFixed(2)), Number((cy + (ry - loopDrift * 0.35 + wy) * Math.sin(theta)).toFixed(2))]);
  }
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i][0]} ${pts[i][1]}`;
  return d;
}

const LongClueCircle16x9: React.FC<{
  screenX: number;
  screenY: number;
  endScreenX: number;
  endScreenY: number;
  radiusX: number;
  radiusY: number;
  label?: string;
  delayFrames: number;
  holdFrames: number;
}> = ({ screenX, screenY, endScreenX, endScreenY, radiusX, radiusY, label, delayFrames, holdFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = frame - delayFrames;
  const FADE_OUT = 14;
  if (localFrame < 0 || localFrame >= holdFrames + FADE_OUT) return null;

  const drawP = interpolate(localFrame, [0, 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const trackP = interpolate(localFrame, [0, holdFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cx = screenX + (endScreenX - screenX) * trackP;
  const cy = screenY + (endScreenY - screenY) * trackP;
  const exitP = interpolate(localFrame, [holdFrames, holdFrames + FADE_OUT], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.in(Easing.cubic),
  });
  const pulse = 1 + Math.sin(localFrame / 7.5) * 0.024;
  const rx = Math.max(46, radiusX * pulse);
  const ry = Math.max(40, radiusY * pulse);
  const pathD = buildHandDrawnLoop16x9(cx, cy, rx, ry, 1.9);
  const evolved = evolvePath(drawP, pathD);
  const tagSpring = spring({ frame: Math.max(0, localFrame - 6), fps, config: { damping: 14, stiffness: 220 } });
  const cleanLbl = label ? stripEmojis(label).toUpperCase() : '';
  const tagY = cy + ry + 56 > H - 135 ? Math.max(175, cy - ry - 48) : cy + ry + 14;
  const tagX = clamp(cx, 260, W - 260);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: 1 - exitP,
        transform: `scale(${(1 + exitP * 0.06).toFixed(4)})`,
        transformOrigin: `${cx}px ${cy}px`,
        zIndex: 16,
        pointerEvents: 'none',
      }}
    >
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <path d={pathD} fill="none" stroke={NEON_PINK} strokeWidth={22} strokeLinecap="round" opacity={0.25} strokeDasharray={evolved.strokeDasharray} strokeDashoffset={evolved.strokeDashoffset} />
        <path d={pathD} fill="none" stroke={NEON_PINK} strokeWidth={8.5} strokeLinecap="round" opacity={0.98} strokeDasharray={evolved.strokeDasharray} strokeDashoffset={evolved.strokeDashoffset} />
        <path d={pathD} fill="none" stroke="#FFE4F1" strokeWidth={2.6} strokeLinecap="round" opacity={0.88} strokeDasharray={evolved.strokeDasharray} strokeDashoffset={evolved.strokeDashoffset} />
      </svg>
      {cleanLbl && localFrame >= 6 ? (
        <div
          style={{
            position: 'absolute',
            left: tagX,
            top: tagY,
            transform: `translateX(-50%) scale(${tagSpring})`,
            fontFamily: FONT_CONDENSED,
            fontStyle: 'italic',
            fontWeight: 700,
            fontSize: 28,
            letterSpacing: 1.4,
            color: '#FFFFFF',
            WebkitTextStroke: '6px #040710',
            paintOrder: 'stroke fill',
            textShadow: '0 0 20px rgba(255,46,126,0.75), 0 5px 14px rgba(0,0,0,0.95)',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: NEON_PINK, marginRight: 8 }}>CLUE //</span>
          {cleanLbl}
        </div>
      ) : null}
    </div>
  );
};

const LongWipe: React.FC<{ accent: string; children: React.ReactNode }> = ({ accent, children }) => {
  const frame = useCurrentFrame();
  if (frame >= WIPE_FRAMES) return <AbsoluteFill>{children}</AbsoluteFill>;
  const p = interpolate(frame, [0, WIPE_FRAMES], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const xLead = p * 124;
  const xTrail = Math.max(0, xLead - 16);
  const clipPoly = `polygon(0% 0%, ${xLead}% 0%, ${xTrail}% 100%, 0% 100%)`;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: clipPoly, WebkitClipPath: clipPoly }}>{children}</AbsoluteFill>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 40 }}>
        <line x1={(xLead / 100) * W} y1={0} x2={(xTrail / 100) * W} y2={H} stroke={accent} strokeWidth={14} opacity={0.72} />
        <line x1={(xLead / 100) * W} y1={0} x2={(xTrail / 100) * W} y2={H} stroke="#FFFFFF" strokeWidth={3.5} opacity={0.95} />
      </svg>
    </AbsoluteFill>
  );
};

interface CaptionGroup {
  words: WordTiming[];
  startMs: number;
  endMs: number;
}

function groupDocCaptions(words: WordTiming[]): CaptionGroup[] {
  const cleaned = words
    .map((w) => ({ ...w, text: stripEmojis(w.text) }))
    .filter((w) => w.text.length > 0);
  const groups: CaptionGroup[] = [];
  let bucket: WordTiming[] = [];
  let chars = 0;

  const flush = () => {
    if (!bucket.length) return;
    groups.push({ words: bucket, startMs: bucket[0].startMs, endMs: bucket[bucket.length - 1].endMs });
    bucket = [];
    chars = 0;
  };

  for (const w of cleaned) {
    if (w.text.length >= 20) {
      flush();
      bucket.push(w);
      flush();
      continue;
    }
    const prev = bucket[bucket.length - 1];
    const gap = prev ? w.startMs - prev.endMs : 0;
    const nextChars = chars + (bucket.length ? 1 : 0) + w.text.length;
    const endSent = prev ? /[.!?]$/.test(prev.text) : false;
    if (bucket.length >= 6 || (bucket.length >= 2 && (nextChars > 40 || gap > 380 || endSent))) {
      flush();
    }
    bucket.push(w);
    chars += (bucket.length > 1 ? 1 : 0) + w.text.length;
  }
  flush();
  return groups;
}

const DocumentaryCaptions: React.FC<{ words: WordTiming[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nowMs = (frame / fps) * 1000;
  const groups = useMemo(() => groupDocCaptions(words), [words]);
  const active = groups.find((g) => nowMs >= g.startMs - 45 && nowMs <= g.endMs + 140);
  if (!active) return null;

  let activeIdx = active.words.findIndex((w) => nowMs >= w.startMs - 20 && nowMs < w.endMs + 25);
  if (activeIdx === -1) {
    for (let i = active.words.length - 1; i >= 0; i--) {
      if (nowMs >= active.words[i].startMs) {
        activeIdx = i;
        break;
      }
    }
    if (activeIdx === -1) activeIdx = 0;
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 28,
        width: 1520,
        margin: '0 auto',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 17,
        flexWrap: 'nowrap',
        textAlign: 'center',
        zIndex: 35,
        pointerEvents: 'none',
      }}
    >
      {active.words.map((w, idx) => {
        const isOn = idx === activeIdx;
        return (
          <span
            key={`${w.startMs}-${idx}`}
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: w.text.length >= 24 ? 42 : 47,
              lineHeight: 1.0,
              letterSpacing: 1.1,
              color: isOn ? NEON_PINK : '#FFFFFF',
              WebkitTextStroke: '6.5px #040710',
              paintOrder: 'stroke fill',
              textShadow: isOn
                ? '0 0 22px rgba(255,46,126,0.72), 0 5px 14px rgba(0,0,0,0.95)'
                : '0 5px 14px rgba(0,0,0,0.95)',
              transform: isOn ? 'scale(1.05)' : 'scale(1)',
              display: 'inline-block',
              whiteSpace: 'nowrap',
            }}
          >
            {w.text.toUpperCase()}
          </span>
        );
      })}
    </div>
  );
};

const DocumentaryTopHeader: React.FC<{ headers: HeaderCue[] }> = ({ headers }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tSec = frame / fps;
  const active =
    headers.find((h) => tSec >= h.startSec && tSec < h.endSec) ??
    headers[headers.length - 1];
  if (!active) return null;

  const tone = TONE_PALETTES[active.tone];
  const pillPalette = TONE_PALETTES[active.pillTone ?? active.tone] ?? tone;
  const cleanL1 = stripEmojis(active.line1).toUpperCase();
  const cleanL2 = stripEmojis(active.line2).toUpperCase();
  const cleanPill = active.pillText ? stripEmojis(active.pillText).toUpperCase() : '';

  return (
    <div
      style={{
        position: 'absolute',
        top: 16,
        left: 0,
        right: 0,
        width: 1120,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        zIndex: 28,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          fontFamily: FONT_CONDENSED,
          fontStyle: 'italic',
          fontWeight: 700,
          fontSize: 21,
          lineHeight: 1.04,
          letterSpacing: 2.0,
          color: '#FFFFFF',
          WebkitTextStroke: '4.5px #040710',
          paintOrder: 'stroke fill',
          textShadow: '0 4px 12px rgba(0,0,0,0.92)',
          whiteSpace: 'nowrap',
        }}
      >
        {cleanL1}
      </div>
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: cleanL2.length > 34 ? 31 : 36,
          lineHeight: 1.0,
          letterSpacing: 1.1,
          color: tone.line2,
          WebkitTextStroke: '6px #040710',
          paintOrder: 'stroke fill',
          textShadow: `0 0 22px ${tone.glow}, 0 5px 15px rgba(0,0,0,0.94)`,
          whiteSpace: 'nowrap',
          marginTop: 2,
        }}
      >
        {cleanL2}
      </div>
      {/* EXPLICIT CENTERED CHAPTER PREREQUISITE PILL (Format v5.1 Locked Standard) */}
      {cleanPill ? (
        <div
          style={{
            marginTop: 7,
            padding: '4px 18px',
            borderRadius: 999,
            background: 'rgba(4, 8, 18, 0.84)',
            border: `1.8px solid ${pillPalette.line2}`,
            boxShadow: `0 0 18px ${pillPalette.glow}, 0 4px 12px rgba(0,0,0,0.88)`,
            fontFamily: FONT_MONO,
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: 1.35,
            color: pillPalette.line2,
            textShadow: '0 2px 6px rgba(0,0,0,0.95)',
            whiteSpace: 'nowrap',
          }}
        >
          {cleanPill}
        </div>
      ) : null}
    </div>
  );
};

const ChapterIntroRibbon: React.FC<{ label: string; accent: string }> = ({ label, accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const HOLD_END = Math.round(2.65 * fps);
  const FADE_END = Math.round(3.0 * fps);
  if (frame < 4 || frame > FADE_END) return null;

  const enter = spring({ frame: frame - 4, fps, config: { damping: 16, stiffness: 210 } });
  const exitP = interpolate(frame, [HOLD_END, FADE_END], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const parts = stripEmojis(label).split('|').map((s) => s.trim());
  const tag = (parts[0] || 'CHAPTER').toUpperCase();
  const heading = (parts[1] || parts[0] || '').toUpperCase();

  return (
    <div
      style={{
        position: 'absolute',
        left: 44,
        bottom: 132,
        transform: `translateX(${(1 - enter) * -120 - exitP * 90}px)`,
        opacity: enter * (1 - exitP),
        zIndex: 26,
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'stretch',
      }}
    >
      <div style={{ width: 6, backgroundColor: accent, boxShadow: `0 0 18px ${accent}`, borderRadius: 3 }} />
      <div
        style={{
          marginLeft: 12,
          padding: '10px 22px 10px 16px',
          background: 'linear-gradient(90deg, rgba(4,7,15,0.86) 0%, rgba(4,7,15,0.52) 85%, rgba(4,7,15,0) 100%)',
          borderRadius: '0 10px 10px 0',
        }}
      >
        <div
          style={{
            fontFamily: FONT_CONDENSED,
            fontStyle: 'italic',
            fontWeight: 700,
            fontSize: 19,
            letterSpacing: 2.0,
            color: accent,
            textShadow: '0 2px 8px rgba(0,0,0,0.95)',
          }}
        >
          {tag}
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 31,
            lineHeight: 1.04,
            letterSpacing: 1.1,
            color: '#FFFFFF',
            WebkitTextStroke: '5px #040710',
            paintOrder: 'stroke fill',
            textShadow: '0 4px 14px rgba(0,0,0,0.95)',
            whiteSpace: 'nowrap',
          }}
        >
          {heading}
        </div>
      </div>
    </div>
  );
};

const LongGameplayScene: React.FC<{
  beat: SceneBeat;
  durationInFrames: number;
  fps: number;
}> = ({ beat, durationInFrames, fps }) => {
  const frame = useCurrentFrame();
  const phoneSpec = normalizePhoneSpec(beat.phoneCard);

  const postItDelay = Math.round((beat.postIt?.delaySec ?? 0.9) * fps);
  const postItHold = Math.min(Math.round(5.8 * fps), Math.max(90, durationInFrames - postItDelay - 30));
  const phoneDelay = Math.round((phoneSpec?.delaySec ?? 0.8) * fps);
  const phoneHold = Math.min(Math.round(5.6 * fps), Math.max(90, durationInFrames - phoneDelay - 30));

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
    const clampedHoldSec = clamp(c.holdSec ?? 1.55, 1.3, 1.8);
    const delayFrames = Math.round((c.delaySec ?? 0.6) * fps);
    const holdFrames = Math.min(
      Math.round(clampedHoldSec * fps),
      Math.max(24, durationInFrames - delayFrames - 18)
    );
    resolvedCircle = {
      screenX: clamp(c.cx * W, 200, W - 200),
      screenY: clamp(c.cy * H, 195, H - 220),
      endScreenX: clamp((c.endCx ?? c.cx) * W, 200, W - 200),
      endScreenY: clamp((c.endCy ?? c.cy) * H, 195, H - 220),
      radiusX: clamp((c.rx ?? c.r) * H, 52, 210),
      radiusY: clamp((c.ry ?? c.r * 0.88) * H, 46, 185),
      label: c.label,
      delayFrames,
      holdFrames,
    };
  }

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{ position: 'absolute', inset: 0, width: W, height: H, objectFit: 'cover' }}
        />
      ) : null}

      {/* Chapter Intro Lower-Left Ribbon (Auto-Dismisses @ 2.7s) */}
      {beat.chapterLabel ? <ChapterIntroRibbon label={beat.chapterLabel} accent={beat.wipeAccent || NEON_CYAN} /> : null}

      {/* Hand-Drawn 16:9 Auto-Dismissing ClueCircle (Strict 1.3s-1.8s Window) */}
      {resolvedCircle ? <LongClueCircle16x9 {...resolvedCircle} /> : null}

      {/* Auto-Dismissing Tactical Safe/Code Dossier Card (5.8s) */}
      {beat.postIt && frame >= postItDelay && frame <= postItDelay + postItHold + 18 ? (() => {
        const lf = frame - postItDelay;
        const pop = spring({ frame: lf, fps, config: { damping: 16, stiffness: 200 } });
        const exitP = interpolate(lf, [postItHold, postItHold + 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        const isRight = beat.postIt.side === 'right';
        const slideDir = isRight ? 1 : -1;
        const accent = beat.wipeAccent || '#FFD60A';
        return (
          <div
            style={{
              position: 'absolute',
              top: 170,
              ...(isRight ? { right: 44 } : { left: 44 }),
              width: 410,
              transform: `translateX(${((1 - pop) * 70 + exitP * 70) * slideDir}px)`,
              opacity: pop * (1 - exitP),
              zIndex: 20,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                background: 'linear-gradient(155deg, rgba(8,14,26,0.90) 0%, rgba(4,8,16,0.84) 100%)',
                borderLeft: `4px solid ${accent}`,
                borderRadius: '4px 12px 12px 4px',
                padding: '15px 18px',
                boxShadow: '0 14px 32px rgba(0,0,0,0.72)',
              }}
            >
              <div
                style={{
                  fontFamily: FONT_CONDENSED,
                  fontStyle: 'italic',
                  fontWeight: 700,
                  fontSize: 16,
                  letterSpacing: 1.6,
                  color: accent,
                  marginBottom: 4,
                }}
              >
                {`// ${stripEmojis(beat.postIt.heading).toUpperCase()}`}
              </div>
              {beat.postIt.lines.map((ln, idx) => (
                <div
                  key={idx}
                  style={{
                    fontFamily: idx === 0 ? FONT_DISPLAY : FONT_CONDENSED,
                    fontStyle: idx === 0 ? 'normal' : 'italic',
                    fontSize: idx === 0 ? 22 : 20,
                    fontWeight: 700,
                    lineHeight: 1.18,
                    color: idx === 0 ? '#FFFFFF' : '#CBD5E1',
                    marginTop: idx === 0 ? 2 : 5,
                    letterSpacing: 0.6,
                  }}
                >
                  {stripEmojis(ln).toUpperCase()}
                </div>
              ))}
            </div>
          </div>
        );
      })() : null}

      {/* Auto-Dismissing Case Intel Card (5.6s) */}
      {phoneSpec && frame >= phoneDelay && frame <= phoneDelay + phoneHold + 18 ? (() => {
        const lf = frame - phoneDelay;
        const pop = spring({ frame: lf, fps, config: { damping: 16, stiffness: 200 } });
        const exitP = interpolate(lf, [phoneHold, phoneHold + 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        return (
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: 170,
              width: 390,
              transform: `translateX(${(1 - pop) * -80 - exitP * 80}px)`,
              opacity: pop * (1 - exitP),
              zIndex: 20,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                background: 'linear-gradient(155deg, rgba(10,16,30,0.90) 0%, rgba(5,9,18,0.85) 100%)',
                borderLeft: `4px solid ${phoneSpec.accentColor}`,
                borderRadius: '4px 12px 12px 4px',
                padding: '14px 18px',
                boxShadow: `0 14px 32px rgba(0,0,0,0.75), 0 0 18px ${phoneSpec.accentColor}28`,
              }}
            >
              <div style={{ fontFamily: FONT_MONO, fontSize: 13.5, fontWeight: 800, color: phoneSpec.accentColor, letterSpacing: 1.2, marginBottom: 4 }}>
                {stripEmojis(phoneSpec.appTitle).toUpperCase()}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 26, color: '#FFFFFF', lineHeight: 1.05 }}>
                {stripEmojis(phoneSpec.pinTitle).toUpperCase()}
              </div>
              <div style={{ fontFamily: FONT_CONDENSED, fontStyle: 'italic', fontWeight: 700, fontSize: 19, color: '#CBD5E1', marginTop: 4 }}>
                {stripEmojis(`${phoneSpec.regionLabel} • ${phoneSpec.coordsLabel}`).toUpperCase()}
              </div>
            </div>
          </div>
        );
      })() : null}
    </AbsoluteFill>
  );
};

const Long3DMapScene: React.FC<{
  beat: SceneBeat;
  pins: FormatV4Props['pins'];
}> = ({ beat, pins }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const activePin = pins.find((p) => p.id === beat.activePinId) ?? null;
  const track = beat.pinScreenTrack;
  const pt = track && track.length > 0 ? track[Math.min(track.length - 1, Math.max(0, frame))] : null;
  const onScreen = pt && pt[0] >= 80 && pt[0] <= W - 80 && pt[1] >= 120 && pt[1] <= H - 150;

  const isFinale = Boolean(beat.finaleCtaCard || beat.unlockedTitle || beat.id.includes('finale'));
  const pinColor = isFinale ? NEON_EMERALD : beat.routeColor || NEON_PINK;
  const secColor = pinColor.toUpperCase() === '#FF2E7E' ? NEON_CYAN : NEON_PINK;
  const outerRot = (frame * 1.45) % 360;
  const innerRot = (-frame * 2.1) % 360;
  const ringPulse = (frame % 36) / 36;
  const breathe = 0.78 + 0.22 * Math.sin(frame / 6.5);

  const hudSpring = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 14, stiffness: 190 } });
  const cleanPill = stripEmojis(beat.mapLabelPill ?? 'LIVE 16K 3D MAP • VICECITYKEY.COM').toUpperCase();
  const finaleDomain = stripEmojis(beat.finaleCtaCard?.domain ?? 'VICECITYKEY.COM/EN/MISSABLES').toUpperCase();

  return (
    <AbsoluteFill style={{ backgroundColor: '#07111F', overflow: 'hidden' }}>
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{ position: 'absolute', inset: 0, width: W, height: H, objectFit: 'cover' }}
        />
      ) : null}

      {/* Compact Holographic Neon Target Reticle (Transparent Center — ZERO Black/White Dot!) */}
      {!isFinale && activePin && onScreen && pt ? (
        <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}>
          <defs>
            <linearGradient id={`lf-beam-${beat.id}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={pinColor} stopOpacity="0.90" />
              <stop offset="50%" stopColor={pinColor} stopOpacity="0.35" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          {(() => {
            const px = pt[0];
            const py = pt[1];
            const beamH = 112;
            const lbl = stripEmojis(activePin.label).toUpperCase();
            const halfW = Math.min(265, Math.max(120, lbl.length * 8.5 + 24));
            const lblOffX = clamp(px, 60 + halfW, W - 60 - halfW) - px;
            const lblY = Math.max(185 - py, -(beamH + 22));
            return (
              <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)})`}>
                <rect x={-8} y={-beamH} width={16} height={beamH} rx={8} fill={`url(#lf-beam-${beat.id})`} opacity={0.34 * breathe} />
                <line x1={0} y1={0} x2={0} y2={-beamH * 0.84} stroke="#FFFFFF" strokeWidth={2} opacity={0.85 * breathe} />
                <circle r={18 + ringPulse * 46} fill="none" stroke={pinColor} strokeWidth={2.6} opacity={(1 - ringPulse) * 0.82} />
                <g transform={`rotate(${outerRot.toFixed(1)})`}>
                  <circle r={32} fill="none" stroke={pinColor} strokeWidth={2.8} strokeDasharray="24 14 10 14" strokeLinecap="round" />
                </g>
                <g transform={`rotate(${innerRot.toFixed(1)})`}>
                  <circle r={16} fill="none" stroke={secColor} strokeWidth={2.4} strokeDasharray="14 7" />
                </g>
                {[[-42, 0, -20, 0], [20, 0, 42, 0], [0, -42, 0, -20], [0, 20, 0, 42]].map(([x1, y1, x2, y2], idx) => (
                  <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke={pinColor} strokeWidth={3.8} strokeLinecap="round" />
                ))}
                <g transform={`translate(${lblOffX.toFixed(1)}, ${lblY.toFixed(1)})`}>
                  <text
                    x={0}
                    y={6}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    stroke="#040710"
                    strokeWidth={7}
                    paintOrder="stroke fill"
                    style={{ fontFamily: FONT_DISPLAY, fontSize: 25, letterSpacing: 1.2 }}
                  >
                    {lbl}
                  </text>
                </g>
              </g>
            );
          })()}
        </svg>
      ) : null}

      {/* Frameless Map Promo Callout OR Dead-Center High-Impact Finale CTA */}
      {!isFinale ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 112,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 20,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              fontFamily: FONT_CONDENSED,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 24,
              letterSpacing: 1.8,
              color: NEON_CYAN,
              WebkitTextStroke: '5.5px #040710',
              paintOrder: 'stroke fill',
              textShadow: `0 0 20px rgba(56,239,255,0.55), 0 4px 12px rgba(0,0,0,0.95)`,
              whiteSpace: 'nowrap',
            }}
          >
            {`// ${cleanPill} //`}
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 345,
            width: 1320,
            margin: '0 auto',
            transform: `scale(${(0.92 + 0.08 * hudSpring).toFixed(4)})`,
            opacity: hudSpring,
            zIndex: 24,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 12,
          }}
        >
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 62,
              lineHeight: 1.0,
              letterSpacing: 2.0,
              WebkitTextStroke: '10px #040710',
              paintOrder: 'stroke fill',
              textShadow: `0 0 28px rgba(255,46,126,0.72), 0 8px 22px rgba(0,0,0,0.96)`,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ color: NEON_PINK }}>SUBSCRIBE</span>
            <span style={{ color: '#FFFFFF' }}>  •  </span>
            <span style={{ color: '#FFD60A' }}>SAVE & SHARE</span>
          </div>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: finaleDomain.length > 20 ? 54 : 72,
              lineHeight: 1.0,
              letterSpacing: 2.0,
              color: NEON_CYAN,
              WebkitTextStroke: '10px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 0 32px rgba(56,239,255,0.78), 0 8px 22px rgba(0,0,0,0.96)',
              whiteSpace: 'nowrap',
            }}
          >
            {finaleDomain}
          </div>
          <div
            style={{
              fontFamily: FONT_CONDENSED,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 29,
              letterSpacing: 1.6,
              color: NEON_EMERALD,
              WebkitTextStroke: '6.5px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 5px 16px rgba(0,0,0,0.96)',
              whiteSpace: 'nowrap',
            }}
          >
            {stripEmojis(beat.finaleCtaCard?.subline ?? 'LIVE 16K 3D MAP • ALL HEIST CODES & 100% CHECKLIST').toUpperCase()}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const FormatV5Long16x9: React.FC<FormatV4Props> = (props) => {
  ensureV4FontsLoaded();
  const { fps, durationInFrames: compFrames } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      {props.audioSrc ? <Audio src={staticFile(props.audioSrc)} /> : null}

      {/* Timestamp-Locked 1920x1080 60 FPS Format v5.1 Scene Stack */}
      {props.scenes.map((scene, idx) => {
        const startFrame = Math.max(0, Math.round(scene.startSec * fps));
        const nextScene = props.scenes[idx + 1];
        const rawEndFrame = Math.round(scene.endSec * fps);
        const overlapPad = nextScene && nextScene.wipeFromPrev !== false ? WIPE_FRAMES : 0;
        const endFrame = Math.min(compFrames, Math.max(startFrame + 1, rawEndFrame + overlapPad));
        const seqDuration = endFrame - startFrame;
        const enableWipe = idx > 0 && scene.wipeFromPrev !== false;

        const body =
          scene.mode === 'map3d' || scene.mode === 'finale' ? (
            <Long3DMapScene beat={scene} pins={props.pins} />
          ) : (
            <LongGameplayScene beat={scene} durationInFrames={seqDuration} fps={fps} />
          );

        return (
          <Sequence key={scene.id} from={startFrame} durationInFrames={seqDuration} name={scene.id}>
            {enableWipe ? <LongWipe accent={scene.wipeAccent}>{body}</LongWipe> : body}
          </Sequence>
        );
      })}

      {/* Soft Top & Bottom Cinema Vignettes */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 175,
          background: 'linear-gradient(180deg, rgba(4,7,15,0.86) 0%, rgba(4,7,15,0.44) 58%, rgba(4,7,15,0) 100%)',
          pointerEvents: 'none',
          zIndex: 12,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 195,
          background: 'linear-gradient(0deg, rgba(4,7,15,0.88) 0%, rgba(4,7,15,0.48) 55%, rgba(4,7,15,0) 100%)',
          pointerEvents: 'none',
          zIndex: 12,
        }}
      />

      {/* LOCKED BRAND MARK: Pure #000000 Black Circle Behind Key Icon + VICECITYKEY / VICECITYKEY.COM (100% of Frames) */}
      <div
        style={{
          position: 'absolute',
          top: 22,
          left: 34,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          zIndex: 34,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            backgroundColor: '#000000',
            border: '1.5px solid rgba(36, 46, 66, 0.85)',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Img src={staticFile(props.logoSrc)} style={{ width: 38, height: 38, objectFit: 'contain' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div
            style={{
              fontFamily: FONT_BRAND,
              fontSize: 27,
              lineHeight: 0.98,
              letterSpacing: 1.1,
              WebkitTextStroke: '5px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 4px 12px rgba(0,0,0,0.95)',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span style={{ color: '#FFFFFF' }}>VICE</span>
            <span style={{ color: NEON_CYAN }}>CITY</span>
            <span style={{ color: NEON_PINK }}>KEY</span>
          </div>
          <div
            style={{
              fontFamily: FONT_CONDENSED,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 16,
              lineHeight: 1.04,
              letterSpacing: 1.5,
              color: NEON_CYAN,
              marginTop: 2,
              WebkitTextStroke: '4px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 0 12px rgba(56,239,255,0.45), 0 3px 8px rgba(0,0,0,0.95)',
            }}
          >
            {(props.websiteDomain || 'VICECITYKEY.COM').toUpperCase()}
          </div>
        </div>
      </div>

      {/* Subtle Ultra-Transparent Center Watermark (27px, 0.14em tracking, x:50%, y:51%, 0.14 opacity — 100% of Frames) */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '51%',
          transform: 'translate(-50%, -50%)',
          fontFamily: FONT_CONDENSED,
          fontSize: 27,
          fontWeight: 700,
          letterSpacing: '0.14em',
          color: '#FFFFFF',
          opacity: 0.14,
          textShadow: '0 2px 8px rgba(0,0,0,0.45)',
          zIndex: 33,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        {(props.websiteDomain || 'vicecitykey.com').toLowerCase()}
      </div>

      {/* Centered 2-Line Semantic Header + Explicit Chapter Prerequisite Pill */}
      <DocumentaryTopHeader headers={props.headers} />

      {/* Borderless 1-Line Captions */}
      <DocumentaryCaptions words={props.words} />
    </AbsoluteFill>
  );
};
