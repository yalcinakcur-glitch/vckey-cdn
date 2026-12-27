import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { evolvePath } from '@remotion/paths';
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_CONDENSED, FONT_DISPLAY, FONT_MONO } from '../lib/fonts';
import { CANVAS_H, CANVAS_W, clamp, SAFE_ZONE, stripEmojis } from '../lib/safe';
import { MapPatchMeta, PinPoint, SceneBeat } from '../lib/schema';
import { NEON_CYAN, NEON_EMERALD, NEON_PINK } from '../lib/theme';
import { UnlockedHud } from './overlays/UnlockedHud';

export interface MapCameraProps {
  beat: SceneBeat;
  durationInFrames: number;
  overviewMapSrc: string;
  patches: MapPatchMeta[];
  pins: PinPoint[];
}

// Persistent warm HTMLImageElement cache across all frames & scenes in headless Chrome
const IMAGE_PROMISE_CACHE = new Map<string, Promise<HTMLImageElement>>();
const LOADED_IMAGE_CACHE = new Map<string, HTMLImageElement>();

function loadHtmlImage(srcUrl: string): Promise<HTMLImageElement> {
  const ready = LOADED_IMAGE_CACHE.get(srcUrl);
  if (ready) {
    return Promise.resolve(ready);
  }
  const pending = IMAGE_PROMISE_CACHE.get(srcUrl);
  if (pending) {
    return pending;
  }
  const prom = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'sync';
    img.onload = () => {
      LOADED_IMAGE_CACHE.set(srcUrl, img);
      resolve(img);
    };
    img.onerror = (err) => {
      IMAGE_PROMISE_CACHE.delete(srcUrl);
      reject(new Error(`Failed loading map texture ${srcUrl}: ${String(err)}`));
    };
    img.src = srcUrl;
  });
  IMAGE_PROMISE_CACHE.set(srcUrl, prom);
  return prom;
}

function buildSmoothStreetPath(pts: Array<[number, number]>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]} L ${pts[0][0] + 0.1} ${pts[0][1]}`;
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    if (i < pts.length - 1) {
      const next = pts[i + 1];
      const dx1 = curr[0] - prev[0];
      const dy1 = curr[1] - prev[1];
      const len1 = Math.hypot(dx1, dy1) || 1;
      const dx2 = next[0] - curr[0];
      const dy2 = next[1] - curr[1];
      const len2 = Math.hypot(dx2, dy2) || 1;
      const cut = Math.min(20, len1 * 0.28, len2 * 0.28);
      const pA: [number, number] = [
        curr[0] - (dx1 / len1) * cut,
        curr[1] - (dy1 / len1) * cut,
      ];
      const pB: [number, number] = [
        curr[0] + (dx2 / len2) * cut,
        curr[1] + (dy2 / len2) * cut,
      ];
      d += ` L ${pA[0].toFixed(2)} ${pA[1].toFixed(2)} Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${pB[0].toFixed(2)} ${pB[1].toFixed(2)}`;
    } else {
      d += ` L ${curr[0].toFixed(2)} ${curr[1].toFixed(2)}`;
    }
  }
  return d;
}

export const MapCamera: React.FC<MapCameraProps> = ({
  beat,
  durationInFrames,
  overviewMapSrc,
  patches,
  pins,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activePinIdx = pins.findIndex((p) => p.id === beat.activePinId);
  const activePin = activePinIdx >= 0 ? pins[activePinIdx] : pins[0];
  const displayStopNum = activePinIdx >= 0 ? activePinIdx + 1 : 1;

  // Preload overview + active patches synchronously before Remotion captures frame
  const requiredAssets = useMemo(() => {
    const urls = [staticFile(overviewMapSrc)];
    for (const p of patches) {
      if (beat.mode === 'finale' || !beat.activePinId || p.id === beat.activePinId) {
        urls.push(staticFile(p.src));
      }
    }
    return Array.from(new Set(urls));
  }, [overviewMapSrc, patches, beat.mode, beat.activePinId]);

  const [imagesReadyTick, setImagesReadyTick] = useState<number>(() =>
    requiredAssets.every((u) => LOADED_IMAGE_CACHE.has(u)) ? 1 : 0
  );

  useEffect(() => {
    if (requiredAssets.every((u) => LOADED_IMAGE_CACHE.has(u))) {
      setImagesReadyTick((v) => (v === 0 ? 1 : v));
      return;
    }
    const handle = delayRender(`Preloading ultra-sharp map textures (${beat.id})`);
    let cancelled = false;
    Promise.all(requiredAssets.map((u) => loadHtmlImage(u)))
      .then(() => {
        if (!cancelled) {
          setImagesReadyTick((v) => v + 1);
          continueRender(handle);
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          continueRender(handle);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requiredAssets, beat.id]);

  // Camera glides smoothly and locks onto the target pin by 70% of the map scene, holding rock-steady
  const lockEndFrame = Math.max(12, Math.round(durationInFrames * 0.70));
  const moveT = interpolate(frame, [0, lockEndFrame], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

  const startU = beat.camStartU ?? (activePin ? activePin.u : 2350);
  const startV = beat.camStartV ?? (activePin ? activePin.v + 48 : 1650);
  const endU = beat.camEndU ?? (activePin ? activePin.u : startU);
  const endV = beat.camEndV ?? (activePin ? activePin.v : startV);

  const camU = startU + (endU - startU) * moveT;
  const camV = startV + (endV - startV) * moveT;

  // Enforce Safe Optical Zoom Floor so camera NEVER over-zooms past native crisp pixel density:
  // - >= 88u on true 64K CUNET patches (16 px/u -> 12.2 screen px/u, downsampled cleanly!)
  // - >= 118u on de-blocked Lanczos4 lossless atlas/5 patches (12 px/u -> 9.15 screen px/u!)
  const activePatch = patches.find((p) => p.id === beat.activePinId);
  const patchPxPerU = activePatch?.pxPerU ?? 12;
  const minOpticalSpanU =
    beat.mode === 'finale' ? 165 : patchPxPerU >= 15.5 ? 88 : 118;

  const spanB = Math.max(minOpticalSpanU, beat.spanEndU ?? minOpticalSpanU);
  const spanA =
    beat.mode === 'finale'
      ? Math.max(minOpticalSpanU, beat.spanStartU ?? spanB)
      : Math.max(spanB * 1.56, beat.spanStartU ?? 200);

  const distUV = Math.hypot(endU - startU, endV - startV);
  const hopArc = distUV > 220 ? Math.sin(moveT * Math.PI) * Math.min(440, distUV * 0.34) : 0;
  const spanU = Math.max(minOpticalSpanU, spanA + (spanB - spanA) * moveT + hopArc);

  // Pure Razor-Sharp 2D Top-Down Tactical Projection (ZERO CSS 3D rotateX perspective blur!)
  const VIEW_CX = CANVAS_W / 2;
  const VIEW_CY = beat.mode === 'finale' ? 880 : 852;
  const pxPerUnit = CANVAS_W / spanU;

  const toScreenX = (u: number) => VIEW_CX + (u - camU) * pxPerUnit;
  const toScreenY = (v: number) => VIEW_CY - (v - camV) * pxPerUnit;

  const viewMinU = camU - VIEW_CX / pxPerUnit;
  const viewMaxU = camU + (CANVAS_W - VIEW_CX) / pxPerUnit;
  const viewMaxV = camV + VIEW_CY / pxPerUnit;
  const viewMinV = camV - (CANVAS_H - VIEW_CY) / pxPerUnit;

  const visiblePatches =
    spanU > 540
      ? []
      : patches.filter((p) => {
          if (beat.activePinId && p.id === beat.activePinId) return true;
          return p.u1 >= viewMinU && p.u0 <= viewMaxU && p.v1 >= viewMinV && p.v0 <= viewMaxV;
        });

  const activeCoversFullScreen =
    activePatch !== undefined &&
    visiblePatches.includes(activePatch) &&
    activePatch.u0 <= viewMinU + 0.5 &&
    activePatch.u1 >= viewMaxU - 0.5 &&
    activePatch.v0 <= viewMinV + 0.5 &&
    activePatch.v1 >= viewMaxV - 0.5;

  // Synchronous high-DPI direct <canvas> drawImage pass (imageSmoothingQuality = "high")
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.fillStyle = '#76B6D8'; // Leonida Daylight Ocean (ZERO Dark/Night Mode)
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (!activeCoversFullScreen) {
      const ovImg = LOADED_IMAGE_CACHE.get(staticFile(overviewMapSrc));
      if (ovImg) {
        const ovX = VIEW_CX + (0 - camU) * pxPerUnit;
        const ovY = VIEW_CY - (4096 - camV) * pxPerUnit;
        const ovSize = 4096 * pxPerUnit;
        ctx.drawImage(ovImg, ovX, ovY, ovSize, ovSize);
      }
    }

    for (const p of visiblePatches) {
      const pImg = LOADED_IMAGE_CACHE.get(staticFile(p.src));
      if (!pImg) continue;
      const dx = VIEW_CX + (p.u0 - camU) * pxPerUnit;
      const dy = VIEW_CY - (p.v1 - camV) * pxPerUnit;
      const dw = (p.u1 - p.u0) * pxPerUnit;
      const dh = (p.v1 - p.v0) * pxPerUnit;
      ctx.drawImage(pImg, dx, dy, dw, dh);
    }
  }, [
    imagesReadyTick,
    overviewMapSrc,
    visiblePatches,
    activeCoversFullScreen,
    camU,
    camV,
    pxPerUnit,
    VIEW_CX,
    VIEW_CY,
  ]);

  // MANDATORY 100% ROUTE-TO-PIN ENDPOINT LOCK
  const rawWaypoints = beat.routeWaypoints ? [...beat.routeWaypoints] : [];
  if (beat.mode === 'map' && activePin) {
    if (rawWaypoints.length === 0) {
      rawWaypoints.push([startU, startV], [activePin.u, activePin.v]);
    } else {
      const lastPt = rawWaypoints[rawWaypoints.length - 1];
      const errDist = Math.hypot(lastPt[0] - activePin.u, lastPt[1] - activePin.v);
      if (errDist > 1.0) {
        rawWaypoints.push([activePin.u, activePin.v]);
      } else {
        rawWaypoints[rawWaypoints.length - 1] = [activePin.u, activePin.v];
      }
    }
  }

  const screenRoutePts: Array<[number, number]> = rawWaypoints.map(([u, v]) => [
    toScreenX(u),
    toScreenY(v),
  ]);
  const routePathD = buildSmoothStreetPath(screenRoutePts);

  // MANDATORY 70% DURATION LOCK: finishes drawing at 70% and holds locked at 100% onto pulsing pin
  const routeFinishFrame = Math.max(10, Math.round(durationInFrames * 0.70));
  const routeProgress = Math.min(1, Math.max(0.03, frame / routeFinishFrame));
  const evolvedRoute = routePathD.length > 0 ? evolvePath(routeProgress, routePathD) : null;
  const isRouteLockedOnPin = routeProgress >= 0.995;

  const ringPulse = (frame % 36) / 36;
  const hudIn = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 15, stiffness: 200 },
  });

  const routeStrokeColor = beat.routeColor || NEON_CYAN;
  const previewShot = beat.previewShotSrc;
  const cleanMapPill =
    stripEmojis(beat.mapLabelPill ?? '16K STREET LOCK')
      .replace(/\s*[|•-]\s*GPS\s*-?\d+.*$/i, '')
      .trim() || '16K STREET LOCK';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#76B6D8',
        overflow: 'hidden',
      }}
    >
      {/* Razor-Sharp Direct 2D Orthographic Daylight Canvas (Zero 3D Perspective Blur!) */}
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: CANVAS_W,
          height: CANVAS_H,
        }}
      />

      {/* Native 1080x1920 Crisp Vector SVG Route & Calibrated Map Pins */}
      <svg
        width={CANVAS_W}
        height={CANVAS_H}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
        }}
      >
        {evolvedRoute ? (
          <>
            <path
              d={routePathD}
              fill="none"
              stroke="rgba(5, 8, 17, 0.52)"
              strokeWidth={17}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={evolvedRoute.strokeDasharray}
              strokeDashoffset={evolvedRoute.strokeDashoffset}
            />
            <path
              d={routePathD}
              fill="none"
              stroke={routeStrokeColor}
              strokeWidth={24}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.28}
              strokeDasharray={evolvedRoute.strokeDasharray}
              strokeDashoffset={evolvedRoute.strokeDashoffset}
            />
            <path
              d={routePathD}
              fill="none"
              stroke={routeStrokeColor}
              strokeWidth={10.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.98}
              strokeDasharray={evolvedRoute.strokeDasharray}
              strokeDashoffset={evolvedRoute.strokeDashoffset}
            />
            <path
              d={routePathD}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={3.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.96}
              strokeDasharray={evolvedRoute.strokeDasharray}
              strokeDashoffset={evolvedRoute.strokeDashoffset}
            />
          </>
        ) : null}

        {pins.map((pin, idx) => {
          const px = toScreenX(pin.u);
          const py = toScreenY(pin.v);
          if (px < -140 || px > CANVAS_W + 140 || py < -140 || py > CANVAS_H + 140) {
            return null;
          }
          const isTarget = beat.mode === 'finale' || pin.id === beat.activePinId;
          const pinColor =
            beat.mode === 'finale'
              ? NEON_EMERALD
              : isTarget
                ? NEON_PINK
                : NEON_CYAN;

          const labelText = `#${idx + 1} ${stripEmojis(pin.label).toUpperCase()}`;
          const approxHalfW = Math.min(260, labelText.length * (isTarget ? 8.2 : 6.5));
          const labelOffsetX =
            clamp(px, SAFE_ZONE.left + approxHalfW, SAFE_ZONE.right - approxHalfW) - px;

          return (
            <g key={pin.id} transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)})`}>
              {isTarget ? (
                <>
                  <circle
                    r={18 + ringPulse * 52}
                    fill="none"
                    stroke={pinColor}
                    strokeWidth={4.2}
                    opacity={1 - ringPulse}
                  />
                  {isRouteLockedOnPin && beat.mode === 'map' ? (
                    <>
                      <circle
                        r={31}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={2.8}
                        strokeDasharray="8 6"
                        opacity={0.92}
                      />
                      <line x1={-40} y1={0} x2={-25} y2={0} stroke="#FFFFFF" strokeWidth={2.6} />
                      <line x1={25} y1={0} x2={40} y2={0} stroke="#FFFFFF" strokeWidth={2.6} />
                      <line x1={0} y1={-40} x2={0} y2={-25} stroke="#FFFFFF" strokeWidth={2.6} />
                      <line x1={0} y1={25} x2={0} y2={40} stroke="#FFFFFF" strokeWidth={2.6} />
                    </>
                  ) : null}
                </>
              ) : null}
              <circle
                r={isTarget ? 21 : 14}
                fill="rgba(8, 12, 22, 0.92)"
                stroke={pinColor}
                strokeWidth={isTarget ? 5 : 3.5}
              />
              <circle r={isTarget ? 7.5 : 4.5} fill="#FFFFFF" />
              <text
                x={labelOffsetX}
                y={-32}
                textAnchor="middle"
                fill="#FFFFFF"
                stroke="#050811"
                strokeWidth={6.5}
                paintOrder="stroke fill"
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: isTarget ? 27 : 21,
                  letterSpacing: 1.1,
                }}
              >
                {labelText}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Top Header Readability Gradient (Leaves Full Center Daylight Map 100% Clear) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 435,
          background:
            'linear-gradient(180deg, rgba(6, 11, 22, 0.92) 0%, rgba(10, 20, 36, 0.56) 62%, rgba(118, 182, 216, 0) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Top-Left Hero Safe-Zone: Mini Full-Map Radar Inset */}
      {beat.mode === 'map' ? (
        <div
          style={{
            position: 'absolute',
            left: SAFE_ZONE.left,
            top: 472,
            width: 172,
            height: 192,
            borderRadius: 18,
            backgroundColor: 'rgba(8, 13, 24, 0.88)',
            border: '2px solid rgba(56, 189, 248, 0.78)',
            boxShadow: '0 12px 26px rgba(0, 0, 0, 0.68)',
            padding: 8,
            transform: `scale(${0.86 + 0.14 * hudIn})`,
            opacity: hudIn,
            zIndex: 16,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              fontWeight: 800,
              color: NEON_CYAN,
              textAlign: 'center',
              letterSpacing: 1.0,
              marginBottom: 5,
            }}
          >
            FULL MAP RADAR
          </div>
          <div
            style={{
              position: 'relative',
              width: 152,
              height: 152,
              borderRadius: 11,
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.22)',
            }}
          >
            <Img
              src={staticFile(overviewMapSrc)}
              style={{ width: 152, height: 152, objectFit: 'cover' }}
            />
            {pins.map((p) => {
              const rx = (p.u / 4096) * 152;
              const ry = ((4096 - p.v) / 4096) * 152;
              const active = p.id === beat.activePinId;
              return (
                <div
                  key={p.id}
                  style={{
                    position: 'absolute',
                    left: rx - (active ? 6 : 3.5),
                    top: ry - (active ? 6 : 3.5),
                    width: active ? 12 : 7,
                    height: active ? 12 : 7,
                    borderRadius: '50%',
                    backgroundColor: active ? NEON_PINK : NEON_CYAN,
                    border: '1.5px solid #FFFFFF',
                  }}
                />
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Optional Top-Right Mini Item Photo Badge (Only when previewShotSrc is explicitly enabled) */}
      {beat.mode === 'map' && previewShot ? (
        <div
          style={{
            position: 'absolute',
            left: SAFE_ZONE.right - 180,
            top: 472,
            width: 180,
            borderRadius: 18,
            backgroundColor: 'rgba(8, 13, 24, 0.88)',
            border: `2.5px solid ${NEON_PINK}`,
            boxShadow: '0 0 22px rgba(255, 46, 126, 0.45), 0 12px 26px rgba(0, 0, 0, 0.72)',
            padding: 6,
            transform: `scale(${0.86 + 0.14 * hudIn})`,
            opacity: hudIn,
            zIndex: 17,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              width: 164,
              height: 104,
              borderRadius: 12,
              overflow: 'hidden',
              position: 'relative',
              border: '1px solid rgba(255,255,255,0.24)',
            }}
          >
            <Img
              src={staticFile(previewShot)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          </div>
          <div
            style={{
              marginTop: 5,
              textAlign: 'center',
              fontFamily: FONT_MONO,
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: 1.0,
              color: '#FFFFFF',
              lineHeight: 1.15,
            }}
          >
            <span style={{ color: NEON_PINK }}>{`#${displayStopNum}`}</span> EXACT PIN
          </div>
        </div>
      ) : null}

      {/* Tactical GPS Coordinates Lock Pill (Safe-Zone Lower Hero Band) */}
      {beat.mode === 'map' && activePin ? (
        <div
          style={{
            position: 'absolute',
            left: SAFE_ZONE.centerX,
            top: 1118,
            transform: `translateX(-50%) scale(${0.88 + 0.12 * hudIn})`,
            opacity: hudIn,
            maxWidth: SAFE_ZONE.width,
            whiteSpace: 'nowrap',
            backgroundColor: 'rgba(7, 11, 20, 0.90)',
            border: `2px solid ${isRouteLockedOnPin ? NEON_PINK : NEON_CYAN}`,
            borderRadius: 999,
            padding: '8px 22px',
            boxShadow: '0 10px 24px rgba(0, 0, 0, 0.75)',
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
              fontSize: cleanMapPill.length > 22 ? 24 : 28,
              letterSpacing: 1.3,
              color: isRouteLockedOnPin ? '#FFFFFF' : NEON_CYAN,
            }}
          >
            {cleanMapPill}
          </span>
          <span style={{ color: 'rgba(148,163,184,0.5)' }}>|</span>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 21,
              fontWeight: 800,
              color: NEON_CYAN,
            }}
          >
            {`GPS ${Math.round(activePin.u)}, ${Math.round(activePin.v)}`}
          </span>
        </div>
      ) : null}

      {/* Finale Glowing UNLOCKED! Game HUD Bar */}
      {beat.mode === 'finale' ? (
        <UnlockedHud
          title={beat.unlockedTitle ?? 'UNLOCKED!'}
          subtitle={beat.unlockedSubtitle ?? 'ALL SECRET PINS MAPPED'}
          cta={beat.unlockedCta ?? 'ALL PINS LIVE AT VICECITYKEY.COM'}
        />
      ) : null}
    </AbsoluteFill>
  );
};
