#!/usr/bin/env python3
"""
THE ROAD BACKFILL — KURU KOŞU — mutasyon koşusu (2026-09-10, indeks:4.16)
  tests/mission/backfill-kuru-kosu.test.ts  (betiği DİSKTEN çalıştırır)

  MB1 · `const yaz = process.argv.includes('--yaz')` → `!…` (bayrak TERS)  → K1 kırmızı (KURU yazar)
  MB2 · `if (!yaz || gunler.length === 0) continue;` → `if (gunler.length === 0) continue;` → K1 kırmızı
  MB3 · `skipDuplicates: true` → `false`                                  → K3 kırmızı (ikinci --yaz düşer)
  MB4 · çıktı `mod=` etiketi ters (`KURU`↔`YAZ`)                          → K1/K2 kırmızı (çıktı yalan söyler)
  KONTROL · başlık yorumu değişir                                          → yeşil
Yedek DİSKTE (`.orijinal`, tools/plan/kanit/.mutasyon-backfill-kuru/ — gitignore'da);
SHA karşılaştırması. Testler YALNIZ `npm run test:izole -- <yol>` ile koşar.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
BETIK = KOK / "scripts/backfill-streak-milestones.ts"
TESTS = ["tests/mission/backfill-kuru-kosu.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-backfill-kuru"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (BETIK,)}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    for c, y in HEDEF.items():
        shutil.copyfile(y, c)


def kos():
    p = subprocess.run(["npm", "run", "test:izole", "--", *TESTS, "--silent"], cwd=KOK, capture_output=True, text=True)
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

    adim("MB1 · kuru koşu bayrağı TERS çevrilir", lambda: degis(
        BETIK, "const yaz = process.argv.includes('--yaz');", "const yaz = !process.argv.includes('--yaz');"))
    adim("MB2 · `!yaz` kapısı kaldırılır (KURU da yazar)", lambda: degis(
        BETIK, "if (!yaz || gunler.length === 0) continue;", "if (gunler.length === 0) continue;"))
    adim("MB3 · skipDuplicates: true → false", lambda: degis(
        BETIK, "skipDuplicates: true,", "skipDuplicates: false,"))
    adim("MB4 · çıktı mod etiketi ters (yalan söyler)", lambda: degis(
        BETIK, "mod=${yaz ? 'YAZ' : 'KURU'}", "mod=${yaz ? 'KURU' : 'YAZ'}"))
    adim("KONTROL · başlık yorumu değişir", lambda: degis(
        BETIK, " * Idempotent: @@unique([userId, day]) + skipDuplicates — ikinci koşu 0 yazar.",
        " * Idempotent: @@unique([userId, day]) + skipDuplicates - ikinci kosu 0 yazar (kontrol)."), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
