#!/usr/bin/env node
/**
 * ViceCityKey Format v5.1 (16:9 Widescreen 1920x1080) — Cloud 3D Clean-Feed Map Recorder
 * Captures crisp 1280x720 WebGL2 @ 30fps -> Lanczos 1920x1080 + smooth 60fps interpolation,
 * with exact projectedPin tracked onto 1920x1080 coordinates.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const requireFromVideoV4 = createRequire(path.resolve('video-v4/package.json'));
const { chromium } = requireFromVideoV4('playwright');

const OUT_FPS = 60;
const CAPTURE_FPS = 60;
const VIEW_W = 1280;
const VIEW_H = 720;
const OUT_W = 1920;
const OUT_H = 1080;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function snappyDiveCurve(t) {
  return Math.pow(clamp(t, 0, 1), 0.92);
}

function shortestAngleLerp(a0, a1, t) {
  const diff = ((a1 - a0 + 540) % 360) - 180;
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
  const targetZ = isFinale ? clamp(num('z', 14.5), 13.5, 16.6) : clamp(num('z', 16.7), 15.8, 17.0);
  const targetPitch = clamp(num('pitch', isFinale ? 52 : 59), 30, 62);
  const targetBearing = num('bearing', 0);
  const rawOrbit = num('orbit', isFinale ? 9.0 : 10.0);
  const orbitDegPerSec = rawOrbit === 0 ? 9.0 : rawOrbit;
  const durSec = clamp(num('dur', 1.1), 0.9, 1.3);

  let flyFrom = null;
  const ffRaw = p.get('flyFrom');
  if (ffRaw && !isFinale) {
    const parts = ffRaw.split(',').map((s) => Number(s.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      flyFrom = {
        x: clamp(parts[0], 0, 4096),
        y: clamp(parts[1], 0, 4096),
        z: clamp(Number.isFinite(parts[2]) ? parts[2] : 13.9, 13.4, 14.5),
        pitch: clamp(Number.isFinite(parts[3]) ? parts[3] : 16, 0, 28),
        bearing: Number.isFinite(parts[4]) ? parts[4] : targetBearing - 14,
      };
    }
  }
  return {
    target: { x: targetX, y: targetY, z: targetZ, pitch: targetPitch, bearing: targetBearing },
    flyFrom,
    orbitDegPerSec,
    durSec,
  };
}

function buildDenseStreetPolyline(waypoints) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) return [];
  const dense = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x0, y0] = waypoints[i];
    const [x1, y1] = waypoints[i + 1];
    const segLen = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(4, Math.ceil(segLen / 1.5));
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      dense.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]);
    }
  }
  dense.push(waypoints[waypoints.length - 1]);
  return dense;
}

function slicePolylineRange(pts, startFrac, endFrac) {
  if (pts.length < 2) return [];
  const s = clamp(startFrac, 0, 1);
  const e = clamp(endFrac, 0, 1);
  if (e <= s) return [];
  const i0 = Math.floor(s * (pts.length - 1));
  const i1 = Math.max(i0 + 1, Math.min(pts.length - 1, Math.ceil(e * (pts.length - 1))));
  return pts.slice(i0, i1 + 1);
}

function spawnFfmpegEncoder(outMp4Path, inputFps) {
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  return spawn(
    'ffmpeg',
    [
      '-y', '-v', 'warning',
      '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(inputFps), '-i', 'pipe:0',
      '-vf', `scale=${OUT_W}:${OUT_H}:flags=lanczos,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19',
      '-maxrate', '16M', '-bufsize', '32M', '-g', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      outMp4Path,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  );
}

function writeFrameToFfmpeg(ffStdin, buf) {
  return new Promise((resolve, reject) => {
    const ok = ffStdin.write(buf, (err) => { if (err) reject(err); });
    if (ok) resolve();
    else ffStdin.once('drain', resolve);
  });
}

async function main() {
  const manifestPath = path.resolve(process.argv[2]);
  const tasks = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  if (!Array.isArray(tasks) || tasks.length === 0) {
    console.log('[vckey-3d-16x9] 0 map3d tasks.');
    return;
  }

  console.log(`[vckey-3d-16x9] Booting Chromium WebGL2 (${VIEW_W}x${VIEW_H} -> ${OUT_W}x${OUT_H} @ 60fps) for ${tasks.length} scene(s)...`);
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROME_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH } : {}),
    headless: true,
    args: [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--enable-webgl', '--enable-webgl2', '--ignore-gpu-blocklist',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb',
    ],
  });

  const context = await browser.newContext({ viewport: { width: VIEW_W, height: VIEW_H }, deviceScaleFactor: 1.0 });
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem('leonida-tracker-storage-v4', JSON.stringify({ state: { activeCategories: [], activeWorldCats: [], customNotes: [], routePoints: [] }, version: 0 }));
    } catch {}
    const st = document.createElement('style');
    st.textContent = `.maplibregl-marker, .maplibregl-ctrl, .maplibregl-popup { display: none !important; }`;
    (document.head || document.documentElement).appendChild(st);
  });

  const page = await context.newPage();
  const bootUrl = 'https://vicecitykey.com/en?studio=clean&ultra=0&dim=3d&style=atlas&pins=0&x=2150&y=1920&z=14.6&pitch=56&bearing=0';
  await page.goto(bootUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => ['ready', 'playing', 'done'].includes(document.documentElement.dataset.vckeyShot), null, { timeout: 75000 });

  const hooked = await page.evaluate(() => {
    const MAP_SIZE = 4096, BASE_N = 2048, BASE_X = 1024, BASE_Y = 1024;
    function gameToLngLat(x, y) {
      const u = Math.max(0, Math.min(1, x / MAP_SIZE));
      const vTop = Math.max(0, Math.min(1, 1 - y / MAP_SIZE));
      const gx = (BASE_X + u) / BASE_N;
      const gy = (BASE_Y + vTop) / BASE_N;
      const lng = gx * 360 - 180;
      const n = Math.PI * (1 - 2 * gy);
      return [lng, (180 / Math.PI) * Math.atan(Math.sinh(n))];
    }
    function locateMap() {
      const roots = [document.querySelector('[data-vckey-map-root]'), document.querySelector('[data-vckey-map-canvas]'), document.querySelector('.maplibregl-map')].filter(Boolean);
      const isMap = (c) => c && typeof c === 'object' && typeof c.jumpTo === 'function' && typeof c.getSource === 'function' && typeof c.project === 'function';
      for (const el of roots) {
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        if (!fk) continue;
        let top = el[fk];
        for (let i = 0; i < 6 && top.return; i++) top = top.return;
        const q = [top], seen = new Set();
        while (q.length > 0 && seen.size < 600) {
          const f = q.shift();
          if (!f || seen.has(f)) continue;
          seen.add(f);
          if (isMap(f.memoizedProps?.map)) return f.memoizedProps.map;
          let h = f.memoizedState, g = 0;
          while (h && g++ < 40) {
            if (isMap(h.memoizedState)) return h.memoizedState;
            if (isMap(h.memoizedState?.current)) return h.memoizedState.current;
            h = h.next;
          }
          if (f.child) q.push(f.child);
          if (f.sibling) q.push(f.sibling);
        }
      }
      return null;
    }
    const map = locateMap();
    if (!map) return false;
    map.stop();
    window.__vckeyLiveMap = map;
    window.__vckeyGameToLngLat = gameToLngLat;
    for (const lid of ['leonida-world-pois-layer', 'leonida-pins-halo', 'leonida-pins-core', 'leonida-pins-dot']) {
      if (map.getLayer(lid)) map.setLayoutProperty(lid, 'visibility', 'none');
    }
    if (!map.getLayer('leonida-route-outer-halo') && map.getLayer('leonida-route-casing')) {
      map.addLayer({ id: 'leonida-route-outer-halo', type: 'line', source: 'leonida-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FF2E7E', 'line-width': 32, 'line-blur': 14, 'line-opacity': 0.44 } }, 'leonida-route-casing');
    }
    if (map.getLayer('leonida-route-casing')) {
      map.setPaintProperty('leonida-route-casing', 'line-color', '#FF2E7E');
      map.setPaintProperty('leonida-route-casing', 'line-width', 16);
      map.setPaintProperty('leonida-route-casing', 'line-blur', 5);
      map.setPaintProperty('leonida-route-casing', 'line-opacity', 0.78);
    }
    if (map.getLayer('leonida-route-glow')) {
      map.setPaintProperty('leonida-route-glow', 'line-width', 8.0);
      map.setPaintProperty('leonida-route-glow', 'line-opacity', 1.0);
    }
    if (map.getLayer('leonida-route-line')) {
      map.setPaintProperty('leonida-route-line', 'line-color', '#FFFFFF');
      map.setPaintProperty('leonida-route-line', 'line-width', 3.0);
      map.setPaintProperty('leonida-route-line', 'line-dasharray', [1, 0]);
      map.setPaintProperty('leonida-route-line', 'line-opacity', 1.0);
    }
    window.__vckeyStepFrame = async ({ cam, ribbonPts, routeColor, pinPt, waitTiles }) => {
      const m = window.__vckeyLiveMap, toLL = window.__vckeyGameToLngLat;
      if (routeColor) {
        for (const lid of ['leonida-route-outer-halo', 'leonida-route-casing', 'leonida-route-glow']) {
          if (m.getLayer(lid)) m.setPaintProperty(lid, 'line-color', routeColor);
        }
      }
      const routeSrc = m.getSource('leonida-route');
      if (routeSrc) {
        if (Array.isArray(ribbonPts) && ribbonPts.length >= 2) {
          routeSrc.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ribbonPts.map(([x, y]) => toLL(x, y)) } }] });
        } else {
          routeSrc.setData({ type: 'FeatureCollection', features: [] });
        }
      }
      m.jumpTo({ center: toLL(cam.x, cam.y), zoom: cam.z, pitch: cam.pitch, bearing: cam.bearing });
      await new Promise((resolve) => {
        let done = false;
        const fin = () => { if (!done) { done = true; resolve(); } };
        if (waitTiles) {
          m.once('idle', fin); m.triggerRepaint(); setTimeout(fin, 2400);
        } else {
          m.once('render', fin); m.triggerRepaint(); setTimeout(fin, 110);
        }
      });
      let projectedPin = null;
      if (pinPt) {
        const p = m.project(toLL(pinPt[0], pinPt[1]));
        projectedPin = [Number(p.x.toFixed(1)), Number(p.y.toFixed(1))];
      }
      return { dataUrl: m.getCanvas().toDataURL('image/jpeg', 0.93), projectedPin };
    };
    return true;
  });
  if (!hooked) throw new Error('Failed hooking MapLibre in 16:9 mode');

  for (let idx = 0; idx < tasks.length; idx++) {
    const task = tasks[idx];
    const isFinale = task.mode === 'finale' || task.sceneId.includes('finale');
    const flight = parseStudioFlight(task.studioUrl, task.pin, isFinale);
    const totalSteps = Math.max(15, Math.ceil(task.durationSec * CAPTURE_FPS));
    const totalOutFrames = Math.ceil(task.durationSec * OUT_FPS);
    const denseRibbon = buildDenseStreetPolyline(task.routeWaypoints || []);
    const startCam = flight.flyFrom ?? flight.target;
    const endCam = flight.target;
    const descentDurSec = flight.flyFrom ? Math.min(flight.durSec || 1.1, Math.max(0.9, task.durationSec * 0.30)) : 0.001;

    for (const warmT of (flight.flyFrom ? [0.0, 0.55, 1.0] : [0.0])) {
      const warmCam = {
        x: startCam.x + (endCam.x - startCam.x) * warmT,
        y: startCam.y + (endCam.y - startCam.y) * warmT,
        z: startCam.z + (endCam.z - startCam.z) * warmT,
        pitch: startCam.pitch + (endCam.pitch - startCam.pitch) * warmT,
        bearing: shortestAngleLerp(startCam.bearing, endCam.bearing, warmT),
      };
      await page.evaluate((c) => window.__vckeyStepFrame({ cam: c, ribbonPts: [], routeColor: '#FF2E7E', pinPt: null, waitTiles: true }), warmCam);
    }

    const ff = spawnFfmpegEncoder(task.outMp4Path, CAPTURE_FPS);
    const rawPinSteps = [];
    const t0 = Date.now();
    for (let f = 0; f < totalSteps; f++) {
      const tSec = f / CAPTURE_FPS;
      let cam;
      if (flight.flyFrom && tSec < descentDurSec) {
        const e = snappyDiveCurve(clamp(tSec / descentDurSec, 0, 1));
        cam = {
          x: startCam.x + (endCam.x - startCam.x) * e,
          y: startCam.y + (endCam.y - startCam.y) * e,
          z: startCam.z + (endCam.z - startCam.z) * e,
          pitch: startCam.pitch + (endCam.pitch - startCam.pitch) * e,
          bearing: shortestAngleLerp(startCam.bearing, endCam.bearing, e),
        };
      } else {
        const orbitElapsed = flight.flyFrom ? Math.max(0, tSec - descentDurSec) : tSec;
        cam = { x: endCam.x, y: endCam.y, z: endCam.z, pitch: endCam.pitch, bearing: endCam.bearing + flight.orbitDegPerSec * orbitElapsed };
      }
      const ribbonPts = denseRibbon.length >= 2 ? slicePolylineRange(denseRibbon, 0, clamp(tSec / Math.max(0.85, descentDurSec * 1.15), 0.05, 1.0)) : [];
      const res = await page.evaluate((payload) => window.__vckeyStepFrame(payload), {
        cam, ribbonPts, routeColor: task.routeColor || '#FF2E7E', pinPt: task.pin ? [task.pin.u, task.pin.v] : null, waitTiles: false,
      });
      if (res.projectedPin) {
        rawPinSteps.push([Number((res.projectedPin[0] * (OUT_W / VIEW_W)).toFixed(1)), Number((res.projectedPin[1] * (OUT_H / VIEW_H)).toFixed(1))]);
      }
      await writeFrameToFfmpeg(ff.stdin, Buffer.from(res.dataUrl.slice(res.dataUrl.indexOf(',') + 1), 'base64'));
    }

    const pinScreenTrack = [];
    if (rawPinSteps.length > 0) {
      for (let k = 0; k < totalOutFrames; k++) {
        const srcPos = (k / OUT_FPS) * CAPTURE_FPS;
        const i0 = Math.min(rawPinSteps.length - 1, Math.floor(srcPos));
        const i1 = Math.min(rawPinSteps.length - 1, i0 + 1);
        const frac = srcPos - i0;
        pinScreenTrack.push([
          Number((rawPinSteps[i0][0] + (rawPinSteps[i1][0] - rawPinSteps[i0][0]) * frac).toFixed(1)),
          Number((rawPinSteps[i0][1] + (rawPinSteps[i1][1] - rawPinSteps[i0][1]) * frac).toFixed(1)),
        ]);
      }
    }
    ff.stdin.end();
    await new Promise((resolve, reject) => ff.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exit ${c}`)))));
    if (task.outTrackJsonPath) fs.writeFileSync(task.outTrackJsonPath, JSON.stringify(pinScreenTrack), 'utf-8');
    console.log(`[vckey-3d-16x9] Saved ${path.basename(task.outMp4Path)} (${totalOutFrames}f @ 60fps) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  await browser.close();
}

main().catch((err) => { console.error('[vckey-3d-16x9] FATAL:', err); process.exit(1); });
