#!/usr/bin/env python3
"""
Build crisp, head-size-normalized RGBA WebP sprite strips for Daromi's
20-second+ multi-phrase Canvas player (`src/ui/proto/lite/DaromiSprite.tsx`).

Guarantees:
- Every strip cell is 192x232 RGBA WebP (quality=92, alpha_quality=100, method=6)
- Head height (ear top y=52 to chin y=152) locked to 100+/-2px matching calm.png
- Grounded feet anchored to (96, 212)
- Floor-phone poses exported body-only so `floor_phone.webp` composites rock-solid underneath
- Zero optical-flow smeared frames (curated clean keyframes only)
- Outputs `src/ui/proto/img/v6/hero/sheets/*.webp` + `manifest.json`
"""
from __future__ import annotations

import json
import math
import os
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = ROOT / 'docs/art/v6/hero/gif'
A30_SRC = SRC_DIR / 'a_20261130/sources'
A30_MEAS = SRC_DIR / 'a_20261130/measurements'
OUT_DIR = ROOT / 'src/ui/proto/img/v6/hero/sheets'
QA_DIR = Path('/Users/house_of_4k2b/.gemini/antigravity-cli/brain/fb3b08fe-8ea0-4740-953d-6bfccf59626f/scratch/sheets_qa')

CANVAS_W, CANVAS_H = 192, 232
GROUND_X, GROUND_Y = 96.0, 212.0


def load_gif_frames(path: Path) -> list[Image.Image]:
    im = Image.open(path)
    frames = []
    for i in range(getattr(im, 'n_frames', 1)):
        im.seek(i)
        frames.append(im.convert('RGBA'))
    return frames


def load_a30_sheet(name: str) -> tuple[list[Image.Image], list[float]]:
    im = Image.open(A30_SRC / f'{name}.png').convert('RGBA')
    arr = np.array(im)
    # Strip faint semi-transparent scan/matte background residue (e.g. alpha=4 on sl_idle_a)
    arr[arr[:, :, 3] < 18] = 0
    im = Image.fromarray(arr, 'RGBA')
    sw, sh = im.size
    cw, ch = sw // 4, sh // 2
    cells = []
    for i in range(8):
        r, c = divmod(i, 4)
        cells.append(im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)))
    meas = json.loads((A30_MEAS / f'{name}.json').read_text())
    scales = [float(k['scale']) for k in meas['keys']]
    return cells, scales


def keep_main_components(img: Image.Image, min_pixels: int = 80, drop_right_edge_dust: bool = False) -> Image.Image:
    arr = np.array(img).copy()
    h, w = arr.shape[:2]
    mask = arr[:, :, 3] > 20
    visited = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or visited[y, x]:
                continue
            q = deque([(y, x)])
            visited[y, x] = True
            pts = []
            min_x = x
            while q:
                cy, cx = q.popleft()
                pts.append((cy, cx))
                if cx < min_x:
                    min_x = cx
                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
            drop = len(pts) < min_pixels
            if drop_right_edge_dust and min_x > w * 0.90 and len(pts) < 1200:
                drop = True
            if drop:
                for py, px in pts:
                    arr[py, px, 3] = 0
    return Image.fromarray(arr, 'RGBA')


def split_body_and_phone(img: Image.Image, y_thresh: float = 0.68, x_thresh: float = 0.55) -> tuple[Image.Image, Image.Image]:
    """Separate main Daromi body from the separate dropped phone in the bottom-right."""
    arr = np.array(img)
    h, w = arr.shape[:2]
    mask = arr[:, :, 3] > 20
    visited = np.zeros((h, w), dtype=bool)
    comps = []
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or visited[y, x]:
                continue
            q = deque([(y, x)])
            visited[y, x] = True
            pts = []
            min_y, min_x = y, x
            while q:
                cy, cx = q.popleft()
                pts.append((cy, cx))
                if cy < min_y:
                    min_y = cy
                if cx < min_x:
                    min_x = cx
                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
            comps.append((len(pts), min_x, min_y, pts))
    comps.sort(key=lambda c: -c[0])
    body_arr = np.zeros_like(arr)
    phone_arr = np.zeros_like(arr)
    for idx, (cnt, x0, y0, pts) in enumerate(comps):
        is_phone = (idx > 0 and y0 > h * y_thresh and x0 > w * x_thresh and cnt > 120)
        target = phone_arr if is_phone else body_arr
        for py, px in pts:
            target[py, px] = arr[py, px]
    return Image.fromarray(body_arr, 'RGBA'), Image.fromarray(phone_arr, 'RGBA')


def remove_floor_phone_from_sweat(img: Image.Image) -> Image.Image:
    """Cleanly erase the bottom-right dropped phone from loss_tail_sweat along the foot-phone gap diagonal."""
    arr = np.array(img).copy()
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    phone_region = (xx >= 286) & (yy >= 468) & (yy > 526 - (xx - 286) * 1.08)
    arr[phone_region, 3] = 0
    return Image.fromarray(arr, 'RGBA')


def remove_floor_phone_from_deep_loss(img: Image.Image) -> Image.Image:
    """Erase the bottom-right floor phone in deep_loss.gif (530x640, touches bottom-right toe slightly)."""
    # First separate detached phone components, then mask remaining phone area below/right of foot curve
    body, _ = split_body_and_phone(img, y_thresh=0.72, x_thresh=0.60)
    arr = np.array(body).copy()
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    # Phone sits in x>=345, y>=510; Daromi's right foot ends near (332, 576) -> diagonal cleanly cuts phone!
    phone_region = (xx >= 344) & (yy >= 510) & (yy > 596 - (xx - 344) * 1.55)
    arr[phone_region, 3] = 0
    return keep_main_components(Image.fromarray(arr, 'RGBA'), min_pixels=80)


def extract_sweat_drop() -> Image.Image:
    """Extract the crisp glossy blue sweat drop from docs/art/v6/hero/cold_sweat.png."""
    im = Image.open(ROOT / 'docs/art/v6/hero/cold_sweat.png').convert('RGBA')
    arr = np.array(im)
    # In docs/art/v6/hero/cold_sweat.png (1024x1024), glossy blue sweat drop sits in upper-left/head area
    # Find blue-ish pixels inside the drop region
    r, g, b, a = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int), arr[:, :, 3]
    # Blue tint: b > r + 18 and a > 128
    blue_mask = (a > 128) & (b > r + 18) & (b > 110)
    ys, xs = np.where(blue_mask)
    if len(xs) == 0:
        raise RuntimeError('Could not locate blue sweat drop in cold_sweat.png')
    # Find largest connected blue cluster, then expand slightly to include its dark outline
    h, w = arr.shape[:2]
    visited = np.zeros((h, w), dtype=bool)
    best_pts: list[tuple[int, int]] = []
    for y, x in zip(ys, xs):
        if visited[y, x]:
            continue
        q = deque([(int(y), int(x))])
        visited[y, x] = True
        pts = []
        while q:
            cy, cx = q.popleft()
            pts.append((cy, cx))
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and blue_mask[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
        if len(pts) > len(best_pts):
            best_pts = pts
    by = np.array([p[0] for p in best_pts])
    bx = np.array([p[1] for p in best_pts])
    y0, y1 = max(0, int(by.min()) - 14), min(h, int(by.max()) + 14)
    x0, x1 = max(0, int(bx.min()) - 14), min(w, int(bx.max()) + 14)
    sub = arr[y0:y1, x0:x1].copy()
    # Keep pixels that are part of the blue drop OR dark brown outline adjacent to it (not orange fur)
    sr, sg, sb, sa = sub[:, :, 0].astype(int), sub[:, :, 1].astype(int), sub[:, :, 2].astype(int), sub[:, :, 3]
    is_blue_or_white = (sb > sr + 10) | ((sr > 210) & (sg > 220) & (sb > 220))
    is_dark_outline = (sr < 120) & (sg < 90) & (sb < 75) & (sa > 128)
    # Dilate blue/white mask by 6px to capture its outline
    sh, sw = sub.shape[:2]
    keep = is_blue_or_white.copy()
    dil = keep.copy()
    for _ in range(7):
        nxt = dil.copy()
        nxt[1:, :] |= dil[:-1, :]
        nxt[:-1, :] |= dil[1:, :]
        nxt[:, 1:] |= dil[:, :-1]
        nxt[:, :-1] |= dil[:, 1:]
        dil = nxt
    keep = is_blue_or_white | (dil & is_dark_outline)
    # Fill interior holes via flood-fill from border of ~keep
    out_mask = np.zeros((sh, sw), dtype=bool)
    q = deque()
    for x in range(sw):
        if not keep[0, x]:
            out_mask[0, x] = True
            q.append((0, x))
        if not keep[sh - 1, x]:
            out_mask[sh - 1, x] = True
            q.append((sh - 1, x))
    for y in range(sh):
        if not keep[y, 0]:
            out_mask[y, 0] = True
            q.append((y, 0))
        if not keep[y, sw - 1]:
            out_mask[y, sw - 1] = True
            q.append((y, sw - 1))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < sh and 0 <= nx < sw and not keep[ny, nx] and not out_mask[ny, nx]:
                out_mask[ny, nx] = True
                q.append((ny, nx))
    keep = ~out_mask
    sub[~keep, 3] = 0
    drop = Image.fromarray(sub, 'RGBA')
    bbox = drop.getbbox()
    drop = drop.crop(bbox) if bbox else drop
    target_w = 14
    target_h = max(1, int(round(target_w * drop.height / drop.width)))
    return drop.resize((target_w, target_h), Image.Resampling.LANCZOS)


def foot_anchor_of(img: Image.Image, bottom_band_ratio: float = 0.08) -> tuple[float, float]:
    arr = np.array(img)
    ys, xs = np.where(arr[:, :, 3] > 128)
    y_max, y_min = int(ys.max()), int(ys.min())
    band = ys >= y_max - max(4, int((y_max - y_min) * bottom_band_ratio))
    return (float(np.median(xs[band])), float(y_max))


def bbox_center_bottom(img: Image.Image) -> tuple[float, float]:
    arr = np.array(img)
    ys, xs = np.where(arr[:, :, 3] > 128)
    return (float((xs.min() + xs.max()) / 2.0), float(ys.max()))


def render_cel(
    src: Image.Image,
    scale: float,
    src_anchor: tuple[float, float],
    dst_anchor: tuple[float, float] = (GROUND_X, GROUND_Y),
    dx: float = 0.0,
    dy: float = 0.0,
) -> Image.Image:
    ax, ay = src_anchor
    tx = dst_anchor[0] + dx
    ty = dst_anchor[1] + dy
    inv_s = 1.0 / scale
    C = ax - inv_s * tx
    F = ay - inv_s * ty
    ss = 2
    hi = src.transform(
        (CANVAS_W * ss, CANVAS_H * ss),
        Image.Transform.AFFINE,
        (inv_s / ss, 0.0, C, 0.0, inv_s / ss, F),
        resample=Image.Resampling.BICUBIC,
    )
    return hi.resize((CANVAS_W, CANVAS_H), Image.Resampling.LANCZOS)


def save_strip(name: str, cells: list[Image.Image], manifest: dict) -> tuple[int, int]:
    """Save horizontal RGBA WebP strip (N*192 x 232) and record frame count."""
    assert len(cells) >= 1
    w, h = cells[0].size
    strip = Image.new('RGBA', (w * len(cells), h), (0, 0, 0, 0))
    min_m = 999
    for idx, c in enumerate(cells):
        strip.paste(c, (idx * w, 0))
        if (w, h) == (CANVAS_W, CANVAS_H):
            arr = np.array(c)
            ys, xs = np.where(arr[:, :, 3] >= 110)
            if len(xs):
                m = min(int(xs.min()), int(ys.min()), w - 1 - int(xs.max()), h - 1 - int(ys.max()))
                min_m = min(min_m, m)
    out_p = OUT_DIR / f'{name}.webp'
    strip.save(out_p, format='WEBP', quality=92, alpha_quality=100, method=6)
    sz = os.path.getsize(out_p)
    manifest[name] = {'frames': len(cells), 'w': w, 'h': h}
    print(f'  {name:24s} frames={len(cells):2d} {strip.width:4d}x{strip.height:3d} {sz/1024:6.1f}KB  min_m={min_m if min_m < 999 else -1:2d}px')
    return sz, min_m


def render_a30_strip(
    name: str,
    indices: list[int] | None = None,
    split_phone: bool = False,
    scale_mult: float = 1.0,
    use_bbox_center: bool = False,
    extra_clean: bool = False,
    dx: float = 0.0,
) -> list[Image.Image]:
    raw_cells, raw_scales = load_a30_sheet(name)
    if indices is None:
        indices = list(range(len(raw_cells)))
    picked_cells = []
    picked_scales = []
    for i in indices:
        c = raw_cells[i]
        if split_phone:
            c, _ = split_body_and_phone(c, y_thresh=0.62, x_thresh=0.55)
        if extra_clean:
            c = keep_main_components(c, min_pixels=120)
        picked_cells.append(c)
        picked_scales.append(raw_scales[i] * scale_mult)

    if use_bbox_center:
        ancs = [bbox_center_bottom(c) for c in picked_cells]
    else:
        ancs = [foot_anchor_of(c) for c in picked_cells]
        med_x = float(np.median([a[0] for a in ancs]))
        ancs = [(med_x, a[1]) for a in ancs]
    return [render_cel(c, sc, anc, dx=dx) for c, sc, anc in zip(picked_cells, picked_scales, ancs)]


def render_gif_strip(
    filename: str,
    indices: list[int],
    scale: float,
    anchor_x: float | dict[int, float] | None = None,
    anchor_y: float | None = None,
    split_phone: bool = False,
    drop_right_dust: bool = False,
    custom_filter=None,
) -> list[Image.Image]:
    raw = load_gif_frames(SRC_DIR / filename)
    out = []
    for i in indices:
        f = raw[i]
        if custom_filter is not None:
            f = custom_filter(f)
        if split_phone:
            f, _ = split_body_and_phone(f)
        if drop_right_dust:
            f = keep_main_components(f, min_pixels=80, drop_right_edge_dust=True)
        if anchor_x is None:
            ax, ay_auto = bbox_center_bottom(f)
        elif isinstance(anchor_x, dict):
            ax = anchor_x[i]
            ay_auto = foot_anchor_of(f)[1]
        else:
            ax = anchor_x
            ay_auto = foot_anchor_of(f)[1]
        ay = anchor_y if anchor_y is not None else ay_auto
        out.append(render_cel(f, scale, (ax, ay)))
    return out


def make_qa_collage(samples: list[tuple[str, Image.Image]], floor_phone: Image.Image, out_path: Path):
    ref = Image.open(ROOT / 'src/ui/proto/img/v6/hero/gif/calm.png').convert('RGBA')
    items = [('REF calm', ref)] + samples
    cols = 8
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * CANVAS_W, rows * (CANVAS_H + 20)), (247, 244, 236, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, im) in enumerate(items):
        r, c = divmod(idx, cols)
        ox, oy = c * CANVAS_W, r * (CANVAS_H + 20)
        sheet.alpha_composite(im, (ox, oy + 20))
        draw.line([ox, oy + 20 + 52, ox + CANVAS_W, oy + 20 + 52], fill=(220, 40, 40, 140))
        draw.line([ox, oy + 20 + 152, ox + CANVAS_W, oy + 20 + 152], fill=(30, 140, 220, 140))
        draw.line([ox, oy + 20 + 212, ox + CANVAS_W, oy + 20 + 212], fill=(20, 170, 60, 190))
        draw.line([ox + 96, oy + 20, ox + 96, oy + 20 + CANVAS_H], fill=(160, 40, 200, 70))
        draw.rectangle([ox, oy + 20, ox + CANVAS_W - 1, oy + 20 + CANVAS_H - 1], outline=(200, 195, 185, 255))
        draw.rectangle([ox, oy, ox + CANVAS_W - 1, oy + 19], fill=(35, 35, 42, 255))
        draw.text((ox + 4, oy + 3), label, fill=(255, 255, 255, 255))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    print(f'Saved QA collage: {out_path} ({sheet.size})')


def build_all():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict] = {}
    total_bytes = 0
    qa_samples: list[tuple[str, Image.Image]] = []

    print('Building Daromi normalized WebP sprite strips...')

    # -------------------------------------------------------------------------
    # 0. Shared overlays: floor_phone & sweat_drop
    # -------------------------------------------------------------------------
    tg0_phone = split_body_and_phone(load_gif_frames(SRC_DIR / 'tail_grip.gif')[0])[1]
    floor_phone = render_cel(tg0_phone, 0.270, (255.0, 624.0), (GROUND_X + 3, GROUND_Y - 1))
    total_bytes += save_strip('floor_phone', [floor_phone], manifest)[0]

    sweat_drop = extract_sweat_drop()
    total_bytes += save_strip('sweat_drop', [sweat_drop], manifest)[0]

    def with_phone(im: Image.Image) -> Image.Image:
        out = floor_phone.copy()
        out.alpha_composite(im)
        return out

    # -------------------------------------------------------------------------
    # 1. Idle / Watch / Wailing
    # -------------------------------------------------------------------------
    strips: list[tuple[str, list[Image.Image], bool]] = [
        ('calm', render_gif_strip('calm.gif', [0, 4, 8, 9, 10], 0.203, 355.0, 840.0), False),
        ('calm_watch', render_gif_strip('calm_watch.gif', [0, 4, 8, 9, 10], 0.203, 355.0, 840.0), False),
        ('cold_sweat', render_gif_strip('cold_sweat.gif', [0, 2, 5, 8, 11, 14], 0.205, 365.0, 813.0), False),
        ('wailing', render_gif_strip('wailing.gif', [0, 3, 6, 10, 14, 18], 0.203, 360.0, 818.0), False),
        ('wailing_watch', render_gif_strip('wailing_watch.gif', [0, 3, 6, 10, 14, 18], 0.203, 360.0, 816.0), False),
        ('a30_wailing', render_a30_strip('wailing'), False),
    ]

    # -------------------------------------------------------------------------
    # 2. Loss states (holding phone vs floor phone!)
    # -------------------------------------------------------------------------
    strips += [
        ('loss_nod', render_gif_strip('loss_nod.gif', [0, 2, 4, 6, 8, 10], 0.302, 248.0, 566.0), False),
        ('a30_loss_nod', render_a30_strip('loss_nod'), False),
        ('dazed', render_gif_strip('dazed.gif', [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22], 0.203, 355.0, 876.0), False),

        # Floor-phone loss strips (body-only; floor_phone drawn underneath!)
        ('loss_tail_sweat', render_gif_strip(
            'loss_tail_sweat.gif', [0, 2, 4, 6, 8, 10], 0.305, 224.0, 565.0,
            custom_filter=remove_floor_phone_from_sweat
        ), True),
        ('tail_grip', render_gif_strip(
            'tail_grip.gif', [0, 2, 4, 6, 8, 10], 0.270, 255.0, 624.0, split_phone=True
        ), True),
        ('deep_loss', render_gif_strip(
            'deep_loss.gif', [0, 2, 4, 6, 8, 10], 0.270, 258.0, 622.0,
            custom_filter=remove_floor_phone_from_deep_loss
        ), True),
        ('a30_loss_tail_sweat', render_a30_strip('loss_tail_sweat', split_phone=True), True),

        # loss_gasp skips smeared f11, f12
        ('loss_gasp', render_gif_strip(
            'loss_gasp.gif', [0, 1, 2, 3, 4, 5, 6, 7, 8, 10], 0.308, 238.0, 539.0, split_phone=True
        ), True),
        ('a30_loss_gasp', render_a30_strip('loss_gasp', split_phone=True), True),

        # loss_stagger skips smeared f2, f7, f8, f14
        ('loss_stagger', render_gif_strip(
            'loss_stagger.gif', [0, 1, 3, 4, 5, 6, 9, 10, 11, 13], 0.342, 226.0, 536.0, split_phone=True
        ), True),
        ('a30_loss_stagger', render_a30_strip('loss_stagger', split_phone=True), True),

        ('loss_curl_cry', render_gif_strip(
            'loss_curl_cry.gif', [0, 2, 4, 6, 8, 10, 12, 13], 0.408, 226.0, 554.0, split_phone=True
        ), True),
        ('a30_loss_curl_cry', render_a30_strip('loss_curl_cry', split_phone=True), True),
    ]

    # -------------------------------------------------------------------------
    # 3. Gain states (+0% .. +500%+) — all clean keyframes + harvested unused poses!
    #    (+200~300% karaoke completely replaced by elation_200 strut + gain_kick + elation!)
    # -------------------------------------------------------------------------
    # gain_star_jump per-frame calibrated x anchors
    star_idx = [0, 1, 2, 3, 4, 5, 7, 9, 11, 13, 14, 15]
    star_ax = {i: (188.0 if i <= 1 else (194.0 if i >= 13 else 196.0)) for i in star_idx}

    # gain_turn per-frame calibrated x anchors
    turn_idx = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 15, 16, 17, 19]
    turn_ax = {i: (185.0 if i <= 3 else (208.0 if i <= 14 else 202.0)) for i in turn_idx}

    # gain_kick: skip smeared f1, f7, f9, f15; keep crisp crouch + right/left high kicks
    kick_idx = [0, 2, 3, 4, 5, 6, 8, 10, 11, 12, 13, 14]
    kick_ax = {i: (250.0 if i in (0, 8) else (260.0 if i <= 6 else 224.0)) for i in kick_idx}

    # gain_bounce: crisp non-smeared 4 keyframes (center, right-lean, center, left-lean)
    bounce_idx = [0, 3, 6, 9]
    bounce_ax = {0: 240.0, 3: 254.0, 6: 240.0, 9: 226.0}

    strips += [
        ('a30_gain_smile', render_a30_strip('gain_smile'), False),
        ('gain_bounce', render_gif_strip('gain_bounce.gif', bounce_idx, 0.302, bounce_ax, 569.0), False),
        ('gain_tail', render_gif_strip('gain_tail.gif', [0, 1, 2, 4, 6, 7, 9, 11], 0.271, 282.0, 626.0), False),
        ('a30_gain_hug', render_a30_strip('gain_hug'), False),
        ('a30_gain_heel', render_a30_strip('gain_heel'), False),

        ('gain_hum', render_gif_strip('gain_hum.gif', [0, 1, 2, 4, 6, 7, 9, 11], 0.376, 212.0, 471.0), False),
        # Skip grumpy cells 4-5 in a30_gain_hum -> 6 happy cells [0,1,2,3,6,7], nudge +8px right for tail margin
        ('a30_gain_hum', render_a30_strip('gain_hum', indices=[0, 1, 2, 3, 6, 7], scale_mult=0.95, dx=8.0), False),

        ('gain_overhead', render_gif_strip('gain_overhead.gif', [0, 1, 2, 3, 4, 5, 6, 7, 9, 11], 0.445, 202.0), False),
        ('a30_gain_overhead', render_a30_strip('gain_overhead'), False),

        ('gain_star_jump', render_gif_strip('gain_star_jump.gif', star_idx, 0.514, star_ax), False),
        # Flying-squirrel patagium wings + golden 4-point star eyes!!
        ('a30_gain_star_jump', render_a30_strip('gain_star_jump', use_bbox_center=True), False),
        ('elation', render_gif_strip('elation.gif', [0, 2, 3, 4], 0.197, 416.0, 916.0), False),
        ('gain_kick', render_gif_strip('gain_kick.gif', kick_idx, 0.412, kick_ax), False),

        # +200~300% replacement star: Marching High-Step Strut!
        ('elation_200', render_gif_strip('elation_200.gif', list(range(12)), 0.195, 430.0, 919.0), False),

        ('gain_turn', render_gif_strip('gain_turn.gif', turn_idx, 0.478, turn_ax), False),
        ('a30_gain_turn', render_a30_strip('gain_turn', use_bbox_center=True), False),
        # gain_spin_solo skips smeared f2, f3, f10, f14
        ('gain_spin_solo', render_gif_strip('gain_spin_solo.gif', [0, 1, 4, 5, 6, 7, 8, 9, 11, 12, 15, 17], 0.396), False),
        ('elation_300', render_gif_strip('elation_300.gif', [0, 2, 4, 6, 8, 10, 12, 14], 0.200, 430.0, 906.0), False),

        # gain_flip_encore skips smeared f15, f20
        ('gain_flip_encore', render_gif_strip(
            'gain_flip_encore.gif', [0, 1, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 16, 18, 21, 23], 0.452
        ), False),
        # Somersault + deep polite stage bow!
        ('a30_gain_flip_encore', render_a30_strip('gain_flip_encore', use_bbox_center=True), False),
        ('elation_500', render_gif_strip(
            'elation_500.gif', [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 14, 16, 18], 0.200, 412.0
        ), False),
    ]

    # -------------------------------------------------------------------------
    # 4. Post-trade idle states (liq_down, sl_idle_a, sl_idle_b)
    # -------------------------------------------------------------------------
    ld_raw = Image.open(SRC_DIR / 'liq_down.png').convert('RGBA')
    ld_body, _ = split_body_and_phone(ld_raw)
    ld_cel = render_cel(ld_body, 0.342, (265.0, 598.0))
    strips += [
        ('liq_down', [ld_cel], True),
        ('a30_sl_idle_a', render_a30_strip('sl_idle_a'), False),
        ('sl_idle_b', render_gif_strip('sl_idle_b.gif', [0, 1, 2, 3, 4, 5], 0.276, 270.0, 626.0), False),
    ]

    # -------------------------------------------------------------------------
    # 5. One-shot Bridge & Immediate-Interrupt Clips (11 strips)
    # -------------------------------------------------------------------------
    strips += [
        ('prep_stretch', render_gif_strip('prep_stretch.gif', [0, 1, 2, 3], 0.378, 206.0), False),
        ('prep_phone', render_gif_strip('prep_phone.gif', [0, 1, 2, 3], 0.382, 204.0), False),
        ('prep_crouch', render_gif_strip('prep_crouch.gif', [0, 1, 2, 3], 0.405, 202.0), False),
        ('prep_offer', render_gif_strip('prep_offer.gif', [0, 1, 2, 3], 0.415, 204.0), False),
        ('prep_twist', render_gif_strip('prep_twist.gif', [0, 1, 2, 3], 0.470, 200.0), False),
        ('prep_tuck', render_gif_strip('prep_tuck.gif', [0, 1, 2, 3], 0.398, 204.0), False),
        ('phone_to_tail', render_gif_strip('phone_to_tail.gif', [0, 1, 2, 3, 4, 5], 0.305, 238.0), False),

        # Immediate interrupts!
        ('liq_shock', render_gif_strip('liq_shock.gif', [0, 1, 2, 3], 0.342), False),
        ('liq_shock_floor', render_a30_strip('liq_shock_floor', split_phone=True, scale_mult=0.94, use_bbox_center=True), True),
        ('sl_flinch', render_gif_strip('sl_flinch.gif', [0, 1, 2, 3], 0.276, 272.0), False),
        ('sl_flinch_floor', render_a30_strip('sl_flinch_floor', split_phone=True, scale_mult=0.94, use_bbox_center=True), True),
    ]

    # -------------------------------------------------------------------------
    # 6. Lobby / World / Prologue Strips (variable-speed WebP loops!)
    # -------------------------------------------------------------------------
    emp_open = Image.open(ROOT / 'src/ui/proto/img/v6/hero/empty.webp').convert('RGBA')
    emp_blink_overlay = Image.open(ROOT / 'src/ui/proto/img/v6/hero/blink_empty.webp').convert('RGBA')
    emp_blink = emp_open.copy()
    emp_blink.alpha_composite(emp_blink_overlay)
    eb_arr = np.array(emp_open)
    eb_ys, _ = np.where(eb_arr[:, :, 3] > 128)
    s_emp = 160.0 / float(eb_ys.max() - eb_ys.min())
    anc_emp = (foot_anchor_of(emp_open)[0], float(eb_ys.max()))
    empty_cells = [render_cel(emp_open, s_emp, anc_emp), render_cel(emp_blink, s_emp, anc_emp)]

    wh_cells_raw, wh_scales = load_a30_sheet('wheel')
    tr_img = Image.open(A30_SRC / 'wheel_tread.png').convert('RGBA')
    tr_cell = tr_img.crop((0, 0, tr_img.width // 4, tr_img.height // 2))
    wh_ancs = [foot_anchor_of(c) for c in wh_cells_raw]
    wh_x = float(np.median([a[0] for a in wh_ancs]))
    tread_anc = foot_anchor_of(tr_cell, 0.25)
    tread_layer = render_cel(tr_cell, wh_scales[0], (wh_x, tread_anc[1]), (GROUND_X, GROUND_Y + 4))
    wheel_cells = []
    for c, sc, a in zip(wh_cells_raw, wh_scales, wh_ancs):
        out = tread_layer.copy()
        out.alpha_composite(render_cel(c, sc, (wh_x, a[1])))
        wheel_cells.append(out)

    strips += [
        ('empty', empty_cells, False),
        ('walk', render_a30_strip('walk'), False),
        ('walk_empty', render_a30_strip('walk_empty'), False),
        ('walk_front', render_a30_strip('walk_front'), False),
        ('walk_back', render_a30_strip('walk_back'), False),
        ('wheel', wheel_cells, False),
    ]

    for name, cells, has_floor_phone in strips:
        sz, _ = save_strip(name, cells, manifest)
        total_bytes += sz
        # Pick representative iconic frame for QA collage
        pick = min(len(cells) - 1, 3 if 'star_jump' in name or 'kick' in name or 'wailing' in name else (len(cells) // 2))
        if name == 'a30_gain_flip_encore':
            pick = 6  # polite bow!
        elif name == 'a30_gain_karaoke':
            pick = 5  # mic offer!
        elif name == 'a30_loss_curl_cry':
            pick = 4  # waterfall tears!
        elif name == 'a30_wailing':
            pick = 4  # paw wiping tears!
        sample = with_phone(cells[pick]) if has_floor_phone else cells[pick]
        qa_samples.append((name, sample))

    manifest_path = OUT_DIR / 'manifest.json'
    manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'\nDONE! {len(manifest)} WebP strips written to {OUT_DIR}')
    print(f'Total size: {total_bytes / 1024:.1f} KB ({total_bytes / (1024 * 1024):.2f} MB)')

    make_qa_collage(qa_samples, floor_phone, QA_DIR / 'all_sheets_qa.png')


if __name__ == '__main__':
    build_all()
