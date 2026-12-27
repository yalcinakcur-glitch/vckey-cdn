#!/usr/bin/env python3
"""
ViceCityKey Format v5 — Cloud GitHub Actions Render Orchestrator (ubuntu-24.04)
Executes 100% in the cloud on GitHub Actions (0.0% workstation CPU load):
  1. Reassembles pre-staged raw 1080p+/1440p60/4K60 source gameplay streams & Orus 1.00x PCMs.
  2. Runs Whisper (openai/whisper-base.en) forced word-level alignment to lock exact scene, header, and word timings.
  3. Captures all live https://vicecitykey.com/en?studio=clean&dim=3d&style=atlas&pins=0... 60 FPS 3D map flights
     in one warm WebGL2 Chromium session (bird's-eye descent + 100% street-following glowing neon ribbon + 3D pin track).
  4. Speed-ramps (fast approach -> 0.5x 60fps slow-mo hero reveal -> hold), strips 100% source audio (-an),
     crops out third-party watermarks/HUDs, and composites seamless full-bleed 1080x1920 ViceCityKey cinema footage.
  5. Mixes 48 kHz stereo Orus 1.00x voiceover (16ms cosine edge fades, zero synthetic beeps) + vocal-pocket ducked BGM.
  6. Renders all Format v5 60 FPS 1080x1920 MP4s + lossless PNG QC stills via video-v4/render-cloud.mjs.
"""

import difflib
import hashlib
import json
import math
import os
import pathlib
import re
import shutil
import struct
import subprocess
import sys
import time
import urllib.request
import wave
import zlib


REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
VIDEO_V4_DIR = REPO_ROOT / "video-v4"
PUBLIC_DIR = VIDEO_V4_DIR / "public"
STAGING_DIR = REPO_ROOT / "cloud-staging"
WORK_DIR = pathlib.Path("/tmp/v5_work")
OUT_DIR = REPO_ROOT / "cloud-out"


def log(msg: str) -> None:
    print(f"[v5-gha {time.strftime('%H:%M:%S')}] {msg}", flush=True)


def run_cmd(cmd: list[str], cwd: pathlib.Path | None = None, env: dict | None = None, timeout: int = 1800) -> None:
    merged = os.environ.copy()
    if env:
        merged.update(env)
    subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        env=merged,
        stdin=subprocess.DEVNULL,
        timeout=timeout,
        check=True,
    )


def ensure_fonts_and_brand() -> None:
    fonts_dir = PUBLIC_DIR / "fonts"
    fonts_dir.mkdir(parents=True, exist_ok=True)
    staged_fonts = STAGING_DIR / "fonts"
    if staged_fonts.exists():
        for fp in staged_fonts.glob("*.woff2"):
            shutil.copy2(fp, fonts_dir / fp.name)

    needed = [
        ("Anton", "Anton-Regular.woff2"),
        ("Bebas+Neue", "BebasNeue-Regular.woff2"),
        ("JetBrains+Mono:wght@800", "JetBrainsMono-ExtraBold.woff2"),
    ]
    for query, fname in needed:
        dst = fonts_dir / fname
        if dst.exists() and dst.stat().st_size > 8000:
            continue
        log(f"Fetching Google Font WOFF2: {fname}...")
        req = urllib.request.Request(
            f"https://fonts.googleapis.com/css2?family={query}&display=block",
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
                )
            },
        )
        css = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
        latin_blocks = re.findall(r"/\*\s*latin\s*\*/\s*@font-face\s*\{([^}]+)\}", css)
        search_space = latin_blocks[-1] if latin_blocks else css
        m = re.search(r"url\((https://fonts\.gstatic\.com/[^)]+\.woff2)\)", search_space)
        if not m:
            raise RuntimeError(f"Could not find WOFF2 URL for {fname}")
        woff_bytes = urllib.request.urlopen(m.group(1), timeout=30).read()
        dst.write_bytes(woff_bytes)

    brand_dst = PUBLIC_DIR / "brand" / "vckey-key-logo.png"
    brand_dst.parent.mkdir(parents=True, exist_ok=True)
    brand_src = REPO_ROOT / "public" / "brand" / "vckey-key-logo.png"
    if brand_src.exists():
        shutil.copy2(brand_src, brand_dst)
    else:
        raise FileNotFoundError(f"Missing brand logo at {brand_src}")


def build_grayscale_feather_png(width: int, height: int, feather_px: int, out_png: pathlib.Path) -> None:
    """Writes a pure 8-bit grayscale PNG alpha mask with cosine top/bottom feather (zero PIL dependency needed)."""
    raw_rows = bytearray()
    for y in range(height):
        dist_edge = min(y, height - 1 - y)
        if dist_edge >= feather_px:
            alpha = 255
        else:
            u = max(0.0, min(1.0, dist_edge / float(feather_px)))
            alpha = int(round(255.0 * 0.5 * (1.0 - math.cos(math.pi * u))))
        raw_rows.append(0)  # PNG filter type 0 (None)
        raw_rows.extend(bytes([alpha]) * width)

    def png_chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=6)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", idat)
        + png_chunk(b"IEND", b"")
    )
    out_png.parent.mkdir(parents=True, exist_ok=True)
    out_png.write_bytes(png_bytes)


def apply_cosine_edge_fade(samples: list[int], sr: int = 24000, fade_ms: float = 16.0) -> list[int]:
    n = len(samples)
    fn = min(int(sr * fade_ms / 1000.0), n // 4)
    if fn <= 1:
        return samples
    out = list(samples)
    for i in range(fn):
        gain = 0.5 * (1.0 - math.cos(math.pi * i / fn))
        out[i] = int(round(out[i] * gain))
        out[n - 1 - i] = int(round(out[n - 1 - i] * gain))
    return out


def prepare_orus_vo_wav(job_id: str, out_vo_wav: pathlib.Path) -> tuple[float, float]:
    sr = 24000
    pcm_path = STAGING_DIR / "tts" / f"{job_id}.pcm"
    if not pcm_path.exists() or pcm_path.stat().st_size < 20000:
        raise FileNotFoundError(f"Missing pre-staged Orus 1.00x PCM at {pcm_path}")
    pcm_bytes = pcm_path.read_bytes()
    log(f"[{job_id}] Loaded pre-staged Orus 1.00x PCM ({len(pcm_bytes) / 1024:.1f} KB)")

    cnt = len(pcm_bytes) // 2
    raw = list(struct.unpack(f"<{cnt}h", pcm_bytes[: cnt * 2]))
    first = 0
    while first < cnt and abs(raw[first]) < 180:
        first += 1
    last = cnt - 1
    while last > first and abs(raw[last]) < 180:
        last -= 1
    pad = int(0.025 * sr)
    first = max(0, first - pad)
    last = min(cnt, last + pad)

    trimmed = apply_cosine_edge_fade(raw[first:last], sr=sr, fade_ms=16.0)
    lead_in = 0.14
    speech_dur_s = len(trimmed) / float(sr)
    if speech_dur_s < 18.75:
        tail_out = min(1.55, max(0.36, 19.25 - lead_in - speech_dur_s))
    elif speech_dur_s > 22.90:
        tail_out = max(0.18, min(0.36, 23.38 - lead_in - speech_dur_s))
    else:
        tail_out = 0.36
    vo_samples = ([0] * int(lead_in * sr)) + trimmed + ([0] * int(tail_out * sr))
    vo_end_sec = lead_in + (len(trimmed) / sr)
    total_dur_sec = round(len(vo_samples) / sr, 3)

    out_vo_wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_vo_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(struct.pack(f"<{len(vo_samples)}h", *vo_samples))

    log(f"[{job_id}] Prepared Orus VO WAV: speech={vo_end_sec - lead_in:.2f}s, total={total_dur_sec:.2f}s")
    return vo_end_sec, total_dur_sec


def norm_word(w: str) -> str:
    s = w.lower()
    s = s.replace("16k", "sixteenk").replace("3d", "threed").replace("100%", "onehundredpercent")
    return re.sub(r"[^a-z0-9]", "", s)


def load_whisper_asr():
    import torch
    from transformers import pipeline

    torch.set_num_threads(4)
    t0 = time.time()
    log("Loading Whisper base.en ASR pipeline ONCE...")
    asr = pipeline(
        "automatic-speech-recognition",
        model="openai/whisper-base.en",
        device=-1,
        chunk_length_s=25,
        stride_length_s=(4, 2),
    )
    log(f"Whisper ASR pipeline warm in {time.time() - t0:.1f}s!")
    return asr


def transcribe_word_timestamps_with_asr(vo_wav: pathlib.Path, asr) -> list[dict]:
    import numpy as np

    with wave.open(str(vo_wav), "rb") as rwf:
        sr = rwf.getframerate()
        n_fr = rwf.getnframes()
        pcm16 = np.frombuffer(rwf.readframes(n_fr), dtype=np.int16).astype(np.float32) / 32768.0

    n_out = int(round(len(pcm16) * 16000.0 / float(sr)))
    x_old = np.linspace(0.0, 1.0, num=len(pcm16), endpoint=False)
    x_new = np.linspace(0.0, 1.0, num=n_out, endpoint=False)
    audio_16k = np.interp(x_new, x_old, pcm16).astype(np.float32)

    out = asr({"raw": audio_16k, "sampling_rate": 16000}, return_timestamps="word")
    rec_words: list[dict] = []
    for ch in out.get("chunks") or []:
        tok = str(ch.get("text") or "").strip()
        ts = ch.get("timestamp") or (0.0, 0.0)
        s_t = float(ts[0] if ts[0] is not None else 0.0)
        e_t = float(ts[1] if ts[1] is not None else s_t + 0.18)
        if tok and norm_word(tok):
            rec_words.append({"text": tok, "norm": norm_word(tok), "start": s_t, "end": max(s_t + 0.04, e_t)})
    return rec_words


def align_words_and_cues(
    vo_wav: pathlib.Path,
    asr,
    job: dict,
    total_dur_sec: float,
) -> tuple[list[dict], list[dict], list[dict], float, float]:
    job_id = job["jobId"]
    rec_words = transcribe_word_timestamps_with_asr(vo_wav, asr)
    log(f"[{job_id}] Whisper aligned {len(rec_words)} tokens (first 6: {[x['text'] for x in rec_words[:6]]})")

    raw_script = job["tts"]["fullScript"].replace("—", " ").replace("–", " ")
    gt_raw = [t for t in raw_script.split() if norm_word(t)]
    gt_norms = [norm_word(t) for t in gt_raw]

    vo_end_sec = max(1.0, total_dur_sec - 0.36)
    prompt_words = [
        norm_word(x)
        for x in job.get("tts", {}).get("actingPrompt", "").split()
        if len(norm_word(x)) >= 4
    ]
    prompt_vocab = set(prompt_words) | {
        "read",
        "charismatic",
        "insider",
        "gamer",
        "resonant",
        "cadence",
        "natural",
        "diction",
        "infomercial",
    }

    if len(gt_norms) >= 4 and len(rec_words) >= 8 and [w["norm"] for w in rec_words[:3]] != gt_norms[:3]:
        hook_anchor = gt_norms[:4]
        max_scan = min(max(100, len(prompt_words) + 30), len(rec_words) - 3)
        hook_idx = None
        for cand_i in range(3, max_scan):
            win3 = [rec_words[cand_i + k]["norm"] for k in range(3)]
            exact3 = win3 == hook_anchor[:3]
            fuzzy2 = sum(1 for k in range(3) if win3[k] in hook_anchor) >= 2 and win3[0] == hook_anchor[0]
            if exact3 or fuzzy2:
                prefix_hits = sum(1 for w in rec_words[:cand_i] if w["norm"] in prompt_vocab)
                if prefix_hits >= 2 and rec_words[cand_i]["start"] > 1.2:
                    hook_idx = cand_i
                    break
        if hook_idx is None:
            # Fail-closed guard (#49): abort if Whisper detects >=3 acting-prompt words at the start that couldn't be trimmed
            early_hits = sum(1 for w in rec_words[: min(20, len(rec_words))] if w["norm"] in prompt_vocab)
            hook_at_zero = any(w["norm"] == hook_anchor[0] for w in rec_words[:3])
            if early_hits >= 3 and not hook_at_zero:
                raise RuntimeError(
                    f"[{job_id}] ABORT: Spoken acting-prompt leak detected in opening tokens {[w['text'] for w in rec_words[:12]]}!"
                )
        if hook_idx is not None:
            cut_sec = max(0.0, rec_words[hook_idx]["start"] - 0.04)
            log(f"[{job_id}] Trimming spoken acting-prompt prefix before t={cut_sec:.2f}s!")
            with wave.open(str(vo_wav), "rb") as rwf:
                sr = rwf.getframerate()
                n_fr = rwf.getnframes()
                all_s = list(struct.unpack(f"<{n_fr}h", rwf.readframes(n_fr)))
            cut_sample = min(len(all_s) - sr, int(cut_sec * sr))
            kept = apply_cosine_edge_fade(all_s[cut_sample:], sr=sr, fade_ms=16.0)
            lead_in = 0.14
            new_samples = ([0] * int(lead_in * sr)) + kept
            with wave.open(str(vo_wav), "wb") as wwf:
                wwf.setnchannels(1)
                wwf.setsampwidth(2)
                wwf.setframerate(sr)
                wwf.writeframes(struct.pack(f"<{len(new_samples)}h", *new_samples))
            shift = cut_sec - lead_in
            rec_words = [
                {
                    **w,
                    "start": round(max(0.08, w["start"] - shift), 3),
                    "end": round(max(0.14, w["end"] - shift), 3),
                }
                for w in rec_words[hook_idx:]
            ]
            total_dur_sec = round(len(new_samples) / sr, 3)
            vo_end_sec = max(1.0, total_dur_sec - 0.58)

    rec_norms = [w["norm"] for w in rec_words]
    matcher = difflib.SequenceMatcher(None, gt_norms, rec_norms, autojunk=False)
    gt_times: list[tuple[float, float] | None] = [None] * len(gt_raw)

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(i2 - i1):
                rw = rec_words[j1 + offset]
                gt_times[i1 + offset] = (rw["start"], max(rw["start"] + 0.05, rw["end"]))
        elif tag in ("replace", "delete") and j2 > j1 and i2 > i1:
            span_s = rec_words[j1]["start"]
            span_e = max(span_s + 0.08, rec_words[j2 - 1]["end"])
            n_gt = i2 - i1
            step = (span_e - span_s) / n_gt
            for offset in range(n_gt):
                gt_times[i1 + offset] = (span_s + offset * step, span_s + (offset + 1) * step)

    speech_end = rec_words[-1]["end"] if rec_words else max(1.0, total_dur_sec - 0.55)
    idx = 0
    while idx < len(gt_times):
        if gt_times[idx] is not None:
            idx += 1
            continue
        end_un = idx
        while end_un < len(gt_times) and gt_times[end_un] is None:
            end_un += 1
        t_left = gt_times[idx - 1][1] if idx > 0 and gt_times[idx - 1] else 0.14
        t_right = gt_times[end_un][0] if end_un < len(gt_times) and gt_times[end_un] else speech_end
        t_right = max(t_left + 0.08 * (end_un - idx), t_right)
        step = (t_right - t_left) / (end_un - idx)
        for k in range(idx, end_un):
            gt_times[k] = (t_left + (k - idx) * step, t_left + (k - idx + 1) * step)
        idx = end_un

    aligned_gt = [
        {"text": gt_raw[i], "norm": gt_norms[i], "start": gt_times[i][0], "end": gt_times[i][1]}
        for i in range(len(gt_raw))
    ]

    def find_phrase_span(phrase: str, min_idx: int = 0, max_idx: int | None = None) -> tuple[int, int] | None:
        p_tokens = [norm_word(x) for x in phrase.replace("—", " ").replace("–", " ").split() if norm_word(x)]
        if not p_tokens:
            return None
        hi = len(aligned_gt) if max_idx is None else min(len(aligned_gt), max_idx)
        m_len = len(p_tokens)
        for s_i in range(min_idx, max(min_idx, hi - m_len + 1)):
            if [aligned_gt[s_i + k]["norm"] for k in range(m_len)] == p_tokens:
                return (s_i, s_i + m_len - 1)
        p_joined = "".join(p_tokens)
        best_span = None
        best_ratio = 0.0
        for s_i in range(min_idx, hi):
            acc = ""
            for e_i in range(s_i, min(hi, s_i + m_len + 4)):
                acc += aligned_gt[e_i]["norm"]
                if acc == p_joined:
                    return (s_i, e_i)
                if abs(len(acc) - len(p_joined)) <= max(3, len(p_joined) // 5):
                    r = difflib.SequenceMatcher(None, p_joined, acc).ratio()
                    if r > best_ratio:
                        best_ratio = r
                        best_span = (s_i, e_i)
        if best_ratio >= 0.84:
            return best_span
        return None

    scenes = json.loads(json.dumps(job["scenes"]))
    cursor_idx = 0
    scene_token_ranges: dict[str, tuple[int, int]] = {}
    for s_idx, sc in enumerate(scenes):
        anchor = sc.get("anchorText", "")
        sp = find_phrase_span(anchor, cursor_idx)
        if sp is None and cursor_idx > 0:
            sp = find_phrase_span(anchor, max(0, cursor_idx - 6))
        if sp:
            scene_token_ranges[sc["id"]] = sp
            cursor_idx = sp[1] + 1
            sc["startSec"] = 0.0 if s_idx == 0 else round(max(0.1, aligned_gt[sp[0]]["start"] - 0.06), 3)

    for s_idx in range(len(scenes)):
        scenes[s_idx]["endSec"] = scenes[s_idx + 1]["startSec"] if s_idx < len(scenes) - 1 else total_dur_sec

    scene_by_id = {sc["id"]: sc for sc in scenes}
    headers = json.loads(json.dumps(job["headers"]))
    for h in headers:
        sid = h.get("sceneId")
        if sid and sid in scene_by_id:
            sc = scene_by_id[sid]
            t_range = scene_token_ranges.get(sid, (0, len(aligned_gt) - 1))
            h_start = sc["startSec"]
            h_end = sc["endSec"]
            if h.get("startAtPhrase"):
                sp = find_phrase_span(h["startAtPhrase"], t_range[0], t_range[1] + 1)
                if sp:
                    h_start = round(max(sc["startSec"], aligned_gt[sp[0]]["start"] - 0.05), 3)
            if h.get("splitAtPhrase"):
                sp = find_phrase_span(h["splitAtPhrase"], t_range[0], t_range[1] + 1)
                if sp:
                    h_end = round(min(sc["endSec"], aligned_gt[sp[0]]["start"] - 0.05), 3)
            h["startSec"] = h_start
            h["endSec"] = max(h_start + 0.35, h_end)

    replacements: dict[str, str] = job.get("tts", {}).get("captionDisplayReplacements", {})
    rep_specs = [
        ([norm_word(tok) for tok in src.replace("—", " ").replace("–", " ").split() if norm_word(tok)], dst)
        for src, dst in replacements.items()
    ]

    final_words: list[dict] = []
    i = 0
    while i < len(aligned_gt):
        matched_rep = False
        for src_norms, dst_text in rep_specs:
            k = len(src_norms)
            if k > 0 and i + k <= len(aligned_gt) and [aligned_gt[i + j]["norm"] for j in range(k)] == src_norms:
                trailing_punct = re.search(r"[.!?,]+$", aligned_gt[i + k - 1]["text"])
                raw_suf = trailing_punct.group(0) if trailing_punct else ""
                if ".com" in dst_text.lower() and raw_suf == ".":
                    raw_suf = ""
                suffix = raw_suf if raw_suf and not dst_text.endswith(raw_suf) else ""
                final_words.append(
                    {
                        "text": dst_text + suffix,
                        "startMs": int(round(aligned_gt[i]["start"] * 1000)),
                        "endMs": int(round(aligned_gt[i + k - 1]["end"] * 1000)),
                    }
                )
                i += k
                matched_rep = True
                break
        if not matched_rep:
            final_words.append(
                {
                    "text": aligned_gt[i]["text"],
                    "startMs": int(round(aligned_gt[i]["start"] * 1000)),
                    "endMs": int(round(aligned_gt[i]["end"] * 1000)),
                }
            )
            i += 1

    return scenes, headers, final_words, vo_end_sec, total_dur_sec


def mix_studio_master_audio(
    vo_wav: pathlib.Path,
    bgm_mp3: pathlib.Path,
    vo_end_sec: float,
    total_dur_sec: float,
    bgm_offset: float,
    out_master_wav: pathlib.Path,
) -> None:
    out_master_wav.parent.mkdir(parents=True, exist_ok=True)
    fade_out_st = max(0.5, total_dur_sec - 0.56)
    fc = (
        f"[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        f"highpass=f=85,volume=1.24[vo];"
        f"[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        f"equalizer=f=1850:t=q:w=1.1:g=-4.5,equalizer=f=3000:t=q:w=1.1:g=-3.5,"
        f"volume='if(lt(t,0.14),0.22,if(lt(t,{vo_end_sec:.2f}),0.125,0.25))':eval=frame,"
        f"afade=t=in:st=0:d=0.20,afade=t=out:st={fade_out_st:.2f}:d=0.55[bgm];"
        f"[vo][bgm]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,"
        f"alimiter=limit=0.95:attack=5:release=50[outa]"
    )
    run_cmd(
        [
            "ffmpeg",
            "-y",
            "-v",
            "warning",
            "-i",
            str(vo_wav),
            "-stream_loop",
            "-1",
            "-ss",
            f"{bgm_offset:.2f}",
            "-t",
            f"{total_dur_sec:.3f}",
            "-i",
            str(bgm_mp3),
            "-filter_complex",
            fc,
            "-map",
            "[outa]",
            "-t",
            f"{total_dur_sec:.3f}",
            "-c:a",
            "pcm_s16le",
            "-ar",
            "48000",
            "-ac",
            "2",
            str(out_master_wav),
        ]
    )


def source_key_for_url(url: str) -> str:
    m = re.search(r"(?:v=|youtu\.be/)([A-Za-z0-9_-]{11})", url)
    if m:
        return f"yt_{m.group(1)}"
    return "vid_" + hashlib.sha1(url.encode("utf-8")).hexdigest()[:12]


def resolve_raw_source_video(url: str, fallback_url: str | None, sources_cache: dict[str, tuple[pathlib.Path, dict]]) -> tuple[pathlib.Path, dict]:
    for cand_url in [u for u in (url, fallback_url) if u]:
        key = source_key_for_url(cand_url)
        if key in sources_cache:
            return sources_cache[key]

        staged_vids = STAGING_DIR / "videos"
        assembled_dir = WORK_DIR / "sources"
        assembled_dir.mkdir(parents=True, exist_ok=True)

        # Check pre-staged single file or chunked parts (.part00, .part01, ...)
        direct_matches = sorted(
            [p for p in staged_vids.glob(f"{key}.*") if not re.search(r"\.part\d+$", p.name)]
        ) if staged_vids.exists() else []
        part_matches = sorted(staged_vids.glob(f"{key}.*.part*")) if staged_vids.exists() else []

        target_file: pathlib.Path | None = None
        if direct_matches:
            target_file = direct_matches[0]
        elif part_matches:
            base_name = re.sub(r"\.part\d+$", "", part_matches[0].name)
            target_file = assembled_dir / base_name
            if not target_file.exists():
                log(f"Reassembling {len(part_matches)} chunks -> {target_file.name}...")
                with target_file.open("wb") as out_f:
                    for pm in part_matches:
                        out_f.write(pm.read_bytes())

        if target_file and target_file.exists() and target_file.stat().st_size > 50000:
            probe_json = subprocess.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "stream=width,height,r_frame_rate:format=duration",
                    "-of",
                    "json",
                    str(target_file),
                ],
                text=True,
            )
            pdata = json.loads(probe_json)
            st = pdata["streams"][0]
            dur = float(pdata.get("format", {}).get("duration") or 180.0)
            info = {"width": int(st["width"]), "height": int(st["height"]), "duration": dur}
            log(f"Verified staged source {target_file.name}: {info['width']}x{info['height']}, dur={dur:.2f}s")
            sources_cache[key] = (target_file, info)
            return target_file, info

    raise FileNotFoundError(f"Could not locate pre-staged video stream for {url}")


def render_speed_ramped_gameplay_clip(
    job_id: str,
    scene: dict,
    target_out_dur: float,
    raw_video_path: pathlib.Path,
    video_info: dict,
    feather_mask_png: pathlib.Path,
    out_mp4: pathlib.Path,
    enable_analog_glitch_fx: bool = False,
) -> tuple[dict, list[dict]]:
    src_w = video_info["width"]
    src_h = video_info["height"]
    src_total_dur = video_info["duration"]

    # Format v5.1 STRICT ZERO SLOW-MOTION RULE: ONLY 1.00x (natural real-time 60 FPS) to 1.32x MAX (gentle approach)!
    raw_phases = scene.get("speedRamp") or [
        {"phase": "approach", "share": 0.30, "speed": 1.24},
        {"phase": "realtime", "share": 0.70, "speed": 1.00},
    ]
    c_start = max(0.0, float(scene.get("clipStartSec", 0.0)))

    total_share = sum(float(p.get("share", 0.5)) for p in raw_phases) or 1.0
    phases_out = []
    d_outs = []
    d_srcs = []
    cursor_p = 0.0
    for p in raw_phases:
        sh = float(p.get("share", 0.5)) / total_share
        # Hard clamp strictly to [1.00x, 1.32x] — ZERO <1.00x slow-motion ever!
        spd = max(1.00, min(1.32, float(p.get("speed", 1.00))))
        d_o = target_out_dur * sh
        d_s = d_o * spd
        d_outs.append(d_o)
        d_srcs.append(d_s)
        is_brisk = spd >= 1.12
        raw_badge = re.sub(r"\b(0\.\d+X|SLOW[-\s]?MO(TION)?)\b", "", str(scene.get("speedBadge") or ""), flags=re.I).strip()
        lbl = f"{spd:.2f}".rstrip("0").rstrip(".") + "X APPROACH" if is_brisk else (raw_badge or "LIVE IN-GAME • 60 FPS")
        phases_out.append(
            {
                "startProgress": round(cursor_p, 4),
                "endProgress": round(min(1.0, cursor_p + sh), 4),
                "speed": round(spd, 2),
                "label": lbl,
            }
        )
        cursor_p += sh

    total_src_needed = sum(d_srcs)
    win_start = c_start
    if win_start + total_src_needed > src_total_dur - 0.08:
        win_start = max(0.0, src_total_dur - total_src_needed - 0.08)

    # Compute watermark-free & HUD-free crop box
    vc = scene.get("videoCrop") or {}
    left_r = max(0.0, min(0.45, float(vc.get("left", 0.08))))
    right_r = max(left_r + 0.35, min(1.0, float(vc.get("right", 0.96))))
    top_r = max(0.0, min(0.35, float(vc.get("top", 0.04))))
    bot_r = max(top_r + 0.40, min(1.0, float(vc.get("bottom", 0.92))))
    zoom = max(1.0, min(1.45, float(vc.get("zoom", 1.14))))
    fx = max(0.15, min(0.85, float(vc.get("focusX", 0.5))))
    fy = max(0.15, min(0.85, float(vc.get("focusY", 0.5))))

    base_x0 = src_w * left_r
    base_y0 = src_h * top_r
    base_w = src_w * (right_r - left_r)
    base_h = src_h * (bot_r - top_r)

    eff_zoom = max(1.0, zoom * 0.96)
    crop_w = max(320, int(round(base_w / eff_zoom)) & ~1)
    crop_h = max(240, int(round(base_h / eff_zoom)) & ~1)
    cx_px = base_x0 + fx * base_w
    cy_px = base_y0 + fy * base_h
    crop_x = int(round(max(base_x0, min(base_x0 + base_w - crop_w, cx_px - 0.5 * crop_w)))) & ~1
    crop_y = int(round(max(base_y0, min(base_y0 + base_h - crop_h, cy_px - 0.5 * crop_h)))) & ~1

    # Build 1.00x-1.32x real-time / brisk approach filtergraph
    n_ph = len(d_srcs)
    hero_h = 1020
    hero_top = 370
    if n_ph == 1:
        pts_mult = 1.0 / phases_out[0]["speed"]
        ramped_chain = (
            f"[0:v]crop={crop_w}:{crop_h}:{crop_x}:{crop_y},"
            f"trim=start=0:end={d_srcs[0]:.4f},setpts={pts_mult:.5f}*(PTS-STARTPTS),"
        )
    else:
        split_labels = "".join(f"[v_in_{i}]" for i in range(n_ph))
        seg_filters = []
        t_cur = 0.0
        for i in range(n_ph):
            t_next = t_cur + d_srcs[i]
            pts_mult = 1.0 / phases_out[i]["speed"]
            seg_filters.append(
                f"[v_in_{i}]trim=start={t_cur:.4f}:end={t_next:.4f},setpts={pts_mult:.5f}*(PTS-STARTPTS)[seg_{i}]"
            )
            t_cur = t_next
        concat_ins = "".join(f"[seg_{i}]" for i in range(n_ph))
        ramped_chain = (
            f"[0:v]crop={crop_w}:{crop_h}:{crop_x}:{crop_y},split={n_ph}{split_labels};"
            + ";".join(seg_filters)
            + f";{concat_ins}concat=n={n_ph}:v=1:a=0,"
        )

    glitch_fg_chain = (
        ",noise=c0s=13:c1s=7:allf=t+u,format=gbrp,"
        "rgbashift=rh=8:bh=-8:rv=3:enable='lt(t,0.22)+lt(mod(t,1.45),0.13)'"
        if enable_analog_glitch_fx
        else ""
    )
    glitch_bg_chain = ",noise=c0s=8:c1s=4:allf=t+u" if enable_analog_glitch_fx else ""

    fc = (
        ramped_chain
        + f"fps=60,split=2[bg_src][fg_src];"
        f"[bg_src]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,"
        f"crop=1080:1920,boxblur=24:3,eq=brightness=-0.22:contrast=1.10:saturation=1.20{glitch_bg_chain}[bg];"
        f"[fg_src]scale=1080:{hero_h}:force_original_aspect_ratio=increase:flags=lanczos,"
        f"crop=1080:{hero_h},eq=contrast=1.06:saturation=1.14,unsharp=3:3:0.55{glitch_fg_chain},format=rgb24[fg_rgb];"
        f"[1:v]format=gray[amask];"
        f"[fg_rgb][amask]alphamerge[fg_rgba];"
        f"[bg][fg_rgba]overlay=0:{hero_top}:format=auto,fps=60,trim=duration={target_out_dur:.3f},setpts=PTS-STARTPTS[vout]"
    )

    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    log(
        f"[{job_id}:{scene['id']}] Speed-ramping {raw_video_path.name} [{win_start:.2f}s..{win_start + total_src_needed:.2f}s] -> {target_out_dur:.2f}s @ 60fps..."
    )
    run_cmd(
        [
            "ffmpeg",
            "-y",
            "-v",
            "warning",
            "-ss",
            f"{win_start:.3f}",
            "-t",
            f"{total_src_needed + 0.35:.3f}",
            "-i",
            str(raw_video_path),
            "-loop",
            "1",
            "-t",
            f"{target_out_dur + 0.35:.3f}",
            "-i",
            str(feather_mask_png),
            "-an",
            "-filter_complex",
            fc,
            "-map",
            "[vout]",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "19",
            "-maxrate",
            "14M",
            "-bufsize",
            "28M",
            "-g",
            "15",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(out_mp4),
        ]
    )

    hero_rect = {"left": 0, "top": hero_top, "width": 1080, "height": hero_h}
    return hero_rect, phases_out


def main() -> None:
    t_all = time.time()
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    ensure_fonts_and_brand()

    feather_mask_png = WORK_DIR / "hero_feather_1080x1020.png"
    build_grayscale_feather_png(1080, 1020, 68, feather_mask_png)

    only_job = None
    if "--job-id" in sys.argv:
        j_idx = sys.argv.index("--job-id")
        if j_idx + 1 < len(sys.argv):
            only_job = sys.argv[j_idx + 1].strip()

    jobs_dir_rel = "video-v4/jobs/trials-v5"
    if "--jobs-dir" in sys.argv:
        d_idx = sys.argv.index("--jobs-dir")
        if d_idx + 1 < len(sys.argv):
            jobs_dir_rel = sys.argv[d_idx + 1].strip()

    jobs_dir = REPO_ROOT / jobs_dir_rel
    job_paths = sorted(jobs_dir.glob("*.json"))
    if only_job:
        job_paths = [p for p in job_paths if p.stem == only_job]
    if not job_paths:
        raise RuntimeError(f"No matching *.json job files found in {jobs_dir} (filter={only_job})")
    log(f"Found {len(job_paths)} Format v5 Trial jobs: {[p.name for p in job_paths]}")

    asr = load_whisper_asr()
    sources_cache: dict[str, tuple[pathlib.Path, dict]] = {}
    bgm_mp3 = REPO_ROOT / "youtube-kit" / "assets" / "vicecity_bgm_master.mp3"
    if not bgm_mp3.exists():
        raise FileNotFoundError(f"Missing BGM master at {bgm_mp3}")

    prepared_jobs: list[dict] = []
    map3d_tasks: list[dict] = []

    # Stage 1: Whisper Forced Alignment + Audio Master + Speed-Ramped 60 FPS Gameplay Clips
    for jp in job_paths:
        job = json.loads(jp.read_text(encoding="utf-8"))
        job_id = job["jobId"]
        j_work = WORK_DIR / job_id
        j_work.mkdir(parents=True, exist_ok=True)
        j_pub_rel = f"staged/{job_id}"
        j_pub_dir = PUBLIC_DIR / j_pub_rel
        j_pub_dir.mkdir(parents=True, exist_ok=True)

        vo_wav = j_work / "vo.wav"
        vo_end_sec, total_dur_sec = prepare_orus_vo_wav(job_id, vo_wav)
        scenes, headers, words, vo_end_sec, total_dur_sec = align_words_and_cues(
            vo_wav, asr, job, total_dur_sec
        )

        master_wav = j_work / "master_48k.wav"
        bgm_offset = float(job.get("audio", {}).get("bgmStartOffsetSec", 18.0))
        mix_studio_master_audio(vo_wav, bgm_mp3, vo_end_sec, total_dur_sec, bgm_offset, master_wav)

        pins_by_id = {p["id"]: p for p in job.get("pins", [])}
        enable_glitch = bool(job.get("enableAnalogGlitchFx", False))

        for idx, sc in enumerate(scenes):
            next_sc = scenes[idx + 1] if idx + 1 < len(scenes) else None
            wipe_pad = 0.24 if (next_sc and next_sc.get("wipeFromPrev", True)) else 0.05
            scene_dur = max(0.8, (sc["endSec"] - sc["startSec"]) + wipe_pad)

            if sc["mode"] == "gameplay":
                raw_vid, v_info = resolve_raw_source_video(
                    sc["sourceVideoUrl"],
                    sc.get("fallbackVideoUrl"),
                    sources_cache,
                )
                clip_rel = f"{j_pub_rel}/clip_{sc['id']}.mp4"
                hero_rect, ramp_phases = render_speed_ramped_gameplay_clip(
                    job_id=job_id,
                    scene=sc,
                    target_out_dur=scene_dur,
                    raw_video_path=raw_vid,
                    video_info=v_info,
                    feather_mask_png=feather_mask_png,
                    out_mp4=PUBLIC_DIR / clip_rel,
                    enable_analog_glitch_fx=enable_glitch,
                )
                sc["videoSrc"] = clip_rel
                sc["videoHeroRect"] = hero_rect
                sc["speedRampPhases"] = ramp_phases

            elif sc["mode"] in ("map3d", "finale") and sc.get("studioUrl"):
                map_rel = f"{j_pub_rel}/map3d_{sc['id']}.mp4"
                track_json = j_work / f"track_{sc['id']}.json"
                active_pin = pins_by_id.get(sc.get("activePinId", ""))
                sc["videoSrc"] = map_rel
                map3d_tasks.append(
                    {
                        "jobId": job_id,
                        "sceneId": sc["id"],
                        "mode": sc["mode"],
                        "studioUrl": sc["studioUrl"],
                        "durationSec": round(scene_dur, 3),
                        "routeWaypoints": sc.get("routeWaypoints") or [],
                        "routeColor": sc.get("routeColor") or "#FF2E7E",
                        "elevationOffset60": float(sc.get("elevationOffset60") or 0.0),
                        "pinElevationOffset60": float(sc["pinElevationOffset60"]) if sc.get("pinElevationOffset60") is not None else float(sc.get("elevationOffset60") or 0.0),
                        "pin": active_pin,
                        "outMp4Path": str(PUBLIC_DIR / map_rel),
                        "outTrackJsonPath": str(track_json),
                    }
                )

        prepared_jobs.append(
            {
                "job": job,
                "jobId": job_id,
                "totalDurSec": total_dur_sec,
                "scenes": scenes,
                "headers": headers,
                "words": words,
                "masterWav": master_wav,
                "workDir": j_work,
            }
        )

    # Stage 2: Warm-Session Live vicecitykey.com 16K 3D Clean-Feed Capture (ALL map3d + finale scenes in 1 session!)
    if map3d_tasks:
        tasks_manifest = WORK_DIR / "map3d_tasks.json"
        tasks_manifest.write_text(json.dumps(map3d_tasks, indent=2), encoding="utf-8")
        log(f"Recording {len(map3d_tasks)} live vicecitykey.com 3D flights at true native 60 FPS...")
        for rec_attempt in range(1, 3):
            try:
                run_cmd(
                    ["node", str(REPO_ROOT / "scripts" / "cloud" / "record_vckey_3d.mjs"), str(tasks_manifest)],
                    cwd=REPO_ROOT,
                    timeout=6000,
                )
                break
            except subprocess.CalledProcessError as exc:
                if rec_attempt < 2:
                    log(f"record_vckey_3d.mjs transient exit ({exc.returncode}); retrying once in 6s...")
                    time.sleep(6)
                    continue
                raise

    # Stage 3: Attach 3D pin screen tracks + Build Remotion Batch Manifest
    remotion_batch: list[dict] = []
    report_items: list[dict] = []

    for pj in prepared_jobs:
        job = pj["job"]
        job_id = pj["jobId"]
        j_work = pj["workDir"]
        scenes = pj["scenes"]
        scene_by_id = {s["id"]: s for s in scenes}

        for sc in scenes:
            track_p = j_work / f"track_{sc['id']}.json"
            if track_p.exists():
                sc["pinScreenTrack"] = json.loads(track_p.read_text(encoding="utf-8"))

        domain_txt = (
            job.get("brandBadge", {}).get("persistentDomainText")
            or "VICECITYKEY.COM"
        )
        props = {
            "jobId": job_id,
            "durationSec": pj["totalDurSec"],
            "audioSrc": "",
            "logoSrc": "brand/vckey-key-logo.png",
            "websiteDomain": domain_txt,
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
            "headers": pj["headers"],
            "words": pj["words"],
            "enableAnalogGlitchFx": bool(job.get("enableAnalogGlitchFx", False)),
            "showSafeZoneDebug": False,
        }
        props_path = j_work / f"{job_id}_props.json"
        props_path.write_text(json.dumps(props, indent=2), encoding="utf-8")

        qc_out_dir = OUT_DIR / "qc" / job_id
        qc_out_dir.mkdir(parents=True, exist_ok=True)
        qc_specs = []
        for q in job.get("qcStills", []):
            target_sc = scene_by_id.get(q.get("sceneId", ""), scenes[0])
            t_sec = min(
                target_sc["endSec"] - 0.12,
                target_sc["startSec"] + float(q.get("offsetSec", 1.0)),
            )
            frame_num = max(0, int(round(t_sec * 60)))
            qc_specs.append(
                {
                    "frame": frame_num,
                    "outPath": str(qc_out_dir / q["name"]),
                }
            )

        cover_9x16_copy = None
        cover_16x9_spec = None
        cover_meta = job.get("coverMeta") or {}
        if cover_meta:
            covers_dir = OUT_DIR / "covers"
            covers_dir.mkdir(parents=True, exist_ok=True)
            hook_qc = next((q for q in qc_specs if q["outPath"].endswith("qc_hook_clue_active.png")), None)
            if hook_qc:
                cover_9x16_copy = {
                    "srcQcPath": hook_qc["outPath"],
                    "outPath": str(covers_dir / f"{job_id}_cover_9x16.png"),
                }

            j_pub_rel = f"staged/{job_id}"
            j_pub_dir = PUBLIC_DIR / j_pub_rel
            hero_sc = scene_by_id.get(cover_meta.get("heroSceneId", ""), scenes[0])
            map_sc = scene_by_id.get(
                cover_meta.get("mapSceneId", ""),
                next((s for s in scenes if s.get("mode") == "map3d"), scenes[-1]),
            )
            hero_img_rel = ""
            map_img_rel = ""

            if hero_sc.get("videoSrc") and (PUBLIC_DIR / hero_sc["videoSrc"]).exists():
                t_clip = min(
                    max(0.25, (hero_sc["endSec"] - hero_sc["startSec"]) - 0.25),
                    max(0.3, float(cover_meta.get("heroOffsetSec", 1.15))),
                )
                h_rect = hero_sc.get("videoHeroRect") or {"top": 404, "height": 1020}
                h_top = int(h_rect.get("top", 404))
                h_h = int(h_rect.get("height", 1020))
                hero_png = j_pub_dir / "cover_hero_src.png"
                run_cmd(
                    [
                        "ffmpeg", "-y", "-ss", f"{t_clip:.3f}", "-i", str(PUBLIC_DIR / hero_sc["videoSrc"]),
                        "-vf", f"crop=1080:{h_h}:0:{h_top}",
                        "-frames:v", "1", "-q:v", "2", str(hero_png),
                    ],
                    timeout=120,
                )
                hero_img_rel = f"{j_pub_rel}/cover_hero_src.png"
            elif hero_sc.get("mode") == "gameplay" and hero_sc.get("sourceVideoUrl"):
                raw_hero_vid, _ = resolve_raw_source_video(
                    hero_sc["sourceVideoUrl"], hero_sc.get("fallbackVideoUrl"), sources_cache
                )
                t_raw = float(hero_sc.get("clipStartSec", 0.0)) + min(
                    2.5, max(0.3, float(cover_meta.get("heroOffsetSec", 1.2)))
                )
                hero_png = j_pub_dir / "cover_hero_src.png"
                run_cmd(
                    [
                        "ffmpeg", "-y", "-ss", f"{t_raw:.3f}", "-i", str(raw_hero_vid),
                        "-frames:v", "1", "-q:v", "2", str(hero_png),
                    ],
                    timeout=120,
                )
                hero_img_rel = f"{j_pub_rel}/cover_hero_src.png"

            if map_sc.get("videoSrc") and (PUBLIC_DIR / map_sc["videoSrc"]).exists():
                t_map = min(
                    max(0.5, (map_sc["endSec"] - map_sc["startSec"]) - 0.35),
                    float(cover_meta.get("mapOffsetSec", 3.2)),
                )
                map_png = j_pub_dir / "cover_map3d_src.png"
                run_cmd(
                    [
                        "ffmpeg", "-y", "-ss", f"{t_map:.3f}", "-i", str(PUBLIC_DIR / map_sc["videoSrc"]),
                        "-frames:v", "1", "-q:v", "2", str(map_png),
                    ],
                    timeout=120,
                )
                map_img_rel = f"{j_pub_rel}/cover_map3d_src.png"

            if hero_img_rel and map_img_rel:
                cover_16x9_spec = {
                    "outPath": str(covers_dir / f"{job_id}_cover_16x9.png"),
                    "props": {
                        "jobId": job_id,
                        "heroImgSrc": hero_img_rel,
                        "map3dImgSrc": map_img_rel,
                        "logoSrc": "brand/vckey-key-logo.png",
                        "accentColor": cover_meta.get("accentColor", "#FACC15"),
                        "headlineLine1": cover_meta.get("headlineLine1", "GTA 6 SECRET"),
                        "headlineLine2": cover_meta.get("headlineLine2", "16K 3D MAP PIN!"),
                        "pillText": cover_meta.get("pillText", "VICECITYKEY.COM"),
                    },
                }

        final_mp4 = OUT_DIR / job.get("outputFile", f"{job_id}.mp4")
        remotion_batch.append(
            {
                "propsPath": str(props_path),
                "outMp4Path": str(j_work / f"{job_id}_video_only.mp4"),
                "masterWavPath": str(pj["masterWav"]),
                "finalMp4Path": str(final_mp4),
                "qcSpecs": qc_specs,
                **({"cover9x16Copy": cover_9x16_copy} if cover_9x16_copy else {}),
                **({"cover16x9Spec": cover_16x9_spec} if cover_16x9_spec else {}),
            }
        )
        report_items.append(
            {
                "jobId": job_id,
                "outputFile": final_mp4.name,
                "durationSec": pj["totalDurSec"],
                "sceneCount": len(scenes),
                "wordCount": len(pj["words"]),
            }
        )

    batch_manifest = WORK_DIR / "remotion_v5_batch.json"
    batch_manifest.write_text(json.dumps(remotion_batch, indent=2), encoding="utf-8")

    log(f"Launching single-bundle 60 FPS Remotion render for {len(remotion_batch)} Format v5 Trial Shorts...")
    run_cmd(
        ["node", "render-cloud.mjs", "--batch", str(batch_manifest)],
        cwd=VIDEO_V4_DIR,
        env={"REMOTION_CHROME_MODE": "headless-shell"},
        timeout=4800,
    )

    report_name = f"v5_render_report_{only_job}.json" if only_job else "v5_render_report.json"
    (OUT_DIR / report_name).write_text(
        json.dumps(
            {
                "completedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "elapsedSec": round(time.time() - t_all, 1),
                "jobs": report_items,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    log(f"ALL {len(remotion_batch)} FORMAT V5 TRIAL SHORTS RENDERED SUCCESSFULLY in {time.time() - t_all:.1f}s!")


if __name__ == "__main__":
    main()
