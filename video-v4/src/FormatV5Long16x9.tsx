import React, { useMemo } from 'react';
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
import { ensureV4FontsLoaded, FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from './lib/fonts';
import { clamp, stripEmojis } from './lib/safe';
import { FormatV4Props, HeaderCue, SceneBeat, WordTiming } from './lib/schema';
import { NEON_CYAN, NEON_EMERALD, NEON_PINK, POSTIT_YELLOW, TONE_PALETTES } from './lib/theme';
import { ClueCircle } from './components/overlays/ClueCircle';

const W = 1920;
const H = 1080;
const WIPE_FRAMES = 14;

function normalizePhoneSpec(raw: SceneBeat['phoneCard']) {
  if (!raw) return null;
  const accent = raw.accentColor || raw.accent || NEON_CYAN;
  const pinTitle = raw.pinTitle || raw.title || 'VERIFIED PIN';
  const sub = raw.subtitle || '';
  const parts = sub.split('•').map((s) => s.trim()).filter(Boolean);
  const regionLabel = raw.regionLabel || parts[0] || 'LEONIDA 16K 3D';
  const coordsLabel = raw.coordsLabel || parts[1] || 'VICECITYKEY.COM';
  return {
    appTitle: raw.appTitle || 'WAiNK • INTEL',
    pinTitle,
    regionLabel,
    coordsLabel,
    statusBadge: raw.statusBadge || '100% VERIFIED',
    accentColor: accent,
    delaySec: raw.delaySec ?? 0.35,
  };
}

const LongWipe: React.FC<{ accent: string; children: React.ReactNode }> = ({ accent, children }) => {
  const frame = useCurrentFrame();
  if (frame >= WIPE_FRAMES) {
    return <AbsoluteFill>{children}</AbsoluteFill>;
  }
  const p = interpolate(frame, [0, WIPE_FRAMES], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const xLead = p * 124;
  const xTrail = Math.max(0, xLead - 18);
  const clipPoly = `polygon(0% 0%, ${xLead}% 0%, ${xTrail}% 100%, 0% 100%)`;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: clipPoly, WebkitClipPath: clipPoly }}>{children}</AbsoluteFill>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 40 }}>
        <line
          x1={(xLead / 100) * W}
          y1={0}
          x2={(xTrail / 100) * W}
          y2={H}
          stroke={accent}
          strokeWidth={18}
          opacity={0.75}
        />
        <line
          x1={(xLead / 100) * W}
          y1={0}
          x2={(xTrail / 100) * W}
          y2={H}
          stroke="#FFFFFF"
          strokeWidth={4.5}
          opacity={0.95}
        />
      </svg>
    </AbsoluteFill>
  );
};

interface CaptionGroup {
  words: WordTiming[];
  startMs: number;
  endMs: number;
}

function groupLongCaptions(words: WordTiming[]): CaptionGroup[] {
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
    const prev = bucket[bucket.length - 1];
    const gap = prev ? w.startMs - prev.endMs : 0;
    const nextChars = chars + (bucket.length ? 1 : 0) + w.text.length;
    const endSent = prev ? /[.!?]$/.test(prev.text) : false;
    if (bucket.length >= 6 || (bucket.length >= 2 && (nextChars > 38 || gap > 380 || endSent))) {
      flush();
    }
    bucket.push(w);
    chars += (bucket.length > 1 ? 1 : 0) + w.text.length;
  }
  flush();
  return groups;
}

const LongKineticCaptions: React.FC<{ words: WordTiming[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nowMs = (frame / fps) * 1000;
  const groups = useMemo(() => groupLongCaptions(words), [words]);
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
        bottom: 34,
        width: 1420,
        margin: '0 auto',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 20,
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
              fontSize: 60,
              lineHeight: 1.0,
              letterSpacing: 1.2,
              color: isOn ? NEON_PINK : '#FFFFFF',
              WebkitTextStroke: '7px #050811',
              paintOrder: 'stroke fill',
              textShadow: isOn
                ? '0 0 24px rgba(255,46,126,0.72), 0 5px 14px rgba(0,0,0,0.95)'
                : '0 5px 14px rgba(0,0,0,0.95)',
              transform: isOn ? 'scale(1.06)' : 'scale(1)',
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

const LongTopHeader: React.FC<{ headers: HeaderCue[] }> = ({ headers }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tSec = frame / fps;
  const active =
    headers.find((h) => tSec >= h.startSec && tSec < h.endSec) ??
    headers[headers.length - 1];
  if (!active) return null;

  const tone = TONE_PALETTES[active.tone];
  const cleanL1 = stripEmojis(active.line1).toUpperCase();
  const cleanL2 = stripEmojis(active.line2).toUpperCase();
  const cleanPill = active.pillText ? stripEmojis(active.pillText).toUpperCase() : '';

  return (
    <div
      style={{
        position: 'absolute',
        top: 22,
        left: 0,
        right: 0,
        width: 1020,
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
          fontFamily: FONT_DISPLAY,
          fontSize: 34,
          lineHeight: 1.02,
          letterSpacing: 1.4,
          color: '#FFFFFF',
          WebkitTextStroke: '5px #050811',
          paintOrder: 'stroke fill',
          textShadow: '0 4px 12px rgba(0,0,0,0.9)',
          whiteSpace: 'nowrap',
        }}
      >
        {cleanL1}
      </div>
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 46,
          lineHeight: 1.0,
          letterSpacing: 1.2,
          color: tone.line2,
          WebkitTextStroke: '6px #050811',
          paintOrder: 'stroke fill',
          textShadow: `0 0 22px ${tone.glow}, 0 6px 16px rgba(0,0,0,0.92)`,
          whiteSpace: 'nowrap',
          marginTop: 2,
        }}
      >
        {cleanL2}
      </div>
      {cleanPill ? (
        <div
          style={{
            marginTop: 8,
            backgroundColor: tone.pillBg,
            border: `2px solid ${tone.pillBorder}`,
            borderRadius: 999,
            padding: '5px 20px',
            boxShadow: `0 0 20px ${tone.glow}, 0 6px 14px rgba(0,0,0,0.75)`,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: tone.line2,
              boxShadow: `0 0 10px ${tone.line2}`,
            }}
          />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 16,
              fontWeight: 800,
              letterSpacing: 1.1,
              color: '#FFFFFF',
            }}
          >
            {cleanPill}
          </span>
        </div>
      ) : null}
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

  const postItDelay = Math.round((beat.postIt?.delaySec ?? 0.6) * fps);
  const phoneDelay = Math.round((phoneSpec?.delaySec ?? 0.5) * fps);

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
    const delayFrames = Math.round((c.delaySec ?? 0.4) * fps);
    const holdFrames = Math.min(
      Math.round((c.holdSec ?? 1.6) * fps),
      Math.max(24, durationInFrames - delayFrames - 14)
    );
    resolvedCircle = {
      screenX: clamp(c.cx * W, 180, W - 180),
      screenY: clamp(c.cy * H, 180, H - 220),
      endScreenX: clamp((c.endCx ?? c.cx) * W, 180, W - 180),
      endScreenY: clamp((c.endCy ?? c.cy) * H, 180, H - 220),
      radiusX: clamp((c.rx ?? c.r) * H, 48, 220),
      radiusY: clamp((c.ry ?? c.r * 0.88) * H, 42, 190),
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
          style={{
            position: 'absolute',
            inset: 0,
            width: W,
            height: H,
            objectFit: 'cover',
          }}
        />
      ) : null}

      {/* Hand-Drawn Auto-Dismissing ClueCircle */}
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
        />
      ) : null}

      {/* Widescreen Post-it Note */}
      {beat.postIt && frame >= postItDelay ? (() => {
        const pop = spring({
          frame: frame - postItDelay,
          fps,
          config: { damping: 12, stiffness: 190, mass: 0.65 },
        });
        const isRight = beat.postIt.side === 'right' as unknown;
        return (
          <div
            style={{
              position: 'absolute',
              top: 215,
              ...(isRight ? { right: 44 } : { left: 44 }),
              width: 300,
              transform: `scale(${pop}) rotate(${beat.postIt.rotateDeg ?? -3.5}deg)`,
              zIndex: 18,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                background: `linear-gradient(165deg, #FEF08A 0%, ${POSTIT_YELLOW} 60%, #FACC15 100%)`,
                border: '3px solid #0F172A',
                borderRadius: '6px 6px 16px 6px',
                padding: '16px 18px',
                boxShadow: '8px 12px 0 rgba(8,12,22,0.88)',
                color: '#0B0F19',
              }}
            >
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 28,
                  lineHeight: 1.05,
                  borderBottom: '3px solid #0B0F19',
                  paddingBottom: 6,
                  marginBottom: 8,
                }}
              >
                {stripEmojis(beat.postIt.heading).toUpperCase()}
              </div>
              {beat.postIt.lines.map((ln, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 5,
                    fontFamily: FONT_CONDENSED,
                    fontSize: 23,
                    fontWeight: 700,
                  }}
                >
                  <span
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: 16,
                      backgroundColor: '#0B0F19',
                      color: POSTIT_YELLOW,
                      borderRadius: 5,
                      padding: '1px 6px',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span>{stripEmojis(ln).toUpperCase()}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })() : null}

      {/* Widescreen In-Game Phone Card */}
      {phoneSpec && frame >= phoneDelay ? (() => {
        const pop = spring({
          frame: frame - phoneDelay,
          fps,
          config: { damping: 14, stiffness: 185 },
        });
        return (
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: 455,
              width: 330,
              transform: `translateX(${(1 - pop) * -360}px) rotate(3deg)`,
              zIndex: 18,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                background: 'linear-gradient(160deg, #1E293B 0%, #090D16 100%)',
                borderRadius: 24,
                padding: '14px 18px',
                border: `2px solid ${phoneSpec.accentColor}`,
                boxShadow: `0 18px 36px rgba(0,0,0,0.78), 0 0 24px ${phoneSpec.accentColor}44`,
              }}
            >
              <div style={{ fontFamily: FONT_MONO, fontSize: 14, fontWeight: 800, color: phoneSpec.accentColor, marginBottom: 4 }}>
                {stripEmojis(phoneSpec.appTitle).toUpperCase()}
              </div>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 30, color: '#FFFFFF', lineHeight: 1.04 }}>
                {stripEmojis(phoneSpec.pinTitle).toUpperCase()}
              </div>
              <div style={{ fontFamily: FONT_CONDENSED, fontSize: 22, color: '#CBD5E1', marginTop: 4 }}>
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

  return (
    <AbsoluteFill style={{ backgroundColor: '#07111F', overflow: 'hidden' }}>
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{ position: 'absolute', inset: 0, width: W, height: H, objectFit: 'cover' }}
        />
      ) : null}

      {/* Cyberpunk Holographic Neon Target Reticle (Transparent Center) */}
      {!isFinale && activePin && onScreen && pt ? (
        <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}>
          <defs>
            <linearGradient id={`lf-beam-${beat.id}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={pinColor} stopOpacity="0.92" />
              <stop offset="50%" stopColor={pinColor} stopOpacity="0.40" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          {(() => {
            const px = pt[0];
            const py = pt[1];
            const beamH = 128;
            const lbl = stripEmojis(activePin.label).toUpperCase();
            const halfW = Math.min(280, Math.max(120, lbl.length * 9 + 26));
            const lblOffX = clamp(px, 60 + halfW, W - 60 - halfW) - px;
            const lblY = Math.max(170 - py, -(beamH + 26));
            return (
              <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)})`}>
                <rect x={-10} y={-beamH} width={20} height={beamH} rx={10} fill={`url(#lf-beam-${beat.id})`} opacity={0.35 * breathe} />
                <line x1={0} y1={0} x2={0} y2={-beamH * 0.84} stroke="#FFFFFF" strokeWidth={2} opacity={0.85 * breathe} />
                <circle r={20 + ringPulse * 54} fill="none" stroke={pinColor} strokeWidth={3} opacity={(1 - ringPulse) * 0.85} />
                <g transform={`rotate(${outerRot.toFixed(1)})`}>
                  <circle r={38} fill="none" stroke={pinColor} strokeWidth={3.2} strokeDasharray="30 16 12 16" strokeLinecap="round" />
                </g>
                <g transform={`rotate(${innerRot.toFixed(1)})`}>
                  <circle r={19} fill="none" stroke={secColor} strokeWidth={2.8} strokeDasharray="16 8" />
                </g>
                {[[-50, 0, -24, 0], [24, 0, 50, 0], [0, -50, 0, -24], [0, 24, 0, 50]].map(([x1, y1, x2, y2], idx) => (
                  <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke={pinColor} strokeWidth={4.5} strokeLinecap="round" />
                ))}
                <circle r={3.5} fill={pinColor} />
                <circle r={1.6} fill="#FFFFFF" />
                <g transform={`translate(${lblOffX.toFixed(1)}, ${lblY.toFixed(1)})`}>
                  <rect x={-halfW} y={-22} width={halfW * 2} height={40} rx={20} fill="rgba(7,11,24,0.88)" stroke={pinColor} strokeWidth={2.2} />
                  <text x={0} y={6} textAnchor="middle" fill="#FFFFFF" style={{ fontFamily: FONT_DISPLAY, fontSize: 24, letterSpacing: 1.3 }}>
                    {lbl}
                  </text>
                </g>
              </g>
            );
          })()}
        </svg>
      ) : null}

      {/* Lower Centered 16K 3D Map Pill */}
      {!isFinale ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 138,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 20,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(6,12,24,0.92)',
              border: `2px solid ${pinColor}`,
              borderRadius: 999,
              padding: '7px 26px',
              boxShadow: `0 0 24px ${pinColor}66`,
              fontFamily: FONT_MONO,
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 1.2,
              color: '#FFFFFF',
            }}
          >
            {cleanPill}
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 320,
            width: 880,
            margin: '0 auto',
            transform: `scale(${0.92 + 0.08 * hudSpring})`,
            opacity: hudSpring,
            zIndex: 24,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(7,16,22,0.94) 0%, rgba(5,11,18,0.96) 100%)',
              border: `2.5px solid ${NEON_EMERALD}`,
              borderRadius: 22,
              padding: '22px 30px',
              boxShadow: `0 0 38px rgba(16,185,129,0.58), 0 18px 36px rgba(0,0,0,0.82)`,
              textAlign: 'center',
            }}
          >
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 58, color: '#FFFFFF', letterSpacing: 2 }}>
              {stripEmojis(beat.finaleCtaCard?.headline ?? 'SUBSCRIBE • SAVE & SHARE').toUpperCase()}
            </div>
            <div style={{ fontFamily: FONT_CONDENSED, fontSize: 32, color: NEON_EMERALD, marginTop: 4 }}>
              {stripEmojis(beat.finaleCtaCard?.subline ?? 'LIVE 16K 3D MAP • 100% TRACKER & ALL PINS').toUpperCase()}
            </div>
            <div
              style={{
                marginTop: 14,
                display: 'inline-block',
                padding: '8px 28px',
                borderRadius: 999,
                backgroundColor: NEON_CYAN,
                color: '#070B14',
                fontFamily: FONT_MONO,
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: 1.4,
              }}
            >
              {stripEmojis(beat.finaleCtaCard?.domain ?? 'VICECITYKEY.COM').toUpperCase()}
            </div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const FormatV5Long16x9: React.FC<FormatV4Props> = (props) => {
  ensureV4FontsLoaded();
  const frame = useCurrentFrame();
  const { fps, durationInFrames: compFrames } = useVideoConfig();

  const livePulse = 0.72 + 0.28 * Math.sin(frame / 10);

  return (
    <AbsoluteFill style={{ backgroundColor: '#050811', overflow: 'hidden' }}>
      {props.audioSrc ? <Audio src={staticFile(props.audioSrc)} /> : null}

      {/* Timestamp-Locked 1920x1080 60 FPS Scene Stack */}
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
          height: 170,
          background: 'linear-gradient(180deg, rgba(4,7,15,0.86) 0%, rgba(4,7,15,0.45) 55%, rgba(4,7,15,0) 100%)',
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
          height: 220,
          background: 'linear-gradient(0deg, rgba(4,7,15,0.90) 0%, rgba(4,7,15,0.52) 55%, rgba(4,7,15,0) 100%)',
          pointerEvents: 'none',
          zIndex: 12,
        }}
      />

      {/* Persistent Top-Left ViceCityKey Badge + VICECITYKEY.COM Sub-Badge */}
      <div
        style={{
          position: 'absolute',
          top: 24,
          left: 34,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 5,
          zIndex: 34,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            height: 54,
            padding: '0 16px 0 10px',
            borderRadius: 15,
            background: 'linear-gradient(135deg, rgba(11,18,35,0.90) 0%, rgba(6,10,20,0.84) 100%)',
            border: '1.5px solid rgba(255,255,255,0.34)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Img src={staticFile(props.logoSrc)} style={{ width: 36, height: 36, objectFit: 'contain' }} />
          <div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 25, lineHeight: 0.96, letterSpacing: 1.0 }}>
              <span style={{ color: '#FFFFFF' }}>VICE</span>
              <span style={{ color: NEON_CYAN }}>CITY</span>
              <span style={{ color: NEON_PINK }}>KEY</span>
            </div>
            <div style={{ fontFamily: FONT_MONO, fontSize: 10.5, fontWeight: 800, color: '#E2E8F0' }}>
              16K 3D GTA 6 MAP
            </div>
          </div>
        </div>
        <div
          style={{
            height: 30,
            padding: '0 14px 0 10px',
            borderRadius: 9,
            backgroundColor: 'rgba(6,12,24,0.92)',
            border: `1.5px solid ${NEON_CYAN}`,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              backgroundColor: NEON_PINK,
              opacity: livePulse,
            }}
          />
          <span style={{ fontFamily: FONT_MONO, fontSize: 13.5, fontWeight: 800, letterSpacing: 1.2, color: NEON_CYAN }}>
            {(props.websiteDomain || 'VICECITYKEY.COM').toUpperCase()}
          </span>
        </div>
      </div>

      {/* Subtle Ultra-Transparent Center Watermark (0.14 opacity across 100% of frames) */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          fontFamily: FONT_MONO,
          fontSize: 26,
          fontWeight: 800,
          letterSpacing: '0.14em',
          color: '#FFFFFF',
          opacity: 0.14,
          textShadow: '0 2px 10px rgba(0,0,0,0.45)',
          zIndex: 33,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        {(props.websiteDomain || 'vicecitykey.com').toLowerCase()}
      </div>

      {/* Top-Center 2-Line Semantic Chapter Header */}
      <LongTopHeader headers={props.headers} />

      {/* Bottom Borderless Kinetic Captions */}
      <LongKineticCaptions words={props.words} />
    </AbsoluteFill>
  );
};
