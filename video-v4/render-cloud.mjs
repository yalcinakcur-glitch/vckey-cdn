import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import {
  ensureBrowser,
  openBrowser,
  renderMedia,
  renderStill,
  selectComposition,
} from '@remotion/renderer';

async function renderSingleJob({
  jobSpec,
  serveUrl,
  puppeteerInstance,
  browserExecutable,
  activeChromeMode,
  chromiumOptions,
  concurrency,
  hasNvidia,
  glMode,
}) {
  const propsPath = path.resolve(jobSpec.propsPath);
  const outMp4Path = path.resolve(jobSpec.outMp4Path);
  const qcSpecs = Array.isArray(jobSpec.qcSpecs) ? jobSpec.qcSpecs : [];
  const inputProps = JSON.parse(fs.readFileSync(propsPath, 'utf-8'));

  const compId = jobSpec.compositionId || 'FormatV4';
  console.log(
    `[v4-remotion] Selecting ${compId} for ${inputProps.jobId} (concurrency=${concurrency ?? 'auto-max'}, gl=${glMode || 'native-skia-2d'})...`
  );
  const composition = await selectComposition({
    serveUrl,
    id: compId,
    inputProps,
    puppeteerInstance,
    browserExecutable,
    chromeMode: activeChromeMode,
    chromiumOptions,
  });

  for (const qc of qcSpecs) {
    const clampedFrame = Math.max(0, Math.min(composition.durationInFrames - 1, qc.frame));
    console.log(`[v4-remotion] QC still ${path.basename(qc.outPath)} @ frame ${clampedFrame}...`);
    await renderStill({
      composition,
      serveUrl,
      output: qc.outPath,
      frame: clampedFrame,
      imageFormat: 'png',
      inputProps,
      puppeteerInstance,
      browserExecutable,
      chromeMode: activeChromeMode,
      chromiumOptions,
    });
  }

  if (jobSpec.cover9x16Copy && jobSpec.cover9x16Copy.srcQcPath && jobSpec.cover9x16Copy.outPath) {
    if (fs.existsSync(jobSpec.cover9x16Copy.srcQcPath)) {
      fs.mkdirSync(path.dirname(jobSpec.cover9x16Copy.outPath), { recursive: true });
      fs.copyFileSync(jobSpec.cover9x16Copy.srcQcPath, jobSpec.cover9x16Copy.outPath);
      console.log(`[v4-remotion] Saved 9:16 cloud cover -> ${path.basename(jobSpec.cover9x16Copy.outPath)}`);
    }
  }

  if (jobSpec.cover16x9Spec && jobSpec.cover16x9Spec.props && jobSpec.cover16x9Spec.outPath) {
    fs.mkdirSync(path.dirname(jobSpec.cover16x9Spec.outPath), { recursive: true });
    console.log(`[v4-remotion] Rendering 16:9 cloud cover -> ${path.basename(jobSpec.cover16x9Spec.outPath)}...`);
    const coverComp = await selectComposition({
      serveUrl,
      id: 'Cover16x9',
      inputProps: jobSpec.cover16x9Spec.props,
      puppeteerInstance,
      browserExecutable,
      chromeMode: activeChromeMode,
      chromiumOptions,
    });
    await renderStill({
      composition: coverComp,
      serveUrl,
      output: jobSpec.cover16x9Spec.outPath,
      frame: 0,
      imageFormat: 'png',
      inputProps: jobSpec.cover16x9Spec.props,
      puppeteerInstance,
      browserExecutable,
      chromeMode: activeChromeMode,
      chromiumOptions,
    });
  }

  const explicitRange = Array.isArray(jobSpec.frameRange) && jobSpec.frameRange.length === 2
    ? [
        Math.max(0, Number(jobSpec.frameRange[0])),
        Math.min(composition.durationInFrames - 1, Number(jobSpec.frameRange[1])),
      ]
    : null;
  const frameLimit = process.env.REMOTION_BENCH_FRAMES
    ? Number(process.env.REMOTION_BENCH_FRAMES)
    : null;
  const frameRange = explicitRange
    ? explicitRange
    : frameLimit
      ? [0, Math.min(composition.durationInFrames - 1, frameLimit - 1)]
      : undefined;

  console.log(
    `[v4-remotion] Rendering 60fps ${inputProps.jobId} (${frameRange ? `frames ${frameRange[0]}..${frameRange[1]}` : `${composition.durationInFrames} frames`})...`
  );
  const t0 = Date.now();
  let lastLogged = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: outMp4Path,
    inputProps,
    frameRange,
    muted: true,
    imageFormat: 'jpeg',
    jpegQuality: 88,
    pixelFormat: 'yuv420p',
    ...(hasNvidia
      ? { hardwareAcceleration: 'if-possible', videoBitrate: '12M' }
      : { hardwareAcceleration: 'disable', crf: 18, x264Preset: 'superfast' }),
    concurrency,
    puppeteerInstance,
    browserExecutable,
    chromeMode: activeChromeMode,
    chromiumOptions,
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      if (renderedFrames - lastLogged >= 180 || progress >= 0.999) {
        lastLogged = renderedFrames;
        const elapsed = Math.max(0.1, (Date.now() - t0) / 1000);
        const effFps = (renderedFrames / elapsed).toFixed(1);
        console.log(
          `  [${inputProps.jobId} ${(progress * 100).toFixed(1)}%] rendered=${renderedFrames}/${composition.durationInFrames} encoded=${encodedFrames} (${effFps} fps)`
        );
      }
    },
  });
  const dt = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[v4-remotion] Finished ${inputProps.jobId} -> ${path.basename(outMp4Path)} in ${dt}s!`);

  if (!jobSpec.skipAudioMux && jobSpec.masterWavPath && jobSpec.finalMp4Path) {
    const masterWav = path.resolve(jobSpec.masterWavPath);
    const finalMp4 = path.resolve(jobSpec.finalMp4Path);
    fs.mkdirSync(path.dirname(finalMp4), { recursive: true });
    const rawVideoBytes = fs.statSync(outMp4Path).size;
    const durSec = Math.max(10, composition.durationInFrames / composition.fps);
    // Keep final MP4 strictly < 46 MiB so browser_sandbox/uploads (<50 MiB cap) & social uploads always succeed!
    const needsCap = rawVideoBytes > 44 * 1024 * 1024;
    const safeMaxKbps = Math.min(5400, Math.floor(((43.5 * 1024 * 1024 * 8) / durSec - 340000) / 1000));
    const videoCodecArgs = needsCap
      ? [
          '-c:v',
          'libx264',
          '-preset',
          'medium',
          '-crf',
          '20',
          '-maxrate',
          `${safeMaxKbps}k`,
          '-bufsize',
          `${safeMaxKbps * 2}k`,
          '-pix_fmt',
          'yuv420p',
        ]
      : ['-c:v', 'copy'];
    console.log(
      `[v4-remotion] Muxing 48kHz stereo master -> ${path.basename(finalMp4)} (needsCap=${needsCap}, maxrate=${safeMaxKbps}k)...`
    );
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        outMp4Path,
        '-i',
        masterWav,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        ...videoCodecArgs,
        '-c:a',
        'aac',
        '-b:a',
        '320k',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-movflags',
        '+faststart',
        '-shortest',
        finalMp4,
      ],
      { stdio: 'inherit' }
    );
    try {
      fs.unlinkSync(outMp4Path);
    } catch {
      // ignore cleanup error
    }
    const szMb = (fs.statSync(finalMp4).size / (1024 * 1024)).toFixed(2);
    console.log(`[v4-remotion] Saved ${path.basename(finalMp4)} (${szMb} MB)`);
  }
}

async function main() {
  const arg2 = path.resolve(process.argv[2]);
  const glMode = process.env.REMOTION_GL || '';
  const hasNvidia = process.env.REMOTION_HAS_GPU === '1';
  const activeChromeMode = process.env.REMOTION_CHROME_MODE || 'headless-shell';
  // Pass null by default so Remotion's own physical-core detector uses 100% of allowed cores without throwing!
  const concurrency = process.env.REMOTION_CONCURRENCY
    ? Math.max(1, Number(process.env.REMOTION_CONCURRENCY))
    : null;
  const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;

  const chromiumOptions = {
    ...(glMode ? { gl: glMode } : {}),
    disableWebSecurity: true,
    enableMultiProcessOnLinux: true,
  };

  if (!browserExecutable) {
    console.log(`[v4-remotion] Ensuring browser (${activeChromeMode})...`);
    await ensureBrowser({ chromeMode: activeChromeMode });
  } else {
    console.log(`[v4-remotion] Using pre-staged browserExecutable=${browserExecutable}`);
  }

  let jobs = [];
  if (process.argv[2] === '--batch') {
    const manifestPath = path.resolve(process.argv[3]);
    jobs = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  } else {
    const outMp4Path = path.resolve(process.argv[3]);
    const qcJsonPath = process.argv[4] ? path.resolve(process.argv[4]) : null;
    const qcSpecs =
      qcJsonPath && fs.existsSync(qcJsonPath)
        ? JSON.parse(fs.readFileSync(qcJsonPath, 'utf-8'))
        : [];
    jobs = [{ propsPath: arg2, outMp4Path, qcSpecs }];
  }

  console.log(`[v4-remotion] Bundling video-v4 composition ONCE for ${jobs.length} job(s)...`);
  const serveUrl = await bundle({
    entryPoint: path.resolve('./src/index.ts'),
    publicDir: path.resolve('./public'),
  });

  console.log(`[v4-remotion] Opening persistent headless browser instance...`);
  const puppeteerInstance = await openBrowser(activeChromeMode, {
    browserExecutable,
    chromiumOptions,
  });

  try {
    for (let i = 0; i < jobs.length; i++) {
      console.log(`[v4-remotion] === Batch Job ${i + 1}/${jobs.length} ===`);
      await renderSingleJob({
        jobSpec: jobs[i],
        serveUrl,
        puppeteerInstance,
        browserExecutable,
        activeChromeMode,
        chromiumOptions,
        concurrency,
        hasNvidia,
        glMode,
      });
    }
  } finally {
    await puppeteerInstance.close({ silent: true });
  }
}

main().catch((err) => {
  console.error('[v4-remotion] FATAL:', err);
  process.exit(1);
});
