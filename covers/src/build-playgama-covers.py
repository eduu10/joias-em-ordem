"""Capas da Playgama com o titulo em ingles, nos tres tamanhos que a Playgama pede.

Uso: python covers/src/build-playgama-covers.py
Saida: covers/playgama/<id>-square.png (800x800), -portrait.png (1080x1920), -landscape.png (1920x1080).
Reaproveita a arte 3D (sem texto) de covers/art3d e o titulo dourado de build-3d.py.
"""
import importlib.util
from pathlib import Path

from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
ART = HERE.parent / "art3d"
OUT = HERE.parent / "playgama"
spec = importlib.util.spec_from_file_location("b3d", HERE / "build-3d.py")
b3d = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b3d)

# (arte, id de saida, titulo em ingles igual ao do formulario da Playgama)
GAMES = [
    ("joias-em-ordem.webp", "gems-in-order", ["GEMS", "IN ORDER"]),
    ("guardioes-da-fusao.webp", "fusion-guardians", ["FUSION", "GUARDIANS"]),
    ("fusao-cosmica.webp", "cosmic-fusion", ["COSMIC", "FUSION"]),
    ("blocos-de-cristal.webp", "crystal-blocks", ["CRYSTAL", "BLOCKS"]),
    ("corrida-nas-nuvens.webp", "cloud-runner", ["CLOUD", "RUNNER"]),
    ("qual-e-a-melodia.webp", "name-that-melody", ["NAME THAT", "MELODY"]),
    ("complete-a-cantiga.webp", "finish-the-song", ["FINISH", "THE SONG!"]),
    ("batida-total-raw.webp", "total-crash", ["TOTAL", "CRASH"]),
    ("lilice.webp", "lilice", ["LILICE", "MY BUNNY"]),
    ("formigolas.webp", "formiguerra", ["FORMIGUERRA", "ANT BATTLE"]),
]


def shade_top(img, frac):
    """Escurece suavemente o topo para o titulo ler bem sobre qualquer arte."""
    w, h = img.size
    grad = Image.new("L", (1, h))
    for y in range(h):
        t = max(0.0, 1 - y / (h * frac))
        grad.putpixel((0, y), round(150 * t))
    black = Image.new("RGB", (w, h), (10, 6, 30))
    return Image.composite(black, img, grad.resize((w, h)))


def tall(art, size, title_frac, lines):
    img = shade_top(b3d.cover_crop(art, size), title_frac + 0.08)
    w, h = size
    pad = round(w * 0.06)
    return b3d.draw_title(img, lines, (pad, round(h * 0.03), w - pad, round(h * title_frac))) or img


def wide(art, lines):
    """Paisagem: fundo desfocado da propria arte, arte inteira a direita e titulo a esquerda."""
    w, h = 1920, 1080
    bg = b3d.cover_crop(art, (w, h)).filter(ImageFilter.GaussianBlur(28))
    bg = Image.blend(bg, Image.new("RGB", (w, h), (12, 8, 32)), 0.35)
    fit = art.resize((round(art.width * h / art.height), h), Image.LANCZOS)
    bg.paste(fit, (w - fit.width - 60, 0))
    return b3d.draw_title(bg, lines, (70, 160, w - fit.width - 120, h - 160)) or bg


WIDE = HERE.parent / "art3d" / "wide"


def wide_native(art, lines):
    """Paisagem no estilo do Booty Rush: arte horizontal inteira e titulo grande no topo."""
    w, h = 1920, 1080
    img = shade_top(b3d.cover_crop(art, (w, h)), 0.36)
    return b3d.draw_title(img, lines, (420, 20, w - 420, 400)) or img


def main():
    OUT.mkdir(exist_ok=True)
    for art_name, out_id, lines in GAMES:
        art = Image.open(ART / art_name).convert("RGB")
        tall(art, (1080, 1920), 0.24, lines).save(OUT / f"{out_id}-portrait.png")
        tall(art, (800, 800), 0.34, lines).save(OUT / f"{out_id}-square.png")
        native = next((p for p in (WIDE / f"{out_id}.png", WIDE / f"{out_id}.webp") if p.exists()), None)
        land = wide_native(Image.open(native).convert("RGB"), lines) if native else wide(art, lines)
        land.convert("RGB").save(OUT / f"{out_id}-landscape.png")
        print(out_id)


if __name__ == "__main__":
    main()
