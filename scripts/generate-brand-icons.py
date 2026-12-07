import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BRANDING_DIR = ROOT / "src" / "assets" / "branding"
PNG_DIR = BRANDING_DIR / "png"
SVG_PATH = BRANDING_DIR / "atmos-app-icon.svg"
CANONICAL_SVG = BRANDING_DIR / "atmos-ribbon.svg"

EDGE_PATH = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")

SIZES = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def render_svg_to_1024_png(svg_path: Path, out_png: Path) -> None:
    if not EDGE_PATH.exists():
        raise RuntimeError(f"Microsoft Edge not found at {EDGE_PATH}")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        html_path = tmp / "render.html"
        profile_dir = tmp / "edge-profile"
        svg_text = svg_path.read_text(encoding="utf-8")
        html_path.write_text(
            f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body {{
    margin: 0;
    padding: 0;
    width: 1024px;
    height: 1024px;
    background: transparent;
    overflow: hidden;
  }}
  svg {{
    display: block;
    width: 1024px;
    height: 1024px;
  }}
</style>
</head>
<body>{svg_text}</body>
</html>
""",
            encoding="utf-8",
        )

        cmd = [
            str(EDGE_PATH),
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            "--default-background-color=00000000",
            "--window-size=1024,1024",
            f"--user-data-dir={profile_dir}",
            f"--screenshot={out_png}",
            html_path.as_uri(),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not out_png.exists():
            raise RuntimeError(
                f"Edge headless screenshot failed (code {res.returncode}): {res.stderr}"
            )


def main() -> None:
    PNG_DIR.mkdir(parents=True, exist_ok=True)
    master_1024 = PNG_DIR / "atmos-ribbon-1024.png"
    render_svg_to_1024_png(SVG_PATH, master_1024)

    img = Image.open(master_1024).convert("RGBA")
    if img.size != (1024, 1024):
        img = img.resize((1024, 1024), Image.Resampling.LANCZOS)
        img.save(master_1024, format="PNG")

    # Verify transparency (corner pixel must have alpha == 0)
    corner_alpha = img.getpixel((0, 0))[3]
    if corner_alpha != 0:
        raise RuntimeError(f"Expected transparent background, got corner alpha={corner_alpha}")

    for size in SIZES:
        out_path = PNG_DIR / f"atmos-ribbon-{size}.png"
        if size == 1024:
            continue
        resized = img.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(out_path, format="PNG")

    # Save multi-size ICO
    ico_path = BRANDING_DIR / "atmos.ico"
    img.save(ico_path, format="ICO", sizes=ICO_SIZES)

    # Sync Tauri icon directories (desktop + installer)
    tauri_dirs = [
        ROOT / "src-tauri" / "icons",
        ROOT / "installer" / "src-tauri" / "icons",
    ]
    for target_dir in tauri_dirs:
        target_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(PNG_DIR / "atmos-ribbon-32.png", target_dir / "32x32.png")
        shutil.copy2(PNG_DIR / "atmos-ribbon-64.png", target_dir / "64x64.png")
        shutil.copy2(PNG_DIR / "atmos-ribbon-128.png", target_dir / "128x128.png")
        shutil.copy2(PNG_DIR / "atmos-ribbon-256.png", target_dir / "128x128@2x.png")
        shutil.copy2(PNG_DIR / "atmos-ribbon-512.png", target_dir / "icon.png")
        shutil.copy2(PNG_DIR / "atmos-ribbon-1024.png", target_dir / "icon-master.png")
        shutil.copy2(ico_path, target_dir / "icon.ico")

    # Sync website public branding assets
    website_public = ROOT / "website" / "public"
    website_public.mkdir(parents=True, exist_ok=True)
    shutil.copy2(CANONICAL_SVG, website_public / "atmos-icon.svg")
    shutil.copy2(PNG_DIR / "atmos-ribbon-512.png", website_public / "atmos-icon.png")

    print("Generated all brand PNGs, Windows ICO, Tauri icons, and website public icons.")


if __name__ == "__main__":
    main()
