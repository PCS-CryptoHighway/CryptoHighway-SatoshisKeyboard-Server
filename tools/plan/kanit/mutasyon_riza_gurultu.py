#!/usr/bin/env python3
"""
RIZA ZİNCİRİ + WS GÜRÜLTÜSÜ — mutasyon koşusu (2026-09-10)
  tests/app/kurucu-listesi-riza.test.ts · tests/sockets/ws-log-gurultusu.test.ts

  MR1 · wssOnline: 'no client for' satırı yeniden logger.info      → G1 kırmızı
  MR2 · PRIVACY_EN §2.G'den 'newsletter' sözcüğü silinir            → R2 kırmızı
  MR3 · landing şablonundan form-note paragrafı kalkar               → R3 kırmızı
  MR4 · POLICY_VERSION 4 → 3                                         → R4 kırmızı
  MR5 · PRIVACY_TR §2.G'den 'Rızanızı … geri çekebilirsiniz' cümlesi → R1(TR) kırmızı
  KONTROL · wssOnline'da yorum değişir                               → yeşil
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
WSS = KOK / "src/sockets/wssOnline.ts"
LEGAL = KOK / "src/features/app/legal.route.ts"
LAND = KOK / "src/features/app/landing.route.ts"
TESTS = ["tests/app/kurucu-listesi-riza.test.ts", "tests/sockets/ws-log-gurultusu.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-riza-gurultu"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (WSS, LEGAL, LAND)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(["npx", "jest", *TESTS, "--silent"], cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-600:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p, eski, yeni):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) >= 1, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def main():
    for c, y in HEDEF.items():
        shutil.copyfile(c, y)
    ilk = {c: sha(c) for c in HEDEF}
    rc, (f, p, t), hata = kos()
    print("M0 (temiz)                                       exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, p, t), hata = kos(); geri()
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-50s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MR1 · WS 'no client for' yeniden info", lambda: degis(
        WSS, "logger.debug(`WS pcs:update - no client for ${evt.payload.userId}`);", "logger.info(`WS pcs:update - no client for ${evt.payload.userId}`);"))
    adim("MR2 · EN §2.G 'newsletter' silinir", lambda: degis(
        LEGAL, "We do not use it for newsletters, promotions, or any other purpose", "We do not use it for promotions or any other purpose"))
    adim("MR3 · landing form-note kalkar", lambda: degis(
        LAND, "    <p class=\"form-note\">${c.formNote} <a href=\"${lang === 'tr' ? '/privacy?lang=tr' : '/privacy'}\">${c.formNoteLink}</a>.</p>\n", ""))
    adim("MR4 · POLICY_VERSION 4 → 3", lambda: degis(LEGAL, "export const POLICY_VERSION = 4;", "export const POLICY_VERSION = 3;"))
    adim("MR5 · TR geri çekme cümlesi silinir", lambda: degis(
        LEGAL, "Rızanızı istediğiniz an aşağıdaki iletişim adresine yazarak geri çekebilirsiniz; kaydı sileriz. ", ""))
    adim("KONTROL · wssOnline yorumu değişir", lambda: degis(
        WSS, "// GÜRÜLTÜ (2026-09-10 prod ölçümü)", "// GURULTU (2026-09-10 prod olcumu, kontrol)"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · üç dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
