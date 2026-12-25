# Draws a sample "Meet your 2027-2028 Executive Board" graphic for the AI test.
# The board is made up. Run by .github/workflows/instagram.yml when "Test the AI" is checked.
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1350
NAVY, GOLD, GARNET, WHITE = (16, 36, 70), (212, 175, 55), (120, 24, 42), (245, 242, 232)
DEJAVU = "/usr/share/fonts/truetype/dejavu/"

def font(size, bold=True):
    for name in (["DejaVuSans-Bold.ttf"] if bold else []) + ["DejaVuSans.ttf"]:
        try:
            return ImageFont.truetype(DEJAVU + name, size)
        except OSError:
            pass
    return ImageFont.load_default(size)

BOARD = [
    ("President", "Owen Whitaker"), ("External Vice President", "Caleb Morrison"),
    ("Internal Vice President", "Drew Callahan"), ("Secretary", "Ethan Pruitt"),
    ("Treasurer", "Grant Holloway"), ("Sergeant at Arms", "Mason Reid"),
    ("New Member Educator", "Tyler Vance"), ("VP of Membership Development", "Wyatt Harrington"),
    ("Recruitment Chairmen", "Cole Bennett & Jake Sullivan"), ("Health and Safety", "Ryan Mercer & Noah Pickett"),
    ("Brother at Large", "Sam Whitfield"), ("House Manager", "Hunter Lowe"),
]

im = Image.new("RGB", (W, H), NAVY)
d = ImageDraw.Draw(im)
d.rectangle([0, 0, W, 18], fill=GARNET)
d.rectangle([0, H - 18, W, H], fill=GARNET)
d.rectangle([40, 40, W - 40, H - 40], outline=GOLD, width=4)

def text(cx, y, s, f, fill):
    d.text((cx - d.textlength(s, font=f) / 2, y), s, font=f, fill=fill)

text(W / 2, 80, "ΠΚΑ", font(54), GOLD)
text(W / 2, 150, "DELTA EPSILON CHAPTER", font(30, False), WHITE)
text(W / 2, 210, "MEET YOUR 2027-2028", font(76), WHITE)
text(W / 2, 315, "EXECUTIVE BOARD", font(76), GOLD)
d.line([200, 440, W - 200, 440], fill=GOLD, width=3)
d.line([W / 2, 485, W / 2, 1215], fill=GOLD, width=2)

for i, (position, names) in enumerate(BOARD):
    cx = 295 if i % 2 == 0 else 785
    y = 490 + (i // 2) * 122
    text(cx, y, position.upper(), font(20, False), GOLD)
    for j, name in enumerate(names.split(" & ")):
        text(cx, y + 30 + j * 36, name, font(30), WHITE)

text(W / 2, H - 110, "@utcpike", font(28, False), GOLD)
im.save("_tests/sample-board.png")
print("Drew _tests/sample-board.png")
