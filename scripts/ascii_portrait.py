"""Turn a photograph into character art.

    python scripts/ascii_portrait.py PHOTO --font MONO.ttf --out DIR

Needs Pillow. The photo is only read; it is never written to the output folder.

How it works
  1. Crop, then hide everything outside a hand-drawn outline (SUBJECT).
  2. Even out the light locally, so hair and glasses keep detail next to bright skin.
  3. Draw every candidate character once and measure how much ink falls in each part of its cell.
  4. For each cell of the photo pick the character whose ink matches best, in tone and in shape.
"""
import argparse
import html
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

CELL_W, CELL_H = 6, 10  # one character cell in SVG units (0.6em wide at 10px)
SUB_W, SUB_H = 3, 5     # sample points per cell used for shape matching

# Outline of the person, in photo pixels. Leaves out the room and everyone else in it.
SUBJECT = [(0, 575), (55, 520), (88, 440), (72, 330), (82, 220), (120, 110), (185, 30), (240, 0), (1055, 0),
           (1105, 95), (1140, 200), (1165, 290), (1172, 400), (1140, 520), (1125, 700), (1105, 830), (1062, 890),
           (1105, 940), (1146, 1015), (1150, 1060), (1200, 1200), (0, 1200)]
CROP = (70, 0, 1170, 990)

# Centre line of the glasses. Black frames would vanish into black hair, so they get their own colour.
# Only pixels that are really dark in the photo count, so the shape comes from the picture, not from this line.
GLASSES = [
    [(338, 200), (400, 212), (470, 218), (560, 238), (645, 280), (700, 335), (716, 390), (692, 450), (645, 505),
     (590, 523), (520, 515), (440, 490), (392, 455), (370, 400), (356, 320), (338, 200)],
    [(705, 362), (745, 368), (795, 382)],
    [(795, 382), (840, 354), (910, 348), (985, 368), (1050, 400), (1085, 428), (1060, 485), (1030, 550), (990, 598),
     (930, 612), (860, 594), (812, 560), (787, 500), (778, 430), (795, 382)],
]
# Lips, kept in one light tone so the smile still reads at small sizes.
LIPS = [(522, 624), (560, 640), (620, 655), (690, 672), (750, 678), (806, 676), (785, 702), (735, 722), (680, 720), (620, 700), (565, 668)]

STYLES = {
    # name: columns, characters, shape weight, contrast, tone gamma, number of ink colours
    "dense": dict(cols=150, chars=" .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$", shape=0.0, contrast=1.15, gamma=0.8, tones=1),
    "minimal": dict(cols=96, chars=" .:-+*#", shape=0.35, contrast=1.7, gamma=1.25, tones=1),
    "terminal": dict(cols=120, chars=" .:;01<>/{}[]=+HETVI#", shape=0.5, contrast=1.3, gamma=1.1, tones=3),
    "detailed": dict(cols=176, chars="".join(c for c in map(chr, range(32, 127)) if c not in "=_\""), shape=0.45, contrast=1.35, gamma=0.74, tones=6),
}


def prepare(photo, contrast, gamma):
    """Return the light map of the face plus maps that mark the glasses frames and the lips."""
    image = ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    mask = Image.new("L", image.size, 0)
    ImageDraw.Draw(mask).polygon(SUBJECT, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(9))
    grey = image.convert("L")
    # Local contrast: compare each area with its surroundings, then sharpen the features.
    around = grey.filter(ImageFilter.GaussianBlur(110))
    local = ImageChops.subtract(grey, around, 1, 128)
    tone = Image.blend(ImageOps.autocontrast(grey, cutoff=1), ImageOps.autocontrast(local, cutoff=1), 0.35)
    tone = tone.filter(ImageFilter.UnsharpMask(radius=16, percent=90, threshold=2))
    tone = tone.filter(ImageFilter.UnsharpMask(radius=5, percent=130, threshold=2))
    lut = [round(255 * max(0, min(1, (v / 255 - 0.46) * contrast + 0.46)) ** gamma) for v in range(256)]
    # Fade towards the bottom, so the hand supports the face instead of outshining it.
    fade = Image.new("L", (1, image.height))
    fade.putdata([round(255 * (1 - 0.72 * max(0, min(1, (y - 720) / 270)))) for y in range(image.height)])
    tone = ImageChops.multiply(ImageChops.multiply(tone.point(lut), mask), fade.resize(image.size))

    band = Image.new("L", image.size, 0)
    for line in GLASSES:
        ImageDraw.Draw(band).line(line, fill=255, width=46, joint="curve")
    dark = grey.filter(ImageFilter.GaussianBlur(2)).point([255 if v < 96 else 0 for v in range(256)])
    frames = ImageChops.multiply(band, dark).filter(ImageFilter.MedianFilter(9))
    lips = Image.new("L", image.size, 0)
    ImageDraw.Draw(lips).polygon(LIPS, fill=255)
    return tone.crop(CROP), frames.crop(CROP), lips.crop(CROP)

def measure(chars, font_path):
    """Ink per sample point for every character, scaled so the heaviest character is 1."""
    size = 60
    font = ImageFont.truetype(str(font_path), size)
    width, height = round(size * 0.6), size
    ink = {}
    for c in chars:
        glyph = Image.new("L", (width, height), 0)
        ImageDraw.Draw(glyph).text((0, size * 0.8), c, fill=255, font=font, anchor="ls")
        ink[c] = [v / 255 for v in glyph.resize((SUB_W, SUB_H), Image.BOX).tobytes()]
    top = max(sum(v) for v in ink.values()) / (SUB_W * SUB_H)
    return {c: [x / top for x in v] for c, v in ink.items()}


def convert(photo, font_path, cols, chars, shape, contrast, gamma, tones):
    tone, frames, lips = prepare(photo, contrast, gamma)
    rows = round(cols * CELL_W * tone.height / tone.width / CELL_H)
    small = tone.resize((cols * SUB_W, rows * SUB_H), Image.BOX)
    px, stride = small.tobytes(), cols * SUB_W
    frame = frames.resize((cols, rows), Image.BOX).tobytes()
    lip = lips.resize((cols, rows), Image.BOX).tobytes()
    ink = measure(chars, font_path)
    n = SUB_W * SUB_H
    table = [(c, sum(v) / n, [x - sum(v) / n for x in v]) for c, v in ink.items()]
    # Spread the characters over the whole tone range.
    heaviest = max(m for _, m, _ in table)
    lines, levels = [], []
    below = [0.0] * (cols + 1)
    for y in range(rows):
        error, below = below, [0.0] * (cols + 1)
        line, level = [], []
        for x in range(cols):
            cell = [px[(y * SUB_H + j) * stride + x * SUB_W + i] / 255 for j in range(SUB_H) for i in range(SUB_W)]
            mean = sum(cell) / n
            if frame[y * cols + x] > 80:  # glasses: heavier characters where the frame fills the cell
                rim = frame[y * cols + x] / 255 * heaviest
                line.append(min(table, key=lambda t: abs(t[1] - rim))[0]); level.append(tones)
                continue
            if mean < 0.035:
                line.append(" "); level.append(0)
                continue
            target, detail = mean * heaviest, [v - mean for v in cell]
            target += error[x]
            best = min(table, key=lambda t: 6 * (t[1] - target) ** 2
                       + shape * sum((a - b) ** 2 for a, b in zip(t[2], detail)) / n
                       + 0.004 * ((x * 73 + y * 151 + ord(t[0]) * 37) % 101) / 101)  # break up runs of one character
            line.append(best[0]); level.append(tones + 1 if lip[y * cols + x] > 127 else min(tones - 1, int(mean * tones)))
            missed = target - best[1]  # pass the rounding error on, so flat skin does not turn into stripes
            error[x + 1] += missed * 0.4; below[x] += missed * 0.35
        lines.append("".join(line).rstrip()); levels.append(level)
    return lines, levels


def svg_text(lines, levels, colours, x0=0, y0=0):
    """One <text> per colour and row. textLength pins the width, whatever monospace font the reader has."""
    out = []
    for tone, colour in enumerate(colours):
        rows = []
        for y, line in enumerate(lines):
            layer = "".join(c if levels[y][x] == tone else " " for x, c in enumerate(line)).rstrip()
            start = len(layer) - len(layer.lstrip())
            layer = layer.strip()
            if layer:
                width = len(layer) * CELL_W
                rows.append(f'<text x="{x0 + start * CELL_W}" y="{y0 + y * CELL_H + 8}" textLength="{width}">{html.escape(layer, quote=False)}</text>')
        out.append(f'<g fill="{colour}">' + "".join(rows) + "</g>")
    return "\n".join(out)


def picture(lines, levels, colours, font_path, background, scale=2):
    font = ImageFont.truetype(str(font_path), 10 * scale)
    image = Image.new("RGB", (max(map(len, lines)) * CELL_W * scale, len(lines) * CELL_H * scale), background)
    draw = ImageDraw.Draw(image)
    for y, line in enumerate(lines):
        for x, c in enumerate(line):
            if c != " ":
                draw.text((x * CELL_W * scale, (y * CELL_H + 8) * scale), c, fill=colours[levels[y][x]], font=font, anchor="ls")
    return image


# One colour per tone, then the glasses, then the lips.
PALETTES = {
    "dense": ["#e9e4d8", "#3c4637", "#bdbfae"], "minimal": ["#f1ecdf", "#3c4637", "#bdbfae"],
    "terminal": ["#4c5c45", "#7c9070", "#b7c8ab", "#3c4637", "#bdbfae"],
    "detailed": ["#4d5548", "#6f7866", "#959c89", "#bdbfae", "#dcd9ca", "#f1ecdf", "#3c4637", "#bdbfae"],
}

if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("photo", type=Path); args.add_argument("--font", type=Path, required=True)
    args.add_argument("--out", type=Path, required=True); args.add_argument("--styles", nargs="*", default=list(STYLES))
    args = args.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for name in args.styles:
        lines, levels = convert(args.photo, args.font, **STYLES[name])
        picture(lines, levels, PALETTES[name], args.font, "#141513").save(args.out / f"{name}.png")
        (args.out / f"{name}.json").write_text(json.dumps({"lines": lines, "levels": levels, "colours": PALETTES[name]}), "utf-8")
        print(name, len(lines[0]), "x", len(lines))