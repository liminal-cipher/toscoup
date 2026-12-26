"""Re-render the launcher assets from the original Tuck SVG using Inkscape."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
NS = "{http://www.w3.org/2000/svg}"
ET.register_namespace("", NS[1:-1])
ET.register_namespace("xlink", "http://www.w3.org/1999/xlink")

def render(kind, size, name, tmp):
    source = ET.parse(ASSETS / "tuck-icon.svg")
    svg = source.getroot()
    tile = svg.find(f"{NS}rect")
    mark = svg.find(f"{NS}use")
    # SVG 1.1 compatible reference for desktop rendering tools.
    mark.set("{http://www.w3.org/1999/xlink}href", mark.attrib.pop("href"))
    if kind == "adaptive":
        svg.remove(tile)
        # Keep the entire glyph in the central 66/108 adaptive safe circle.
        mark.set("transform", "translate(128 128) scale(0.60) translate(-128 -119)")
    elif kind == "rounded":
        tile.set("rx", "55")
    src = Path(tmp) / f"{name}.svg"
    source.write(src, encoding="utf-8", xml_declaration=True)
    subprocess.run(["inkscape", str(src), "--export-type=png", f"--export-width={size}",
                    f"--export-height={size}", f"--export-png-color-mode={'RGB_8' if kind == 'square' else 'RGBA_8'}",
                    f"--export-filename={ASSETS / (name + '.png')}"],
                   check=True, env={**os.environ, "XDG_CACHE_HOME": tmp, "XDG_CONFIG_HOME": tmp})

with TemporaryDirectory() as tmp:
    render("square", 1024, "icon", tmp)
    render("adaptive", 1024, "adaptive-icon", tmp)
    render("rounded", 1024, "splash-icon", tmp)
    render("rounded", 64, "favicon", tmp)
