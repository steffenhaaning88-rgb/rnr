"""
Genererer midlertidig 32x32-pixelart til Roots & Ruin.
Kør:  python3 tools/make_art.py   (skriver til public/assets/)

Al grafik her er "programmør-pixelart" og kan erstattes én til én med
håndtegnede sprites i samme layout (samme frame-rækkefølge og størrelse).
"""
import random
from pathlib import Path
from PIL import Image, ImageDraw

T = 32
OUT = Path(__file__).resolve().parent.parent / "public" / "assets"
OUT.mkdir(parents=True, exist_ok=True)


def hexc(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def new():
    return Image.new("RGBA", (T, T), (0, 0, 0, 0))


def speckle(img, colors, n, rng, area=(0, 0, T, T)):
    px = img.load()
    x0, y0, x1, y1 = area
    for _ in range(n):
        x, y = rng.randrange(x0, x1), rng.randrange(y0, y1)
        px[x, y] = hexc(rng.choice(colors))


# ---------- Tiles ----------
def grass(seed=1, flowers=False):
    rng = random.Random(seed)
    img = Image.new("RGBA", (T, T), hexc("#5b8c3a"))
    speckle(img, ["#6fa347", "#4a7530", "#66993f"], 120, rng)
    d = ImageDraw.Draw(img)
    for _ in range(7):  # små græsstrå
        x, y = rng.randrange(1, 31), rng.randrange(2, 31)
        d.line([(x, y), (x, y - 2)], fill=hexc("#7bb251"))
    if flowers:
        for _ in range(5):
            x, y = rng.randrange(2, 30), rng.randrange(2, 30)
            c = rng.choice(["#f2d14b", "#e98fb0", "#f4efe2"])
            for dx, dy in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)]:
                img.putpixel((x + dx, y + dy), hexc(c))
            img.putpixel((x, y), hexc("#c9862f"))
    return img


def path():
    rng = random.Random(3)
    img = Image.new("RGBA", (T, T), hexc("#a07a4c"))
    speckle(img, ["#b58d5b", "#87643c", "#94703f"], 140, rng)
    d = ImageDraw.Draw(img)
    for _ in range(4):
        x, y = rng.randrange(2, 28), rng.randrange(2, 28)
        d.rectangle([x, y, x + 1, y + 1], fill=hexc("#c2a27a"))
        img.putpixel((x + 1, y + 2), hexc("#6e5030"))
    return img


def soil(base, furrow, hi, seed):
    rng = random.Random(seed)
    img = Image.new("RGBA", (T, T), hexc(base))
    speckle(img, [hi, furrow], 60, rng)
    d = ImageDraw.Draw(img)
    for y in (6, 14, 22, 30):
        d.line([(1, y), (30, y)], fill=hexc(furrow))
        d.line([(1, y - 1), (30, y - 1)], fill=hexc(hi))
    d.rectangle([0, 0, T - 1, T - 1], outline=hexc("#3f2a17"))
    return img


def water():
    rng = random.Random(5)
    img = Image.new("RGBA", (T, T), hexc("#3d6e8f"))
    speckle(img, ["#36627f", "#467a9c"], 80, rng)
    d = ImageDraw.Draw(img)
    for _ in range(4):
        x, y = rng.randrange(2, 24), rng.randrange(3, 29)
        d.line([(x, y), (x + 5, y)], fill=hexc("#7fb3d1"))
    return img


def tree():
    img = grass(11)
    d = ImageDraw.Draw(img)
    d.ellipse([6, 24, 26, 31], fill=hexc("#3d6127"))  # skygge
    d.rectangle([14, 20, 18, 28], fill=hexc("#5a3d22"))
    d.line([(14, 20), (14, 28)], fill=hexc("#43301b"))
    d.ellipse([3, 2, 29, 24], fill=hexc("#2f5a26"))
    d.ellipse([5, 3, 25, 20], fill=hexc("#3f7333"))
    d.ellipse([8, 4, 18, 12], fill=hexc("#5a8f3f"))
    rng = random.Random(12)
    speckle(img, ["#2a4f22", "#4c8239"], 40, rng, (6, 5, 26, 21))
    return img


def roof(base, light, dark):
    img = Image.new("RGBA", (T, T), hexc(base))
    d = ImageDraw.Draw(img)
    for row, y in enumerate(range(0, T, 6)):
        off = 0 if row % 2 == 0 else 4
        d.line([(0, y + 5), (T, y + 5)], fill=hexc(dark))
        for x in range(-off, T, 8):
            d.line([(x, y), (x, y + 5)], fill=hexc(dark))
            d.line([(x + 1, y), (x + 6, y)], fill=hexc(light))
    return img


def wall():
    img = Image.new("RGBA", (T, T), hexc("#c9a87a"))
    d = ImageDraw.Draw(img)
    for y in range(0, T, 8):
        d.line([(0, y), (T, y)], fill=hexc("#b08f63"))
    d.rectangle([0, 0, 3, T], fill=hexc("#6b4a2b"))
    d.rectangle([28, 0, 31, T], fill=hexc("#6b4a2b"))
    d.rectangle([0, 0, T, 2], fill=hexc("#6b4a2b"))
    d.rectangle([10, 8, 21, 19], fill=hexc("#6b4a2b"))  # vindue
    d.rectangle([12, 10, 19, 17], fill=hexc("#e8c66a"))
    d.line([(15, 10), (15, 17)], fill=hexc("#6b4a2b"))
    d.line([(12, 13), (19, 13)], fill=hexc("#6b4a2b"))
    return img


def door():
    img = wall()
    d = ImageDraw.Draw(img)
    d.rectangle([8, 6, 23, 31], fill=hexc("#4a321d"))
    d.rectangle([10, 8, 21, 31], fill=hexc("#7a5230"))
    for x in (13, 17):
        d.line([(x, 8), (x, 31)], fill=hexc("#66431f"))
    d.rectangle([18, 19, 19, 20], fill=hexc("#e8c66a"))
    return img


def cobble():
    rng = random.Random(7)
    img = Image.new("RGBA", (T, T), hexc("#6b6762"))
    d = ImageDraw.Draw(img)
    for row, y in enumerate(range(0, T, 8)):
        off = 0 if row % 2 == 0 else 5
        for x in range(-off, T, 10):
            c = rng.choice(["#8a8580", "#9d9892", "#7f7a74"])
            d.rounded_rectangle([x + 1, y + 1, x + 8, y + 6], radius=2, fill=hexc(c))
            d.line([(x + 2, y + 1), (x + 6, y + 1)], fill=hexc("#b3aea7"))
    return img


def stall():
    img = cobble()
    d = ImageDraw.Draw(img)
    for i, x in enumerate(range(0, T, 6)):  # stribet markise
        d.rectangle([x, 0, x + 5, 9], fill=hexc("#b8432f" if i % 2 == 0 else "#efe3c8"))
    for x in range(0, T, 6):
        d.pieslice([x, 6, x + 6, 12], 0, 180, fill=hexc("#b8432f"))
    d.rectangle([2, 10, 3, 31], fill=hexc("#5a3d22"))
    d.rectangle([28, 10, 29, 31], fill=hexc("#5a3d22"))
    d.rectangle([0, 18, 31, 27], fill=hexc("#8a5a33"))  # disk
    d.line([(0, 18), (31, 18)], fill=hexc("#a87344"))
    d.ellipse([6, 14, 12, 19], fill=hexc("#b08a4e"))  # kartofler på disken
    d.ellipse([11, 15, 16, 19], fill=hexc("#c49a5a"))
    d.ellipse([19, 14, 25, 19], fill=hexc("#9e7a43"))
    return img


def hatch():
    img = grass(21)
    d = ImageDraw.Draw(img)
    d.rectangle([5, 7, 26, 27], fill=hexc("#3a2615"))
    d.rectangle([6, 8, 25, 26], fill=hexc("#6b4a2b"))
    for x in (10, 15, 20):
        d.line([(x, 8), (x, 26)], fill=hexc("#573a20"))
    d.rectangle([6, 12, 25, 13], fill=hexc("#4f5257"))  # jernbeslag
    d.rectangle([6, 21, 25, 22], fill=hexc("#4f5257"))
    d.ellipse([13, 15, 18, 20], outline=hexc("#8d9096"))  # ring
    return img


def fence():
    img = grass(31)
    d = ImageDraw.Draw(img)
    for x in (4, 26):
        d.rectangle([x, 8, x + 3, 28], fill=hexc("#7a5230"))
        d.line([(x, 8), (x + 3, 8)], fill=hexc("#a87344"))
    d.rectangle([0, 12, 31, 14], fill=hexc("#8a5a33"))
    d.rectangle([0, 20, 31, 22], fill=hexc("#8a5a33"))
    return img


def well():
    img = cobble()
    d = ImageDraw.Draw(img)
    d.ellipse([4, 12, 27, 30], fill=hexc("#5c5853"))
    d.ellipse([7, 14, 24, 26], fill=hexc("#1f2a33"))
    d.rectangle([5, 2, 7, 22], fill=hexc("#5a3d22"))
    d.rectangle([24, 2, 26, 22], fill=hexc("#5a3d22"))
    d.rectangle([3, 1, 28, 4], fill=hexc("#8f3b2b"))
    return img


def anvil():
    img = path()
    d = ImageDraw.Draw(img)
    d.ellipse([5, 24, 27, 31], fill=(0, 0, 0, 60))
    d.rectangle([11, 18, 20, 27], fill=hexc("#3a3a40"))
    d.polygon([(4, 11), (27, 11), (24, 18), (8, 18)], fill=hexc("#55555e"))
    d.polygon([(27, 11), (31, 13), (27, 15)], fill=hexc("#55555e"))
    d.line([(5, 11), (26, 11)], fill=hexc("#8a8a96"))
    d.rectangle([20, 6, 22, 11], fill=hexc("#7a5230"))
    d.rectangle([17, 4, 25, 7], fill=hexc("#6b6b75"))
    return img


def sign_wall(kind):
    img = wall()
    d = ImageDraw.Draw(img)
    if kind == "goose":
        d.rectangle([4, 4, 27, 22], fill=hexc("#6b4a2b"), outline=hexc("#3a2615"))
        d.ellipse([9, 10, 21, 19], fill=hexc("#e8c66a"))
        d.ellipse([17, 7, 23, 13], fill=hexc("#e8c66a"))
        d.polygon([(23, 10), (27, 11), (23, 12)], fill=hexc("#d98a2b"))
        d.point((20, 9), fill=hexc("#1f1712"))
    else:
        d.rectangle([4, 6, 27, 22], fill=hexc("#3a2a45"), outline=hexc("#6b4a2b"))
        for x, c in [(7, "#7fd17f"), (13, "#b06ad6"), (19, "#e06a6a"), (24, "#6ab0e0")]:
            d.rectangle([x, 14, x + 3, 21], fill=hexc(c))
            d.rectangle([x + 1, 11, x + 2, 13], fill=hexc("#cfc6b0"))
    return img


def chimney_roof():
    img = roof("#4a4038", "#5c5047", "#2f2925")
    d = ImageDraw.Draw(img)
    d.rectangle([18, 0, 26, 14], fill=hexc("#7a3b2e"), outline=hexc("#3a1d16"))
    d.rectangle([17, 0, 27, 2], fill=hexc("#5a2b22"))
    return img


def stake():
    # Pæle med snor: jord til salg.
    img = new()
    d = ImageDraw.Draw(img)
    for x, y in [(3, 6), (28, 6), (3, 28), (28, 28)]:
        d.rectangle([x - 1, y - 6, x + 1, y], fill=hexc("#8a5a33"))
    d.line([(3, 2), (28, 2)], fill=hexc("#e8dcc0"))
    d.line([(3, 24), (28, 24)], fill=hexc("#e8dcc0"))
    d.rectangle([11, 9, 21, 17], fill=hexc("#e8dcc0"), outline=hexc("#6b4a2b"))
    d.text((13, 7), "$", fill=hexc("#6b4a2b"))
    return img


def lamp():
    img = cobble()
    d = ImageDraw.Draw(img)
    d.ellipse([10, 26, 22, 31], fill=(0, 0, 0, 70))
    d.rectangle([15, 8, 17, 29], fill=hexc("#2b2b30"))
    d.rectangle([12, 27, 20, 29], fill=hexc("#2b2b30"))
    d.rectangle([11, 1, 21, 9], fill=hexc("#3a3a40"))
    d.rectangle([13, 3, 19, 8], fill=hexc("#ffd27a"))
    return img


def bush():
    img = grass(61)
    d = ImageDraw.Draw(img)
    d.ellipse([4, 22, 28, 30], fill=hexc("#3d6127"))
    d.ellipse([3, 8, 29, 28], fill=hexc("#356b2b"))
    d.ellipse([6, 9, 22, 22], fill=hexc("#4a8a38"))
    for x, y in [(10, 14), (20, 18), (15, 22)]:
        d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=hexc("#c0392b"))
    return img


def barrel():
    img = path()
    d = ImageDraw.Draw(img)
    d.ellipse([7, 25, 25, 31], fill=(0, 0, 0, 70))
    d.rounded_rectangle([8, 6, 24, 28], radius=4, fill=hexc("#8a5a33"), outline=hexc("#3a2615"))
    for y in (10, 23):
        d.line([(8, y), (24, y)], fill=hexc("#4f5257"), width=2)
    d.ellipse([8, 4, 24, 10], fill=hexc("#a87344"), outline=hexc("#3a2615"))
    return img


def hay():
    img = grass(62)
    d = ImageDraw.Draw(img)
    d.ellipse([3, 22, 29, 31], fill=hexc("#3d6127"))
    d.pieslice([3, 6, 29, 40], 180, 360, fill=hexc("#d9b85c"), outline=hexc("#8f7330"))
    for x in range(6, 28, 4):
        d.line([(x, 12), (x + 2, 22)], fill=hexc("#b8963f"))
    return img


def stone():
    img = grass(63)
    d = ImageDraw.Draw(img)
    d.ellipse([5, 22, 27, 30], fill=hexc("#3d6127"))
    d.ellipse([5, 10, 27, 28], fill=hexc("#7f7a74"), outline=hexc("#4a4642"))
    d.ellipse([9, 12, 19, 19], fill=hexc("#9d9892"))
    return img


TILES = [
    ("grass", grass(1)),
    ("flowers", grass(2, True)),
    ("path", path()),
    ("soil", soil("#7a5634", "#5e4127", "#8c653e", 4)),
    ("tilled", soil("#6b4a2b", "#4f341c", "#7d5833", 5)),
    ("wet", soil("#4a321d", "#33220f", "#5a3e25", 6)),
    ("water", water()),
    ("tree", tree()),
    ("roof", roof("#8f3b2b", "#a5483a", "#6e2c20")),
    ("roof_town", roof("#4b5a72", "#5d6e89", "#3a465a")),
    ("wall", wall()),
    ("door", door()),
    ("cobble", cobble()),
    ("stall", stall()),
    ("hatch", hatch()),
    ("fence", fence()),
    ("well", well()),
    ("roof_kro", roof("#5a6b2e", "#6e8238", "#3f4b20")),
    ("roof_apotek", roof("#5b3a7a", "#6f4a94", "#3f2856")),
    ("roof_smedje", roof("#4a4038", "#5c5047", "#2f2925")),
    ("anvil", anvil()),
    ("sign_goose", sign_wall("goose")),
    ("window_potions", sign_wall("potions")),
    ("chimney", chimney_roof()),
    ("stake", stake()),
    ("lamp", lamp()),
    ("bush", bush()),
    ("barrel", barrel()),
    ("hay", hay()),
    ("rock", stone()),
]

sheet = Image.new("RGBA", (T * len(TILES), T))
for i, (_, im) in enumerate(TILES):
    sheet.paste(im, (i * T, 0))
sheet.save(OUT / "tiles.png")
(OUT / "tiles.txt").write_text("\n".join(f"{i} {n}" for i, (n, _) in enumerate(TILES)))


# ---------- Afgrøder (gennemsigtig baggrund, lægges oven på marken) ----------
def crop(stage):
    """Kartoffelplante: frø → spire → busk → blomstrende busk med knolde."""
    img = new()
    d = ImageDraw.Draw(img)
    leaf, leaf_d, leaf_hi = hexc("#4f8a35"), hexc("#2f5a22"), hexc("#7bb251")
    if stage == 0:
        d.ellipse([11, 19, 21, 25], fill=hexc("#5e4127"))
        d.point([(14, 21), (17, 22), (15, 20)], fill=hexc("#8c653e"))
        return img

    def leaf_at(x, y, w, h, flip=False):
        d.ellipse([x, y, x + w, y + h], fill=leaf, outline=leaf_d)
        d.line([(x + 1, y + h // 2), (x + w - 1, y + h // 2)], fill=leaf_d)
        d.point((x + (w - 2 if flip else 2), y + 1), fill=leaf_hi)

    base = 27
    if stage == 1:
        d.line([(16, base), (16, base - 5)], fill=leaf_d)
        leaf_at(10, base - 9, 6, 4)
        leaf_at(16, base - 10, 6, 4, True)
        return img
    height = {2: 10, 3: 14, 4: 15}[stage]
    d.ellipse([7, base - 3, 25, base + 2], fill=(0, 0, 0, 50))
    for k, dx in enumerate([-5, 0, 5]):
        top = base - height + abs(dx)
        d.line([(16, base), (16 + dx, top)], fill=leaf_d)
        leaf_at(16 + dx - 6, top - 2, 7, 5)
        leaf_at(16 + dx, top - 1, 7, 5, True)
        if stage >= 3:
            leaf_at(16 + dx - 4, top + 4, 6, 4)
            leaf_at(16 + dx + 1, top + 5, 6, 4, True)
    if stage == 4:
        for x, y in [(10, base - height - 1), (21, base - height + 1), (16, base - height - 3)]:
            for ox, oy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                img.putpixel((x + ox, y + oy), hexc("#f4efe2"))
            img.putpixel((x, y), hexc("#f2d14b"))
        d.ellipse([6, 26, 12, 31], fill=hexc("#c49a5a"), outline=hexc("#8a6a3a"))
        d.ellipse([20, 27, 26, 31], fill=hexc("#b08a4e"), outline=hexc("#8a6a3a"))
    return img


def pumpkin(stage):
    img = new()
    d = ImageDraw.Draw(img)
    leaf, vine = hexc("#4f8a35"), hexc("#3f7333")
    if stage == 0:
        d.ellipse([12, 18, 20, 24], fill=hexc("#5e4127"))
        d.point([(14, 20), (17, 21)], fill=hexc("#e8d9a0"))
        return img
    d.line([(6, 24), (16, 22), (26, 25)], fill=vine, width=2)
    for k in range(stage + 1):
        x = 7 + k * 5
        d.ellipse([x - 3, 17 - stage, x + 3, 23 - stage // 2], fill=leaf)
    if stage >= 2:
        size = {2: 3, 3: 6, 4: 9}[stage]
        col = "#7fa83a" if stage < 4 else "#e8862b"
        dark = "#5c7a2a" if stage < 4 else "#b8601d"
        d.ellipse([16 - size, 28 - size * 2 + 2, 16 + size, 29], fill=hexc(col), outline=hexc(dark))
        d.line([(16, 28 - size * 2 + 3), (16, 28)], fill=hexc(dark))
        d.rectangle([15, 28 - size * 2, 17, 28 - size * 2 + 2], fill=vine)
    return img


def generic_crop(stage, leaf, leaf_d, fruit, kind):
    img = new()
    d = ImageDraw.Draw(img)
    if stage == 0:
        d.ellipse([11, 19, 21, 25], fill=hexc("#5e4127"))
        d.point([(14, 21), (17, 22)], fill=hexc("#c9b27a"))
        return img
    L, LD = hexc(leaf), hexc(leaf_d)
    base = 27
    if kind == "clover":
        n = [0, 3, 6, 9, 10][stage]
        rng = random.Random(stage)
        for k in range(n):
            x, y = 6 + rng.randrange(0, 20), base - 4 - rng.randrange(0, 4 + stage * 2)
            for dx, dy in [(0, 0), (3, 0), (1, -2)]:
                d.ellipse([x + dx, y + dy, x + dx + 3, y + dy + 3], fill=L, outline=LD)
        if stage == 4:
            for x, y in [(9, 12), (19, 10), (14, 16)]:
                d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=hexc(fruit))
                d.point((x, y - 1), fill=hexc("#ffffff"))
        return img
    h = [0, 5, 9, 13, 14][stage]
    d.ellipse([8, base - 2, 24, base + 2], fill=(0, 0, 0, 50))
    for dx in (-4, 0, 4):
        d.line([(16, base), (16 + dx, base - h + abs(dx))], fill=LD)
        d.ellipse([16 + dx - 4, base - h + abs(dx) - 3, 16 + dx + 3, base - h + abs(dx) + 2], fill=L, outline=LD)
    if stage == 4:
        if kind == "pepper":
            for x, y in [(10, 18), (21, 16), (15, 21)]:
                d.polygon([(x, y), (x + 3, y), (x + 1, y + 7)], fill=hexc(fruit), outline=hexc("#7a1a10"))
                d.point((x + 1, y - 1), fill=LD)
        elif kind == "beet":
            d.ellipse([10, 22, 22, 31], fill=hexc(fruit), outline=hexc("#3a0a18"))
            d.point([(13, 25), (14, 24)], fill=hexc("#d04a6a"))
        elif kind == "moon":
            glow = Image.new("RGBA", (T, T), (0, 0, 0, 0))
            ImageDraw.Draw(glow).ellipse([2, 4, 30, 30], fill=(200, 220, 255, 70))
            img = Image.alpha_composite(glow, img)
            d = ImageDraw.Draw(img)
            for x, y in [(10, 14), (21, 12), (16, 9)]:
                d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=hexc(fruit))
                d.point((x, y), fill=hexc("#ffffff"))
            d.ellipse([11, 24, 21, 31], fill=hexc("#c8d0e8"), outline=hexc("#6a7090"))
    return img


EXTRA_CROPS = [
    lambda s_: generic_crop(s_, "#5fa04a", "#2f5a22", "#f2f0e8", "clover"),
    lambda s_: generic_crop(s_, "#4f8a35", "#2f5a22", "#d9301f", "pepper"),
    lambda s_: generic_crop(s_, "#4a7a3a", "#2a3f20", "#8a1a3a", "beet"),
    lambda s_: generic_crop(s_, "#7a9ac8", "#3a4a6a", "#e8f0ff", "moon"),
]
crops = Image.new("RGBA", (T * 5 * (2 + len(EXTRA_CROPS)), T))
for s in range(5):
    crops.paste(crop(s), (s * T, 0))
    crops.paste(pumpkin(s), ((s + 5) * T, 0))
    for k, fn in enumerate(EXTRA_CROPS):
        im = fn(s)
        crops.paste(im, ((s + 10 + k * 5) * T, 0), im)
crops.save(OUT / "crops.png")


# ---------- Figurer: 4 retninger (ned, op, venstre, højre) x 3 frames (stå, skridt A, skridt B) ----------
def character(look, direction, frame):
    img = new()
    d = ImageDraw.Draw(img)
    skin, shirt, shirt_d = hexc(look["skin"]), hexc(look["shirt"]), hexc(look["shirt_dark"])
    pants, boots, hair = hexc(look["pants"]), hexc(look["boots"]), hexc(look["hair"])
    outline = hexc("#1f1712")
    side = direction in ("left", "right")
    # skygge
    d.ellipse([9, 28, 22, 31], fill=(0, 0, 0, 70))
    # ben
    la, lb = {0: (0, 0), 1: (-1, 1), 2: (1, -1)}[frame]
    if side:
        d.rectangle([13 + la, 21, 15 + la, 28], fill=pants)
        d.rectangle([16 + lb, 21, 18 + lb, 28], fill=pants)
        d.rectangle([12 + la, 27, 15 + la, 29], fill=boots)
        d.rectangle([16 + lb, 27, 19 + lb, 29], fill=boots)
    else:
        d.rectangle([11, 21, 14, 28 + (1 if frame == 1 else 0)], fill=pants)
        d.rectangle([17, 21, 20, 28 + (1 if frame == 2 else 0)], fill=pants)
        d.rectangle([11, 27 + (1 if frame == 1 else 0), 14, 29 + (1 if frame == 1 else 0)], fill=boots)
        d.rectangle([17, 27 + (1 if frame == 2 else 0), 20, 29 + (1 if frame == 2 else 0)], fill=boots)
    # krop
    w = look.get("girth", 0)
    d.rounded_rectangle([10 - w, 13, 21 + w, 22], radius=3, fill=shirt, outline=outline)
    d.line([(11 - w, 21), (20 + w, 21)], fill=shirt_d)
    if look.get("belt"):
        d.line([(11 - w, 19), (20 + w, 19)], fill=hexc(look["belt"]))
    # arme
    swing = {0: 0, 1: 1, 2: -1}[frame]
    if side:
        d.rectangle([14, 14 + swing, 17, 20 + swing], fill=shirt_d)
        d.rectangle([14, 20 + swing, 17, 21 + swing], fill=skin)
    else:
        d.rectangle([8 - w, 14, 10 - w, 20 + swing], fill=shirt_d)
        d.rectangle([21 + w, 14, 23 + w, 20 - swing], fill=shirt_d)
        d.rectangle([8 - w, 20 + swing, 10 - w, 21 + swing], fill=skin)
        d.rectangle([21 + w, 20 - swing, 23 + w, 21 - swing], fill=skin)
    # hoved
    d.rounded_rectangle([10, 4, 21, 14], radius=3, fill=skin, outline=outline)
    if direction == "down":
        d.point([(13, 9), (18, 9)], fill=outline)
        d.point([(12, 11), (19, 11)], fill=hexc("#e39a85"))
        if look.get("beard"):
            d.rectangle([11, 11, 20, 14], fill=hexc(look["beard"]))
            d.line([(14, 12), (17, 12)], fill=outline)
    elif direction == "up":
        d.rectangle([10, 4, 21, 12], fill=hair)
    else:
        fx = 19 if direction == "right" else 12
        d.point((fx, 9), fill=outline)
        d.rectangle([10, 4, 21, 7], fill=hair)
        hx = 10 if direction == "right" else 18
        d.rectangle([hx, 4, hx + 3, 11], fill=hair)
        if look.get("beard"):
            bx = 16 if direction == "right" else 11
            d.rectangle([bx, 11, bx + 4, 14], fill=hexc(look["beard"]))
    # hat
    hat = look["hat"]
    if hat == "straw":
        d.ellipse([5, 3, 26, 8], fill=hexc("#d9b85c"), outline=hexc("#8f7330"))
        d.rounded_rectangle([10, 0, 21, 5], radius=2, fill=hexc("#e5c76c"), outline=hexc("#8f7330"))
        d.line([(10, 4), (21, 4)], fill=hexc("#a8452f"))
    elif hat == "helmet":
        d.rounded_rectangle([9, 1, 22, 9], radius=4, fill=hexc("#9aa0a8"), outline=hexc("#4a4f57"))
        d.line([(9, 7), (22, 7)], fill=hexc("#6b7079"))
        if direction == "down":
            d.rectangle([15, 7, 16, 12], fill=hexc("#6b7079"))
        d.polygon([(15, 1), (17, 1), (16, 0)], fill=hexc("#c0392b"))
    elif hat == "hood":
        hood = hexc(look.get("hood", "#2f3b2c"))
        d.rounded_rectangle([8, 1, 23, 12], radius=5, fill=hood, outline=outline)
        if direction == "down":
            d.rounded_rectangle([11, 5, 20, 13], radius=2, fill=skin)
            d.point([(13, 9), (18, 9)], fill=outline)
            d.rectangle([11, 11, 20, 14], fill=hexc(look.get("mask", "#1f2a1d")))
        elif direction in ("left", "right"):
            fx = 19 if direction == "right" else 11
            d.rectangle([fx - 1, 6, fx + 2, 11], fill=skin)
            d.point((fx if direction == "left" else fx + 1, 8), fill=outline)
    elif hat == "bun":
        d.ellipse([12, 0, 19, 6], fill=hair)
        d.rectangle([10, 4, 21, 6], fill=hair)
    elif hat == "bald":
        d.point([(13, 5), (14, 5)], fill=hexc("#ffffff", 120))
    elif hat == "tophat":
        d.rectangle([7, 4, 24, 6], fill=hexc("#1c1c22"))
        d.rectangle([10, -2, 21, 5], fill=hexc("#26262e"), outline=hexc("#111114"))
        d.line([(10, 3), (21, 3)], fill=hexc("#8f3b2b"))
    return img


LOOKS_EXTRA = {
    "astrid": dict(skin="#f0c29a", shirt="#e9e1cf", shirt_dark="#c9b99a", pants="#7a3b2e", boots="#3a2615",
                   hair="#c4562b", hat="bun", belt="#7a3b2e", girth=1),
    "freja": dict(skin="#efd2b6", shirt="#5b3a7a", shirt_dark="#43295c", pants="#43295c", boots="#2a1d33",
                  hair="#2b2135", hat="bun", belt="#c9a87a"),
    "torben": dict(skin="#d9a27a", shirt="#7a5a3a", shirt_dark="#5c4229", pants="#3a3330", boots="#1f1a17",
                   hair="#3a2a20", hat="bald", beard="#4a3426", girth=3, belt="#2b2420"),
    "warrior": dict(skin="#e8b88a", shirt="#8d939c", shirt_dark="#6b7079", pants="#4a4f57", boots="#2b2e33",
                    hair="#c9a05a", hat="helmet", belt="#7a3b2e", girth=1),
    "paladin": dict(skin="#efc8a0", shirt="#e8e4d8", shirt_dark="#b8b2a0", pants="#c9a24a", boots="#6b5a2b",
                    hair="#e8d9a0", hat="helmet", belt="#e8c66a", girth=2),
    "vagn": dict(skin="#e3b08a", shirt="#2f4a7a", shirt_dark="#22365a", pants="#1f2a40", boots="#141a26",
                 hair="#5a3d22", hat="helmet", belt="#e8c66a", girth=1),
    "ida": dict(skin="#f2c9a4", shirt="#d9534f", shirt_dark="#a83e3b", pants="#3f6fb0", boots="#5a3d22",
                hair="#e8b84a", hat="bun", belt="#f4efe2"),
    "malthe": dict(skin="#e0c0a0", shirt="#4a4a52", shirt_dark="#34343a", pants="#34343a", boots="#1a1a1e",
                   hair="#2b2b30", hat="hood", hood="#3a3a42", mask="#e0c0a0", belt="#8f2f2a", girth=1),
    "thief": dict(skin="#e3b48c", shirt="#3c4a35", shirt_dark="#2c3727", pants="#2b2a26", boots="#1a1916",
                  hair="#2b2a26", hat="hood", hood="#2f3b2c", belt="#5a3d22"),
}

LOOKS = {
    "player": dict(skin="#e8b88a", shirt="#4f7a3a", shirt_dark="#3c5e2c", pants="#6b4a2b",
                   boots="#3a2615", hair="#7a4a26", hat="straw", belt="#3a2615"),
    "henrik": dict(skin="#efc39a", shirt="#8f2f2a", shirt_dark="#6e2420", pants="#2e2a33",
                   boots="#18151a", hair="#9a9a9a", hat="tophat", beard="#b9b9b9", girth=2,
                   belt="#e8c66a"),
}

LOOKS.update(LOOKS_EXTRA)
for name, look in LOOKS.items():
    sheet = Image.new("RGBA", (T * 3, T * 4))
    for row, direction in enumerate(["down", "up", "left", "right"]):
        for f in range(3):
            sheet.paste(character(look, direction, f), (f * T, row * T))
    sheet.save(OUT / f"{name}.png")

print("Skrev", sorted(p.name for p in OUT.iterdir()))


# ================= Underverdenen =================
def rock(seed=41, base="#4a4038", hi="#5c5047", lo="#362e28"):
    rng = random.Random(seed)
    img = Image.new("RGBA", (T, T), hexc(base))
    speckle(img, [hi, lo], 160, rng)
    d = ImageDraw.Draw(img)
    for _ in range(3):  # sprækker
        x, y = rng.randrange(3, 28), rng.randrange(3, 28)
        d.line([(x, y), (x + rng.randrange(-5, 6), y + rng.randrange(3, 7))], fill=hexc("#241e1a"))
    for _ in range(4):  # små sten
        x, y = rng.randrange(2, 27), rng.randrange(2, 27)
        d.ellipse([x, y, x + 4, y + 3], fill=hexc(hi))
        d.line([(x + 1, y + 3), (x + 3, y + 3)], fill=hexc(lo))
    return img


def cave_floor():
    rng = random.Random(42)
    img = Image.new("RGBA", (T, T), hexc("#4d4036"))
    speckle(img, ["#584a3e", "#42372e", "#5e5043"], 140, rng)
    d = ImageDraw.Draw(img)
    for _ in range(3):
        x, y = rng.randrange(2, 28), rng.randrange(2, 28)
        d.ellipse([x, y, x + 3, y + 2], fill=hexc("#655647"))
        d.point((x + 1, y + 2), fill=hexc("#3a3029"))
    return img


def fungus_floor():
    rng = random.Random(43)
    img = Image.new("RGBA", (T, T), hexc("#34402c"))
    speckle(img, ["#3f4f33", "#4a3a55", "#2a3324", "#566a40"], 170, rng)
    d = ImageDraw.Draw(img)
    for _ in range(6):  # mos-tuer
        x, y = rng.randrange(2, 28), rng.randrange(2, 28)
        d.ellipse([x, y, x + 3, y + 2], fill=hexc("#4f6b3a"))
    return img


def heart():
    img = cave_floor()
    d = ImageDraw.Draw(img)
    d.ellipse([2, 2, 29, 29], fill=hexc("#5a1424", 90))
    d.rectangle([9, 23, 22, 29], fill=hexc("#3f3a36"))
    d.line([(9, 23), (22, 23)], fill=hexc("#5c5650"))
    d.polygon([(16, 3), (24, 12), (16, 23), (8, 12)], fill=hexc("#a3162f"))
    d.polygon([(16, 3), (24, 12), (16, 12)], fill=hexc("#d6324a"))
    d.polygon([(16, 6), (20, 12), (16, 17), (12, 12)], fill=hexc("#ff6a7a"))
    d.point([(14, 8), (15, 7)], fill=hexc("#ffd0d6"))
    return img


def ladder():
    img = cave_floor()
    d = ImageDraw.Draw(img)
    d.rectangle([12, 0, 19, 31], fill=hexc("#a08060", 60))  # lys fra oven
    for x in (9, 22):
        d.rectangle([x, 0, x + 2, 31], fill=hexc("#7a5230"))
    for y in range(3, 31, 6):
        d.rectangle([9, y, 24, y + 1], fill=hexc("#a87344"))
    return img


def water_vein():
    img = rock(44)
    d = ImageDraw.Draw(img)
    d.ellipse([3, 5, 28, 26], fill=hexc("#1f3a4d"))
    d.ellipse([6, 8, 25, 23], fill=hexc("#2c5670"))
    d.line([(10, 13), (16, 13)], fill=hexc("#6fa8c8"))
    d.line([(14, 18), (21, 18)], fill=hexc("#5a92b3"))
    d.point([(8, 25), (22, 27)], fill=hexc("#4f8fb3"))
    return img


def mark():
    img = new()
    d = ImageDraw.Draw(img)
    for k in range(-T, T, 8):
        d.line([(k, T), (k + T, 0)], fill=hexc("#e8c66a", 150), width=2)
    d.rectangle([0, 0, T - 1, T - 1], outline=hexc("#e8c66a", 230))
    d.rectangle([12, 12, 19, 19], fill=hexc("#2b2420", 200))  # hakke-ikon
    d.line([(13, 18), (18, 13)], fill=hexc("#c9a87a"))
    d.line([(15, 12), (19, 16)], fill=hexc("#cfd2d6"))
    return img


def crystal_vein():
    img = rock(46)
    d = ImageDraw.Draw(img)
    for (x, y, h) in [(8, 10, 12), (15, 6, 16), (22, 12, 10), (12, 18, 8)]:
        d.polygon([(x, y + h), (x + 3, y), (x + 6, y + h)], fill=hexc("#6fd6e0"))
        d.polygon([(x + 3, y), (x + 6, y + h), (x + 3, y + h)], fill=hexc("#3fa3b8"))
        d.point((x + 2, y + 3), fill=hexc("#e8ffff"))
    return img


def bench():
    img = cave_floor()
    d = ImageDraw.Draw(img)
    d.ellipse([4, 24, 28, 31], fill=(0, 0, 0, 80))
    d.rectangle([5, 18, 26, 27], fill=hexc("#5a3d22"), outline=hexc("#2b1d10"))
    d.line([(5, 18), (26, 18)], fill=hexc("#7a5230"))
    d.ellipse([8, 6, 20, 18], fill=hexc("#9fd8c8", 210), outline=hexc("#2b3a36"))
    d.rectangle([12, 1, 16, 7], fill=hexc("#9fd8c8", 210), outline=hexc("#2b3a36"))
    d.ellipse([10, 11, 18, 17], fill=hexc("#7d4fb0"))
    d.line([(16, 3), (24, 3), (24, 14)], fill=hexc("#b08a4e"), width=2)
    d.rectangle([21, 13, 26, 18], fill=hexc("#3a3a40"))
    d.point([(22, 12), (24, 11)], fill=hexc("#ff9a3c"))
    return img


def trap(kind):
    img = new()
    d = ImageDraw.Draw(img)
    if kind == "honey":
        d.ellipse([3, 8, 29, 28], fill=hexc("#d9a02b", 220))
        d.ellipse([7, 11, 20, 20], fill=hexc("#f2c44b", 230))
        d.point([(10, 13), (11, 13)], fill=hexc("#fff0b0"))
        return img
    if kind == "pit":
        d.rectangle([4, 6, 27, 27], fill=hexc("#5a3d22"), outline=hexc("#2b1d10"))
        for x in (10, 16, 22):
            d.line([(x, 6), (x, 27)], fill=hexc("#43301b"))
        d.line([(4, 6), (27, 27)], fill=hexc("#2b1d10"))
        d.rectangle([14, 14, 17, 17], fill=hexc("#8d9096"))
        return img
    if kind == "spore":
        d.ellipse([8, 14, 24, 26], fill=hexc("#5a4a3a"), outline=hexc("#2b2018"))
        for x, y in [(11, 16), (16, 14), (21, 17), (14, 21), (19, 22)]:
            d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=hexc("#c9e88a"))
        d.point([(10, 10), (20, 9), (15, 7)], fill=hexc("#d9f2a6", 180))
    else:
        for k, (x, y) in enumerate([(6, 26), (16, 28), (26, 25)]):
            d.line([(x, y), (x + (4 if k % 2 else -4), y - 12), (x, y - 18)], fill=hexc("#3f7333"), width=2)
            d.ellipse([x - 3, y - 22, x + 3, y - 16], fill=hexc("#8f2f4f"))
        d.ellipse([12, 14, 20, 22], fill=hexc("#5a8f3f"))
    return img


def wall_face():
    # Lægges over en klippe-celle, der har gulv under sig: giver klippen en forside (2,5D).
    img = new()
    d = ImageDraw.Draw(img)
    rng = random.Random(47)
    d.rectangle([0, 18, 31, 31], fill=hexc("#2f2722"))
    for y in range(18, 32, 4):
        d.line([(0, y), (31, y)], fill=hexc("#3a3029"))
    for _ in range(14):
        x, y = rng.randrange(0, 31), rng.randrange(19, 31)
        img.putpixel((x, y), hexc(rng.choice(["#463a31", "#231c18"])))
    d.line([(0, 18), (31, 18)], fill=hexc("#6a5b4e"))
    d.line([(0, 17), (31, 17)], fill=hexc("#1c1714", 160))
    return img


def floor_shadow():
    img = new()
    d = ImageDraw.Draw(img)
    for k in range(7):
        d.line([(0, k), (31, k)], fill=(0, 0, 0, 120 - k * 16))
    return img


def lava():
    img = new()
    d = ImageDraw.Draw(img)
    rng = random.Random(77)
    d.rectangle([0, 0, T - 1, T - 1], fill=hexc("#b8320f"))
    for _ in range(14):
        x, y = rng.randrange(0, T), rng.randrange(0, T)
        d.ellipse([x - 4, y - 3, x + 4, y + 3], fill=hexc("#f07a1a"))
    for _ in range(8):
        x, y = rng.randrange(2, T - 2), rng.randrange(2, T - 2)
        d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=hexc("#ffe06a"))
    for _ in range(5):
        x, y = rng.randrange(0, T - 6), rng.randrange(0, T)
        d.line([(x, y), (x + 6, y)], fill=hexc("#6a1a08"))
    return img


def stairs():
    img = cave_floor()
    d = ImageDraw.Draw(img)
    for k in range(6):
        c = 70 - k * 11
        d.rectangle([5, 4 + k * 4, 26, 7 + k * 4], fill=(c, int(c * 0.85), int(c * 0.75), 255))
        d.line([(5, 4 + k * 4), (26, 4 + k * 4)], fill=hexc("#8a7a68"))
    d.rectangle([5, 28, 26, 31], fill=hexc("#0a0807"))
    d.rectangle([3, 2, 4, 31], fill=hexc("#3d332b"))
    d.rectangle([27, 2, 28, 31], fill=hexc("#3d332b"))
    return img


UW_TILES = [("rock", rock()), ("floor", cave_floor()), ("fungus", fungus_floor()), ("heart", heart()),
            ("ladder", ladder()), ("water", water_vein()), ("bedrock", rock(45, "#2a2420", "#342c27", "#1c1815")),
            ("mark", mark()), ("crystal", crystal_vein()), ("bench", bench()), ("trap_spore", trap("spore")),
            ("trap_vine", trap("vine")), ("face", wall_face()), ("shadow", floor_shadow()),
            ("trap_honey", trap("honey")), ("trap_pit", trap("pit")), ("lava", lava()), ("stairs", stairs())]
sheet = Image.new("RGBA", (T * len(UW_TILES), T))
for i, (_, im) in enumerate(UW_TILES):
    sheet.paste(im, (i * T, 0))
sheet.save(OUT / "uw_tiles.png")
(OUT / "uw_tiles.txt").write_text("\n".join(f"{i} {n}" for i, (n, _) in enumerate(UW_TILES)))


def mushroom(stage):
    img = new()
    d = ImageDraw.Draw(img)
    rng = random.Random(50)
    if stage == 0:  # sporer
        for _ in range(9):
            x, y = rng.randrange(6, 26), rng.randrange(8, 26)
            img.putpixel((x, y), hexc("#b9d98a"))
        return img
    spots = [(10, 22), (20, 20), (15, 14)][: stage]
    sizes = {1: 3, 2: 5, 3: 7}
    for k, (x, y) in enumerate(spots):
        s = sizes[stage] - k
        d.rectangle([x - 1, y, x + 1, y + s], fill=hexc("#d9d2c0"))
        cap = "#7d4fb0" if stage < 3 else "#9b6ad6"
        d.pieslice([x - s, y - s // 2 - 1, x + s, y + s // 2 + 1], 180, 360, fill=hexc(cap))
        d.point([(x - s // 2, y - 1), (x + s // 3, y - s // 3)], fill=hexc("#e6d8ff"))
    if stage == 3:  # moden: svag glød
        glow = Image.new("RGBA", (T, T), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([2, 4, 30, 30], fill=(170, 120, 255, 45))
        img = Image.alpha_composite(glow, img)
    return img


def sleepcap():
    img = new()
    d = ImageDraw.Draw(img)
    glow = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([1, 3, 31, 31], fill=(90, 160, 255, 60))
    for (x, y, s_) in [(11, 21, 6), (21, 19, 5), (16, 13, 4)]:
        d.rectangle([x - 1, y, x + 1, y + s_], fill=hexc("#cfd8e8"))
        d.pieslice([x - s_, y - s_ // 2 - 1, x + s_, y + s_ // 2 + 1], 180, 360, fill=hexc("#3f6fd6"))
        d.point([(x - s_ // 2, y - 1), (x + s_ // 3, y - s_ // 3)], fill=hexc("#cfe6ff"))
    d.text((22, 2), "z", fill=hexc("#cfe6ff"))
    return Image.alpha_composite(glow, img)


ms = Image.new("RGBA", (T * 5, T))
for s in range(4):
    ms.paste(mushroom(s), (s * T, 0))
ms.paste(sleepcap(), (4 * T, 0))
ms.save(OUT / "mushrooms.png")


def imp(frame):
    img = new()
    d = ImageDraw.Draw(img)
    body, dark, belly = hexc("#b0403a"), hexc("#7a2a28"), hexc("#d77a5c")
    out = hexc("#1f1712")
    bob = {0: 0, 1: -1, 2: 0}[frame]
    d.ellipse([9, 28, 23, 31], fill=(0, 0, 0, 70))
    la, lb = {0: (0, 0), 1: (-1, 1), 2: (1, -1)}[frame]
    d.rectangle([12 + la, 24, 14 + la, 29], fill=dark)
    d.rectangle([18 + lb, 24, 20 + lb, 29], fill=dark)
    d.line([(21, 22), (26, 20), (27, 16)], fill=dark, width=2)  # hale
    d.polygon([(27, 14), (29, 17), (25, 17)], fill=dark)
    d.ellipse([9, 15 + bob, 23, 27 + bob], fill=body, outline=out)
    d.ellipse([12, 19 + bob, 20, 26 + bob], fill=belly)
    d.ellipse([7, 5 + bob, 25, 19 + bob], fill=body, outline=out)  # stort hoved
    d.polygon([(9, 8 + bob), (6, 1 + bob), (12, 6 + bob)], fill=hexc("#e8dcc0"))  # horn
    d.polygon([(23, 8 + bob), (26, 1 + bob), (20, 6 + bob)], fill=hexc("#e8dcc0"))
    d.ellipse([10, 9 + bob, 15, 14 + bob], fill=hexc("#f6e86a"))
    d.ellipse([17, 9 + bob, 22, 14 + bob], fill=hexc("#f6e86a"))
    d.point([(13, 12 + bob), (20, 12 + bob)], fill=out)
    d.line([(13, 16 + bob), (19, 16 + bob)], fill=out)
    d.point([(14, 17 + bob), (18, 17 + bob)], fill=hexc("#ffffff"))  # tænder
    d.line([(8, 18 + bob), (5, 22 + bob)], fill=body, width=2)  # arme
    d.line([(24, 18 + bob), (27, 22 + bob)], fill=body, width=2)
    return img


def myconid(frame):
    img = new()
    d = ImageDraw.Draw(img)
    stalk, stalk_d = hexc("#e3d6bd"), hexc("#b8a88b")
    cap, cap_d = hexc("#b0443a"), hexc("#7f2c26")
    out = hexc("#2a1f17")
    sway = {0: 0, 1: -1, 2: 1}[frame]
    d.ellipse([8, 28, 24, 31], fill=(0, 0, 0, 70))
    la, lb = {0: (0, 0), 1: (-1, 1), 2: (1, -1)}[frame]
    d.rectangle([11 + la, 25, 14 + la, 29], fill=stalk_d)
    d.rectangle([18 + lb, 25, 21 + lb, 29], fill=stalk_d)
    d.rounded_rectangle([10, 13, 22, 27], radius=4, fill=stalk, outline=out)
    d.point([(14, 18), (18, 18)], fill=out)  # øjne
    d.line([(15, 22), (17, 22)], fill=stalk_d)
    d.line([(9, 17), (6, 22)], fill=stalk_d, width=2)
    d.line([(23, 17), (26, 22)], fill=stalk_d, width=2)
    d.pieslice([3 + sway, 2, 29 + sway, 24], 180, 360, fill=cap, outline=out)
    d.line([(4 + sway, 13), (28 + sway, 13)], fill=cap_d)
    for x, y in [(9, 7), (17, 5), (23, 9), (13, 10)]:
        d.ellipse([x + sway, y, x + 2 + sway, y + 2], fill=hexc("#f4efe2"))
    for k in range(3):  # sporer
        img.putpixel((6 + k * 9, 1 + (k + frame) % 3), hexc("#d9f2a6", 200))
    return img


def golem(frame):
    img = new()
    d = ImageDraw.Draw(img)
    stone, dark, light = hexc("#7d7a72"), hexc("#4f4c46"), hexc("#a19d93")
    out = hexc("#26241f")
    bob = {0: 0, 1: -1, 2: 0}[frame]
    d.ellipse([5, 27, 27, 31], fill=(0, 0, 0, 80))
    la, lb = {0: (0, 0), 1: (-1, 1), 2: (1, -1)}[frame]
    d.rectangle([9 + la, 22, 14 + la, 29], fill=dark, outline=out)
    d.rectangle([18 + lb, 22, 23 + lb, 29], fill=dark, outline=out)
    d.rounded_rectangle([6, 9 + bob, 26, 25 + bob], radius=4, fill=stone, outline=out)
    d.line([(9, 15 + bob), (14, 18 + bob), (12, 22 + bob)], fill=dark)
    d.line([(20, 12 + bob), (23, 17 + bob)], fill=dark)
    d.rounded_rectangle([10, 2 + bob, 22, 11 + bob], radius=3, fill=light, outline=out)
    d.rectangle([12, 6 + bob, 14, 7 + bob], fill=hexc("#6fd6e0"))
    d.rectangle([18, 6 + bob, 20, 7 + bob], fill=hexc("#6fd6e0"))
    d.rounded_rectangle([1, 11 + bob, 6, 24 + bob], radius=2, fill=stone, outline=out)
    d.rounded_rectangle([26, 11 + bob, 31, 24 + bob], radius=2, fill=stone, outline=out)
    d.polygon([(15, 13 + bob), (17, 13 + bob), (16, 17 + bob)], fill=hexc("#6fd6e0"))
    return img


def gargoyle(frame):
    img = new()
    d = ImageDraw.Draw(img)
    stone, dark, light = hexc("#6b6762"), hexc("#45423e"), hexc("#8a8580")
    flap = {0: 0, 1: -3, 2: 2}[frame]
    d.ellipse([7, 27, 25, 31], fill=(0, 0, 0, 80))
    d.polygon([(2, 10 + flap), (11, 16), (9, 26)], fill=dark)
    d.polygon([(30, 10 + flap), (21, 16), (23, 26)], fill=dark)
    d.rounded_rectangle([10, 14, 22, 28], radius=4, fill=stone)
    d.rounded_rectangle([10, 4, 21, 16], radius=4, fill=light)
    d.polygon([(10, 6), (8, 0), (13, 4)], fill=dark)
    d.polygon([(21, 6), (23, 0), (18, 4)], fill=dark)
    d.rectangle([12, 9, 14, 10], fill=hexc("#ff7a3c"))
    d.rectangle([17, 9, 19, 10], fill=hexc("#ff7a3c"))
    d.line([(13, 13), (18, 13)], fill=dark)
    return img


def hellhound(frame):
    img = new()
    d = ImageDraw.Draw(img)
    body, dark, glow = hexc("#2b1f1c"), hexc("#1a1210"), hexc("#ff6a2a")
    la, lb = {0: (0, 0), 1: (-2, 2), 2: (2, -2)}[frame]
    d.ellipse([4, 27, 28, 31], fill=(0, 0, 0, 80))
    for x, o in [(7, la), (11, lb), (19, la), (23, lb)]:
        d.rectangle([x + o, 22, x + o + 2, 29], fill=dark)
    d.rounded_rectangle([5, 14, 25, 24], radius=5, fill=body)
    d.line([(6, 15), (24, 15)], fill=hexc("#4a2a20"))
    d.polygon([(25, 16), (30, 11), (29, 18)], fill=body)  # hale
    d.point([(30, 11)], fill=glow)
    d.rounded_rectangle([1, 8, 13, 19], radius=4, fill=body)
    d.polygon([(3, 9), (2, 3), (7, 8)], fill=dark)
    d.polygon([(10, 9), (11, 3), (7, 8)], fill=dark)
    d.rectangle([3, 12, 5, 13], fill=glow)
    d.rectangle([8, 12, 10, 13], fill=glow)
    d.line([(2, 17), (8, 17)], fill=glow)
    return img


def imp_armed(frame):
    img = imp(frame)
    d = ImageDraw.Draw(img)
    bob = {0: 0, 1: -1, 2: 0}[frame]
    d.line([(27, 26 + bob), (29, 6 + bob)], fill=hexc("#7a5230"), width=2)
    d.polygon([(28, 2 + bob), (31, 8 + bob), (27, 8 + bob)], fill=hexc("#cfd2d6"))
    return img


def vampire(frame):
    img = new()
    d = ImageDraw.Draw(img)
    bob = {0: 0, 1: -1, 2: 0}[frame]
    sw = {0: 0, 1: 1, 2: -1}[frame]
    d.ellipse([6, 27, 26, 31], fill=(0, 0, 0, 90))
    # Kappe (rød indvendig)
    d.polygon([(6 - sw, 28), (10, 10 + bob), (22, 10 + bob), (26 + sw, 28)], fill=hexc("#1a1420"))
    d.polygon([(10, 27), (12, 13 + bob), (20, 13 + bob), (22, 27)], fill=hexc("#7a1424"))
    d.rectangle([13, 14 + bob, 18, 27], fill=hexc("#2a2230"))
    d.line([(15, 15 + bob), (15, 26)], fill=hexc("#e8e0ff"))
    # Høj krave
    d.polygon([(9, 6 + bob), (12, 12 + bob), (10, 13 + bob)], fill=hexc("#7a1424"))
    d.polygon([(23, 6 + bob), (20, 12 + bob), (22, 13 + bob)], fill=hexc("#7a1424"))
    # Hoved
    d.rounded_rectangle([11, 2 + bob, 20, 12 + bob], radius=3, fill=hexc("#d8d4e0"), outline=hexc("#3a3440"))
    d.polygon([(11, 3 + bob), (15, 7 + bob), (20, 3 + bob), (20, 1 + bob), (11, 1 + bob)], fill=hexc("#16121c"))
    d.point([(13, 7 + bob), (18, 7 + bob)], fill=hexc("#ff3355"))
    d.point([(14, 10 + bob), (17, 10 + bob)], fill=hexc("#ffffff"))
    return img


def salamander(frame):
    img = new()
    d = ImageDraw.Draw(img)
    body, dark, glow = hexc("#d8502a"), hexc("#8a2a14"), hexc("#ffd45a")
    la, lb = {0: (0, 0), 1: (-2, 2), 2: (2, -2)}[frame]
    d.ellipse([3, 26, 29, 31], fill=(0, 0, 0, 80))
    for x, o in [(8, la), (12, lb), (19, la), (23, lb)]:
        d.rectangle([x + o, 24, x + o + 2, 29], fill=dark)
    d.polygon([(24, 22), (31, 17), (30, 24)], fill=body)  # hale
    d.rounded_rectangle([6, 17, 26, 26], radius=5, fill=body)
    for x in (10, 15, 20):
        d.ellipse([x, 19, x + 2, 21], fill=glow)
    d.rounded_rectangle([1, 13, 12, 23], radius=5, fill=body, outline=dark)
    d.point([(4, 16), (8, 16)], fill=hexc("#1a0a05"))
    d.line([(3, 20), (8, 20)], fill=dark)
    d.point([(16, 14), (20, 12)], fill=glow)  # gnister
    return img


for name, fn in [("imp", imp), ("myconid", myconid), ("golem", golem), ("gargoyle", gargoyle), ("hellhound", hellhound),
                 ("imp_armed", imp_armed), ("vampire", vampire), ("salamander", salamander)]:
    sh = Image.new("RGBA", (T * 3, T))
    for f in range(3):
        sh.paste(fn(f), (f * T, 0))
    sh.save(OUT / f"{name}.png")
print("Underverden-grafik skrevet")


# ================= 2,5D-klippeblokke =================
# Hver blok er 32x44: de øverste 32 px er toppen (forskudt 12 px op), de nederste 12 px forsiden.
# 16 varianter pr. type efter hvilke naboer der er ÅBNE: bit 1 = nord, 2 = øst, 4 = syd, 8 = vest.
BH = 44
FACE = 12


def block(kind, mask, seed):
    rng = random.Random(seed * 31 + mask)
    pal = {
        "rock": ("#221d1a", "#2b2521", "#191513", "#6e5e50", "#5e5044", "#3d332b", "#7a6a5a"),
        "crystal": ("#221d1a", "#2b2521", "#191513", "#6e5e50", "#5e5044", "#3d332b", "#7a6a5a"),
        "bedrock": ("#141110", "#1a1614", "#0e0c0b", "#3f3630", "#352d28", "#221d1a", "#4f453d"),
        "water": ("#221d1a", "#2b2521", "#191513", "#6e5e50", "#5e5044", "#3d332b", "#7a6a5a"),
        "vault": ("#1e1826", "#2a2236", "#15111c", "#4a3f5c", "#3d334d", "#2a2236", "#7a6a9a"),
        "ore": ("#221d1a", "#2b2521", "#191513", "#6e5e50", "#5e5044", "#3d332b", "#7a6a5a"),
        "geode": ("#221d1a", "#2b2521", "#191513", "#6e5e50", "#5e5044", "#3d332b", "#7a6a5a"),
    }[kind]
    top, top_hi, top_lo, face, face_mid, face_lo, rim = [hexc(c) for c in pal]
    img = Image.new("RGBA", (T, BH), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Top
    d.rectangle([0, 0, T - 1, T - 1], fill=top)
    for _ in range(90):
        x, y = rng.randrange(0, T), rng.randrange(0, T)
        img.putpixel((x, y), rng.choice([top_hi, top_lo]))
    for _ in range(3):
        x, y = rng.randrange(3, 27), rng.randrange(3, 27)
        d.ellipse([x, y, x + 4, y + 3], fill=top_hi)
        d.line([(x + 1, y + 3), (x + 3, y + 3)], fill=top_lo)
    # Forside
    d.rectangle([0, T, T - 1, BH - 1], fill=face)
    for y in range(T + 3, BH, 4):
        d.line([(0, y), (T - 1, y)], fill=face_mid)
    for _ in range(18):
        x, y = rng.randrange(0, T), rng.randrange(T, BH)
        img.putpixel((x, y), rng.choice([face_mid, face_lo, top_hi]))
    d.line([(0, BH - 1), (T - 1, BH - 1)], fill=face_lo)
    d.line([(0, BH - 2), (T - 1, BH - 2)], fill=face_lo)
    if kind == "crystal":
        for (x, y, h) in [(7, 9, 10), (15, 5, 14), (22, 11, 9), (11, 19, 7)]:
            d.polygon([(x, y + h), (x + 3, y), (x + 6, y + h)], fill=hexc("#6fd6e0"))
            d.polygon([(x + 3, y), (x + 6, y + h), (x + 3, y + h)], fill=hexc("#3fa3b8"))
            d.point((x + 2, y + 3), fill=hexc("#e8ffff"))
        for x in (6, 19):
            d.polygon([(x, BH - 3), (x + 3, T + 3), (x + 6, BH - 3)], fill=hexc("#4fb8c8"))
    if kind == "ore":
        for (x, y) in [(6, 7), (18, 5), (12, 15), (22, 18), (7, 22), (25, 10)]:
            d.rectangle([x, y, x + 3, y + 2], fill=hexc("#b0643a"))
            d.point((x + 1, y), fill=hexc("#e89a5a"))
        for x in (8, 21):
            d.rectangle([x, T + 3, x + 3, T + 5], fill=hexc("#a05a32"))
    if kind == "geode":
        d.ellipse([7, 7, 24, 24], fill=hexc("#3a2040"))
        for (x, y, h, c1, c2) in [(10, 12, 8, "#e06ad0", "#a03a9a"), (15, 9, 11, "#ff9ae8", "#c05ab8"), (19, 13, 7, "#d05ac0", "#8a2a80")]:
            d.polygon([(x, y + h), (x + 2, y), (x + 4, y + h)], fill=hexc(c1))
            d.polygon([(x + 2, y), (x + 4, y + h), (x + 2, y + h)], fill=hexc(c2))
        d.point((16, 11), fill=hexc("#ffffff"))
    if kind == "vault":
        for x in range(0, T, 8):  # murede sten i forsiden
            d.line([(x, T), (x, BH - 1)], fill=hexc("#2a2236"))
        d.rectangle([12, 10, 19, 17], outline=hexc("#6a5a8a"))
        d.point([(15, 13), (16, 14)], fill=hexc("#c04a6a"))
    if kind == "water":
        d.ellipse([4, 5, 27, 26], fill=hexc("#1f3a4d"))
        d.ellipse([7, 8, 24, 23], fill=hexc("#2c5670"))
        d.line([(10, 13), (16, 13)], fill=hexc("#6fa8c8"))
        d.line([(14, 18), (21, 18)], fill=hexc("#5a92b3"))
        for x in (9, 20, 25):
            d.line([(x, T + 1), (x, BH - 3)], fill=hexc("#3f6f8f"))  # siver ned ad forsiden
    # Kanter: lys kant og mørk kontur, hvor naboen er åben
    if mask & 1:
        d.line([(0, 0), (T - 1, 0)], fill=hexc("#1a1512"))
        d.line([(0, 1), (T - 1, 1)], fill=rim)
    if mask & 8:
        d.line([(0, 0), (0, T - 1)], fill=hexc("#1a1512"))
        d.line([(1, 1), (1, T - 1)], fill=rim)
        d.line([(0, T), (0, BH - 1)], fill=face_lo)
    if mask & 2:
        d.line([(T - 1, 0), (T - 1, T - 1)], fill=hexc("#1a1512"))
        d.line([(T - 2, 1), (T - 2, T - 1)], fill=top_lo)
        d.line([(T - 1, T), (T - 1, BH - 1)], fill=face_lo)
    if mask & 4:
        d.line([(0, T - 1), (T - 1, T - 1)], fill=rim)  # læben over forsiden
    return img


KINDS = ["rock", "crystal", "bedrock", "water", "vault", "ore", "geode"]
bs = Image.new("RGBA", (T * 16, BH * len(KINDS)))
for k, kind in enumerate(KINDS):
    for mask in range(16):
        bs.paste(block(kind, mask, k + 5), (mask * T, k * BH))
bs.save(OUT / "uw_blocks.png")


def heart_tall():
    img = Image.new("RGBA", (T, 52), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([3, 44, 29, 51], fill=(0, 0, 0, 90))
    d.rectangle([7, 38, 24, 48], fill=hexc("#3f3a36"), outline=hexc("#1f1c1a"))
    d.rectangle([5, 36, 26, 39], fill=hexc("#5c5650"), outline=hexc("#1f1c1a"))
    d.polygon([(16, 2), (27, 18), (16, 36), (5, 18)], fill=hexc("#a3162f"), outline=hexc("#4a0a16"))
    d.polygon([(16, 2), (27, 18), (16, 18)], fill=hexc("#d6324a"))
    d.polygon([(16, 7), (22, 18), (16, 28), (10, 18)], fill=hexc("#ff6a7a"))
    d.point([(13, 11), (14, 10), (12, 13)], fill=hexc("#ffd0d6"))
    return img


def bench_tall():
    img = Image.new("RGBA", (T, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([3, 37, 29, 43], fill=(0, 0, 0, 90))
    d.rectangle([4, 28, 27, 39], fill=hexc("#5a3d22"), outline=hexc("#2b1d10"))
    d.rectangle([4, 26, 27, 29], fill=hexc("#7a5230"), outline=hexc("#2b1d10"))
    d.line([(6, 39), (6, 42)], fill=hexc("#2b1d10"))
    d.line([(25, 39), (25, 42)], fill=hexc("#2b1d10"))
    d.ellipse([6, 10, 19, 26], fill=hexc("#9fd8c8", 220), outline=hexc("#2b3a36"))
    d.rectangle([10, 2, 15, 11], fill=hexc("#9fd8c8", 220), outline=hexc("#2b3a36"))
    d.ellipse([8, 16, 17, 25], fill=hexc("#7d4fb0"))
    d.point([(9, 14), (10, 13)], fill=hexc("#ffffff"))
    d.line([(15, 4), (24, 4), (24, 18)], fill=hexc("#b08a4e"), width=2)
    d.rectangle([20, 18, 27, 26], fill=hexc("#3a3a40"), outline=hexc("#1c1c20"))
    d.point([(22, 17), (24, 16), (23, 15)], fill=hexc("#ff9a3c"))
    return img


def vault_door():
    img = Image.new("RGBA", (T, BH), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, T - 1, T - 1], fill=hexc("#1e1826"))
    d.rectangle([0, T, T - 1, BH - 1], fill=hexc("#4a3f5c"))
    d.rounded_rectangle([5, 8, 26, BH - 1], radius=6, fill=hexc("#3a3a40"), outline=hexc("#15111c"))
    for y in (16, 26, 36):
        d.line([(6, y), (25, y)], fill=hexc("#55555e"))
    d.polygon([(16, 22), (20, 26), (16, 31), (12, 26)], fill=hexc("#a3162f"))  # hjerteformet nøglehul
    d.point([(16, 26)], fill=hexc("#1a1512"))
    return img


def chest():
    img = Image.new("RGBA", (T, 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([3, 33, 29, 39], fill=(0, 0, 0, 90))
    d.rectangle([4, 18, 27, 35], fill=hexc("#7a5230"), outline=hexc("#2b1d10"))
    d.pieslice([4, 8, 27, 28], 180, 360, fill=hexc("#8a5a33"), outline=hexc("#2b1d10"))
    for x in (8, 23):
        d.line([(x, 12), (x, 35)], fill=hexc("#c9a24a"), width=2)
    d.rectangle([14, 20, 17, 25], fill=hexc("#e8c66a"), outline=hexc("#6b5a2b"))
    return img


def statue():
    img = Image.new("RGBA", (T, 52), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([3, 44, 29, 51], fill=(0, 0, 0, 90))
    d.rectangle([6, 38, 25, 48], fill=hexc("#5c5853"), outline=hexc("#2b2826"))
    d.polygon([(2, 16), (10, 22), (8, 34)], fill=hexc("#6b6762"))  # vinger
    d.polygon([(29, 16), (21, 22), (23, 34)], fill=hexc("#6b6762"))
    d.rounded_rectangle([9, 18, 22, 38], radius=4, fill=hexc("#7f7a74"), outline=hexc("#3a3632"))
    d.rounded_rectangle([10, 6, 21, 19], radius=4, fill=hexc("#8a8580"), outline=hexc("#3a3632"))
    d.polygon([(10, 8), (8, 1), (13, 6)], fill=hexc("#6b6762"))
    d.polygon([(21, 8), (23, 1), (18, 6)], fill=hexc("#6b6762"))
    d.point([(13, 12), (18, 12)], fill=hexc("#2b2826"))
    return img


def cage():
    img = Image.new("RGBA", (T, BH), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([2, BH - 7, 30, BH - 1], fill=(0, 0, 0, 90))
    d.rectangle([3, BH - 6, 28, BH - 2], fill=hexc("#3a3a40"))
    d.rectangle([3, 2, 28, 6], fill=hexc("#3a3a40"))
    for x in range(4, 29, 5):
        d.line([(x, 4), (x, BH - 4)], fill=hexc("#6b6b75"), width=2)
    d.line([(16, 0), (16, 3)], fill=hexc("#6b6b75"))
    return img


def coffin():
    img = Image.new("RGBA", (T, 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([2, 33, 30, 39], fill=(0, 0, 0, 100))
    d.polygon([(9, 4), (23, 4), (27, 14), (23, 36), (9, 36), (5, 14)], fill=hexc("#3a3036"), outline=hexc("#15111c"))
    d.polygon([(10, 6), (22, 6), (25, 14), (22, 33), (10, 33), (7, 14)], fill=hexc("#4a3e46"))
    d.line([(16, 10), (16, 26)], fill=hexc("#a3162f"), width=2)
    d.line([(11, 15), (21, 15)], fill=hexc("#a3162f"), width=2)
    d.rectangle([5, 34, 27, 37], fill=hexc("#2a2228"))
    return img


def gate():
    img = Image.new("RGBA", (T * 2, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([4, 56, 60, 63], fill=(0, 0, 0, 110))
    d.rectangle([4, 10, 13, 60], fill=hexc("#3a3448"), outline=hexc("#15111c"))
    d.rectangle([50, 10, 59, 60], fill=hexc("#3a3448"), outline=hexc("#15111c"))
    d.pieslice([4, 0, 59, 36], 180, 360, fill=hexc("#3a3448"), outline=hexc("#15111c"))
    d.pieslice([14, 8, 49, 40], 180, 360, fill=hexc("#120e18"))
    d.rectangle([14, 24, 49, 60], fill=hexc("#120e18"))
    for k in range(5):
        d.ellipse([24 - k, 30 - k, 39 + k, 45 + k], outline=hexc("#6a3aa0", 200 - k * 35))
    d.polygon([(31, 33), (35, 37), (31, 42), (27, 37)], fill=hexc("#ff3355"))
    for (x, y) in [(8, 20), (54, 20), (8, 40), (54, 40), (31, 4)]:
        d.point((x, y), fill=hexc("#c08aff"))
    return img


coffin().save(OUT / "uw_coffin.png")
gate().save(OUT / "uw_gate.png")
vault_door().save(OUT / "uw_door.png")
chest().save(OUT / "uw_chest.png")
statue().save(OUT / "uw_statue.png")
cage().save(OUT / "uw_cage.png")
heart_tall().save(OUT / "uw_heart.png")
bench_tall().save(OUT / "uw_bench.png")
print("2,5D-blokke skrevet")


# ================= 2,5D-rekvisitter til overfladen =================
# Ark med rammer på 32x56, bundjusteret: fødderne/rødderne står i bunden af rammen.
PH = 56


def prop_canvas():
    return Image.new("RGBA", (T, PH), (0, 0, 0, 0))


def tall_tree(variant):
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    rng = random.Random(70 + variant)
    d.ellipse([3, PH - 9, 29, PH - 1], fill=(20, 40, 10, 110))
    d.rectangle([13, PH - 24, 18, PH - 3], fill=hexc("#5a3d22"))
    d.line([(13, PH - 24), (13, PH - 3)], fill=hexc("#43301b"))
    d.line([(18, PH - 22), (18, PH - 4)], fill=hexc("#6e4d2c"))
    d.line([(16, PH - 3), (21, PH - 1)], fill=hexc("#43301b"))
    d.line([(14, PH - 3), (10, PH - 1)], fill=hexc("#43301b"))
    if variant == 0:
        d.ellipse([1, 4, 31, 38], fill=hexc("#2a4f22"))
        d.ellipse([2, 2, 29, 33], fill=hexc("#356b2b"))
        d.ellipse([5, 3, 22, 20], fill=hexc("#4a8a38"))
        d.ellipse([8, 4, 16, 11], fill=hexc("#66a84a"))
        speckle(img, ["#2a4f22", "#5a9a40"], 70, rng, (4, 6, 28, 34))
    else:  # gran
        for k, (w, y) in enumerate([(14, 4), (12, 12), (15, 20), (14, 28)]):
            d.polygon([(16, y - 6), (16 - w, y + 10), (16 + w, y + 10)], fill=hexc("#24452a" if k % 2 else "#2e5a34"))
            d.line([(16, y - 6), (16 - w + 2, y + 9)], fill=hexc("#4a7a4a"))
    return img


def tall_lamp():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([9, PH - 6, 23, PH - 1], fill=(0, 0, 0, 80))
    d.rectangle([15, 12, 17, PH - 3], fill=hexc("#2b2b30"))
    d.rectangle([11, PH - 5, 21, PH - 2], fill=hexc("#2b2b30"))
    d.rectangle([10, 2, 22, 13], fill=hexc("#3a3a40"), outline=hexc("#1c1c20"))
    d.rectangle([12, 4, 20, 11], fill=hexc("#ffd27a"))
    d.polygon([(9, 2), (23, 2), (16, -3)], fill=hexc("#2b2b30"))
    return img


def from_tile(fn, lift=0, keep_ground=False):
    """Genbrug en 32x32-flise, men skær græs/brosten væk og stil den i bunden af en høj ramme."""
    src = fn()
    img = prop_canvas()
    img.paste(src, (0, PH - T - lift), src)
    return img


def tall_well():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([3, PH - 9, 29, PH - 1], fill=(0, 0, 0, 80))
    d.ellipse([4, PH - 20, 27, PH - 3], fill=hexc("#7f7a74"), outline=hexc("#4a4642"))
    d.ellipse([7, PH - 18, 24, PH - 8], fill=hexc("#1f2a33"))
    d.rectangle([4, PH - 13, 27, PH - 6], fill=hexc("#8a8580"))
    for x in range(5, 27, 5):
        d.line([(x, PH - 13), (x, PH - 6)], fill=hexc("#6b6762"))
    d.rectangle([5, PH - 40, 7, PH - 12], fill=hexc("#5a3d22"))
    d.rectangle([24, PH - 40, 26, PH - 12], fill=hexc("#5a3d22"))
    d.polygon([(1, PH - 40), (30, PH - 40), (16, PH - 50)], fill=hexc("#8f3b2b"), outline=hexc("#5a2218"))
    d.line([(16, PH - 38), (16, PH - 22)], fill=hexc("#c9a87a"))
    d.rectangle([13, PH - 24, 19, PH - 19], fill=hexc("#7a5230"))
    return img


def tall_stall():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([1, PH - 7, 31, PH - 1], fill=(0, 0, 0, 70))
    d.rectangle([2, PH - 40, 3, PH - 2], fill=hexc("#5a3d22"))
    d.rectangle([28, PH - 40, 29, PH - 2], fill=hexc("#5a3d22"))
    for i, x in enumerate(range(0, T, 6)):
        d.rectangle([x, PH - 46, x + 5, PH - 36], fill=hexc("#b8432f" if i % 2 == 0 else "#efe3c8"))
    for x in range(0, T, 6):
        d.pieslice([x, PH - 39, x + 6, PH - 33], 0, 180, fill=hexc("#b8432f"))
    d.rectangle([0, PH - 16, 31, PH - 6], fill=hexc("#8a5a33"), outline=hexc("#5a3d22"))
    d.line([(0, PH - 16), (31, PH - 16)], fill=hexc("#a87344"))
    d.ellipse([5, PH - 21, 12, PH - 15], fill=hexc("#b08a4e"))
    d.ellipse([11, PH - 20, 17, PH - 15], fill=hexc("#c49a5a"))
    d.ellipse([19, PH - 21, 26, PH - 15], fill=hexc("#e8862b"))
    return img


def strip_ground(fn, ground_colors):
    """Fjern grundfarven fra en gammel flise, så kun genstanden er tilbage."""
    src = fn().convert("RGBA")
    px = src.load()
    for y in range(T):
        for x in range(T):
            r, g, b, a = px[x, y]
            # græs (grønlig) og sti/brosten fjernes, men kun hvis de ligner baggrunden
            if any(abs(r - c[0]) + abs(g - c[1]) + abs(b - c[2]) < 40 for c in ground_colors):
                px[x, y] = (0, 0, 0, 0)
    img = prop_canvas()
    img.paste(src, (0, PH - T), src)
    return img


def bush_t():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    b = PH - T
    d.ellipse([4, b + 22, 28, b + 31], fill=(20, 40, 10, 110))
    d.ellipse([3, b + 8, 29, b + 28], fill=hexc("#2a4f22"))
    d.ellipse([4, b + 7, 27, b + 25], fill=hexc("#356b2b"))
    d.ellipse([7, b + 8, 21, b + 19], fill=hexc("#4a8a38"))
    for x, y in [(10, 14), (20, 18), (15, 22), (23, 12)]:
        d.ellipse([x - 1, b + y - 1, x + 1, b + y + 1], fill=hexc("#c0392b"))
    return img


def barrel_t():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    b = PH - T
    d.ellipse([7, b + 25, 25, b + 31], fill=(0, 0, 0, 70))
    d.rounded_rectangle([8, b + 6, 24, b + 28], radius=4, fill=hexc("#8a5a33"), outline=hexc("#3a2615"))
    for x in (12, 16, 20):
        d.line([(x, b + 9), (x, b + 26)], fill=hexc("#7a4e2c"))
    for y in (10, 23):
        d.line([(8, b + y), (24, b + y)], fill=hexc("#4f5257"), width=2)
    d.ellipse([8, b + 4, 24, b + 10], fill=hexc("#a87344"), outline=hexc("#3a2615"))
    return img


def board():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([5, PH - 6, 27, PH - 1], fill=(0, 0, 0, 70))
    d.rectangle([6, PH - 30, 8, PH - 2], fill=hexc("#5a3d22"))
    d.rectangle([23, PH - 30, 25, PH - 2], fill=hexc("#5a3d22"))
    d.rectangle([3, PH - 40, 28, PH - 18], fill=hexc("#8a5a33"), outline=hexc("#3a2615"))
    d.polygon([(1, PH - 40), (30, PH - 40), (16, PH - 47)], fill=hexc("#6b4a2b"))
    for x, y, c in [(6, PH - 37, "#f4efe2"), (15, PH - 36, "#e8dcc0"), (8, PH - 28, "#efe3c8"), (18, PH - 27, "#f4efe2")]:
        d.rectangle([x, y, x + 7, y + 7], fill=hexc(c))
        d.line([(x + 1, y + 2), (x + 5, y + 2)], fill=hexc("#8a7f6a"))
        d.point((x + 3, y), fill=hexc("#c0392b"))
    return img


def mill_ruin():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([2, PH - 8, 30, PH - 1], fill=(0, 0, 0, 80))
    d.polygon([(6, PH - 2), (9, PH - 34), (23, PH - 34), (26, PH - 2)], fill=hexc("#8a8580"), outline=hexc("#4a4642"))
    for y in range(PH - 30, PH - 2, 5):
        d.line([(8, y), (24, y)], fill=hexc("#6b6762"))
    d.rectangle([13, PH - 12, 19, PH - 2], fill=hexc("#2b2420"))
    d.polygon([(8, PH - 34), (16, PH - 44), (24, PH - 34)], fill=hexc("#5a3d22"))
    d.line([(16, PH - 38), (3, PH - 52)], fill=hexc("#6b4a2b"), width=2)  # knækket vinge
    d.line([(16, PH - 38), (29, PH - 47)], fill=hexc("#6b4a2b"), width=2)
    d.line([(16, PH - 38), (22, PH - 30)], fill=hexc("#6b4a2b"), width=2)
    return img


def coop():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([1, PH - 7, 31, PH - 1], fill=(0, 0, 0, 80))
    d.rectangle([3, PH - 22, 28, PH - 3], fill=hexc("#b8432f"), outline=hexc("#5a2218"))
    for x in range(5, 28, 4):
        d.line([(x, PH - 21), (x, PH - 4)], fill=hexc("#a0382a"))
    d.polygon([(0, PH - 22), (31, PH - 22), (16, PH - 34)], fill=hexc("#6b4a2b"), outline=hexc("#3a2615"))
    d.rectangle([12, PH - 12, 19, PH - 3], fill=hexc("#2b1d10"))
    d.line([(9, PH - 3), (22, PH - 8)], fill=hexc("#c9a87a"), width=2)
    d.ellipse([22, PH - 9, 28, PH - 3], fill=hexc("#f4efe2"))  # høne
    d.point([(27, PH - 8)], fill=hexc("#d98a2b"))
    d.point([(25, PH - 10)], fill=hexc("#c0392b"))
    return img


def hive():
    img = prop_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([6, PH - 6, 26, PH - 1], fill=(0, 0, 0, 80))
    d.rectangle([8, PH - 8, 24, PH - 3], fill=hexc("#5a3d22"))
    for k, y in enumerate([PH - 14, PH - 20, PH - 26]):
        w = 9 - k
        d.rounded_rectangle([16 - w, y, 16 + w, y + 6], radius=3, fill=hexc("#d9b85c"), outline=hexc("#8f7330"))
    d.ellipse([14, PH - 13, 18, PH - 10], fill=hexc("#2b1d10"))
    for x, y in [(6, PH - 30), (26, PH - 24), (22, PH - 34)]:
        d.point([(x, y), (x + 1, y)], fill=hexc("#1f1712"))
        d.point((x, y - 1), fill=hexc("#f2d14b"))
    return img


GRASS = [hexc(c)[:3] for c in ["#5b8c3a", "#6fa347", "#4a7530", "#66993f", "#7bb251"]]
PATH = [hexc(c)[:3] for c in ["#a07a4c", "#b58d5b", "#87643c", "#94703f", "#c2a27a", "#6e5030"]]

PROPS = [
    tall_tree(0), tall_tree(1), tall_lamp(), tall_well(), tall_stall(),
    bush_t(), barrel_t(), strip_ground(hay, GRASS),
    strip_ground(stone, GRASS), strip_ground(anvil, PATH), strip_ground(fence, GRASS),
    board(), mill_ruin(), coop(), hive(),
]
ps = Image.new("RGBA", (T * len(PROPS), PH))
for i, im in enumerate(PROPS):
    ps.paste(im, (i * T, 0))
ps.save(OUT / "props.png")
print("Rekvisitter skrevet")


# ================= Overgange og variation på jorden =================
def fringe(kind, seed):
    """Græskant der lægges ind over kanten af en sti/brosten/vand. Tegnet langs toppen; roteres i spillet."""
    rng = random.Random(seed)
    img = new()
    d = ImageDraw.Draw(img)
    base = {"grass": ("#5b8c3a", "#6fa347", "#4a7530"), "shore": ("#c9b27a", "#d9c28a", "#a8925c")}[kind]
    for x in range(T):
        h = 2 + int(2 * (1 + math.sin(x * 0.7 + seed)) ) + rng.randrange(0, 3)
        for y in range(h):
            img.putpixel((x, y), hexc(base[0] if y < h - 1 else base[2]))
        if rng.random() < 0.35:
            img.putpixel((x, h), hexc(base[1]))
    if kind == "grass":
        for _ in range(4):  # små strå der stikker ud
            x = rng.randrange(1, 31)
            d.line([(x, 3), (x + rng.choice([-1, 0, 1]), 7)], fill=hexc("#6fa347"))
    return img


def grass_variant(seed):
    img = grass(100 + seed, flowers=False)
    rng = random.Random(seed)
    d = ImageDraw.Draw(img)
    if seed % 3 == 0:  # en lille sten
        x, y = rng.randrange(4, 26), rng.randrange(4, 26)
        d.ellipse([x, y, x + 3, y + 2], fill=hexc("#8a8580"))
    if seed % 4 == 1:  # kløver
        x, y = rng.randrange(4, 26), rng.randrange(4, 26)
        for dx, dy in [(0, 0), (2, 0), (1, -2)]:
            d.ellipse([x + dx, y + dy, x + dx + 2, y + dy + 2], fill=hexc("#7bb251"))
    return img


import math  # noqa: E402

GROUND = [grass_variant(k) for k in range(4)] + [fringe("grass", 3), fringe("shore", 5)]
gs = Image.new("RGBA", (T * len(GROUND), T))
for i, im in enumerate(GROUND):
    gs.paste(im, (i * T, 0))
gs.save(OUT / "ground.png")
print("Jord-variation skrevet")


# ================= Kontur om figurerne =================
def outline_sheet(path, color=(26, 18, 14, 255)):
    """Giv alle figurer en mørk 1-px kontur, så de står skarpt mod baggrunden."""
    img = Image.open(path).convert("RGBA")
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 200:
                    # Ikke om skyggen under fødderne (halvgennemsigtig) – kun om selve figuren.
                    dst[x, y] = color
                    break
    out.save(path)


for name in ["player", "henrik", "astrid", "freja", "torben", "warrior", "thief", "paladin", "vagn", "ida", "malthe", "imp", "myconid", "golem",
             "gargoyle", "hellhound", "imp_armed"]:
    outline_sheet(OUT / f"{name}.png")
print("Konturer tilføjet")
