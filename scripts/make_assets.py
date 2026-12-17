from argparse import ArgumentParser
from math import exp, pi, sin
from pathlib import Path
from struct import pack
from wave import open as open_wave

from PIL import Image, ImageDraw


ASSETS = Path(__file__).resolve().parents[1] / "assets"
ASSETS.mkdir(exist_ok=True)


def draw_icon():
    icon = Image.new("RGBA", (512, 512))
    draw = ImageDraw.Draw(icon)
    draw.rounded_rectangle((16, 16, 496, 496), radius=112, fill="#18212B", outline="#485B6D", width=14)
    draw.arc((108, 108, 404, 404), -84, 273, fill="#5C738A", width=31)
    draw.arc((108, 108, 404, 404), -83, 108, fill="#B8DCFF", width=32)
    draw.line([(256, 182), (256, 255), (302, 281)], fill="#F1F6FF", width=29, joint="curve")
    for x, y in [(256, 182), (302, 281)]:
        draw.ellipse((x - 14, y - 14, x + 14, y + 14), fill="#F1F6FF")
    icon.save(ASSETS / "tomato.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    icon.resize((128, 128), Image.Resampling.LANCZOS).save(ASSETS / "tomato.png")


def write_bell(name, melody):
    sample_rate = 22050
    timeline = [0.0] * int((melody[-1][0] + 2.25) * sample_rate)
    for onset, frequency in melody:
        start = round(onset * sample_rate)
        for offset in range(min(2 * sample_rate, len(timeline) - start)):
            time = offset / sample_rate
            attack = min(1.0, time / 0.012)
            release = min(1.0, (2 - time) / 0.10)
            fundamental = sin(2 * pi * frequency * time) * exp(-3.2 * time)
            overtone = 0.39 * sin(2 * pi * frequency * 2.01 * time) * exp(-5.1 * time)
            strike = 0.15 * sin(2 * pi * frequency * 3.98 * time) * exp(-11 * time)
            timeline[start + offset] += 0.30 * attack * release * (fundamental + overtone + strike)
    with open_wave(str(ASSETS / name), "wb") as audio:
        audio.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
        audio.writeframes(pack(f"<{len(timeline)}h", *(round(value * 32767) for value in timeline)))


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--icon-only", action="store_true")
    args = parser.parse_args()
    draw_icon()
    if not args.icon_only:
        write_bell("class-start.wav", [(0.00, 523.25), (0.31, 659.25), (0.64, 783.99), (1.07, 1046.50)])
        write_bell("class-end.wav", [(0.00, 783.99), (0.39, 659.25), (0.80, 587.33), (1.27, 523.25)])
