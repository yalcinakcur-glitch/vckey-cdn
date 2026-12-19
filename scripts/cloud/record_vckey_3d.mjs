#!/usr/bin/env node
/**
 * ViceCityKey Format v5.1 — Cloud 60-FPS Live vicecitykey.com 16K 3D Clean-Feed Map Recorder
 * Executes 100% in the cloud (GitHub Actions ubuntu-24.04). NEVER run locally on workstation PC.
 *
 * Format v5.1 Upgrades:
 *  - Snappy, zero-braking constant-momentum bird's-eye dive (~0.95s-1.15s, t^0.92 curve — ZERO cubic ease-out crawl!)
 *    landing CLOSER into the 3D buildings & street (z=16.5-17.0, pitch=58-62) flowing seamlessly into fluid 10 deg/s orbit.
 *  - 100% PURE NEON street ribbon (ZERO dark black casing! Multi-layer vivid neon bloom + electric neon mid-glow +
 *    hot #FFFFFF inner laser filament + animated traveling neon energy pulse surging down the street into the pin).
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const requireFromVideoV4 = createRequire(path.resolve('video-v4/package.json'));
const { chromium } = requireFromVideoV4('playwright');

const OUT_FPS = 60;
const CAPTURE_FPS_DESCENT = 60; // True native 60.0 FPS WebGL2 capture on dives (zero frame-skip / zero ghosting)
const CAPTURE_FPS_ORBIT = 60; // True native 60.0 FPS WebGL2 capture on finale 3D rotation (eliminates 10fps orbit stutter!)
const OUT_W = 1080;
const OUT_H = 1920;
const VIEW_W = 1080;
const VIEW_H = 1920;
const DEVICE_SCALE = 1.0; // Native 1:1 1080x1920 FBO

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Constant-momentum snappy dive curve: ZERO sluggish ease-out braking crawl at the end!
function snappyDiveCurve(t) {
  return Math.pow(clamp(t, 0, 1), 0.92);
}

function shortestAngleLerp(a0, a1, t) {
  let diff = ((a1 - a0 + 540) % 360) - 180;
  return a0 + diff * t;
}

function parseStudioFlight(studioUrl, fallbackPin, isFinale) {
  const u = new URL(studioUrl);
  const p = u.searchParams;
  const num = (k, defVal) => {
    const raw = p.get(k);
    if (raw === null || raw.trim() === '') return defVal;
    const n = Number(raw);
    return Number.isFinite(n) ? n : defVal;
  };

  const targetX = clamp(num('x', fallbackPin?.u ?? 2500), 0, 4096);
  const targetY = clamp(num('y', fallbackPin?.v ?? 2000), 0, 4096);
  const camStyle = (p.get('camStyle') || '').trim();
  const durParam = num('dur', 0);
  const rawZ = num('z', isFinale ? 15.8 : 17.35);
  const targetZ = isFinale
    ? clamp(rawZ, 14.2, 16.5)
    : camStyle === 'wide_overview'
      ? clamp(rawZ, 12.5, 14.8)
      : clamp(rawZ, 16.5, 17.60);
  const targetPitch = isFinale
    ? clamp(num('pitch', 58), 48, 63)
    : camStyle === 'wide_overview'
      ? clamp(num('pitch', 28), 14, 44)
      : clamp(num('pitch', 62), 56, 64);
  const targetBearing = num('bearing', 0);
  const rawOrbit = num('orbit', isFinale ? 9.0 : 10.0);
  const orbitDegPerSec = isFinale
    ? (rawOrbit === 0 ? 9.0 : Math.sign(rawOrbit) * clamp(Math.abs(rawOrbit), 7.5, 10.0))
    : (rawOrbit === 0 ? 10.0 : rawOrbit);

  let flyFrom = null;
  const ffRaw = p.get('flyFrom');
  if (ffRaw && !isFinale) {
    const parts = ffRaw.split(',').map((s) => Number(s.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      flyFrom = {
        x: clamp(parts[0], 0, 4096),
        y: clamp(parts[1], 0, 4096),
        z: clamp(Number.isFinite(parts[2]) ? parts[2] : 13.45, 12.4, 15.8),
        pitch: clamp(Number.isFinite(parts[3]) ? parts[3] : 16, 0, 54),
        bearing: Number.isFinite(parts[4]) ? parts[4] : targetBearing - 14,
      };
    }
  }

  return {
    target: {
      x: targetX,
      y: targetY,
      z: targetZ,
      pitch: targetPitch,
      bearing: targetBearing,
    },
    flyFrom,
    camStyle,
    durParam,
    orbitDegPerSec: orbitDegPerSec === 0 ? 9.0 : orbitDegPerSec,
  };
}

function buildDenseStreetPolyline(waypoints) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return [];
  }
  const clean = [waypoints[0]];
  for (let i = 1; i < waypoints.length; i++) {
    const prev = clean[clean.length - 1];
    const curr = waypoints[i];
    if (Math.hypot(curr[0] - prev[0], curr[1] - prev[1]) > 0.2) {
      clean.push(curr);
    }
  }
  if (clean.length < 2) return clean;

  const rounded = [clean[0]];
  for (let i = 1; i < clean.length - 1; i++) {
    const prev = clean[i - 1];
    const curr = clean[i];
    const next = clean[i + 1];
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const l1 = Math.hypot(dx1, dy1) || 1;
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const l2 = Math.hypot(dx2, dy2) || 1;
    const cut = Math.min(3.4, l1 * 0.24, l2 * 0.24);
    const pA = [curr[0] - (dx1 / l1) * cut, curr[1] - (dy1 / l1) * cut];
    const pB = [curr[0] + (dx2 / l2) * cut, curr[1] + (dy2 / l2) * cut];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      const omt = 1 - t;
      const qx = omt * omt * pA[0] + 2 * omt * t * curr[0] + t * t * pB[0];
      const qy = omt * omt * pA[1] + 2 * omt * t * curr[1] + t * t * pB[1];
      rounded.push([qx, qy]);
    }
  }
  rounded.push(clean[clean.length - 1]);

  const dense = [rounded[0]];
  const stepU = 0.65;
  for (let i = 1; i < rounded.length; i++) {
    const a = rounded[i - 1];
    const b = rounded[i];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(dist / stepU));
    for (let k = 1; k <= steps; k++) {
      const f = k / steps;
      dense.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
  }
  return dense;
}

function slicePolylineRange(densePts, pStart, pEnd) {
  if (!densePts || densePts.length < 2) return [];
  const s = clamp(pStart, 0, 0.99);
  const e = clamp(pEnd, s + 0.01, 1.0);
  const maxIdx = densePts.length - 1;
  const iStart = Math.floor(s * maxIdx);
  const iEnd = Math.min(maxIdx, Math.ceil(e * maxIdx));
  const out = densePts.slice(iStart, iEnd + 1);
  if (out.length < 2) {
    return [densePts[Math.max(0, iEnd - 1)], densePts[iEnd]];
  }
  return out;
}

function spawnFfmpegEncoder(outMp4Path, captureFps) {
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  return spawn(
    'ffmpeg',
    [
      '-y',
      '-v',
      'warning',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-framerate',
      String(captureFps),
      '-i',
      '-',
      '-vf',
      `scale=${OUT_W}:${OUT_H}:flags=lanczos,eq=contrast=1.05:saturation=1.14`,
      '-r',
      String(OUT_FPS),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-maxrate',
      '14M',
      '-bufsize',
      '28M',
      '-g',
      '15',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outMp4Path,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  );
}

function writeFrameToFfmpeg(ffStdin, buf) {
  return new Promise((resolve, reject) => {
    const ok = ffStdin.write(buf, (err) => {
      if (err) reject(err);
    });
    if (ok) resolve();
    else ffStdin.once('drain', resolve);
  });
}

async function main() {
  const manifestPath = path.resolve(process.argv[2]);
  const tasks = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  if (!Array.isArray(tasks) || tasks.length === 0) {
    console.log('[vckey-3d] 0 map3d tasks to record.');
    return;
  }

  console.log(`[vckey-3d] Launching headless Chromium WebGL2 for ${tasks.length} live vicecitykey.com Format v5.1 3D flight(s)...`);
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--enable-webgl2',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--force-color-profile=srgb',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: VIEW_W, height: VIEW_H },
    deviceScaleFactor: DEVICE_SCALE,
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 ViceCityKeyCloudStudio/5.1',
  });

  await context.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'leonida-tracker-storage-v4',
        JSON.stringify({
          state: {
            activeCategories: [],
            activeWorldCats: [],
            customNotes: [],
            routePoints: [],
          },
          version: 0,
        })
      );
    } catch {
      // ignore storage init errors
    }

    const injectCleanCss = () => {
      const st = document.createElement('style');
      st.textContent = `
        .maplibregl-marker,
        .maplibregl-ctrl,
        .maplibregl-popup {
          display: none !important;
        }
      `;
      (document.head || document.documentElement).appendChild(st);
    };
    if (document.head || document.documentElement) {
      injectCleanCss();
    } else {
      window.addEventListener('DOMContentLoaded', injectCleanCss, { once: true });
    }
  });

  const page = await context.newPage();
  page.on('pageerror', (err) => {
    console.warn('[vckey-3d pageerror]', err.message);
  });

  const bootUrl =
    'https://vicecitykey.com/en?studio=clean&ultra=0&dim=3d&style=atlas&pins=0&x=2510&y=1920&z=14.6&pitch=56&bearing=0';
  console.log(`[vckey-3d] Navigating to live studio: ${bootUrl}`);
  await page.goto(bootUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

  console.log('[vckey-3d] Waiting for LeonidaPauseMap3dLayer 3D buildings & 16K tiles (data-vckey-shot != loading)...');
  await page.waitForFunction(
    () => {
      const s = document.documentElement.dataset.vckeyShot;
      return s === 'ready' || s === 'playing' || s === 'done';
    },
    null,
    { timeout: 75000 }
  );

  const hookStatus = await page.evaluate(() => {
    const MAP_SIZE = 4096;
    const BASE_N = 2048;
    const BASE_X = 1024;
    const BASE_Y = 1024;

    function gameToLngLat(x, y) {
      const u = Math.max(0, Math.min(1, x / MAP_SIZE));
      const vTop = Math.max(0, Math.min(1, 1 - y / MAP_SIZE));
      const gx = (BASE_X + u) / BASE_N;
      const gy = (BASE_Y + vTop) / BASE_N;
      const lng = gx * 360 - 180;
      const n = Math.PI * (1 - 2 * gy);
      const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
      return [lng, lat];
    }

    function locateMapInstance() {
      const roots = [
        document.querySelector('[data-vckey-map-root]'),
        document.querySelector('[data-vckey-map-canvas]'),
        document.querySelector('.maplibregl-map'),
      ].filter(Boolean);

      const isMap = (cand) =>
        cand &&
        typeof cand === 'object' &&
        typeof cand.jumpTo === 'function' &&
        typeof cand.getSource === 'function' &&
        typeof cand.project === 'function';

      for (const el of roots) {
        const fiberKey = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        if (!fiberKey) continue;
        let top = el[fiberKey];
        for (let up = 0; up < 6 && top.return; up++) {
          top = top.return;
        }
        const queue = [top];
        const visited = new Set();
        while (queue.length > 0 && visited.size < 600) {
          const f = queue.shift();
          if (!f || visited.has(f)) continue;
          visited.add(f);

          if (isMap(f.memoizedProps?.map)) return f.memoizedProps.map;

          let hook = f.memoizedState;
          let guard = 0;
          while (hook && guard++ < 40) {
            if (isMap(hook.memoizedState)) return hook.memoizedState;
            if (isMap(hook.memoizedState?.current)) return hook.memoizedState.current;
            hook = hook.next;
          }

          if (f.child) queue.push(f.child);
          if (f.sibling) queue.push(f.sibling);
        }
      }
      return null;
    }

    const map = locateMapInstance();
    if (!map) {
      return { ok: false, reason: 'MapLibre instance not found in React Fiber' };
    }

    map.stop();
    if (typeof map.setMaxZoom === 'function') map.setMaxZoom(19.5);
    if (typeof map.setMinZoom === 'function') map.setMinZoom(10.5);
    window.__vckeyLiveMap = map;
    window.__vckeyGameToLngLat = gameToLngLat;

    for (const lid of [
      'leonida-world-pois-layer',
      'leonida-pins-halo',
      'leonida-pins-core',
      'leonida-pins-dot',
    ]) {
      if (map.getLayer(lid)) {
        map.setLayoutProperty(lid, 'visibility', 'none');
      }
    }

    // Format v5.1: 100% PURE NEON STREET LINE (ZERO dark black casing! Multi-layer luminous neon bloom + white-hot core)
    if (!map.getLayer('leonida-route-outer-halo') && map.getLayer('leonida-route-casing')) {
      map.addLayer(
        {
          id: 'leonida-route-outer-halo',
          type: 'line',
          source: 'leonida-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#FF2E7E',
            'line-width': 36,
            'line-blur': 16,
            'line-opacity': 0.44,
          },
        },
        'leonida-route-casing'
      );
    }

    // Repurpose leonida-route-casing as vivid electric mid-bloom (ZERO black!)
    if (map.getLayer('leonida-route-casing')) {
      map.setPaintProperty('leonida-route-casing', 'line-color', '#FF2E7E');
      map.setPaintProperty('leonida-route-casing', 'line-width', 18);
      map.setPaintProperty('leonida-route-casing', 'line-blur', 5);
      map.setPaintProperty('leonida-route-casing', 'line-opacity', 0.78);
    }
    if (map.getLayer('leonida-route-glow')) {
      map.setPaintProperty('leonida-route-glow', 'line-width', 8.8);
      map.setPaintProperty('leonida-route-glow', 'line-opacity', 1.0);
    }
    if (map.getLayer('leonida-route-line')) {
      map.setPaintProperty('leonida-route-line', 'line-color', '#FFFFFF');
      map.setPaintProperty('leonida-route-line', 'line-width', 3.2);
      map.setPaintProperty('leonida-route-line', 'line-dasharray', [1, 0]);
      map.setPaintProperty('leonida-route-line', 'line-opacity', 1.0);
    }

    // Animated traveling neon energy surge packet + luminous head
    if (!map.getSource('vckey-route-pulse')) {
      map.addSource('vckey-route-pulse', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'vckey-route-pulse-halo',
        type: 'line',
        source: 'vckey-route-pulse',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 16,
          'line-blur': 7,
          'line-opacity': 0.82,
        },
      });
      map.addLayer({
        id: 'vckey-route-pulse-core',
        type: 'line',
        source: 'vckey-route-pulse',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 5.6,
          'line-opacity': 1.0,
        },
      });
    }

    if (!map.getSource('vckey-route-head')) {
      map.addSource('vckey-route-head', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'vckey-route-head-glow',
        type: 'circle',
        source: 'vckey-route-head',
        paint: {
          'circle-radius': 18,
          'circle-color': '#FF2E7E',
          'circle-blur': 0.72,
          'circle-opacity': 0.85,
          'circle-pitch-alignment': 'map',
        },
      });
      map.addLayer({
        id: 'vckey-route-head-core',
        type: 'circle',
        source: 'vckey-route-head',
        paint: {
          'circle-radius': 5.2,
          'circle-color': '#FFFFFF',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#FF2E7E',
          'circle-pitch-alignment': 'map',
        },
      });
    }

    window.__vckeyWaitIdle = (timeoutMs = 5000) =>
      new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        if (map.loaded() && map.areTilesLoaded()) {
          map.once('render', finish);
          map.triggerRepaint();
          setTimeout(finish, 180);
          return;
        }
        map.once('idle', finish);
        map.triggerRepaint();
        setTimeout(finish, timeoutMs);
      });

    window.__vckeyStepFrame = async ({ cam, ribbonPts, pulsePts, routeColor, pinPt, waitTiles, elevOffset60 = 0, pinElevOffset60 = null }) => {
      const m = window.__vckeyLiveMap;
      const toLL = window.__vckeyGameToLngLat;
      const pitchRad = ((cam.pitch || 0) * Math.PI) / 180;
      const bearRad = ((cam.bearing || 0) * Math.PI) / 180;
      const baseElev = Number(elevOffset60) || 0;
      const tipElev = pinElevOffset60 !== undefined && pinElevOffset60 !== null ? Number(pinElevOffset60) : baseElev;
      const pitchScale = Math.tan(pitchRad) / Math.sqrt(3);
      const sinB = Math.sin(bearRad);
      const cosB = Math.cos(bearRad);
      const toElevAt = (x, y, eVal) => {
        const d = eVal * pitchScale;
        return toLL(x + d * sinB, y + d * cosB);
      };
      const elevForPt = (x, y) => {
        if (!pinPt || Math.abs(tipElev - baseElev) < 0.01) return baseElev;
        const dist = Math.hypot(x - pinPt[0], y - pinPt[1]);
        const t = Math.max(0, Math.min(1, 1 - dist / 18.0));
        return baseElev + (tipElev - baseElev) * (t * t * (3 - 2 * t));
      };
      const toElevLL = (x, y) => toElevAt(x, y, elevForPt(x, y));

      if (routeColor) {
        for (const lid of ['leonida-route-outer-halo', 'leonida-route-casing', 'leonida-route-glow']) {
          if (m.getLayer(lid)) m.setPaintProperty(lid, 'line-color', routeColor);
        }
        if (m.getLayer('vckey-route-head-glow')) {
          m.setPaintProperty('vckey-route-head-glow', 'circle-color', routeColor);
        }
        if (m.getLayer('vckey-route-head-core')) {
          m.setPaintProperty('vckey-route-head-core', 'circle-stroke-color', routeColor);
        }
      }

      const routeSrc = m.getSource('leonida-route');
      const pulseSrc = m.getSource('vckey-route-pulse');
      const headSrc = m.getSource('vckey-route-head');

      if (routeSrc) {
        if (Array.isArray(ribbonPts) && ribbonPts.length >= 2) {
          const coords = ribbonPts.map(([x, y]) => toElevLL(x, y));
          routeSrc.setData({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }],
          });
          if (headSrc) {
            const tip = coords[coords.length - 1];
            headSrc.setData({
              type: 'FeatureCollection',
              features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: tip } }],
            });
          }
        } else {
          routeSrc.setData({ type: 'FeatureCollection', features: [] });
          if (headSrc) headSrc.setData({ type: 'FeatureCollection', features: [] });
        }
      }

      if (pulseSrc) {
        if (Array.isArray(pulsePts) && pulsePts.length >= 2) {
          const pCoords = pulsePts.map(([x, y]) => toElevLL(x, y));
          pulseSrc.setData({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pCoords } }],
          });
        } else {
          pulseSrc.setData({ type: 'FeatureCollection', features: [] });
        }
      }

      m.jumpTo({
        center: toElevAt(cam.x, cam.y, tipElev),
        zoom: cam.z,
        pitch: cam.pitch,
        bearing: cam.bearing,
      });

      if (waitTiles) {
        await window.__vckeyWaitIdle(2200);
      } else {
        await new Promise((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          m.once('render', done);
          m.triggerRepaint();
          setTimeout(done, 115);
        });
      }

      let projectedPin = null;
      if (pinPt) {
        const p = m.project(toElevAt(pinPt[0], pinPt[1], tipElev));
        projectedPin = [Number(p.x.toFixed(1)), Number(p.y.toFixed(1))];
      }

      const canvas = m.getCanvas();
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      return { dataUrl, projectedPin };
    };

    return {
      ok: true,
      canvasW: map.getCanvas().width,
      canvasH: map.getCanvas().height,
    };
  });

  if (!hookStatus.ok) {
    await browser.close();
    throw new Error(`[vckey-3d] Failed hooking MapLibre: ${hookStatus.reason}`);
  }
  console.log(
    `[vckey-3d] Hooked live MapLibre WebGL2 buffer (${hookStatus.canvasW}x${hookStatus.canvasH})!`
  );

  for (let idx = 0; idx < tasks.length; idx++) {
    const task = tasks[idx];
    const isFinale = task.mode === 'finale';
    const flight = parseStudioFlight(task.studioUrl, task.pin, isFinale);
    const captureFps = flight.flyFrom ? CAPTURE_FPS_DESCENT : CAPTURE_FPS_ORBIT;
    const totalSteps = Math.max(15, Math.ceil(task.durationSec * captureFps));
    const totalOutFrames = Math.ceil(task.durationSec * OUT_FPS);
    const denseRibbon = buildDenseStreetPolyline(task.routeWaypoints || []);
    const startCam = flight.flyFrom ?? flight.target;
    const endCam = flight.target;

    const holdOverviewSec = flight.flyFrom && flight.camStyle === 'hold_then_street' ? 0.85 : 0.0;
    const descentDurSec = flight.flyFrom
      ? (flight.durParam > 0.4 ? clamp(flight.durParam, 0.85, 2.35) : Math.min(1.25, Math.max(0.95, task.durationSec * 0.24)))
      : 0.001;

    console.log(
      `[vckey-3d] (${idx + 1}/${tasks.length}) Pre-warming 16K tiles for ${task.sceneId} (target z=${endCam.z.toFixed(2)}, pitch=${endCam.pitch}, dive=${descentDurSec.toFixed(2)}s, ${totalSteps} steps @ ${captureFps}fps -> ${totalOutFrames} frames @ 60fps)...`
    );

    const taskBaseElev = Number(task.elevationOffset60) || 0;
    const taskTipElev =
      task.pinElevationOffset60 !== undefined && task.pinElevationOffset60 !== null
        ? Number(task.pinElevationOffset60)
        : taskBaseElev;

    const warmPoints = flight.flyFrom ? [0.0, 0.55, 1.0] : [0.0];
    for (const warmT of warmPoints) {
      const warmCam = {
        x: startCam.x + (endCam.x - startCam.x) * warmT,
        y: startCam.y + (endCam.y - startCam.y) * warmT,
        z: startCam.z + (endCam.z - startCam.z) * warmT,
        pitch: startCam.pitch + (endCam.pitch - startCam.pitch) * warmT,
        bearing: shortestAngleLerp(startCam.bearing, endCam.bearing, warmT),
      };
      await page.evaluate(
        async ({ cam: c, elev, tip }) => {
          await window.__vckeyStepFrame({
            cam: c,
            ribbonPts: [],
            pulsePts: [],
            routeColor: '#FF2E7E',
            pinPt: null,
            waitTiles: true,
            elevOffset60: elev,
            pinElevOffset60: tip,
          });
        },
        { cam: warmCam, elev: taskBaseElev, tip: taskTipElev }
      );
    }

    const ff = spawnFfmpegEncoder(task.outMp4Path, captureFps);
    const rawPinSteps = [];
    const t0 = Date.now();

    for (let f = 0; f < totalSteps; f++) {
      const tSec = f / captureFps;
      let cam;
      if (flight.flyFrom && tSec < holdOverviewSec) {
        cam = {
          x: startCam.x,
          y: startCam.y,
          z: startCam.z,
          pitch: startCam.pitch,
          bearing: startCam.bearing + 3.2 * tSec,
        };
      } else if (flight.flyFrom && tSec < holdOverviewSec + descentDurSec) {
        const u = clamp((tSec - holdOverviewSec) / descentDurSec, 0, 1);
        const e = snappyDiveCurve(u);
        const bStart = startCam.bearing + 3.2 * holdOverviewSec;
        cam = {
          x: startCam.x + (endCam.x - startCam.x) * e,
          y: startCam.y + (endCam.y - startCam.y) * e,
          z: startCam.z + (endCam.z - startCam.z) * e,
          pitch: startCam.pitch + (endCam.pitch - startCam.pitch) * e,
          bearing: shortestAngleLerp(bStart, endCam.bearing, e),
        };
      } else {
        const orbitElapsed = flight.flyFrom ? Math.max(0, tSec - (holdOverviewSec + descentDurSec)) : tSec;
        cam = {
          x: endCam.x,
          y: endCam.y,
          z: endCam.z,
          pitch: endCam.pitch,
          bearing: endCam.bearing + flight.orbitDegPerSec * orbitElapsed,
        };
      }

      let ribbonPts = [];
      let pulsePts = [];
      if (denseRibbon.length >= 2) {
        // Neon ribbon shoots swiftly along real streets right into the pin as camera dives in (~1.25s)
        const ribbonProg = clamp(tSec / Math.max(0.85, descentDurSec * 1.15), 0.05, 1.0);
        ribbonPts = slicePolylineRange(denseRibbon, 0, ribbonProg);

        // Continuous glowing white-hot neon energy packet surging down the street into the target pin!
        const pulseCycle = (tSec % 1.35) / 1.35;
        const pHead = Math.min(ribbonProg, pulseCycle * 1.12);
        const pTail = Math.max(0, pHead - 0.16);
        if (pHead - pTail > 0.02) {
          pulsePts = slicePolylineRange(denseRibbon, pTail, pHead);
        }
      }

      const stepRes = await page.evaluate(
        async (payload) => window.__vckeyStepFrame(payload),
        {
          cam,
          ribbonPts,
          pulsePts,
          routeColor: task.routeColor || '#FF2E7E',
          pinPt: task.pin ? [task.pin.u, task.pin.v] : null,
          waitTiles: false,
          elevOffset60: taskBaseElev,
          pinElevOffset60: taskTipElev,
        }
      );

      if (stepRes.projectedPin) {
        rawPinSteps.push([
          Number((stepRes.projectedPin[0] * (OUT_W / VIEW_W)).toFixed(1)),
          Number((stepRes.projectedPin[1] * (OUT_H / VIEW_H)).toFixed(1)),
        ]);
      }

      const commaIdx = stepRes.dataUrl.indexOf(',');
      const jpgBuf = Buffer.from(stepRes.dataUrl.slice(commaIdx + 1), 'base64');
      await writeFrameToFfmpeg(ff.stdin, jpgBuf);

      if ((f + 1) % 30 === 0 || f === totalSteps - 1) {
        const el = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`[vckey-3d]   ${task.sceneId}: step ${f + 1}/${totalSteps} (${el}s)`);
      }
    }

    const pinScreenTrack = [];
    if (rawPinSteps.length > 0) {
      for (let k = 0; k < totalOutFrames; k++) {
        const srcPos = (k / OUT_FPS) * captureFps;
        const i0 = Math.min(rawPinSteps.length - 1, Math.floor(srcPos));
        const i1 = Math.min(rawPinSteps.length - 1, i0 + 1);
        const frac = srcPos - i0;
        const p0 = rawPinSteps[i0];
        const p1 = rawPinSteps[i1];
        pinScreenTrack.push([
          Number((p0[0] + (p1[0] - p0[0]) * frac).toFixed(1)),
          Number((p0[1] + (p1[1] - p0[1]) * frac).toFixed(1)),
        ]);
      }
    }

    ff.stdin.end();
    await new Promise((resolve, reject) => {
      ff.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
    });

    if (task.outTrackJsonPath) {
      fs.writeFileSync(task.outTrackJsonPath, JSON.stringify(pinScreenTrack), 'utf-8');
    }

    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    const szMb = (fs.statSync(task.outMp4Path).size / (1024 * 1024)).toFixed(2);
    console.log(
      `[vckey-3d] Saved ${path.basename(task.outMp4Path)} (${totalOutFrames} frames @ 60fps, ${szMb} MB) in ${dt}s!`
    );
  }

  await browser.close();
}

main().catch((err) => {
  console.error('[vckey-3d] FATAL:', err);
  process.exit(1);
});
