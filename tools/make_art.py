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
]

sheet = Image.new("RGBA", (T * len(TILES), T))
for i, (_, im) in enumerate(TILES):
    sheet.paste(im, (i * T, 0))
sheet.save(OUT / "tiles.png")
(OUT / "tiles.txt").write_text("\n".join(f"{i} {n}" for i, (n, _) in enumerate(TILES)))


# ---------- Afgrøder (gennemsigtig baggrund, lægges oven på marken) ----------
def crop(stage):
    img = new()
    d = ImageDraw.Draw(img)
    leaf, leaf_hi = hexc("#4f8a35"), hexc("#7bb251")
    if stage == 0:
        d.ellipse([12, 18, 20, 24], fill=hexc("#5e4127"))
        d.point([(15, 19), (17, 20)], fill=hexc("#8c653e"))
    else:
        size = [0, 4, 7, 10, 11][stage]
        cx, base = 16, 26
        d.line([(cx, base), (cx, base - size - 2)], fill=leaf)
        for k in range(stage + 1):
            y = base - 2 - k * (size // max(stage, 1))
            d.ellipse([cx - 2 - size // 2, y - 3, cx, y + 1], fill=leaf)
            d.ellipse([cx, y - 3, cx + 2 + size // 2, y + 1], fill=leaf)
            d.point([(cx - size // 3, y - 2), (cx + size // 3, y - 2)], fill=leaf_hi)
        if stage == 4:
            for x, y in [(11, 9), (21, 11), (16, 6)]:
                d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=hexc("#f4efe2"))
                d.point((x, y), fill=hexc("#f2d14b"))
            d.ellipse([8, 25, 14, 30], fill=hexc("#c49a5a"))
            d.ellipse([18, 26, 24, 30], fill=hexc("#b08a4e"))
    return img


crops = Image.new("RGBA", (T * 5, T))
for s in range(5):
    crops.paste(crop(s), (s * T, 0))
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
    elif hat == "tophat":
        d.rectangle([7, 4, 24, 6], fill=hexc("#1c1c22"))
        d.rectangle([10, -2, 21, 5], fill=hexc("#26262e"), outline=hexc("#111114"))
        d.line([(10, 3), (21, 3)], fill=hexc("#8f3b2b"))
    return img


LOOKS = {
    "player": dict(skin="#e8b88a", shirt="#4f7a3a", shirt_dark="#3c5e2c", pants="#6b4a2b",
                   boots="#3a2615", hair="#7a4a26", hat="straw", belt="#3a2615"),
    "henrik": dict(skin="#efc39a", shirt="#8f2f2a", shirt_dark="#6e2420", pants="#2e2a33",
                   boots="#18151a", hair="#9a9a9a", hat="tophat", beard="#b9b9b9", girth=2,
                   belt="#e8c66a"),
}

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
    img = Image.new("RGBA", (T, T), hexc("#2b2420"))
    speckle(img, ["#352c26", "#231d1a", "#3a3029"], 120, rng)
    return img


def fungus_floor():
    rng = random.Random(43)
    img = Image.new("RGBA", (T, T), hexc("#262a24"))
    speckle(img, ["#33402c", "#3d2f45", "#1d211b", "#4a5a38"], 170, rng)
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


UW_TILES = [("rock", rock()), ("floor", cave_floor()), ("fungus", fungus_floor()), ("heart", heart()),
            ("ladder", ladder()), ("water", water_vein()), ("bedrock", rock(45, "#2a2420", "#342c27", "#1c1815")),
            ("mark", mark())]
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


ms = Image.new("RGBA", (T * 4, T))
for s in range(4):
    ms.paste(mushroom(s), (s * T, 0))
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


for name, fn in [("imp", imp), ("myconid", myconid)]:
    sh = Image.new("RGBA", (T * 3, T))
    for f in range(3):
        sh.paste(fn(f), (f * T, 0))
    sh.save(OUT / f"{name}.png")
print("Underverden-grafik skrevet")
