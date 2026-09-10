#!/usr/bin/env python3
"""
ŞİRKET UNVANI — mutasyon koşusu (PK-compliance-14, 2026-09-10) · tests/app/unvan-kanonik.test.ts

  MU1 · PRIVACY_EN §1'e başlık-harfli yazım geri gelir          → U2 kırmızı
  MU2 · `const COMPANY_DISPLAY_NAME = …` sabiti geri gelir       → U1 kırmızı
  MU3 · docs/privacy-policy.md'ye "Pcs Yazılım Organizasyon…"  → U3 kırmızı
  MU4 · TERMS_TR §1'de unvan küçük harfe düşer                   → U2 kırmızı
  KONTROL · legal.route.ts'te yorum değişir                      → yeşil
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
LEGAL = KOK / "src/features/app/legal.route.ts"
MD = KOK / "docs/privacy-policy.md"
TEST = "tests/app/unvan-kanonik.test.ts"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-unvan"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {LEGAL: YEDEK / "legal.route.ts.orijinal", MD: YEDEK / "privacy-policy.md.orijinal"}
KANON = "PCS YAZILIM ORGANIZASYON LİMİTED ŞİRKETİ"


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(["npx", "jest", TEST, "--silent"], cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-600:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p, eski, yeni, n=1):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) >= n, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni, n), encoding="utf-8")


def main():
    for c, y in HEDEF.items():
        shutil.copyfile(c, y)
    ilk = {c: sha(c) for c in HEDEF}
    rc, (f, p, t), hata = kos()
    print("M0 (temiz)                                     exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, p, t), hata = kos(); geri()
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-46s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MU1 · PRIVACY_EN §1 başlık-harfli", lambda: degis(
        LEGAL, "This Privacy Policy explains how ${COMPANY_LEGAL_NAME}",
        "This Privacy Policy explains how PCS Yazılım Organizasyon Limited Şirketi"))
    adim("MU2 · COMPANY_DISPLAY_NAME sabiti geri", lambda: degis(
        LEGAL, "const COMPANY_LEGAL_NAME = '%s';" % KANON,
        "const COMPANY_LEGAL_NAME = '%s';\nconst COMPANY_DISPLAY_NAME = 'PCS Yazılım Organizasyon Limited Şirketi';" % KANON))
    adim("MU3 · md'ye okunur biçim", lambda: degis(
        MD, "**%s**" % KANON, "**Pcs Yazılım Organizasyon Limited Şirketi**"))
    adim("MU4 · TERMS_TR §1 küçük harf", lambda: degis(
        LEGAL, "sizinle ${COMPANY_LEGAL_NAME} (\"Şirket\")", "sizinle Pcs Yazılım Organizasyon Limited Şirketi (\"Şirket\")"))
    adim("KONTROL · yorum değişir", lambda: degis(
        LEGAL, "// 2026-09-10 (PK-compliance-14): okunur biçim", "// 2026-09-10 (PK-compliance-14): okunur bicim (kontrol)"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · iki dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
