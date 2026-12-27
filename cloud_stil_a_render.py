#!/usr/bin/env python3
import json, math, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

OUT_ROOT = Path("out-posts")
ANTON_PATH = "fonts/Anton-Regular.ttf"
INTER_PATH = "fonts/Inter-Bold.ttf"
FALLBACK_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
LOGO_FILE = "vckey-key-logo.png"

def f_disp(sz):
    for p in (ANTON_PATH, FALLBACK_BOLD):
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

def f_ui(sz):
    for p in (INTER_PATH, FALLBACK_BOLD):
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

def fit_disp(text, start_sz, max_w):
    sz = start_sz
    while sz >= 20:
        f = f_disp(sz)
        bb = f.getbbox(text)
        if (bb[2] - bb[0]) <= max_w: return f
        sz -= 2
    return f_disp(20)

def fit_ui(text, start_sz, max_w):
    sz = start_sz
    while sz >= 11:
        f = f_ui(sz)
        bb = f.getbbox(text)
        if (bb[2] - bb[0]) <= max_w: return f
        sz -= 1
    return f_ui(11)

def hdr_grade(img, is_studio=False):
    if is_studio:
        out = ImageEnhance.Color(img).enhance(1.12)
        out = ImageEnhance.Contrast(out).enhance(1.06)
        return ImageEnhance.Sharpness(out).enhance(1.24)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    lum = float(arr.mean() * 255.0)
    gamma = 1.16 if lum < 60.0 else (1.06 if lum < 105.0 else 1.02)
    arr = np.power(np.clip(arr, 0.0, 1.0), 1.0 / gamma)
    out = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), "RGB")
    out = ImageEnhance.Color(out).enhance(1.18)
    out = ImageEnhance.Contrast(out).enhance(1.12)
    return ImageEnhance.Sharpness(out).enhance(1.28)

def smart_cover_hero(img, tw, th):
    sw, sh = img.size
    if (sw, sh) == (832, 468):
        sc = max(tw / float(sw), th / float(sh))
        nw, nh = int(round(sw * sc)), int(round(sh * sc))
        rs = img.resize((nw, nh), Image.Resampling.LANCZOS)
        l = int(round(max(0, nw - tw) * 0.50)); t = int(round(max(0, nh - th) * 0.52))
        return rs.crop((l, t, l + tw, t + th)), True
    img = img.crop((int(sw * 0.04), int(sh * 0.03), int(sw * 0.96), int(sh * 0.89)))
    sw, sh = img.size
    sc = max(tw / float(sw), th / float(sh))
    nw, nh = int(round(sw * sc)), int(round(sh * sc))
    rs = img.resize((nw, nh), Image.Resampling.LANCZOS)
    l = int(round(max(0, nw - tw) * 0.52)); t = int(round(max(0, nh - th) * 0.46))
    return rs.crop((l, t, l + tw, t + th)), False

def draw_brand_lockup(canvas, x, y, scale=0.82):
    d = ImageDraw.Draw(canvas)
    bw, bh = int(248 * scale), int(64 * scale)
    d.rounded_rectangle([x, y, x + bw, y + bh], radius=int(15 * scale), fill=(8, 12, 24, 232), outline=(255, 255, 255, 72), width=2)
    if os.path.exists(LOGO_FILE):
        lg = Image.open(LOGO_FILE).convert("RGBA")
        lsz = int(40 * scale)
        lg = lg.resize((lsz, lsz), Image.Resampling.LANCZOS)
        canvas.alpha_composite(lg, (x + int(11 * scale), y + (bh - lsz) // 2))
    tx = x + int(61 * scale)
    fb = f_disp(int(27 * scale))
    cx = tx
    for word, col in [("VICE", (255,255,255,255)), ("CITY", (56,239,255,255)), ("KEY", (255,46,126,255))]:
        d.text((cx, y + int(6 * scale)), word, font=fb, fill=col)
        bb = fb.getbbox(word); cx += (bb[2] - bb[0]) + 1
    d.text((tx, y + int(41 * scale)), "16K 3D GTA 6 MAP", font=f_ui(int(11 * scale)), fill=(195,212,238,240))
    py = y + bh + int(5 * scale); ph = int(28 * scale)
    d.rounded_rectangle([x, py, x + bw, py + ph], radius=int(9 * scale), fill=(7, 15, 30, 244), outline=(56,239,255,220), width=2)
    dr = max(3, int(4 * scale))
    d.ellipse([x + int(14 * scale) - dr, py + ph // 2 - dr, x + int(14 * scale) + dr, py + ph // 2 + dr], fill=(255,46,126,255))
    fd = f_ui(int(14 * scale)); dbb = fd.getbbox("VICECITYKEY.COM")
    d.text((x + int(27 * scale), py + (ph - (dbb[3] - dbb[1])) // 2 - dbb[1]), "VICECITYKEY.COM", font=fd, fill=(56,239,255,255))

def draw_glow_pill(canvas, cx, cy, text, accent, font_sz=18, pad_x=22, h=44, use_disp=False, dot=True, right_edge=None):
    f = fit_disp(text, font_sz, 900) if use_disp else fit_ui(text, font_sz, 900)
    bb = f.getbbox(text); tw, th = bb[2] - bb[0], bb[3] - bb[1]
    pw = tw + pad_x * 2 + (18 if dot else 0)
    if right_edge is not None: cx = right_edge - pw // 2
    x0, y0 = cx - pw // 2, cy - h // 2
    gl = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(gl).rounded_rectangle([x0 - 4, y0 - 4, x0 + pw + 4, y0 + h + 4], radius=h // 2, fill=(*accent, 130))
    canvas.alpha_composite(gl.filter(ImageFilter.GaussianBlur(7)))
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle([x0, y0, x0 + pw, y0 + h], radius=h // 2, fill=(7, 11, 22, 246), outline=(*accent, 255), width=3)
    if dot:
        dr = 5 if h >= 42 else 4; dcx = x0 + pad_x - 2
        d.ellipse([dcx - dr, cy - dr, dcx + dr, cy + dr], fill=(*accent, 255))
        tx = x0 + pad_x + 12 - bb[0]
    else:
        tx = cx - tw // 2 - bb[0]
    d.text((tx, y0 + (h - th) // 2 - bb[1]), text, font=f, fill=(255, 255, 255, 255))
    return pw

def draw_postit_note(canvas, x, y, title, lines, tilt_deg=-3.2):
    nw, nh = 266, 178
    card = Image.new("RGBA", (nw + 36, nh + 42), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card); ox, oy = 18, 20
    cd.rounded_rectangle([ox + 7, oy + 9, ox + nw + 7, oy + nh + 9], radius=12, fill=(6, 9, 18, 225))
    cd.rounded_rectangle([ox, oy, ox + nw, oy + nh], radius=12, fill=(250, 222, 62, 255), outline=(12, 16, 28, 255), width=4)
    cd.rounded_rectangle([ox + nw // 2 - 44, oy - 11, ox + nw // 2 + 44, oy + 12], radius=4, fill=(240, 246, 255, 175), outline=(255, 255, 255, 200), width=1)
    ft = fit_disp(title, 22, nw - 28)
    cd.text((ox + 15, oy + 13), title, font=ft, fill=(11, 15, 25, 255))
    cd.line([(ox + 15, oy + 42), (ox + nw - 15, oy + 42)], fill=(11, 15, 25, 220), width=2)
    cy = oy + 52
    for idx, ln in enumerate(lines[:3], start=1):
        cd.rounded_rectangle([ox + 14, cy, ox + 36, cy + 22], radius=5, fill=(11, 15, 25, 255))
        fn = f_ui(13); nb = fn.getbbox(str(idx))
        cd.text((ox + 25 - (nb[2] - nb[0]) // 2 - nb[0], cy + 4 - nb[1]), str(idx), font=fn, fill=(250, 222, 62, 255))
        fl = fit_ui(ln, 14, nw - 58)
        cd.text((ox + 43, cy + 3), ln, font=fl, fill=(11, 15, 25, 255))
        cy += 38
    rot = card.rotate(tilt_deg, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(rot, (x, y))

def draw_pink_target_arrow(canvas):
    W, H = canvas.size
    x1, y1, x2, y2 = 865, 268, 650, 336
    ang = math.atan2(y2 - y1, x2 - x1)
    lx, ly = x2 - 34 * math.cos(ang - 0.54), y2 - 34 * math.sin(ang - 0.54)
    rx, ry = x2 - 34 * math.cos(ang + 0.54), y2 - 34 * math.sin(ang + 0.54)
    se = (int(x2 - 16 * math.cos(ang)), int(y2 - 16 * math.sin(ang)))
    rg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rgd = ImageDraw.Draw(rg)
    rgd.line([(x1, y1), se], fill=(255, 46, 126, 200), width=18)
    rgd.polygon([(x2, y2), (lx, ly), (rx, ry)], fill=(255, 46, 126, 210))
    canvas.alpha_composite(rg.filter(ImageFilter.GaussianBlur(7)))
    d = ImageDraw.Draw(canvas)
    d.line([(x1, y1), se], fill=(5, 8, 16, 255), width=16)
    d.polygon([(x2, y2), (lx, ly), (rx, ry)], fill=(5, 8, 16, 255))
    d.line([(x1, y1), se], fill=(255, 46, 126, 255), width=9)
    d.polygon([(x2, y2), (lx, ly), (rx, ry)], fill=(255, 46, 126, 255))
    d.line([(x1, y1), se], fill=(255, 255, 255, 235), width=3)

def draw_compact_neon_reticle(canvas, px, py, label_text, accent):
    W, H = canvas.size; cx, cy = int(round(px)), int(round(py))
    sec = (56, 239, 255) if accent == (255, 46, 126) else (255, 46, 126)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow); beam_h = 84
    for dy in range(beam_h):
        t = dy / float(beam_h)
        gd.line([(cx - 4, cy - dy), (cx + 4, cy - dy)], fill=(*accent, int(175 * ((1.0 - t) ** 1.5))))
    gd.ellipse([cx - 28, cy - 28, cx + 28, cy + 28], outline=(*accent, 165), width=6)
    gd.ellipse([cx - 14, cy - 14, cx + 14, cy + 14], outline=(*accent, 200), width=5)
    for x1, y1, x2, y2 in [(-37,0,-18,0),(18,0,37,0),(0,-37,0,-18),(0,18,0,37)]:
        gd.line([(cx+x1, cy+y1), (cx+x2, cy+y2)], fill=(*accent, 185), width=6)
    canvas.alpha_composite(glow.filter(ImageFilter.GaussianBlur(5)))
    over = Image.new("RGBA", (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(over)
    for dy in range(beam_h):
        t = dy / float(beam_h)
        od.line([(cx - 2, cy - dy), (cx + 2, cy - dy)], fill=(*accent, int(195 * ((1.0 - t) ** 1.35))))
        if dy <= int(beam_h * 0.82): od.point((cx, cy - dy), fill=(255, 255, 255, int(205 * ((1.0 - t) ** 1.6))))
    od.ellipse([cx - 39, cy - 39, cx + 39, cy + 39], outline=(*sec, 125), width=2)
    for sd, ed in [(18,92),(120,162),(198,272),(300,342)]:
        od.arc([cx-28, cy-28, cx+28, cy+28], start=sd, end=ed, fill=(*accent, 250), width=3)
        od.arc([cx-28, cy-28, cx+28, cy+28], start=sd+4, end=ed-4, fill=(255,255,255,220), width=1)
    od.ellipse([cx-14, cy-14, cx+14, cy+14], outline=(*accent, 250), width=3)
    for x1, y1, x2, y2 in [(-37,0,-18,0),(18,0,37,0),(0,-37,0,-18),(0,18,0,37)]:
        od.line([(cx+x1, cy+y1), (cx+x2, cy+y2)], fill=(*accent, 255), width=4)
        od.line([(cx+x1, cy+y1), (cx+x2, cy+y2)], fill=(255, 255, 255, 245), width=1)
    canvas.alpha_composite(over)
    lbl_cy = max(634, cy - beam_h - 20); lbl_cx = max(210, min(W - 210, cx))
    draw_glow_pill(canvas, lbl_cx, lbl_cy, label_text.upper(), accent, font_sz=15, pad_x=18, h=32, dot=True)

def draw_glow_headline(canvas, cx, y, text, font, fill_rgb, glow_rgb, stroke_w=8):
    bb = font.getbbox(text); tw, th = bb[2] - bb[0], bb[3] - bb[1]
    x = int(round(cx - tw / 2 - bb[0])); dy = int(round(y - bb[1]))
    gl = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(gl).text((x, dy), text, font=font, fill=(*glow_rgb, 150), stroke_width=stroke_w + 4, stroke_fill=(*glow_rgb, 115))
    canvas.alpha_composite(gl.filter(ImageFilter.GaussianBlur(10)))
    d = ImageDraw.Draw(canvas)
    d.text((x, dy + 6), text, font=font, fill=(0, 0, 0, 235), stroke_width=stroke_w + 2, stroke_fill=(0, 0, 0, 235))
    d.text((x, dy), text, font=font, fill=(*fill_rgb, 255), stroke_width=stroke_w, stroke_fill=(6, 9, 18, 255))
    return th

def render_slide(post, sl, idx, total, proj_pt):
    W, H = 1080, 1080
    accent = tuple(post["accentRgb"])
    glow = tuple(post["glowRgb"])
    y_l, y_r = 562, 526

    canvas = Image.new("RGBA", (W, H), (6, 9, 18, 255))
    if sl["kind"] == "checklist8":
        # Top Half: Crisp 3-panel real in-game HD collage!
        cols = sl["collageRels"]
        pw = W // 3
        for ci, rel in enumerate(cols[:3]):
            im = Image.open(rel).convert("RGB")
            tile, is_st = smart_cover_hero(im, pw + 2, 575)
            tile = hdr_grade(tile, is_studio=is_st)
            canvas.paste(tile.convert("RGBA"), (ci * pw, 0))
        d_sep = ImageDraw.Draw(canvas)
        for ci in (1, 2):
            d_sep.line([(ci * pw, 0), (ci * pw, 575)], fill=(*accent, 230), width=4)
    else:
        hero_raw = Image.open(sl["localImageRel"]).convert("RGB")
        hero_c, is_st = smart_cover_hero(hero_raw, W, 575)
        canvas.paste(hdr_grade(hero_c, is_studio=is_st).convert("RGBA"), (0, 0))

    map_raw = Image.open(Path("maps_32") / f"{sl['slideKey']}.png").convert("RGB")
    if map_raw.size != (1080, 720):
        map_raw = map_raw.resize((1080, 720), Image.Resampling.LANCZOS)
    map_img = ImageEnhance.Sharpness(ImageEnhance.Contrast(map_raw).enhance(1.10)).enhance(1.22)

    map_y_off = 440
    map_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    map_layer.paste(map_img.convert("RGBA"), (0, map_y_off))
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).polygon([(0, y_l), (W, y_r), (W, H), (0, H)], fill=255)
    canvas = Image.composite(map_layer, canvas, mask)

    vig = Image.new("RGBA", (W, H), (0, 0, 0, 0)); vd = ImageDraw.Draw(vig)
    top_h = 260 if sl["kind"] == "checklist8" else 135
    for y in range(top_h):
        t = 1.0 - y / float(top_h)
        vd.line([(0, y), (W, y)], fill=(5, 8, 16, int((225 if sl["kind"] == "checklist8" else 135) * (t ** 1.4))))
    for y in range(950, H):
        t = (y - 950) / float(H - 950)
        vd.line([(0, y), (W, y)], fill=(5, 8, 16, int(195 * (t ** 1.3))))
    canvas.alpha_composite(vig)

    # Center subtle watermark
    wm = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fwm = f_ui(21); wm_txt = "v i c e c i t y k e y . c o m"; wbb = fwm.getbbox(wm_txt)
    ImageDraw.Draw(wm).text((540 - (wbb[2] - wbb[0]) // 2 - wbb[0], 492), wm_txt, font=fwm, fill=(255, 255, 255, 36))
    canvas.alpha_composite(wm)

    if sl["kind"] == "pin":
        draw_pink_target_arrow(canvas)
        pin_cx = float(proj_pt[0]) if proj_pt else 540.0
        pin_cy = float(map_y_off + (proj_pt[1] if proj_pt else 360.0))
        pin_lbl = f"{sl['pinShort']} • GPS {int(round(sl['coordX']))}, {int(round(sl['coordY']))}"
        draw_compact_neon_reticle(canvas, pin_cx, pin_cy, pin_lbl, accent)

    # Diagonal neon laser divider
    dg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(dg).line([(0, y_l), (W, y_r)], fill=(*accent, 220), width=15)
    canvas.alpha_composite(dg.filter(ImageFilter.GaussianBlur(7)))
    d = ImageDraw.Draw(canvas)
    d.line([(0, y_l), (W, y_r)], fill=(*accent, 255), width=5)
    d.line([(0, y_l), (W, y_r)], fill=(255, 255, 255, 245), width=2)

    # Persistent Top-Left Brand Lockup + VICECITYKEY.COM
    draw_brand_lockup(canvas, 22, 16, scale=0.82)

    # Top-Right Counter + Subscribe/Save
    cnt_txt = f"#{idx} OF {total} • SWIPE >>" if idx < total else f"#{idx} OF {total} • SAVE POST"
    draw_glow_pill(canvas, 900, 36, cnt_txt, (56, 239, 255), font_sz=15, pad_x=16, h=36, right_edge=1058)
    draw_glow_pill(canvas, 900, 80, "SUBSCRIBE + SAVE", (255, 46, 126), font_sz=14, pad_x=16, h=32, right_edge=1058)

    if sl["kind"] == "pin":
        draw_postit_note(canvas, 18, 298, sl["postItTitle"], sl["postItLines"], tilt_deg=-3.2)
        draw_glow_pill(canvas, 540, (y_l + y_r) // 2, sl["centerTitle"], accent, font_sz=27, pad_x=28, h=52, use_disp=True, dot=True)
    else:
        # Slide 8: Bold tactical header + Center Checklist Pill + Deep-Link Action Callout over 16K 3D Overview Map
        f_h1 = fit_disp("DON'T LOSE YOUR", 58, 760)
        f_h2 = fit_disp("PROGRESS IN-GAME!", 64, 780)
        h1 = draw_glow_headline(canvas, 540, 295, "DON'T LOSE YOUR", f_h1, (255, 255, 255), (56, 239, 255), stroke_w=8)
        draw_glow_headline(canvas, 540, 295 + h1 + 10, "PROGRESS IN-GAME!", f_h2, accent, glow, stroke_w=8)
        draw_glow_pill(canvas, 540, (y_l + y_r) // 2, "CHECK OFF & SAVE YOUR PINS FREE", accent, font_sz=27, pad_x=28, h=54, use_disp=True, dot=True)
        # Clear Action Callout pointing to deep-link in Post Caption & Pinned Comment
        draw_glow_pill(canvas, 540, 745, sl["ctaDomain"], (56, 239, 255), font_sz=28, pad_x=28, h=56, use_disp=True, dot=True)
        draw_glow_pill(canvas, 540, 818, sl["ctaSub"], (255, 46, 126), font_sz=16, pad_x=22, h=40, dot=False)

    draw_glow_pill(canvas, 540, 1042, "LIVE 16K 3D MAP, ALL PINS & 100% TRACKER • VICECITYKEY.COM", (56, 239, 255), font_sz=16, pad_x=24, h=40, dot=True)

    post_dir = OUT_ROOT / post["postId"]
    post_dir.mkdir(parents=True, exist_ok=True)
    out_p = post_dir / f"{idx:02d}.png"
    canvas.convert("RGB").save(out_p, format="PNG", optimize=True)
    return out_p

def main():
    m = json.loads(Path("posts_manifest.json").read_text(encoding="utf-8"))
    proj = json.loads(Path("projected_32.json").read_text(encoding="utf-8"))
    tot = 0
    for post in m["posts"]:
        n = len(post["slides"])
        for idx, sl in enumerate(post["slides"], start=1):
            p = render_slide(post, sl, idx, n, proj.get(sl["slideKey"]))
            tot += 1
            if tot % 8 == 0: print(f"[stil-a-4x8] Rendered {tot}/32 PNGs ({p})", flush=True)
    print(f"[stil-a-4x8] ALL {tot} LOSSLESS 1080x1080 PNGs COMPLETE!", flush=True)

if __name__ == "__main__":
    main()
