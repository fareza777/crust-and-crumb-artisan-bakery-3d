"""
Slices all new v2.0 Nano Banana 3 sheets cleanly:
  - 12 Halal Cafe Drinks -> public/assets/icons/drinks/<id>.png
  - 8 Autumn Orchard Pastries -> public/assets/icons/pastries/<id>.png
  - 4 Bespoke UI Icons (cafe_bar, temp_dial, scrapbook, decor_palette) -> public/assets/icons/ui/<id>.png
  - 4 Architectural Branch Postcards (branches 0..3) -> public/assets/postcards/<branch_id>.jpg
"""
import os
from collections import deque
from PIL import Image

ART_DIR = r"C:\Users\FAJAR\.gemini\antigravity\brain\8fdcc32d-ef32-476a-99c7-36eba0dd21a1"
ROOT = r"E:\Crust and Crumb\public\assets"
DRINKS_DIR = os.path.join(ROOT, "icons", "drinks")
PASTRY_DIR = os.path.join(ROOT, "icons", "pastries")
UI_ICONS_DIR = os.path.join(ROOT, "icons", "ui")
POSTCARDS_DIR = os.path.join(ROOT, "postcards")

for d in (DRINKS_DIR, PASTRY_DIR, UI_ICONS_DIR, POSTCARDS_DIR):
    os.makedirs(d, exist_ok=True)


def remove_white_bg_floodfill(img: Image.Image, thresh=236) -> Image.Image:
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

    edge = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                lum = (r + g + b) / 3.0
                if lum > 215 and (max(r, g, b) - min(r, g, b)) < 26:
                    edge.append((x, y, r, g, b, int(max(0, min(255, (248 - lum) * 6.5)))))
    for x, y, r, g, b, a in edge:
        px[x, y] = (r, g, b, a)
    return rgba


def trim_and_fit(img: Image.Image, target_size=(160, 160), pad_ratio=0.06) -> Image.Image:
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    tw, th = target_size
    px, py = int(tw * pad_ratio), int(th * pad_ratio)
    scale = min((tw - 2 * px) / max(1, img.width), (th - 2 * py) / max(1, img.height))
    nw, nh = max(1, int(img.width * scale)), max(1, int(img.height * scale))
    res = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    canvas.paste(res, ((tw - nw) // 2, (th - nh) // 2), res)
    return canvas


def slice_grid_4x3(path: str):
    img = Image.open(path)
    w, h = img.size
    cw, ch = w / 4.0, h / 3.0
    cells = []
    for r in range(3):
        for c in range(4):
            crop = img.crop((int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch))))
            cells.append(trim_and_fit(remove_white_bg_floodfill(crop)))
    return cells


def run():
    # 1. 12 Halal Cafe Drinks
    drink_ids = [
        "arabic_qahwa", "arabica_espresso", "honey_cortado", "pistachio_latte",
        "moroccan_mint_tea", "saffron_karak", "rosewater_almond", "kyoto_matcha",
        "spiced_apple_cider", "valrhona_cocoa", "pomegranate_hibiscus", "vanilla_cold_brew",
    ]
    drink_cells = slice_grid_4x3(os.path.join(ART_DIR, "halal_cafe_drinks_sheet_1798205819661.jpg"))
    for did, cell in zip(drink_ids, drink_cells):
        cell.save(os.path.join(DRINKS_DIR, f"{did}.png"), optimize=True)
    print(f"[v2 Slicer] Sliced {len(drink_ids)} Halal Cafe Drink icons!")

    # 2. 8 Autumn Orchard Pastries + 4 Bespoke UI Icons
    autumn_cells = slice_grid_4x3(os.path.join(ART_DIR, "autumn_orchard_icon_sheet_1798205806604.jpg"))
    autumn_ids = [
        "pecan_maple_galette", "cinnamon_babka_wreath", "gingerbread_honey_loaf", "caramelized_pear_clafoutis",
        "hazelnut_mocha_gateau", "cranberry_orange_scone", "cardamom_apple_crisp", "warm_speculoos_tart",
    ]
    ui_new_ids = ["cafe_bar", "temp_dial", "scrapbook", "decor_palette"]
    for pid, cell in zip(autumn_ids, autumn_cells[:8]):
        cell.save(os.path.join(PASTRY_DIR, f"{pid}.png"), optimize=True)
    for uid, cell in zip(ui_new_ids, autumn_cells[8:]):
        cell.save(os.path.join(UI_ICONS_DIR, f"{uid}.png"), optimize=True)
    print(f"[v2 Slicer] Sliced 8 Autumn Pastry icons + 4 Bespoke UI icons!")

    # 3. 4 Architectural Branch Postcards (2x2 grid on white)
    pc_sheet = Image.open(os.path.join(ART_DIR, "bakery_postcards_grid_1798205805904.jpg")).convert("RGB")
    pw, ph = pc_sheet.size
    pc_boxes = [
        ("village_oven",          (0.115, 0.035, 0.495, 0.485)),
        ("harbor_patisserie",     (0.505, 0.035, 0.885, 0.485)),
        ("alpine_timber",         (0.115, 0.505, 0.495, 0.960)),
        ("courtyard_boulangerie", (0.505, 0.505, 0.885, 0.960)),
    ]
    for bid, (x0, y0, x1, y1) in pc_boxes:
        crop = pc_sheet.crop((int(pw * x0), int(ph * y0), int(pw * x1), int(ph * y1)))
        # Trim pure outer white margin cleanly keeping the warm cream postcard frame
        crop = crop.resize((640, 420), Image.Resampling.LANCZOS)
        crop.save(os.path.join(POSTCARDS_DIR, f"{bid}.jpg"), quality=90, optimize=True)
    print("[v2 Slicer] Sliced 4 Architectural Branch Postcards!")


if __name__ == "__main__":
    run()
