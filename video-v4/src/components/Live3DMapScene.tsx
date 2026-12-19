import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { getActiveGamerFonts } from '../lib/fonts';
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
  const gf = getActiveGamerFonts();

  const activePinIdx = pins.findIndex((p) => p.id === beat.activePinId);
  const activePin = activePinIdx >= 0 ? pins[activePinIdx] : pins[0];
  const stopNum = activePinIdx >= 0 ? activePinIdx + 1 : 1;

  const hudIn = spring({
    frame: Math.max(0, frame - 3),
    fps,
    config: { damping: 15, stiffness: 205 },
  });

  const lockFrame = Math.min(Math.max(12, Math.round(durationInFrames * 0.35)), Math.round(1.3 * fps));
  const isLocked = frame >= lockFrame;
  const ringPulse = (frame % 36) / 36;
  const ringPulse2 = ((frame + 18) % 36) / 36;
  const outerRotDeg = (frame * 1.45) % 360;
  const innerRotDeg = (-frame * 2.1) % 360;
  const glowBreathe = 0.78 + 0.22 * Math.sin(frame / 6.5);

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
    trackedPt[1] <= 1280;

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
      {beat.videoSrc ? (
        <OffthreadVideo
          src={staticFile(beat.videoSrc)}
          muted
          style={{ position: 'absolute', left: 0, top: 0, width: CANVAS_W, height: CANVAS_H, objectFit: 'cover' }}
        />
      ) : null}

      {/* Holographic Cyberpunk Neon Target Reticle + 100% FRAMELESS Pin Label */}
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
            const approxHalfW = Math.min(280, Math.max(120, labelText.length * 9.5 + 24));
            const labelOffsetX = clamp(px, SAFE_ZONE.left + approxHalfW, SAFE_ZONE.right - approxHalfW) - px;
            const beamHeight = 132;
            const labelY = Math.max(500 - py, -(beamHeight + 24));

            return (
              <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)})`}>
                <rect x={-12} y={-beamHeight} width={24} height={beamHeight} rx={12} fill={`url(#${beamGradId})`} opacity={0.34 * glowBreathe} />
                <rect x={-3} y={-beamHeight * 0.92} width={6} height={beamHeight * 0.92} rx={3} fill={`url(#${beamGradId})`} opacity={0.82 * glowBreathe} />
                <line x1={0} y1={0} x2={0} y2={-beamHeight * 0.80} stroke="#FFFFFF" strokeWidth={1.8} strokeLinecap="round" opacity={0.78 * glowBreathe} />

                <circle r={20 + ringPulse * 54} fill="none" stroke={pinColor} strokeWidth={3.2} opacity={(1 - ringPulse) * 0.85} />
                <circle r={18 + ringPulse2 * 42} fill="none" stroke={secondaryNeon} strokeWidth={2.0} opacity={(1 - ringPulse2) * 0.65} />

                <g transform={`rotate(${outerRotDeg.toFixed(1)})`} filter={`url(#${glowFilterId})`}>
                  <circle r={38} fill="none" stroke={pinColor} strokeWidth={3.2} strokeDasharray="30 16 12 16" strokeLinecap="round" opacity={0.98} />
                </g>
                <g transform={`rotate(${innerRotDeg.toFixed(1)})`} filter={`url(#${glowFilterId})`}>
                  <circle r={19} fill="none" stroke={pinColor} strokeWidth={3.4} opacity={0.98} />
                  <circle r={19} fill="none" stroke="#FFFFFF" strokeWidth={1.4} strokeDasharray="16 8" opacity={0.95} />
                </g>

                <g filter={`url(#${glowFilterId})`}>
                  {[[-50, 0, -24, 0], [24, 0, 50, 0], [0, -50, 0, -24], [0, 24, 0, 50]].map(([x1, y1, x2, y2], idx) => (
                    <React.Fragment key={idx}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={pinColor} strokeWidth={5} strokeLinecap="round" opacity={0.94} />
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" opacity={0.96} />
                    </React.Fragment>
                  ))}
                  <circle r={3.8} fill={pinColor} opacity={0.95} />
                  <circle r={1.8} fill="#FFFFFF" opacity={1} />
                </g>

                {/* 100% FRAMELESS Gamer Floating Pin Label Above Beam (ZERO Rectangle Box!) */}
                <g transform={`translate(${labelOffsetX.toFixed(1)}, ${labelY.toFixed(1)})`}>
                  <text
                    x={0}
                    y={6}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    stroke="#040710"
                    strokeWidth={9}
                    style={{
                      paintOrder: 'stroke fill',
                      fontFamily: gf.hud,
                      fontStyle: gf.hudStyle,
                      fontWeight: 700,
                      fontSize: 31,
                      letterSpacing: 1.5,
                      filter: `drop-shadow(0 0 14px ${pinColor})`,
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

      {/* Top-Left 100% Frameless Live 16K 3D Map Studio Telemetry Text */}
      <div
        style={{
          position: 'absolute',
          left: 48,
          top: 454,
          opacity: hudIn,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          zIndex: 17,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: 11,
            height: 11,
            borderRadius: '50%',
            backgroundColor: NEON_EMERALD,
            boxShadow: `0 0 12px ${NEON_EMERALD}`,
          }}
        />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span
            style={{
              fontFamily: gf.hud,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 20,
              letterSpacing: 1.3,
              color: '#FFFFFF',
              WebkitTextStroke: '5.5px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 4px 12px rgba(0,0,0,0.95)',
            }}
          >
            LIVE 16K 3D MAP • <span style={{ color: '#38EFFF' }}>VICECITYKEY.COM</span>
          </span>
          <span
            style={{
              fontFamily: gf.hud,
              fontWeight: 700,
              fontSize: 16,
              letterSpacing: 1.1,
              color: isLocked ? '#34D399' : '#FFD60A',
              WebkitTextStroke: '4.5px #040710',
              paintOrder: 'stroke fill',
            }}
          >
            {beat.mode === 'finale'
              ? '3D ARCHITECTURAL ORBIT • 100% TRACKER'
              : isLocked
                ? 'EXACT STREET-CURB 3D LOCK'
                : 'MACRO DISTRICT -> STREET DIVE'}
          </span>
        </div>
      </div>

      {/* Lower-Center (x = 540px) 100% Frameless GPS Street Telemetry */}
      {beat.mode === 'map3d' && activePin ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            width: SAFE_ZONE.maxWidth,
            margin: '0 auto',
            top: 1130,
            opacity: hudIn,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 14,
            whiteSpace: 'nowrap',
            zIndex: 17,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              fontFamily: gf.hud,
              fontStyle: gf.hudStyle,
              fontWeight: 700,
              fontSize: 29,
              letterSpacing: 1.3,
              color: '#FFFFFF',
              WebkitTextStroke: '7px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 16px rgba(0,0,0,0.95)',
            }}
          >
            {cleanMapPill}
          </span>
          <span
            style={{
              fontFamily: gf.hud,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: 27,
              color: '#38EFFF',
              WebkitTextStroke: '7px #040710',
              paintOrder: 'stroke fill',
              textShadow: '0 0 16px rgba(56,239,255,0.6)',
            }}
          >
            {`// GPS ${Math.round(activePin.u)}, ${Math.round(activePin.v)}`}
          </span>
        </div>
      ) : null}

      {beat.mode === 'finale' ? (
        <>
          <UnlockedHud
            title={beat.unlockedTitle ?? 'UNLOCKED!'}
            subtitle={beat.unlockedSubtitle ?? 'PIN VERIFIED ON 16K 3D MAP'}
            cta={beat.unlockedCta ?? 'PINNED FREE ON VICECITYKEY.COM'}
            topPx={760}
          />
          <CtaSubscribeWebsiteCard spec={beat.ctaCard} delayFrames={8} />
        </>
      ) : null}
    </AbsoluteFill>
  );
};
