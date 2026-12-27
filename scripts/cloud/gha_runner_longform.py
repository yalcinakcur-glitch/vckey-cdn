#!/usr/bin/env python3
"""
ViceCityKey Format v5.1 Long-Form 16:9 (1920x1080 @ 60 FPS) Cloud Runner
Modes:
  --mode prepare  : Whisper alignment once + 48kHz stereo master audio + 1280x720 Thumbnail + 6-shard split plan
  --mode shard    : Speed-ramp only shard's gameplay clips + capture shard's 16:9 3D maps + render exact Remotion frameRange
  --mode assemble : Frame-exact FFmpeg concat of all 6 shards + mux 48kHz audio + ffprobe verification
"""

from __future__ import annotations

import json
import math
import pathlib
import re
import shutil
import subprocess
import sys
import time
import wave

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "scripts" / "cloud"))
import gha_runner_v5 as v5  # Reuse tested Whisper, anti-leak, audio mix & source chunk reassembly helpers!

VIDEO_V4_DIR = REPO_ROOT / "video-v4"
PUBLIC_DIR = VIDEO_V4_DIR / "public"
WORK_DIR = pathlib.Path("/tmp/lf_work")
OUT_DIR = pathlib.Path("/tmp/lf_out")
LONGFORM_DIR = REPO_ROOT / "youtube-kit" / "longform-search-seo"

NUM_SHARDS = 8


def build_headers_from_job(job: dict, scenes: list[dict]) -> list[dict]:
    if job.get("headers"):
        return job["headers"]
    chapters = job.get("chapters") or []
    chap_by_sid = {}
    for idx, ch in enumerate(chapters, start=1):
        for sid in ch.get("sceneIds", []):
            chap_by_sid[sid] = (idx, ch.get("title", "GUIDE"))

    headers = []
    for idx, sc in enumerate(scenes):
        ch_num, ch_title = chap_by_sid.get(sc["id"], (idx + 1, sc.get("mapLabelPill") or job.get("title", "GTA 6 GUIDE")))
        is_finale = bool(sc.get("finaleCtaCard") or sc.get("unlockedTitle") or sc["mode"] == "finale" or idx == len(scenes) - 1)
        is_map = sc["mode"] in ("map3d", "finale")
        tone = "reward" if is_finale else ("clue" if is_map else ("hook" if idx == 0 else "clue"))
        l1 = f"CHAPTER {ch_num}" if not is_finale else "SUBSCRIBE • SAVE • SHARE"
        l2 = re.sub(r"\s*\([^)]*\)", "", ch_title).strip().upper()[:40]
        if is_finale:
            l2 = "LIVE 16K 3D MAP & 100% TRACKER"
        pill = sc.get("mapLabelPill") or (job.get("title", "").split(":")[0].strip()[:34] if idx == 0 else "VICECITYKEY.COM • 16K 3D MAP")
        headers.append(
            {
                "startSec": sc["startSec"],
                "endSec": sc["endSec"],
                "line1": l1,
                "line2": l2,
                "tone": tone,
                "pillText": pill,
                "pillTone": tone,
            }
        )
    return headers


def normalize_scenes_for_16x9(job: dict, scenes: list[dict]) -> list[dict]:
    out = []
    for sc in scenes:
        s = dict(sc)
        if s.get("phoneCard"):
            pc = dict(s["phoneCard"])
            if "title" in pc and "pinTitle" not in pc:
                pc["pinTitle"] = pc["title"]
            if "accent" in pc and "accentColor" not in pc:
                pc["accentColor"] = pc["accent"]
            s["phoneCard"] = pc
        if s.get("speedRamp"):
            for p in s["speedRamp"]:
                p["speed"] = max(1.0, min(1.30, float(p.get("speed", 1.0))))
        out.append(s)
    return out


def detect_and_skip_pause_map(
    job_id: str,
    scene_id: str,
    raw_video_path: pathlib.Path,
    win_start: float,
    total_src_needed: float,
    src_total_dur: float,
) -> float:
    """Scan [win_start .. win_start + total_src_needed + 16s] at 2fps (160x90) for 2D GTA 6 Pause Map frames."""
    try:
        import numpy as np  # type: ignore
    except ImportError:
        return win_start

    scan_end = min(src_total_dur - 0.1, win_start + total_src_needed + 16.0)
    scan_dur = scan_end - win_start
    if scan_dur <= total_src_needed + 0.5:
        return win_start

    w, h = 160, 90
    cmd = [
        "ffmpeg", "-v", "error",
        "-ss", f"{win_start:.2f}", "-t", f"{scan_dur:.2f}", "-i", str(raw_video_path),
        "-vf", f"fps=2,scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=False)
    frame_bytes = w * h * 3
    n_frames = len(res.stdout) // frame_bytes
    if n_frames < max(2, int(total_src_needed * 2)):
        return win_start

    arr = np.frombuffer(res.stdout[: n_frames * frame_bytes], dtype=np.uint8).reshape(n_frames, h, w, 3).astype(np.int16)
    is_map = []
    for i in range(n_frames):
        f = arr[i]
        dx = np.abs(f[:, 2:, :] - f[:, :-2, :]).sum(axis=2)
        dy = np.abs(f[2:, :, :] - f[:-2, :, :]).sum(axis=2)
        flat_ratio = float(((dx[:-2, :] + dy[:, :-2]) < 14).mean())
        r, g, b = f[:, :, 0], f[:, :, 1], f[:, :, 2]
        luma = (r + g + b) / 3.0
        teal_ocean = (b > r + 14) & (g > r + 6)
        flat_sage_grey = (np.abs(r - g) < 18) & (b >= g - 8) & (luma > 82)
        map_palette_ratio = float((teal_ocean | flat_sage_grey).mean())
        is_map.append((flat_ratio >= 0.56 and map_palette_ratio >= 0.50) or (flat_ratio >= 0.72 and float(luma.mean()) > 48.0))

    need_samples = max(1, int(math.ceil(total_src_needed * 2)))
    if not any(is_map[:need_samples]):
        return win_start

    # Pick the earliest shift index whose [idx .. idx + need_samples] has 0 Pause-Map frames (or minimal count)
    best_idx = 0
    best_score = (sum(is_map[:need_samples]), 0)
    max_start_idx = max(0, n_frames - need_samples)
    for idx in range(max_start_idx + 1):
        bad = sum(is_map[idx : idx + need_samples])
        cand = (bad, idx)
        if cand < best_score:
            best_score = cand
            best_idx = idx
            if bad == 0:
                break

    if best_idx > 0:
        shifted = min(max(0.0, src_total_dur - total_src_needed - 0.1), win_start + best_idx * 0.5 + 0.6)
        v5.log(f"[{job_id}:{scene_id}] Pause-Map Guard: shifted {win_start:.1f}s -> {shifted:.1f}s (map_samples_before={sum(is_map[:need_samples])}, after={best_score[0]})")
        return shifted
    return win_start


def render_16x9_gameplay_clip(
    job_id: str,
    scene: dict,
    target_out_dur: float,
    raw_video_path: pathlib.Path,
    video_info: dict,
    out_mp4: pathlib.Path,
) -> list[dict]:
    src_w = video_info["width"]
    src_h = video_info["height"]
    src_total_dur = video_info["duration"]

    raw_phases = scene.get("speedRamp") or [{"phase": "realtime", "share": 1.0, "speed": 1.0}]
    c_start = max(0.0, float(scene.get("clipStartSec", 0.0)))
    total_share = sum(float(p.get("share", 0.5)) for p in raw_phases) or 1.0

    phases_out, d_srcs = [], []
    cursor_p = 0.0
    for p in raw_phases:
        sh = float(p.get("share", 0.5)) / total_share
        spd = max(1.00, min(1.30, float(p.get("speed", 1.00))))
        d_o = target_out_dur * sh
        d_s = d_o * spd
        d_srcs.append(d_s)
        phases_out.append(
            {
                "startProgress": round(cursor_p, 4),
                "endProgress": round(min(1.0, cursor_p + sh), 4),
                "speed": round(spd, 2),
                "label": f"{spd:.2f}".rstrip("0").rstrip(".") + "X APPROACH" if spd >= 1.12 else "LIVE IN-GAME • 60 FPS",
            }
        )
        cursor_p += sh

    total_src_needed = sum(d_srcs)
    win_start = c_start
    if win_start + total_src_needed > src_total_dur - 0.08:
        win_start = max(0.0, src_total_dur - total_src_needed - 0.08)
    win_start = detect_and_skip_pause_map(job_id, scene["id"], raw_video_path, win_start, total_src_needed, src_total_dur)

    vc = scene.get("videoCrop") or {}
    left_r = max(0.0, min(0.32, float(vc.get("left", 0.04))))
    right_r = max(left_r + 0.55, min(1.0, float(vc.get("right", 0.96))))
    top_r = max(0.0, min(0.25, float(vc.get("top", 0.04))))
    bot_r = max(top_r + 0.55, min(1.0, float(vc.get("bottom", 0.94))))
    zoom = max(1.0, min(1.30, float(vc.get("zoom", 1.08))))
    fx = max(0.2, min(0.8, float(vc.get("focusX", 0.5))))
    fy = max(0.2, min(0.8, float(vc.get("focusY", 0.5))))

    base_x0, base_y0 = src_w * left_r, src_h * top_r
    base_w, base_h = src_w * (right_r - left_r), src_h * (bot_r - top_r)
    crop_w = max(640, int(round(base_w / zoom)) & ~1)
    crop_h = max(360, int(round(base_h / zoom)) & ~1)
    crop_x = int(round(max(base_x0, min(base_x0 + base_w - crop_w, base_x0 + fx * base_w - 0.5 * crop_w)))) & ~1
    crop_y = int(round(max(base_y0, min(base_y0 + base_h - crop_h, base_y0 + fy * base_h - 0.5 * crop_h)))) & ~1

    if len(d_srcs) == 1:
        pts_m = 1.0 / phases_out[0]["speed"]
        ramped = f"[0:v]crop={crop_w}:{crop_h}:{crop_x}:{crop_y},trim=start=0:end={d_srcs[0]:.4f},setpts={pts_m:.5f}*(PTS-STARTPTS),"
    else:
        n_ph = len(d_srcs)
        splits = "".join(f"[v{i}]" for i in range(n_ph))
        segs = []
        tc = 0.0
        for i in range(n_ph):
            tn = tc + d_srcs[i]
            pts_m = 1.0 / phases_out[i]["speed"]
            segs.append(f"[v{i}]trim=start={tc:.4f}:end={tn:.4f},setpts={pts_m:.5f}*(PTS-STARTPTS)[s{i}]")
            tc = tn
        ramped = f"[0:v]crop={crop_w}:{crop_h}:{crop_x}:{crop_y},split={n_ph}{splits};" + ";".join(segs) + f";{''.join(f'[s{i}]' for i in range(n_ph))}concat=n={n_ph}:v=1:a=0,"

    fc = (
        ramped
        + f"fps=60,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,"
        f"crop=1920:1080,eq=contrast=1.05:saturation=1.12,unsharp=3:3:0.45,"
        f"trim=duration={target_out_dur:.3f},setpts=PTS-STARTPTS[vout]"
    )
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    v5.log(f"[{job_id}:{scene['id']}] 16:9 clip [{win_start:.1f}s..{win_start + total_src_needed:.1f}s] -> {target_out_dur:.2f}s @ 60fps")
    v5.run_cmd(
        [
            "ffmpeg", "-y", "-v", "warning",
            "-ss", f"{win_start:.3f}", "-t", f"{total_src_needed + 0.4:.3f}", "-i", str(raw_video_path),
            "-an", "-filter_complex", fc, "-map", "[vout]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-maxrate", "14M", "-bufsize", "28M",
            "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_mp4),
        ]
    )
    return phases_out


def build_shard_ranges(scenes: list[dict], total_dur_sec: float, num_shards: int = NUM_SHARDS) -> list[dict]:
    total_frames = max(60, math.ceil(total_dur_sec * 60))
    n_sc = len(scenes)
    k = min(num_shards, max(1, n_sc))
    # Partition scenes balanced by duration
    target_per = total_dur_sec / k
    shards = []
    cur_start_idx = 0
    for s_idx in range(k):
        if s_idx == k - 1:
            end_idx = n_sc - 1
        else:
            acc = 0.0
            end_idx = cur_start_idx
            while end_idx < n_sc - (k - s_idx):
                acc += scenes[end_idx]["endSec"] - scenes[end_idx]["startSec"]
                if acc >= target_per * 0.88:
                    break
                end_idx += 1
        f_start = 0 if s_idx == 0 else int(round(scenes[cur_start_idx]["startSec"] * 60))
        if s_idx == k - 1:
            f_end = total_frames - 1
        else:
            next_start_f = int(round(scenes[end_idx + 1]["startSec"] * 60))
            f_end = max(f_start, next_start_f - 1)
        shards.append(
            {
                "shardIdx": s_idx,
                "sceneStartIdx": cur_start_idx,
                "sceneEndIdx": end_idx,
                "frameStart": f_start,
                "frameEnd": f_end,
            }
        )
        cur_start_idx = end_idx + 1
    return shards


def find_job_json(job_id: str) -> pathlib.Path:
    for jp in sorted(LONGFORM_DIR.glob("lf_search_*.json")):
        data = json.loads(jp.read_text(encoding="utf-8"))
        if data.get("jobId") == job_id:
            return jp
    raise FileNotFoundError(f"Long-form job JSON not found for jobId={job_id} in {LONGFORM_DIR}")


def render_cover16x9_thumbnail(
    job_id: str,
    job: dict,
    scenes: list[dict],
    j_work: pathlib.Path,
    out_dir: pathlib.Path,
    sources_cache: dict,
) -> None:
    tspec = job.get("publishingMeta", {}).get("thumbnailSpec", {})
    thumb_pub_dir = PUBLIC_DIR / "staged" / f"{job_id}_thumb"
    thumb_pub_dir.mkdir(parents=True, exist_ok=True)
    hero_png = thumb_pub_dir / "hero.png"

    hero_local_rel = tspec.get("heroImageLocal")
    if hero_local_rel:
        hero_local_p = REPO_ROOT / hero_local_rel
        if not hero_local_p.exists():
            raise FileNotFoundError(f"[{job_id}] Missing thumbnailSpec.heroImageLocal: {hero_local_p}")
        v5.run_cmd(["ffmpeg", "-y", "-v", "warning", "-i", str(hero_local_p), "-frames:v", "1", str(hero_png)])
    else:
        hero_sid = tspec.get("heroSceneId")
        hero_sc = next((sc for sc in scenes if sc.get("id") == hero_sid), None) if hero_sid else None
        if not hero_sc:
            hero_sc = next((sc for sc in scenes if sc.get("mode") == "gameplay"), scenes[0])
        raw_vid, v_info = v5.resolve_raw_source_video(hero_sc["sourceVideoUrl"], hero_sc.get("fallbackVideoUrl"), sources_cache)
        seek_sec = float(tspec.get("heroClipSec") or (float(hero_sc.get("clipStartSec", 2.0)) + 2.0))
        vc = hero_sc.get("videoCrop") or {}
        l_r = max(0.0, min(0.32, float(vc.get("left", 0.04))))
        r_r = max(l_r + 0.55, min(1.0, float(vc.get("right", 0.96))))
        t_r = max(0.0, min(0.25, float(vc.get("top", 0.04))))
        b_r = max(t_r + 0.55, min(1.0, float(vc.get("bottom", 0.92))))
        cw = int(round(v_info["width"] * (r_r - l_r))) & ~1
        ch = int(round(v_info["height"] * (b_r - t_r))) & ~1
        cx = int(round(v_info["width"] * l_r)) & ~1
        cy = int(round(v_info["height"] * t_r)) & ~1
        v5.run_cmd([
            "ffmpeg", "-y", "-v", "warning", "-ss", f"{seek_sec:.2f}", "-i", str(raw_vid),
            "-frames:v", "1", "-vf", f"crop={cw}:{ch}:{cx}:{cy},scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080",
            str(hero_png),
        ])

    map_sid = tspec.get("mapSceneId")
    first_map = next((sc for sc in scenes if sc.get("id") == map_sid and sc.get("studioUrl")), None) if map_sid else None
    if not first_map:
        first_map = next((sc for sc in scenes if sc.get("mode") in ("map3d", "finale") and sc.get("studioUrl")), None)

    map_png = thumb_pub_dir / "map3d.png"
    if first_map:
        thumb_map_mp4 = j_work / "thumb_map.mp4"
        pins_by_id = {p["id"]: p for p in job.get("pins", [])}
        m_tasks = [
            {
                "jobId": job_id,
                "sceneId": "thumb-map",
                "mode": "map3d",
                "studioUrl": first_map["studioUrl"],
                "durationSec": 1.2,
                "routeWaypoints": first_map.get("routeWaypoints") or [],
                "routeColor": first_map.get("routeColor") or "#22D3EE",
                "pin": pins_by_id.get(first_map.get("activePinId", "")),
                "outMp4Path": str(thumb_map_mp4),
                "outTrackJsonPath": str(j_work / "thumb_track.json"),
            }
        ]
        tm_json = j_work / "thumb_task.json"
        tm_json.write_text(json.dumps(m_tasks, indent=2), encoding="utf-8")
        v5.run_cmd(["node", str(REPO_ROOT / "scripts" / "cloud" / "record_vckey_3d_16x9.mjs"), str(tm_json)], cwd=REPO_ROOT, timeout=600)
        v5.run_cmd(["ffmpeg", "-y", "-v", "warning", "-ss", "0.9", "-i", str(thumb_map_mp4), "-frames:v", "1", str(map_png)])
    else:
        shutil.copy2(hero_png, map_png)

    thumb_png = out_dir / f"{job_id}_thumb_1280x720.png"
    thumb_jpg = out_dir / f"{job_id}_thumb_1280x720.jpg"
    cover_props = {
        "jobId": job_id,
        "heroImgSrc": f"staged/{job_id}_thumb/hero.png",
        "map3dImgSrc": f"staged/{job_id}_thumb/map3d.png",
        "logoSrc": "brand/vckey-key-logo.png",
        "accentColor": tspec.get("accentColor", "#34D399"),
        "headlineLine1": tspec.get("headlineLine1", tspec.get("headlineText", "0-STAR STEALTH!")),
        "headlineLine2": tspec.get("headlineLine2", tspec.get("subBadge", "EVERY SAFE & VAULT CODE")),
        "pillText": tspec.get("pillText", "16K 3D MAP"),
    }
    render_cover_js = VIDEO_V4_DIR / "_render_cover_only.mjs"
    render_cover_js.write_text(
        f"""
import path from 'node:path';
import {{ bundle }} from '@remotion/bundler';
import {{ ensureBrowser, openBrowser, renderStill, selectComposition }} from '@remotion/renderer';
const serveUrl = await bundle({{ entryPoint: path.resolve('./src/index.ts'), publicDir: path.resolve('./public') }});
await ensureBrowser({{ chromeMode: 'headless-shell' }});
const browser = await openBrowser('headless-shell', {{ chromiumOptions: {{ disableWebSecurity: true, enableMultiProcessOnLinux: true }} }});
try {{
  const props = {json.dumps(cover_props)};
  const comp = await selectComposition({{ serveUrl, id: 'Cover16x9', inputProps: props, puppeteerInstance: browser, chromeMode: 'headless-shell' }});
  await renderStill({{ composition: comp, serveUrl, output: {json.dumps(str(thumb_png))}, frame: 0, imageFormat: 'png', inputProps: props, puppeteerInstance: browser, chromeMode: 'headless-shell' }});
}} finally {{
  await browser.close({{ silent: true }});
}}
""",
        encoding="utf-8",
    )
    try:
        v5.run_cmd(["node", str(render_cover_js)], cwd=VIDEO_V4_DIR, env={"REMOTION_CHROME_MODE": "headless-shell"}, timeout=600)
    finally:
        if render_cover_js.exists():
            render_cover_js.unlink()
    v5.run_cmd(["ffmpeg", "-y", "-v", "warning", "-i", str(thumb_png), "-q:v", "2", str(thumb_jpg)])


def mode_thumb_only(job_id: str) -> None:
    v5.ensure_fonts_and_brand()
    jp = find_job_json(job_id)
    job = json.loads(jp.read_text(encoding="utf-8"))
    j_work = WORK_DIR / job_id
    j_work.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    render_cover16x9_thumbnail(job_id, job, job.get("scenes", []), j_work, OUT_DIR, {})
    v5.log(f"[{job_id}] THUMB-ONLY DONE -> {OUT_DIR / f'{job_id}_thumb_1280x720.png'}")


def mode_prepare(job_id: str) -> None:
    v5.ensure_fonts_and_brand()
    jp = find_job_json(job_id)
    job = json.loads(jp.read_text(encoding="utf-8"))
    j_work = WORK_DIR / job_id
    prep_out = OUT_DIR / "prep"
    j_work.mkdir(parents=True, exist_ok=True)
    prep_out.mkdir(parents=True, exist_ok=True)

    # 1. Whisper forced alignment + 48kHz stereo master audio
    asr = v5.load_whisper_asr()
    vo_wav = j_work / "vo.wav"
    vo_end_sec, total_dur_sec = v5.prepare_orus_vo_wav(job_id, vo_wav)
    job.setdefault("headers", [])
    scenes, aligned_headers, words, vo_end_sec, total_dur_sec = v5.align_words_and_cues(vo_wav, asr, job, total_dur_sec)
    scenes = normalize_scenes_for_16x9(job, scenes)
    headers = aligned_headers if aligned_headers else build_headers_from_job(job, scenes)

    bgm_mp3 = REPO_ROOT / "youtube-kit" / "assets" / "vicecity_bgm_master.mp3"
    master_wav = prep_out / "master_48k.wav"
    bgm_offset = float(job.get("audio", {}).get("bgmStartOffsetSec", 8.0))
    v5.mix_studio_master_audio(vo_wav, bgm_mp3, vo_end_sec, total_dur_sec, bgm_offset, master_wav)

    # 2. Build Cover16x9 thumbnail assets (1 real gameplay frame + 1 live 3D map screenshot -> 1280x720 PNG + <2MB JPG)
    sources_cache: dict = {}
    render_cover16x9_thumbnail(job_id, job, scenes, j_work, prep_out, sources_cache)

    # 3. Assign deterministic staged videoSrc paths to all scenes before saving props
    for sc in scenes:
        if sc["mode"] == "gameplay":
            sc["videoSrc"] = f"staged/{job_id}/clip_{sc['id']}.mp4"
        elif sc["mode"] in ("map3d", "finale") and sc.get("studioUrl"):
            sc["videoSrc"] = f"staged/{job_id}/map3d_{sc['id']}.mp4"

    props = {
        "jobId": job_id,
        "durationSec": total_dur_sec,
        "audioSrc": "",
        "logoSrc": "brand/vckey-key-logo.png",
        "websiteDomain": "VICECITYKEY.COM",
        "overviewMapSrc": "",
        "patches": [],
        "pins": [
            {
                "id": p["id"],
                "label": p["label"],
                "u": float(p["u"]),
                "v": float(p["v"]),
                **({"badge": p["badge"]} if p.get("badge") else {}),
            }
            for p in job.get("pins", [])
        ],
        "scenes": scenes,
        "headers": headers,
        "words": words,
        "enableAnalogGlitchFx": False,
        "showSafeZoneDebug": False,
    }
    shards = build_shard_ranges(scenes, total_dur_sec, NUM_SHARDS)
    plan = {"jobId": job_id, "totalDurSec": total_dur_sec, "shards": shards}

    (prep_out / f"{job_id}_props.json").write_text(json.dumps(props, indent=2), encoding="utf-8")
    (prep_out / "shards_plan.json").write_text(json.dumps(plan, indent=2), encoding="utf-8")
    v5.log(f"[{job_id}] PREPARE COMPLETE: total={total_dur_sec:.2f}s ({len(words)} words), {len(shards)} shards, thumb ready!")


def mode_shard(job_id: str, shard_idx: int) -> None:
    v5.ensure_fonts_and_brand()
    jp = find_job_json(job_id)
    job = json.loads(jp.read_text(encoding="utf-8"))
    prep_dir = pathlib.Path("/tmp/lf_prep")
    props = json.loads((prep_dir / f"{job_id}_props.json").read_text(encoding="utf-8"))
    plan = json.loads((prep_dir / "shards_plan.json").read_text(encoding="utf-8"))
    shard = next(s for s in plan["shards"] if s["shardIdx"] == shard_idx)

    scenes = props["scenes"]
    s0, s1 = shard["sceneStartIdx"], shard["sceneEndIdx"]
    # Always include predecessor scene s0-1 so diagonal wipes & rounding edges never miss a clip
    need_start = max(0, s0 - 1)
    active_indices = list(range(need_start, s1 + 1))

    j_work = WORK_DIR / job_id
    j_work.mkdir(parents=True, exist_ok=True)
    sources_cache: dict = {}
    pins_by_id = {p["id"]: p for p in job.get("pins", [])}
    map3d_tasks = []

    for idx in active_indices:
        sc = scenes[idx]
        next_sc = scenes[idx + 1] if idx + 1 < len(scenes) else None
        wipe_pad = 0.25 if (next_sc and next_sc.get("wipeFromPrev", True)) else 0.05
        scene_dur = max(0.8, (sc["endSec"] - sc["startSec"]) + wipe_pad)

        if sc["mode"] == "gameplay":
            raw_vid, v_info = v5.resolve_raw_source_video(sc["sourceVideoUrl"], sc.get("fallbackVideoUrl"), sources_cache)
            out_clip = PUBLIC_DIR / sc["videoSrc"]
            sc["speedRampPhases"] = render_16x9_gameplay_clip(job_id, sc, scene_dur, raw_vid, v_info, out_clip)
        elif sc["mode"] in ("map3d", "finale") and sc.get("studioUrl"):
            track_p = j_work / f"track_{sc['id']}.json"
            map3d_tasks.append(
                {
                    "jobId": job_id,
                    "sceneId": sc["id"],
                    "mode": sc["mode"],
                    "studioUrl": sc["studioUrl"],
                    "durationSec": round(scene_dur, 3),
                    "routeWaypoints": sc.get("routeWaypoints") or [],
                    "routeColor": sc.get("routeColor") or "#FF2E7E",
                    "pin": pins_by_id.get(sc.get("activePinId", "")),
                    "outMp4Path": str(PUBLIC_DIR / sc["videoSrc"]),
                    "outTrackJsonPath": str(track_p),
                }
            )

    if map3d_tasks:
        tm_path = j_work / f"map3d_shard_{shard_idx}.json"
        tm_path.write_text(json.dumps(map3d_tasks, indent=2), encoding="utf-8")
        v5.run_cmd(["node", str(REPO_ROOT / "scripts" / "cloud" / "record_vckey_3d_16x9.mjs"), str(tm_path)], cwd=REPO_ROOT, timeout=2400)
        for idx in active_indices:
            sc = scenes[idx]
            tp = j_work / f"track_{sc['id']}.json"
            if tp.exists():
                sc["pinScreenTrack"] = json.loads(tp.read_text(encoding="utf-8"))

    # Create tiny valid fallback MP4 placeholders ONLY if any non-active scene is referenced? No, Remotion <Sequence> mounts only within its frameRange!
    shard_props_p = j_work / f"{job_id}_shard_{shard_idx}_props.json"
    shard_props_p.write_text(json.dumps(props, indent=2), encoding="utf-8")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shard_mp4 = OUT_DIR / f"shard_{shard_idx:02d}.mp4"
    mid_frame = (shard["frameStart"] + shard["frameEnd"]) // 2
    qc_png = OUT_DIR / f"qc_shard_{shard_idx:02d}.png"

    batch = [
        {
            "compositionId": "FormatV5Long16x9",
            "propsPath": str(shard_props_p),
            "outMp4Path": str(shard_mp4),
            "frameRange": [shard["frameStart"], shard["frameEnd"]],
            "skipAudioMux": True,
            "qcSpecs": [{"frame": mid_frame, "outPath": str(qc_png)}],
        }
    ]
    bm = j_work / f"batch_shard_{shard_idx}.json"
    bm.write_text(json.dumps(batch, indent=2), encoding="utf-8")
    v5.run_cmd(["node", "render-cloud.mjs", "--batch", str(bm)], cwd=VIDEO_V4_DIR, env={"REMOTION_CHROME_MODE": "headless-shell"}, timeout=3600)
    v5.log(f"[{job_id}] SHARD {shard_idx} DONE: frames {shard['frameStart']}..{shard['frameEnd']} -> {shard_mp4.name}")


def mode_assemble(job_id: str) -> None:
    jp = find_job_json(job_id)
    job = json.loads(jp.read_text(encoding="utf-8"))
    in_root = pathlib.Path("/tmp/lf_shards")
    prep_dir = in_root / f"prep-{job_id}"
    plan = json.loads((prep_dir / "shards_plan.json").read_text(encoding="utf-8"))
    master_wav = prep_dir / "master_48k.wav"

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    concat_txt = WORK_DIR / "concat.txt"
    concat_txt.parent.mkdir(parents=True, exist_ok=True)
    lines = []
    for sh in plan["shards"]:
        idx = sh["shardIdx"]
        s_dir = in_root / f"shard-{job_id}-{idx}"
        mp4 = s_dir / f"shard_{idx:02d}.mp4"
        if not mp4.exists():
            raise FileNotFoundError(f"Missing shard MP4: {mp4}")
        lines.append(f"file '{mp4.as_posix()}'")
        for qp in s_dir.glob("qc_shard_*.png"):
            shutil.copy2(qp, OUT_DIR / f"{job_id}_{qp.name}")

    concat_txt.write_text("\n".join(lines) + "\n", encoding="utf-8")
    final_name = job.get("outputFile", f"{job_id}.mp4")
    final_mp4 = OUT_DIR / final_name
    v5.run_cmd(
        [
            "ffmpeg", "-y", "-v", "warning",
            "-f", "concat", "-safe", "0", "-i", str(concat_txt),
            "-i", str(master_wav),
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-ac", "2",
            "-movflags", "+faststart", "-shortest", str(final_mp4),
        ]
    )
    for ext in ("png", "jpg"):
        tp = prep_dir / f"{job_id}_thumb_1280x720.{ext}"
        if tp.exists():
            shutil.copy2(tp, OUT_DIR / tp.name)
    props_src = prep_dir / f"{job_id}_props.json"
    if props_src.exists():
        shutil.copy2(props_src, OUT_DIR / f"{job_id}_timings.json")

    probe = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate:format=duration,size", "-of", "json", str(final_mp4)],
        text=True,
    )
    v5.log(f"[{job_id}] ASSEMBLED FINAL 16:9 60FPS LONG-FORM: {final_mp4.name} | {probe.strip()}")


def main() -> None:
    def _arg(flag: str, default: str | None = None) -> str | None:
        if flag in sys.argv:
            i = sys.argv.index(flag)
            if i + 1 < len(sys.argv):
                return sys.argv[i + 1].strip()
        return default

    mode = _arg("--mode")
    job_id = _arg("--job-id")
    if not mode or not job_id:
        raise RuntimeError("Usage: gha_runner_longform.py --mode <prepare|shard|assemble|thumb-only> --job-id <id> [--shard-idx K]")
    if mode == "prepare":
        mode_prepare(job_id)
    elif mode == "shard":
        mode_shard(job_id, int(_arg("--shard-idx", "0") or "0"))
    elif mode == "assemble":
        mode_assemble(job_id)
    elif mode == "thumb-only":
        mode_thumb_only(job_id)
    else:
        raise RuntimeError(f"Unknown mode={mode}")


if __name__ == "__main__":
    main()
