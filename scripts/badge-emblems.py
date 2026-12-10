"""Generates badge emblems with an image model on OpenRouter, 4 or 16 per image, and cuts them out for the frames.

Nothing is sent unless asked for: `generate` prints the prompt and stops unless given --go, and it never requests a
batch whose image already exists. The key is OPENROUTER_API_KEY in the repo's .env (gitignored); it is never printed.

Everything that makes new emblems match the old ones is in scripts/badge-emblems.json: the model, the shared
style prompt (green screen, no text or frames, lit from the top left, readable at 48 px) and every batch's
subjects. Only the subjects change between batches; keep the style prompt as it is. The frame, material,
outline, glow and colour toning are not the model's job: the API draws them (api/crates/api/src/badges/art.rs).

Making new emblems (from the repo root):
  1. Add a batch to scripts/badge-emblems.json: 16 subjects (4x4, size 2K) or 4 (2x2), each with an id
     (`lib-<name>`, which becomes the emblem's name) and a one-line subject.
  2. python3 scripts/badge-emblems.py generate 005         # show what would be sent
     python3 scripts/badge-emblems.py generate 005 --go    # send it
  3. python3 scripts/badge-emblems.py split 005            # cut the grid into transparent emblems; look at them
  4. Add the ones worth keeping to the library, with the API's environment pointing at the target database and
     storage (DATABASE_URL, SJ_S3_*): `cd api && cargo run -- badges emblems add ../web/public/dev/badges/emblems/
     lib-<name>.png ...`. Staff can also upload a single cut-out in the badge editor's picture picker.
  5. Commit the batch in the .json and raw/<batch>.png, so the image is never requested again.
`tone` only colours the /dev/badges mockup's copies; the API tones emblems itself.

Writes web/public/dev/badges/emblems/: raw/<batch>.png (the model's image), <id>.png (each emblem, 512 px,
transparent) and small/<id>.png (256 px).
"""

import base64
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SPEC = ROOT / "scripts" / "badge-emblems.json"
OUT = ROOT / "web" / "public" / "dev" / "badges" / "emblems"
SIZE = 512


def load_spec():
    return json.loads(SPEC.read_text())


def batch_items(spec, batch):
    """A batch is a list of emblems, or {"size": "2K", "emblems": [...]} to ask for a larger image."""
    entry = spec["batches"][batch]
    return entry if isinstance(entry, list) else entry["emblems"]


def grid_side(items):
    side = round(len(items) ** 0.5)
    if side * side != len(items) or side not in (2, 4):
        sys.exit(f"a batch is 4 emblems (2×2) or 16 (4×4), not {len(items)}")
    return side


def prompt_for(spec, batch):
    items = batch_items(spec, batch)
    side = grid_side(items)
    if side == 2:
        places = ["top left", "top right", "bottom left", "bottom right"]
    else:
        places = [f"row {r + 1}, column {c + 1}" for r in range(side) for c in range(side)]
    lines = [f"{place}: {item['subject']}" for place, item in zip(places, items)]
    style = spec["style"].format(grid=f"{side}x{side}", count=len(items))
    return style + f"\n\nThe {len(items)} emblems:\n" + "\n".join(lines)


def api_key():
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith("OPENROUTER_API_KEY="):
            key = line.split("=", 1)[1].strip().strip('"')
            if key:
                return key
    sys.exit("OPENROUTER_API_KEY is not set in .env")


def generate(batch, go):
    spec = load_spec()
    prompt = prompt_for(spec, batch)
    raw = OUT / "raw" / f"{batch}.png"
    entry = spec["batches"][batch]
    size = entry.get("size") if isinstance(entry, dict) else None
    count = len(batch_items(spec, batch))
    print(f"model: {spec['model']}\nbatch: {batch} (1 image, {count} emblems, size {size or 'default'})\n\n{prompt}\n")
    if raw.exists():
        sys.exit(f"{raw.relative_to(ROOT)} already exists; not requesting it again")
    if not go:
        print("Dry run: nothing sent. Add --go to send it.")
        return

    body = {
        "model": spec["model"],
        "messages": [{"role": "user", "content": prompt}],
        "modalities": ["image", "text"],
        "image_config": {"aspect_ratio": "1:1", **({"image_size": size} if size else {})},
    }
    request = urllib.request.Request(
        "https://openrouter.ai/api/v1/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {api_key()}", "Content-Type": "application/json"},
    )
    # No retries: a failed call is reported and left for a person to decide on.
    with urllib.request.urlopen(request, timeout=180) as response:
        answer = json.load(response)

    message = answer["choices"][0]["message"]
    images = message.get("images") or []
    if not images:
        sys.exit(f"no image in the answer; the model said: {message.get('content')!r}")
    url = images[0]["image_url"]["url"]
    raw.parent.mkdir(parents=True, exist_ok=True)
    raw.write_bytes(base64.b64decode(url.split(",", 1)[1]))
    print(f"saved {raw.relative_to(ROOT)}")


def key_out(cell):
    """Turns the flat green background transparent, softening the edge and removing green fringes."""
    pixels = []
    for r, g, b, _ in cell.convert("RGBA").getdata():
        greenness = g - max(r, b)
        if greenness > 90:
            pixels.append((0, 0, 0, 0))
            continue
        alpha = 255 if greenness < 30 else int(255 * (90 - greenness) / 60)
        # Pull leftover green out of edge pixels, so they don't glow green against a dark frame.
        if greenness > 0:
            g = max(r, b)
        pixels.append((r, g, b, alpha))
    keyed = Image.new("RGBA", cell.size)
    keyed.putdata(pixels)
    return keyed


def split(batch):
    spec = load_spec()
    items = batch_items(spec, batch)
    side = grid_side(items)
    image = Image.open(OUT / "raw" / f"{batch}.png").convert("RGBA")
    width, height = image.size
    for index, item in enumerate(items):
        x, y = index % side, index // side
        cell = image.crop((x * width // side, y * height // side, (x + 1) * width // side, (y + 1) * height // side))
        keyed = key_out(cell)
        box = keyed.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
        if box is None:
            print(f"{item['id']}: empty quarter, skipped")
            continue
        touches = box[0] <= 1 or box[1] <= 1 or box[2] >= cell.width - 1 or box[3] >= cell.height - 1
        emblem = keyed.crop(box)
        # Fit the emblem's longer side to 84% of the square, centred, so every emblem sits the same way.
        scale = SIZE * 0.84 / max(emblem.size)
        emblem = emblem.resize((round(emblem.width * scale), round(emblem.height * scale)), Image.LANCZOS)
        square = Image.new("RGBA", (SIZE, SIZE))
        square.paste(emblem, ((SIZE - emblem.width) // 2, (SIZE - emblem.height) // 2), emblem)
        square.save(OUT / f"{item['id']}.png")
        # A 256 px copy for the mock frames to embed, which keeps the SVG files small.
        (OUT / "small").mkdir(exist_ok=True)
        square.resize((256, 256), Image.LANCZOS).save(OUT / "small" / f"{item['id']}.png", optimize=True)
        warning = "  (touches its quarter's edge: may be cut off)" if touches else ""
        print(f"{item['id']}: {box[2] - box[0]}×{box[3] - box[1]} px{warning}")


# Colour ramps from the site's tokens (web/src/ui/tokens.css): shadow, body and highlight. Toning maps an
# emblem's brightness onto one ramp, so any generated picture comes out in the site's colours and can match
# its frame's material.
TONES = {
    "accent": ("#031a24", "#00c8f0", "#e6fbff"),
    "gold": ("#2a1d05", "#e8b931", "#fff4cc"),
    "silver": ("#1b2433", "#b8c2cc", "#ffffff"),
    "bronze": ("#2a1508", "#c7834a", "#ffe1c4"),
    "mono": ("#0e1622", "#8a9bb3", "#e3eaf3"),
    "emerald": ("#05261a", "#4cc38a", "#e2fff0"),
    "ruby": ("#2a0808", "#f06a6a", "#ffe3e3"),
    "sapphire": ("#06122e", "#5b8cff", "#e6eeff"),
    "violet": ("#140a2a", "#8b6cff", "#efe9ff"),
    "ice": ("#0b2230", "#9fe6ff", "#ffffff"),
    "pearl": ("#1a1430", "#c8b8ff", "#ffffff"),
}


def tone(emblem, ramp):
    """Recolours an emblem onto a ramp, stretching its own brightness range first so detail survives."""
    alpha = emblem.getchannel("A")
    grey = ImageOps.grayscale(emblem.convert("RGB"))
    histogram = grey.histogram(mask=alpha.point(lambda a: 255 if a > 128 else 0))
    total = sum(histogram)
    low = next(i for i in range(256) if sum(histogram[: i + 1]) > total * 0.02)
    high = next(i for i in range(255, -1, -1) if sum(histogram[i:]) > total * 0.02)
    grey = grey.point(lambda v: max(0, min(255, round((v - low) * 255 / max(1, high - low)))))
    dark, mid, light = ramp
    toned = ImageOps.colorize(grey, black=dark, mid=mid, white=light).convert("RGBA")
    toned.putalpha(alpha)
    return toned


def tone_all():
    for source in sorted((OUT / "small").glob("*.png")):
        emblem = Image.open(source).convert("RGBA")
        for name, ramp in TONES.items():
            folder = OUT / "toned" / name
            folder.mkdir(parents=True, exist_ok=True)
            tone(emblem, ramp).save(folder / source.name, optimize=True)
        print(f"{source.stem}: {', '.join(TONES)}")


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "tone":
        tone_all()
        sys.exit()
    if len(sys.argv) < 3 or sys.argv[1] not in ("generate", "split"):
        sys.exit(__doc__)
    if sys.argv[1] == "generate":
        generate(sys.argv[2], "--go" in sys.argv[3:])
    else:
        split(sys.argv[2])
