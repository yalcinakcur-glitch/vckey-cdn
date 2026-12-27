#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

async function main() {
  const tasks = JSON.parse(fs.readFileSync('map_tasks.json', 'utf-8'));
  fs.mkdirSync('maps_32', { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--enable-webgl','--enable-webgl2','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--force-color-profile=srgb'],
  });
  const context = await browser.newContext({ viewport: { width: 1080, height: 720 }, deviceScaleFactor: 1.5 });
  await context.addInitScript(() => {
    try { window.localStorage.setItem('leonida-tracker-storage-v4', JSON.stringify({ state: { activeCategories: [], activeWorldCats: [], customNotes: [], routePoints: [] }, version: 0 })); } catch {}
    const st = document.createElement('style');
    st.textContent = `.maplibregl-marker, .maplibregl-ctrl, .maplibregl-popup { display: none !important; }`;
    (document.head || document.documentElement).appendChild(st);
  });
  const page = await context.newPage();
  await page.goto('https://vicecitykey.com/en?studio=clean&ultra=0&dim=3d&style=atlas&pins=0&x=2510&y=1920&z=15.0&pitch=58&bearing=0', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => ['ready', 'playing', 'done'].includes(document.documentElement.dataset.vckeyShot), null, { timeout: 75000 });

  const hooked = await page.evaluate(() => {
    const MAP_SIZE = 4096, BASE_N = 2048, BASE_X = 1024, BASE_Y = 1024;
    function gameToLngLat(x, y) {
      const u = Math.max(0, Math.min(1, x / MAP_SIZE));
      const vTop = Math.max(0, Math.min(1, 1 - y / MAP_SIZE));
      const gx = (BASE_X + u) / BASE_N, gy = (BASE_Y + vTop) / BASE_N;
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
      map.addLayer({ id: 'leonida-route-outer-halo', type: 'line', source: 'leonida-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FF2E7E', 'line-width': 32, 'line-blur': 14, 'line-opacity': 0.45 } }, 'leonida-route-casing');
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
    window.__capturePinMap = async ({ x, y, zoom, pitch, bearing, routeWaypoints, routeColor }) => {
      const m = window.__vckeyLiveMap, toLL = window.__vckeyGameToLngLat;
      for (const lid of ['leonida-route-outer-halo', 'leonida-route-casing', 'leonida-route-glow']) {
        if (m.getLayer(lid)) m.setPaintProperty(lid, 'line-color', routeColor || '#FF2E7E');
      }
      const routeSrc = m.getSource('leonida-route');
      if (routeSrc) {
        if (Array.isArray(routeWaypoints) && routeWaypoints.length >= 2) {
          routeSrc.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: routeWaypoints.map(([wx, wy]) => toLL(wx, wy)) } }] });
        } else {
          routeSrc.setData({ type: 'FeatureCollection', features: [] });
        }
      }
      m.jumpTo({ center: toLL(x, y), zoom, pitch, bearing });
      await new Promise((resolve) => {
        let done = false;
        const fin = () => { if (!done) { done = true; resolve(); } };
        m.once('idle', fin); m.triggerRepaint();
        setTimeout(() => { if (!done) { m.once('render', fin); m.triggerRepaint(); setTimeout(fin, 250); } }, 3800);
      });
      await new Promise((r) => setTimeout(r, 80));
      m.triggerRepaint();
      const proj = m.project(toLL(x, y));
      return { dataUrl: m.getCanvas().toDataURL('image/png'), projectedPin: [Number(proj.x.toFixed(1)), Number(proj.y.toFixed(1))] };
    };
    return true;
  });
  if (!hooked) throw new Error('Failed to hook MapLibre');

  const projected = {};
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const res = await page.evaluate((payload) => window.__capturePinMap(payload), {
      x: t.coordX, y: t.coordY, zoom: t.zoom, pitch: t.pitch, bearing: t.bearing,
      routeWaypoints: t.routeWaypoints, routeColor: t.accentHex,
    });
    fs.writeFileSync(path.join('maps_32', `${t.slideKey}.png`), Buffer.from(res.dataUrl.slice(res.dataUrl.indexOf(',') + 1), 'base64'));
    projected[t.slideKey] = res.projectedPin;
    if ((i + 1) % 8 === 0 || i === tasks.length - 1) console.log(`[3d-maps] Captured ${i + 1}/${tasks.length}`);
  }
  fs.writeFileSync('projected_32.json', JSON.stringify(projected, null, 2), 'utf-8');
  await browser.close();
}
main().catch((err) => { console.error(err); process.exit(1); });
