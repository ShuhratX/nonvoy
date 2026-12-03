# -*- coding: utf-8 -*-
"""Sahnalar + suratlar + ovoz -> MP4 video va SRT subtitr."""
import asyncio, os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import imageio_ffmpeg
from scenes import SCENES

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS, BUILD = os.path.join(HERE, "shots"), os.path.join(HERE, "build")
OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "out")
os.makedirs(BUILD, exist_ok=True); os.makedirs(OUT_DIR, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
VOICE = os.getenv("VOICE", "uz-UZ-SardorNeural")
W, H = 1920, 1080

FD = "C:/Windows/Fonts/"
def F(size, bold=False):
    return ImageFont.truetype(FD + ("segoeuib.ttf" if bold else "segoeui.ttf"), size)

INK, MUTED, CRUST, CREAM = (43, 29, 20), (120, 96, 78), (176, 96, 44), (250, 240, 226)


def background():
    im = Image.new("RGB", (W, H), CREAM)
    d = ImageDraw.Draw(im)
    for y in range(H):  # yumshoq gradient
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(250 - 14 * t), int(240 - 22 * t), int(226 - 30 * t)))
    d.ellipse([1400, -300, 2300, 600], fill=(240, 214, 184))
    return im.filter(ImageFilter.GaussianBlur(60))


def wrap(d, text, font, maxw):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=font) <= maxw: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines


def logo(d, x, y, s=64):
    d.rounded_rectangle([x, y, x + s, y + s], radius=s // 4, fill=CRUST)
    f = F(int(s * .55), True)
    d.text((x + s / 2, y + s / 2), "N", font=f, fill="white", anchor="mm")


def phone(im, shot_path, x, y, h):
    sc = Image.open(shot_path).convert("RGB")
    w = int(sc.width * h / sc.height)
    sc = sc.resize((w, h), Image.LANCZOS)
    pad, r = 14, 46
    sh = Image.new("RGBA", (w + 2 * pad + 60, h + 2 * pad + 60), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([30, 40, 30 + w + 2 * pad, 40 + h + 2 * pad], radius=r + pad, fill=(60, 35, 20, 90))
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    layer.paste(sh.filter(ImageFilter.GaussianBlur(18)), (x - pad - 30, y - pad - 30))
    im.paste(Image.alpha_composite(im.convert("RGBA"), layer).convert("RGB"))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([x - pad, y - pad, x + w + pad, y + h + pad], radius=r + pad, fill=(28, 22, 18))
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, w, h], radius=r, fill=255)
    im.paste(sc, (x, y), m)
    return w


def footer(d, idx):
    n = len(SCENES)
    d.text((80, H - 58), "Nonvoy · Korxona admini uchun qo‘llanma", font=F(24), fill=MUTED, anchor="lm")
    x0, x1 = 1180, W - 80
    d.rounded_rectangle([x0, H - 64, x1, H - 52], radius=6, fill=(232, 214, 194))
    d.rounded_rectangle([x0, H - 64, x0 + (x1 - x0) * (idx + 1) / n, H - 52], radius=6, fill=CRUST)


def frame_scene(sc, idx, shot):
    im = background(); d = ImageDraw.Draw(im)
    if sc.get("card"):
        logo(d, W // 2 - 60, 150, 120)
        y = 330
        for ln in wrap(d, sc["title"], F(64, True), 1500):
            d.text((W // 2, y), ln, font=F(64, True), fill=INK, anchor="mt"); y += 84
        y += 40
        for b in sc["bullets"]:
            d.text((W // 2, y), "•  " + b, font=F(36), fill=MUTED, anchor="mt"); y += 62
    else:
        px, ph = 150, 900
        pw = phone(im, os.path.join(SHOTS, shot + ".png"), px, 70, ph)
        d = ImageDraw.Draw(im)
        tx, maxw = px + pw + 140, W - (px + pw + 140) - 90
        y = 150
        logo(d, tx, y, 56); d.text((tx + 76, y + 28), "Nonvoy", font=F(30, True), fill=CRUST, anchor="lm")
        y += 110
        for ln in wrap(d, sc["title"], F(62, True), maxw):
            d.text((tx, y), ln, font=F(62, True), fill=INK); y += 78
        y += 40
        for b in sc["bullets"]:
            lines = wrap(d, b, F(36), maxw - 50)
            d.ellipse([tx, y + 17, tx + 16, y + 33], fill=CRUST)
            for ln in lines:
                d.text((tx + 40, y), ln, font=F(36), fill=INK); y += 50
            y += 22
    footer(d, idx)
    return im


async def tts(text, path):
    import edge_tts
    await edge_tts.Communicate(text, VOICE, rate="-4%").save(path)


def duration(path):
    r = subprocess.run([FF, "-i", path], capture_output=True, text=True)
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


def ts(t):
    ms = int(round(t * 1000)); return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"


def main():
    segs, srt, t0, k = [], [], 0.0, 1
    for i, sc in enumerate(SCENES):
        aud = os.path.join(BUILD, f"a{sc['id']}.mp3")
        if not os.path.exists(aud):
            try: asyncio.run(tts(sc["text"], aud))
            except Exception as e:
                print("TTS xato:", e); aud = None
        dur = (duration(aud) + 1.2) if aud else max(6, len(sc["text"]) / 14)
        shots = sc["shots"] or [None]
        lst = os.path.join(BUILD, f"s{sc['id']}.txt")
        with open(lst, "w", encoding="utf-8") as f:
            for j, s in enumerate(shots):
                p = os.path.join(BUILD, f"f{sc['id']}_{j}.png")
                frame_scene(sc, i, s).save(p)
                f.write(f"file '{p}'\nduration {dur/len(shots):.3f}\n")
            f.write(f"file '{p}'\n")
        seg = os.path.join(BUILD, f"seg{sc['id']}.mp4")
        cmd = [FF, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst]
        cmd += ["-i", aud] if aud else ["-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono"]
        cmd += ["-filter_complex", f"[0:v]fps=30,format=yuv420p,fade=in:0:9,fade=out:st={dur-0.3:.2f}:d=0.3[v];[1:a]apad,atrim=0:{dur:.3f},aresample=48000[a]",
                "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-b:a", "128k", "-t", f"{dur:.3f}", seg]
        subprocess.run(cmd, check=True)
        segs.append(seg)
        # subtitr: gaplar bo'yicha, harf soniga mutanosib
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", sc["text"]) if s.strip()]
        total, cur = sum(len(s) for s in sents), t0 + 0.3
        for s in sents:
            dt = (dur - 1.2) * len(s) / total
            srt.append(f"{k}\n{ts(cur)} --> {ts(cur+dt)}\n{s}\n"); k += 1; cur += dt
        t0 += dur
        print(f"sahna {sc['id']}: {dur:.1f}s", flush=True)

    cl = os.path.join(BUILD, "concat.txt")
    open(cl, "w", encoding="utf-8").write("".join(f"file '{s}'\n" for s in segs))
    out = os.path.join(OUT_DIR, "nonvoy-admin-qollanma.mp4")
    subprocess.run([FF, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", cl, "-c", "copy", "-movflags", "+faststart", out], check=True)
    open(os.path.join(OUT_DIR, "nonvoy-admin-qollanma.srt"), "w", encoding="utf-8").write("\n".join(srt))
    print("TAYYOR", out, f"{t0/60:.1f} daqiqa")


if __name__ == "__main__":
    main()
