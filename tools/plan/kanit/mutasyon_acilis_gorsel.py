#!/usr/bin/env python3
"""
AÇILIŞ SAYFASI — ÜÇ ODA GÖRSELİ + KURUCU SAYACI — mutasyon koşusu (2026-09-10, 11.2 D1+D5)
  tests/app/acilis-sayfasi-gorsel-sayac.test.ts

  MG1 · landing: üçüncü oda (ve görseli) düşer  `c.how.slice(0, 2).map`   → G1/G1b kırmızı
  MG2 · landing: null'da "0" basılır             `return koltukSatiri(lang, 0)` → S2 kırmızı
  MG3 · landing: TR lfa alt'ı EN'in kopyası                                 → G2 kırmızı
  MG4 · sayaç: önbellek TTL 5 dk → 0                                        → S6a kırmızı
  MG5 · sayaç: hata `null` yerine `0`                                       → S6c kırmızı
  MG6 · app.ts: Cache-Control max-age 86400 → 0                             → G5 kırmızı
  KONTROL · landing yorumu değişir                                          → yeşil
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması. Testler YALNIZ
`npm run test:izole` ile koşar (izole DB, .env kopyalanmaz) — emsal
`mutasyon_riza_gurultu.py` çıplak `npx jest` kullanıyordu; burada değil.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
LAND = KOK / "src/features/app/landing.route.ts"
SAYAC = KOK / "src/features/app/kurucu-sayaci.ts"
APP = KOK / "src/app.ts"
TEST = "tests/app/acilis-sayfasi-gorsel-sayac.test.ts"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-acilis-gorsel"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (LAND, SAYAC, APP)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(
        ["npm", "run", "test:izole", "--", TEST, "--silent"],
        cwd=KOK, capture_output=True, text=True,
    )
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-800:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p, eski, yeni):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) == 1, "çıpa %s (%d isabet): %r" % (p.name, s.count(eski), eski[:70])
    p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def main():
    for c, y in HEDEF.items():
        shutil.copyfile(c, y)
    ilk = {c: sha(c) for c in HEDEF}
    rc, (f, p, t), hata = kos()
    print("M0 (temiz)                                         exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, p, t), hata = kos(); geri()
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-50s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % (
            "✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            # Derlenmeyen mutasyon kanıt DEĞİLDİR — sebebi görünür olsun.
            print("    " + hata[-400:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MG1 · üçüncü oda + görseli düşer", lambda: degis(
        LAND, "  const how = c.how\n    .map(([k, v], i) => {", "  const how = c.how.slice(0, 2)\n    .map(([k, v], i) => {"))
    adim("MG2 · null'da 0 basılır", lambda: degis(
        LAND, "  if (sayac === null) return '';\n", "  if (sayac === null) return koltukSatiri(lang, 0);\n"))
    adim("MG3 · TR lfa alt'ı EN kopyası", lambda: degis(
        LAND,
        "['/site-assets/tr/lfa.jpg', \"LFA Core, dokunuş zinciri dōjō'su: kombo sayacı, PUAN satırı ve ULTI / TAP / ONE tuşları\"]",
        "['/site-assets/tr/lfa.jpg', 'LFA Core, the tap-chain dōjō: the Begin-the-work ring, the score line and the ULTI / TAP / ONE keys']"))
    adim("MG4 · önbellek TTL 5 dk → 0", lambda: degis(
        SAYAC, "export const SAYAC_TTL_MS = 5 * 60_000;", "export const SAYAC_TTL_MS = 0;"))
    adim("MG5 · hata null yerine 0", lambda: degis(
        SAYAC, "          resolve(null); // ölçülemedi — 0 DEĞİL", "          resolve(0); // ölçülemedi — 0 DEĞİL"))
    adim("MG6 · Cache-Control max-age 86400 → 0", lambda: degis(
        APP, "    maxAge: 86_400_000,", "    maxAge: 0,"))
    adim("KONTROL · landing yorumu değişir", lambda: degis(
        LAND, "// D1 (2026-09-10) — oda görselleri; sıra `how` ile AYNI (TRAIN · TEST · FEEL).",
        "// D1 (2026-09-10) - oda gorselleri; sira `how` ile AYNI (kontrol mutasyonu)."), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · üç dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
