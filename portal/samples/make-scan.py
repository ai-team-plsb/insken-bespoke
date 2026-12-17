"""Makes imbasan/sijil-imbasan.png: a scanned-looking picture of the first set's sijil.
Run from anywhere:  python portal/samples/make-scan.py   (needs Pillow; reads index.json, so run `npm run samples` first).
Everything on it is made up. The same warning line as the PDFs is printed on it.
"""
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
W, H = 900, 1273  # A4 ratio
STAMP = "DOKUMEN CONTOH - BUKAN DOKUMEN SEBENAR"
BULAN = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"]


def font(size, bold=False):
    for name in (("arialbd.ttf" if bold else "arial.ttf"), ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def tarikh(iso):
    y, m, d = iso.split("-")
    return f"{int(d)} {BULAN[int(m) - 1]} {y}"


def main():
    index = json.loads((HERE / "index.json").read_text(encoding="utf-8"))
    p = next(s for s in index["sets"] if s["id"] == "kafe-harapan")["angka"]["profil"]
    random.seed(7)

    page = Image.new("L", (W, H), 236)
    d = ImageDraw.Draw(page)
    d.text((W / 2, 50), STAMP, font=font(20, True), fill=90, anchor="mm")
    d.text((W / 2, 130), "SURUHANJAYA SYARIKAT MALAYSIA", font=font(30, True), fill=30, anchor="mm")
    d.text((W / 2, 185), "PERAKUAN PENDAFTARAN SYARIKAT", font=font(38, True), fill=20, anchor="mm")
    d.text((W / 2, 260), f"Adalah dengan ini diperakui bahawa {p['nama']}", font=font(22), fill=35, anchor="mm")
    d.text((W / 2, 295), f"telah didaftarkan di bawah Akta Syarikat 2016 pada {tarikh(p['tarikhMula'])}.", font=font(22), fill=35, anchor="mm")
    rows = [("Nama", p["nama"]), ("Nombor pendaftaran syarikat", p["noPendaftaran"]), ("Jenis", "Syarikat sendirian berhad"),
            ("Tarikh pendaftaran", tarikh(p["tarikhMula"])), ("Status", p["statusOperasi"]), ("Negeri", p["negeri"])]
    y = 380
    for k, v in rows:
        d.rectangle([80, y, W - 80, y + 60], outline=70, width=2)
        d.line([410, y, 410, y + 60], fill=70, width=2)
        d.text((95, y + 30), k, font=font(21), fill=40, anchor="lm")
        d.text((425, y + 30), v, font=font(21, True), fill=25, anchor="lm")
        y += 60
    d.text((80, y + 50), "Perakuan ini dikeluarkan di bawah meterai pendaftaran (contoh).", font=font(21), fill=40)
    d.ellipse([110, 880, 290, 1060], outline=110, width=4)
    d.text((200, 970), "MATERAI\nCONTOH", font=font(24, True), fill=110, anchor="mm", align="center")
    d.line([520, 1000, 810, 1000], fill=60, width=2)
    d.text((665, 1030), "( Pendaftar Syarikat )", font=font(21), fill=45, anchor="mm")

    # Scan look: slight tilt, grey paper noise, shadow at one edge, soft blur.
    page = page.rotate(-1.4, resample=Image.BICUBIC, fillcolor=205, expand=False)
    px = page.load()
    for yy in range(H):
        for xx in range(W):
            shade = int(25 * (xx / W) ** 3)  # dark edge on the right
            noise = random.randint(-5, 5) & ~3  # coarse steps keep the PNG small
            px[xx, yy] = max(0, min(255, px[xx, yy] - shade + noise))
    page = page.filter(ImageFilter.GaussianBlur(0.7))
    page = page.point(lambda v: v // 8 * 8)  # 32 grey levels

    out = HERE / "imbasan" / "sijil-imbasan.png"
    out.parent.mkdir(exist_ok=True)
    page.save(out, optimize=True)
    print(f"{out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
