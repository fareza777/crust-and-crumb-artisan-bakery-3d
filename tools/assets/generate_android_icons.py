"""
Generates all Android Adaptive Icon densities (mdpi..xxxhdpi) + round launcher icons
and sunlit cream splash drawables from our Nano Banana 3 master croissant emblem!
"""
import os
from PIL import Image, ImageDraw

ROOT = r"E:\Crust and Crumb"
BRAND = os.path.join(ROOT, "public", "assets", "brand")
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

master = Image.open(os.path.join(BRAND, "app_icon_master.png")).convert("RGBA")
fg_src = Image.open(os.path.join(BRAND, "app_icon_foreground.png")).convert("RGBA")
bg_src = Image.open(os.path.join(BRAND, "app_icon_background.png")).convert("RGBA")

# Standard Android launcher icon & adaptive foreground/background sizes
DENSITIES = {
    "mipmap-mdpi":    (48, 108),
    "mipmap-hdpi":    (72, 162),
    "mipmap-xhdpi":   (96, 216),
    "mipmap-xxhdpi":  (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}

def make_round(img: Image.Image) -> Image.Image:
    size = img.size
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size[0] - 1, size[1] - 1), fill=255)
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out

for folder, (legacy_px, adaptive_px) in DENSITIES.items():
    out_dir = os.path.join(RES, folder)
    os.makedirs(out_dir, exist_ok=True)
    sq = master.resize((legacy_px, legacy_px), Image.Resampling.LANCZOS)
    sq.save(os.path.join(out_dir, "ic_launcher.png"), optimize=True)
    make_round(sq).save(os.path.join(out_dir, "ic_launcher_round.png"), optimize=True)

    fg = fg_src.resize((adaptive_px, adaptive_px), Image.Resampling.LANCZOS)
    fg.save(os.path.join(out_dir, "ic_launcher_foreground.png"), optimize=True)
    bg = bg_src.resize((adaptive_px, adaptive_px), Image.Resampling.LANCZOS)
    bg.save(os.path.join(out_dir, "ic_launcher_background.png"), optimize=True)

# Write clean mipmap-anydpi-v26 adaptive launcher XMLs
anydpi = os.path.join(RES, "mipmap-anydpi-v26")
os.makedirs(anydpi, exist_ok=True)
adaptive_xml = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
"""
for fname in ("ic_launcher.xml", "ic_launcher_round.xml"):
    with open(os.path.join(anydpi, fname), "w", encoding="utf-8") as f:
        f.write(adaptive_xml)

print("[Android Icons] Generated all Adaptive & Legacy Launcher Icons (mdpi..xxxhdpi)!")
