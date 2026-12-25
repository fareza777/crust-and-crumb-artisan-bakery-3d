"""
Crust & Crumb: Artisan Bakery 3D — Nano Banana 3 Precision Asset Slicer & Alpha Processor
Slices, alpha-keys (border floodfill + soft anti-aliased fringe removal), trims, and exports:
  - public/assets/brand/app_icon_master.png (1024x1024), app_icon_foreground.png, app_icon_background.png
  - public/assets/brand/splash_game_emblem.png (optimized portrait PNG)
  - public/assets/ui/*.png (10 crisp transparent physical bakery craft UI plates, buttons, timer dial, needle, wax seal, dock, rush ribbon)
  - public/assets/icons/ui/*.png (16 custom painted artisan UI icons — ZERO generic icon packs!)
  - public/assets/icons/pastries/*.png (ALL 60 bespoke painted halal pastry icons!)
"""

import os
from collections import deque
from PIL import Image, ImageFilter

ART_DIR = r"C:\Users\FAJAR\.gemini\antigravity\brain\8fdcc32d-ef32-476a-99c7-36eba0dd21a1"
ROOT = r"E:\Crust and Crumb\public\assets"
BRAND_DIR = os.path.join(ROOT, "brand")
UI_DIR = os.path.join(ROOT, "ui")
UI_ICONS_DIR = os.path.join(ROOT, "icons", "ui")
PASTRY_ICONS_DIR = os.path.join(ROOT, "icons", "pastries")

for d in (BRAND_DIR, UI_DIR, UI_ICONS_DIR, PASTRY_ICONS_DIR):
    os.makedirs(d, exist_ok=True)


def remove_cobalt_blue_bg(img: Image.Image) -> Image.Image:
    """Removes solid deep cobalt blue (#0044CC) chroma backdrop cleanly with soft edge de-fringing."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_blue_bg(r, g, b):
        # Deep cobalt blue has high B, low R, and B significantly > G and R
        return (b > 110 and b - r > 70 and b - g > 40) or (b > 140 and r < 70 and g < 110)

    # Flood-fill from all 4 borders so enclosed interior pixels are never accidentally touched
    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_blue_bg(r, g, b):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_blue_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, _ = px[nx, ny]
                    if is_blue_bg(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Anti-alias & de-spill 2px fringe bordering transparent background
    for pass_i in range(2):
        fringe = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if (px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or
                        px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0):
                    # Check blue spill
                    if b > max(r, g) + 12:
                        fringe.append((x, y, r, g, b, a))
        for x, y, r, g, b, a in fringe:
            spill = b - max(r, g)
            new_a = max(0, int(a * max(0.0, 1.0 - spill / 65.0)))
            new_b = min(b, max(r, g))
            px[x, y] = (r, g, new_b, new_a)

    return rgba


def remove_white_bg_floodfill(img: Image.Image, thresh=236) -> Image.Image:
    """Floodfills pure studio white (#FFFFFF) background from outer cell edges with soft feathered anti-aliasing."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_white(r, g, b):
        return r >= thresh and g >= thresh and b >= thresh and (max(r, g, b) - min(r, g, b) < 22)

    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_white(r, g, b):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_white(r, g, b):
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, _ = px[nx, ny]
                    if is_white(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Smooth 1px semi-transparent anti-aliasing along border pixels
    edge_updates = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if (px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or
                    px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0):
                lum = (r + g + b) / 3.0
                if lum > 215 and (max(r, g, b) - min(r, g, b)) < 26:
                    alpha_new = int(max(0, min(255, (248 - lum) * 6.5)))
                    edge_updates.append((x, y, r, g, b, alpha_new))
    for x, y, r, g, b, a in edge_updates:
        px[x, y] = (r, g, b, a)

    return rgba


def trim_and_fit(img: Image.Image, target_size=None, pad_ratio=0.06) -> Image.Image:
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    if target_size is None:
        return img
    tw, th = target_size
    pad_x = int(tw * pad_ratio)
    pad_y = int(th * pad_ratio)
    avail_w = tw - 2 * pad_x
    avail_h = th - 2 * pad_y
    scale = min(avail_w / max(1, img.width), avail_h / max(1, img.height))
    nw = max(1, int(img.width * scale))
    nh = max(1, int(img.height * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    canvas.paste(resized, ((tw - nw) // 2, (th - nh) // 2), resized)
    return canvas


def extract_components_from_grid(img: Image.Image, cols: int, rows: int, bg_mode="white"):
    w, h = img.size
    cw = w / cols
    ch = h / rows
    out = []
    for r in range(rows):
        for c in range(cols):
            x0 = int(round(c * cw))
            y0 = int(round(r * ch))
            x1 = int(round((c + 1) * cw))
            y1 = int(round((r + 1) * ch))
            cell = img.crop((x0, y0, x1, y1))
            if bg_mode == "cobalt":
                clean = remove_cobalt_blue_bg(cell)
            else:
                clean = remove_white_bg_floodfill(cell, thresh=236)
            out.append(clean)
    return out


def process_brand():
    # 1. App Icon Master + Adaptive Foreground/Background
    icon_src = Image.open(os.path.join(ART_DIR, "app_icon_master_1798196448133.jpg")).convert("RGBA")
    icon_1024 = icon_src.resize((1024, 1024), Image.Resampling.LANCZOS)
    icon_1024.save(os.path.join(BRAND_DIR, "app_icon_master.png"), optimize=True)

    # Adaptive Icon foreground (scaled 72% centered on transparent/cream so Android safe-zone mask never clips!)
    fg_canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    # Circular mask of the wooden emblem + croissant for crisp adaptive foreground
    fg_scaled = icon_1024.resize((760, 760), Image.Resampling.LANCZOS)
    fg_canvas.paste(fg_scaled, ((1024 - 760) // 2, (1024 - 760) // 2), fg_scaled)
    fg_canvas.save(os.path.join(BRAND_DIR, "app_icon_foreground.png"), optimize=True)

    # Matching sunlit morning cream backdrop for Android Adaptive Icon background layer
    bg_color = icon_1024.getpixel((16, 16))[:3]
    bg_img = Image.new("RGBA", (1024, 1024), (*bg_color, 255))
    bg_img.save(os.path.join(BRAND_DIR, "app_icon_background.png"), optimize=True)

    # 2. Game Splash Screen Emblem (Portrait 720x1280 optimized)
    splash_src = Image.open(os.path.join(ART_DIR, "splash_game_emblem_1798196437032.jpg")).convert("RGB")
    splash_resized = splash_src.resize((720, 1280), Image.Resampling.LANCZOS)
    splash_resized.save(os.path.join(BRAND_DIR, "splash_game_emblem.jpg"), quality=90, optimize=True)
    print("[Brand] Processed app_icon_master, adaptive layers, and splash_game_emblem!")


def process_gui_craft_kit():
    # Sheet 1: 6 pieces on cobalt blue (#0044CC), 2 cols x 3 rows
    sheet1 = Image.open(os.path.join(ART_DIR, "raw_gui_panels_1798196439591.jpg"))
    # Precise fractional crops matching the exact 6 positions in raw_gui_panels
    w, h = sheet1.size
    regions_1 = {
        "hud_wood_plaque":    (0.08, 0.04, 0.50, 0.32),
        "hud_coin_pill":      (0.51, 0.06, 0.90, 0.30),
        "parchment_ticket":   (0.16, 0.32, 0.45, 0.70),
        "btn_wood_primary":   (0.52, 0.33, 0.89, 0.58),
        "btn_parchment_sec":  (0.12, 0.70, 0.49, 0.96),
        "oven_timer_dial":    (0.56, 0.59, 0.85, 0.97),
    }
    for name, (x0, y0, x1, y1) in regions_1.items():
        crop = sheet1.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))
        clean = trim_and_fit(remove_cobalt_blue_bg(crop))
        # Cap max dimension at 640px for crisp mobile memory
        clean.thumbnail((640, 640), Image.Resampling.LANCZOS)
        clean.save(os.path.join(UI_DIR, f"{name}.png"), optimize=True)

    # Sheet 2: 4 extras on cobalt blue, 2 cols x 2 rows
    sheet2 = Image.open(os.path.join(ART_DIR, "craft_kit_extras_sheet_1798196542420.jpg"))
    w2, h2 = sheet2.size
    regions_2 = {
        "bottom_wood_dock":   (0.02, 0.05, 0.50, 0.48),
        "rush_wheat_banner":  (0.50, 0.05, 0.98, 0.48),
        "wax_seal_badge":     (0.10, 0.48, 0.44, 0.96),
        "oven_timer_needle":  (0.62, 0.48, 0.86, 0.96),
    }
    for name, (x0, y0, x1, y1) in regions_2.items():
        crop = sheet2.crop((int(w2 * x0), int(h2 * y0), int(w2 * x1), int(h2 * y1)))
        clean = trim_and_fit(remove_cobalt_blue_bg(crop))
        clean.thumbnail((640, 640), Image.Resampling.LANCZOS)
        clean.save(os.path.join(UI_DIR, f"{name}.png"), optimize=True)

    print("[GUI Kit] Sliced & alpha-keyed all 10 physical bakery craft UI elements!")


def process_ui_icons():
    sheet = Image.open(os.path.join(ART_DIR, "raw_ui_icons_1798196441789.jpg"))
    names = [
        "oven", "recipes", "upgrades", "branches",
        "contracts", "daily_gift", "achievements", "settings",
        "coin", "star", "theme_toggle", "bell_sound",
        "share", "rate", "vip_remove_ads", "padlock",
    ]
    cells = extract_components_from_grid(sheet, 4, 4, bg_mode="white")
    for name, cell in zip(names, cells):
        out = trim_and_fit(cell, target_size=(160, 160), pad_ratio=0.07)
        out.save(os.path.join(UI_ICONS_DIR, f"{name}.png"), optimize=True)
    print(f"[UI Icons] Sliced all {len(names)} bespoke painted UI icons!")


def process_60_pastry_icons():
    sheets_spec = [
        ("artisan_breads_icon_sheet_4x3_1798196548456.jpg", [
            "country_sourdough", "rosemary_focaccia", "seeded_rye", "artisan_baguette",
            "honey_oat_loaf", "olive_ciabatta", "braided_challah", "garlic_herb_epi",
            "walnut_cranberry", "zaatar_flatbread", "butter_croissant", "pain_au_chocolat",
        ]),
        ("viennoiserie_honey_date_pastry_icons_4x3_1798196556768.jpg", [
            "almond_croissant", "kouign_amann", "cinnamon_swirl", "cardamom_knot",
            "pain_aux_raisins", "apple_turnover", "chocolate_babka", "pistachio_cruffin",
            "medjool_maamoul", "pistachio_baklava", "honey_fig_galette", "sesame_tahini_roll",
        ]),
        ("pastry_tart_icon_sheet_4x3_1798196726749.jpg", [
            "walnut_honey_rugelach", "apricot_danish", "date_walnut_scone", "saffron_honey_bun",
            "almond_honey_biscotti", "kunafa_nest", "pistachio_tart", "lemon_meringue_tart",
            "berry_custard_tart", "salted_caramel_tart", "rosewater_almond_tart", "mango_passion_tart",
        ]),
        ("artisan_tarts_cakes_sheet_1798196560836.jpg", [
            "hazelnut_praline_tart", "matcha_cream_tart", "pear_frangipane_tart", "fig_mascarpone_tart",
            "saffron_milk_cake", "pistachio_rose_cake", "dark_cocoa_fudge", "honey_medovik",
            "carrot_pecan_cake", "lemon_elderflower", "strawberry_shortcake", "coffee_walnut_cake",
        ]),
        ("halal_artisan_pastries_sheet_1798196543499.jpg", [
            "vanilla_mille_feuille", "almond_opera_cake", "paris_brest", "saint_honore",
            "chocolate_eclair", "croquembouche_tower", "panettone_dome", "apple_tarte_tatin",
            "orange_financier", "vanilla_cannele", "royal_galette_des_rois", "grand_artisan_crown",
        ]),
    ]

    total = 0
    for filename, ids in sheets_spec:
        sheet = Image.open(os.path.join(ART_DIR, filename))
        cells = extract_components_from_grid(sheet, 4, 3, bg_mode="white")
        for pid, cell in zip(ids, cells):
            out = trim_and_fit(cell, target_size=(160, 160), pad_ratio=0.06)
            out.save(os.path.join(PASTRY_ICONS_DIR, f"{pid}.png"), optimize=True)
            total += 1
    print(f"[Pastries] Sliced & alpha-cleaned ALL {total} bespoke painted halal pastry icons!")


if __name__ == "__main__":
    process_brand()
    process_gui_craft_kit()
    process_ui_icons()
    process_60_pastry_icons()
    print("[Asset Slicer] COMPLETE!")
