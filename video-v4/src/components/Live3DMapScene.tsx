import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from '../lib/fonts';
import { CANVAS_H, CANVAS_W, clamp, SAFE_ZONE, stripEmojis } from '../lib/safe';
import { PinPoint, SceneBeat } from '../lib/schema';
import { NEON_CYAN, NEON_EMERALD, NEON_PINK } from '../lib/theme';
import { CtaSubscribeWebsiteCard } from './overlays/CtaSubscribeWebsiteCard';
import { UnlockedHud } from './overlays/UnlockedHud';

export interface Live3DMapSceneProps {
  beat: SceneBeat;
  durationInFrames: number;
  pins: PinPoint[];
}

export const Live3DMapScene: React.FC<Live3DMapSceneProps> = ({
  beat,
  durationInFrames,
  pins,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const activePinIdx = pins.findIndex((p) => p.id === beat.activePinId);
  const activePin = activePinIdx >= 0 ? pins[activePinIdx] : pins[0];
  const stopNum = activePinIdx >= 0 ? activePinIdx + 1 : 1;

  const hudIn = spring({
    frame: Math.max(0, frame - 3),
    fps,
    config: { damping: 15, stiffness: 205 },
  });

  // Format v5.1 snappy dive lands in ~1.05s (~63 frames) and transitions immediately into fluid 3D orbit
  const lockFrame = Math.min(Math.max(12, Math.round(durationInFrames * 0.35)), Math.round(1.1 * fps));
  const isLocked = frame >= lockFrame;
  const ringPulse = (frame % 36) / 36;
  const ringPulse2 = ((frame + 18) % 36) / 36;
  const outerRotDeg = (frame * 1.45) % 360;
  const innerRotDeg = (-frame * 2.1) % 360;
  const glowBreathe = 0.78 + 0.22 * Math.sin(frame / 6.5);

  // Lookup exact 3D MapLibre projected [screenX, screenY] of active pin at this frame
  const track = beat.pinScreenTrack;
  const trackedPt =
    track && track.length > 0
      ? track[Math.min(track.length - 1, Math.max(0, frame))]
      : null;

  const pinOnScreen =
    trackedPt &&
    trackedPt[0] >= 40 &&
    trackedPt[0] <= CANVAS_W - 40 &&
    trackedPt[1] >= 360 &&
    trackedPt[1] <= 1260;

  const cleanMapPill =
    stripEmojis(beat.mapLabelPill ?? '16K 3D MAP • VICECITYKEY.COM')
      .replace(/\s*[|•-]\s*GPS\s*-?\d+.*$/i, '')
      .trim() || '16K 3D MAP • VICECITYKEY.COM';

  const pinColor = beat.mode === 'finale' ? NEON_EMERALD : beat.routeColor || NEON_PINK;
  const secondaryNeon = pinColor.toUpperCase() === '#FF2E7E' ? '#00F0FF' : '#FF2E7E';
  const beamGradId = `vckey-neon-beam-${beat.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const glowFilterId = `vckey-neon-glow-${beat.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <AbsoluteFill style={{ backgroundColor: '#07111F', overflow: 'hidden' }}>
      {/* Live Recorded 60 FPS vicecitykey.com 16K 3D Clean-Feed Map Flight */}
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: CANVAS_W,
            height: CANVAS_H,
            objectFit: 'cover',
          }}
        />
      ) : null}

      {/* Format v5.1: 100% Pure Cyberpunk Holographic Neon Target Reticle (ZERO Solid Black/White Dot!) */}
      {beat.mode !== 'finale' && activePin && pinOnScreen && trackedPt ? (
        <svg
          width={CANVAS_W}
          height={CANVAS_H}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}
        >
          <defs>
            <linearGradient id={beamGradId} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={pinColor} stopOpacity="0.92" />
              <stop offset="38%" stopColor={pinColor} stopOpacity="0.46" />
              <stop offset="82%" stopColor={secondaryNeon} stopOpacity="0.14" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <filter id={glowFilterId} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {(() => {
            const px = trackedPt[0];
            const py = trackedPt[1];
            const labelText =
              pins.length > 1
                ? `#${stopNum} ${stripEmojis(activePin.label).toUpperCase()}`
                : stripEmojis(activePin.label).toUpperCase();
            const approxHalfW = Math.min(280, Math.max(120, labelText.length * 9.2 + 28));
            const labelOffsetX =
              clamp(px, SAFE_ZONE.left + approxHalfW, SAFE_ZONE.right - approxHalfW) - px;
            const beamHeight = 148;
            const labelY = Math.max(488 - py, -(beamHeight + 28));

            return (
              <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)})`}>
                {/* Subtle Vertical Glowing Neon Beacon Light-Beam Rising From Pin Center */}
                <rect
                  x={-13}
                  y={-beamHeight}
                  width={26}
                  height={beamHeight}
                  rx={13}
                  fill={`url(#${beamGradId})`}
                  opacity={0.34 * glowBreathe}
                />
                <rect
                  x={-3.5}
                  y={-beamHeight * 0.92}
                  width={7}
                  height={beamHeight * 0.92}
                  rx={3.5}
                  fill={`url(#${beamGradId})`}
                  opacity={0.82 * glowBreathe}
                />
                <line
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={-beamHeight * 0.80}
                  stroke="#FFFFFF"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  opacity={0.78 * glowBreathe}
                />

                {/* Dual Expanding Holographic Neon Sonar Ripples (Transparent Center) */}
                <circle
                  r={22 + ringPulse * 62}
                  fill="none"
                  stroke={pinColor}
                  strokeWidth={3.6}
                  opacity={(1 - ringPulse) * 0.85}
                />
                <circle
                  r={20 + ringPulse2 * 48}
                  fill="none"
                  stroke={secondaryNeon}
                  strokeWidth={2.2}
                  opacity={(1 - ringPulse2) * 0.65}
                />

                {/* Outer Rotating Segmented Cyberpunk Tactical Neon Arc Ring */}
                <g transform={`rotate(${outerRotDeg.toFixed(1)})`} filter={`url(#${glowFilterId})`}>
                  <circle
                    r={44}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={7.5}
                    strokeDasharray="34 18 14 18"
                    strokeLinecap="round"
                    opacity={0.38}
                  />
                  <circle
                    r={44}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={3.4}
                    strokeDasharray="34 18 14 18"
                    strokeLinecap="round"
                    opacity={0.98}
                  />
                  <circle
                    r={44}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={1.3}
                    strokeDasharray="30 22 10 22"
                    strokeLinecap="round"
                    opacity={0.85}
                  />
                </g>

                {/* Inner Counter-Rotating Bright Neon Holographic Ring (100% Transparent Center!) */}
                <g transform={`rotate(${innerRotDeg.toFixed(1)})`} filter={`url(#${glowFilterId})`}>
                  <circle
                    r={22}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={9}
                    opacity={0.32 * glowBreathe}
                  />
                  <circle
                    r={22}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={3.8}
                    opacity={0.98}
                  />
                  <circle
                    r={22}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                    strokeDasharray="18 8"
                    opacity={0.95}
                  />
                </g>

                {/* 4 Crisp Glowing Neon Laser Crosshair Ticks Converging on Transparent Pin Center */}
                <g filter={`url(#${glowFilterId})`}>
                  {[
                    [-58, 0, -28, 0],
                    [28, 0, 58, 0],
                    [0, -58, 0, -28],
                    [0, 28, 0, 58],
                  ].map(([x1, y1, x2, y2], idx) => (
                    <React.Fragment key={idx}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={pinColor}
                        strokeWidth={5.5}
                        strokeLinecap="round"
                        opacity={0.92}
                      />
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#FFFFFF"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        opacity={0.96}
                      />
                    </React.Fragment>
                  ))}
                  {/* Micro Glowing Center Spark (Transparent Ring Core — ZERO Black Fill!) */}
                  <circle r={4.2} fill={pinColor} opacity={0.95} />
                  <circle r={2.0} fill="#FFFFFF" opacity={1} />
                </g>

                {/* Floating Glowing Neon Pin Label Pill Cleanly Above Beacon Beam */}
                <g transform={`translate(${labelOffsetX.toFixed(1)}, ${labelY.toFixed(1)})`}>
                  <rect
                    x={-approxHalfW}
                    y={-26}
                    width={approxHalfW * 2}
                    height={44}
                    rx={22}
                    fill="rgba(7, 11, 24, 0.86)"
                    stroke={pinColor}
                    strokeWidth={2.4}
                    filter={`url(#${glowFilterId})`}
                  />
                  <text
                    x={0}
                    y={6}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontSize: 27,
                      letterSpacing: 1.4,
                    }}
                  >
                    {labelText}
                  </text>
                </g>
              </g>
            );
          })()}
        </svg>
      ) : null}

      {/* Top-Left Hero Safe-Zone: Live 16K 3D Map Studio Telemetry Pill */}
      <div
        style={{
          position: 'absolute',
          left: 44,
          top: 454,
          transform: `scale(${(0.88 + 0.12 * hudIn).toFixed(4)})`,
          transformOrigin: 'top left',
          opacity: hudIn,
          backgroundColor: 'rgba(6, 12, 24, 0.90)',
          border: `1.8px solid ${NEON_CYAN}`,
          borderRadius: 14,
          padding: '8px 16px',
          boxShadow: '0 10px 24px rgba(0, 0, 0, 0.72)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          zIndex: 17,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            backgroundColor: NEON_EMERALD,
            boxShadow: `0 0 12px ${NEON_EMERALD}`,
          }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 15,
              fontWeight: 900,
              letterSpacing: 1.2,
              color: '#FFFFFF',
            }}
          >
            LIVE 16K 3D MAP • <span style={{ color: NEON_CYAN }}>VICECITYKEY.COM</span>
          </span>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 11.5,
              fontWeight: 700,
              letterSpacing: 1.0,
              color: isLocked ? '#6EE7B7' : '#94A3B8',
            }}
          >
            {beat.mode === 'finale'
              ? '3D ARCHITECTURAL ORBIT • 100% TRACKER'
              : isLocked
                ? '3D STREET-LEVEL NEON LOCK'
                : 'BIRD-EYE DIVE • NEON ROUTE'}
          </span>
        </div>
      </div>

      {/* Lower-Hero Safe-Zone GPS Street Lock Pill (map3d mode) */}
      {beat.mode === 'map3d' && activePin ? (
        <div
          style={{
            position: 'absolute',
            left: SAFE_ZONE.centerX,
            top: 1118,
            transform: `translateX(-50%) scale(${(0.88 + 0.12 * hudIn).toFixed(4)})`,
            opacity: hudIn,
            maxWidth: SAFE_ZONE.maxWidth,
            whiteSpace: 'nowrap',
            backgroundColor: 'rgba(7, 11, 20, 0.92)',
            border: `2px solid ${isLocked ? pinColor : NEON_CYAN}`,
            borderRadius: 999,
            padding: '8px 22px',
            boxShadow: `0 0 18px ${pinColor}55, 0 10px 24px rgba(0, 0, 0, 0.78)`,
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            zIndex: 17,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              fontFamily: FONT_CONDENSED,
              fontSize: cleanMapPill.length > 24 ? 23 : 27,
              letterSpacing: 1.3,
              color: isLocked ? '#FFFFFF' : NEON_CYAN,
            }}
          >
            {cleanMapPill}
          </span>
          <span style={{ color: 'rgba(148,163,184,0.55)' }}>|</span>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 20,
              fontWeight: 800,
              color: NEON_CYAN,
            }}
          >
            {`GPS ${Math.round(activePin.u)}, ${Math.round(activePin.v)}`}
          </span>
        </div>
      ) : null}

      {/* Finale Stack: Glowing UNLOCKED! HUD + Mandatory Subscribe / Save & Share / ViceCityKey.com Tracker Card */}
      {beat.mode === 'finale' ? (
        <>
          <UnlockedHud
            title={beat.unlockedTitle ?? 'UNLOCKED!'}
            subtitle={beat.unlockedSubtitle ?? 'PIN VERIFIED ON 16K 3D MAP'}
            cta={beat.unlockedCta ?? 'PINNED FREE ON VICECITYKEY.COM'}
            topPx={764}
          />
          <CtaSubscribeWebsiteCard spec={beat.ctaCard} delayFrames={8} />
        </>
      ) : null}
    </AbsoluteFill>
  );
};
