"""Generate the Luwas app icon set with Pillow. Run: python3 scripts/generate_icons.py"""

from pathlib import Path
from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parent.parent / "mobile" / "assets"
S = 4  # supersample factor
RED = "#C62828"
RED_DARK = "#A61F1F"
WHITE = "#FFFFFF"


def shield_points(cx, cy, width, height):
    half_w = width / 2
    half_h = height / 2
    top = cy - half_h
    shoulder = cy - half_h * 0.12
    bottom = cy + half_h
    points = []

    for i in range(25):
        t = i / 24
        x = cx - half_w + t * width
        y = top - (1 - (2 * t - 1) ** 2) * 8
        points.append((x, y))

    points.append((cx + half_w, shoulder))
    for i in range(1, 31):
        t = i / 30
        points.append((cx + half_w * (1 - t), shoulder + (bottom - shoulder) * (t**1.18)))

    for i in range(29, 0, -1):
        t = i / 30
        points.append((cx - half_w * (1 - t), shoulder + (bottom - shoulder) * (t**1.18)))

    points.append((cx - half_w, shoulder))
    return points


def draw_check(draw, cx, cy, size, color, width):
    points = [
        (cx - size * 0.42, cy + size * 0.02),
        (cx - size * 0.10, cy + size * 0.33),
        (cx + size * 0.46, cy - size * 0.32),
    ]
    draw.line(points, fill=color, width=width, joint="curve")
    radius = width / 2
    for x, y in points:
        draw.ellipse([x - radius, y - radius, x + radius, y + radius], fill=color)


def shield_layer(size, scale):
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    width = size * scale * 0.82
    height = size * scale
    draw.polygon(shield_points(size / 2, size / 2, width, height), fill=WHITE)
    return layer, width, height


def save(image, name, size):
    image.resize((size, size), Image.LANCZOS).save(ASSETS / name, "PNG")


# --- App icon -----------------------------------------------------------------
canvas_size = 1024 * S
icon = Image.new("RGBA", (canvas_size, canvas_size), RED)
draw = ImageDraw.Draw(icon)
draw.ellipse(
    [canvas_size * 0.14, canvas_size * 0.10, canvas_size * 0.86, canvas_size * 0.82],
    fill=RED_DARK,
)
shield, sw, sh = shield_layer(canvas_size, 0.60)
icon = Image.alpha_composite(icon, shield)
check = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
draw_check(
    ImageDraw.Draw(check),
    canvas_size / 2,
    canvas_size / 2 + sh * 0.02,
    sh * 0.40,
    RED,
    int(sh * 0.085),
)
icon = Image.alpha_composite(icon, check)
save(icon, "icon.png", 1024)

# --- Android adaptive foreground / background / monochrome --------------------
foreground_size = 512 * S
foreground, _, _ = shield_layer(foreground_size, 0.40)
save(foreground, "android-icon-foreground.png", 512)

background = Image.new("RGBA", (foreground_size, foreground_size), RED)
draw = ImageDraw.Draw(background)
draw.ellipse(
    [foreground_size * 0.22, foreground_size * 0.22, foreground_size * 0.78, foreground_size * 0.78],
    outline=RED_DARK,
    width=int(foreground_size * 0.10),
)
save(background, "android-icon-background.png", 512)

mono_size = 432 * S
monochrome, _, _ = shield_layer(mono_size, 0.42)
save(monochrome, "android-icon-monochrome.png", 432)

# --- Favicon ------------------------------------------------------------------
fav_size = 64 * S
favicon = Image.new("RGBA", (fav_size, fav_size), (0, 0, 0, 0))
draw = ImageDraw.Draw(favicon)
draw.rounded_rectangle(
    [0, 0, fav_size - 1, fav_size - 1], radius=int(fav_size * 0.22), fill=RED
)
shield, fw, fh = shield_layer(fav_size, 0.40)
favicon = Image.alpha_composite(favicon, shield)
check = Image.new("RGBA", (fav_size, fav_size), (0, 0, 0, 0))
draw_check(
    ImageDraw.Draw(check),
    fav_size / 2,
    fav_size / 2 + fh * 0.02,
    fh * 0.40,
    RED,
    int(fh * 0.085),
)
favicon = Image.alpha_composite(favicon, check)
save(favicon, "favicon.png", 64)

# --- Splash mark --------------------------------------------------------------
splash_size = 1024 * S
splash = Image.new("RGBA", (splash_size, splash_size), (0, 0, 0, 0))
draw = ImageDraw.Draw(splash)
draw.rounded_rectangle(
    [splash_size * 0.18, splash_size * 0.18, splash_size * 0.82, splash_size * 0.82],
    radius=int(splash_size * 0.16),
    fill=RED,
)
shield, sw, sh = shield_layer(splash_size, 0.26)
splash = Image.alpha_composite(splash, shield)
check = Image.new("RGBA", (splash_size, splash_size), (0, 0, 0, 0))
draw_check(
    ImageDraw.Draw(check),
    splash_size / 2,
    splash_size / 2 + sh * 0.02,
    sh * 0.38,
    RED,
    int(sh * 0.09),
)
splash = Image.alpha_composite(splash, check)
save(splash, "splash-icon.png", 1024)

print(f"Generated Luwas icons in {ASSETS}")
