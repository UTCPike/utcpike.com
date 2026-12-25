# Makes the browser tab icon (icon.svg), the phone home-screen icon
# (apple-touch-icon.png) and the link preview picture (og.png) from logo.svg.
# Runs on GitHub Actions whenever logo.svg changes (.github/workflows/make-icons.yml).
import base64, io, re, sys
from pathlib import Path
from PIL import Image

NAVY = (16, 30, 57)  # the navy behind the original logo

src = Path("logo.svg")
if not src.exists():
    print("No logo.svg yet")
    sys.exit(0)
m = re.search(r'href="data:image/[a-z+]+;base64,([^"]+)"', src.read_text())
if not m:
    print("logo.svg has no embedded picture, so the icons were left as they are")
    sys.exit(0)
logo = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGBA")
w, h = logo.size

def on_navy(width, height, logo_height):
    canvas = Image.new("RGBA", (width, height), NAVY + (255,))
    lw = round(logo_height * w / h)
    canvas.alpha_composite(logo.resize((lw, logo_height), Image.LANCZOS), ((width - lw) // 2, (height - logo_height) // 2))
    return canvas.convert("RGB")

def png_bytes(im):
    small = im.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    buf = io.BytesIO()
    small.save(buf, "PNG", optimize=True)
    return buf.getvalue()

fav = base64.b64encode(png_bytes(on_navy(96, 96, 86))).decode()
Path("icon.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">'
    '<rect width="96" height="96" rx="18" fill="#101E39"/>'
    f'<image width="96" height="96" href="data:image/png;base64,{fav}"/></svg>\n')
Path("apple-touch-icon.png").write_bytes(png_bytes(on_navy(180, 180, 142)))
Path("og.png").write_bytes(png_bytes(on_navy(1200, 630, 520)))
print("Made icon.svg, apple-touch-icon.png and og.png")
