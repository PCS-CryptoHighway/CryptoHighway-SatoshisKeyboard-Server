#!/usr/bin/env python3
"""
KOZMETİK VARYANT — STAT YOLU KAPALI — mutasyon koşusu (2026-09-10, indeks:22.1)
  tests/inventory/kozmetik-varyant-stat-kapisi.test.ts

  MK1 · şema: `cosmeticVariant String?` → `String @default("base")`     → (a) kırmızı
  MK2 · şema: alan satırı SİLİNİR                                       → (a)/(c) VAKUM kırmızı
  MK3 · stat dosyası (lfa.waterfall.ts) alanı OKUR                       → (b) kırmızı
  MK4 · stat olmayan, izinsiz dosya (identity-mastery.service.ts) OKUR   → (b2) kırmızı
  MK5 · şema: alan `Item` modeline de eklenir                            → (a) "Item'da değil" kırmızı
  KONTROL · stat dosyasına alan adını anan YORUM eklenir                 → yeşil (yorum okuma değildir)
Yedek DİSKTE (`.orijinal`, tools/plan/kanit/.mutasyon-kozmetik-varyant/ — gitignore'da);
SHA karşılaştırması. Testler YALNIZ `npm run test:izole -- <yol>` ile koşar.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
SEMA = KOK / "prisma/schema.prisma"
STAT = KOK / "src/features/lfa/lfa.waterfall.ts"
IZINSIZ = KOK / "src/features/user/item/identity-mastery.service.ts"
TESTS = ["tests/inventory/kozmetik-varyant-stat-kapisi.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-kozmetik-varyant"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (SEMA, STAT, IZINSIZ)}

OKUMA = "\nexport const kozmetikGucMutasyonu = (u: { cosmeticVariant?: string | null }): number => (u.cosmeticVariant ? 2 : 1);\n"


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


def ekle(p, metin):
    p.write_text(p.read_text(encoding="utf-8") + metin, encoding="utf-8")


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

    adim("MK1 · şema: String? → String @default(\"base\")", lambda: degis(
        SEMA, "  cosmeticVariant String?\n", "  cosmeticVariant String @default(\"base\")\n"))
    adim("MK2 · şema: alan satırı silinir (VAKUM)", lambda: degis(
        SEMA, "  cosmeticVariant String?\n", ""))
    adim("MK3 · stat dosyası (lfa.waterfall) alanı okur", lambda: ekle(STAT, OKUMA))
    adim("MK4 · izinsiz dosya (identity-mastery) alanı okur", lambda: ekle(IZINSIZ, OKUMA))
    adim("MK5 · şema: alan Item modeline de eklenir", lambda: degis(
        SEMA, "model Item {\n  id          String   @id @default(uuid())\n",
        "model Item {\n  id          String   @id @default(uuid())\n  cosmeticVariant String?\n"))
    adim("KONTROL · stat dosyasına YORUM (alan adı anılır)", lambda: ekle(
        STAT, "\n// cosmeticVariant stat hesabına giremez — bu satır bir yorumdur, okuma değil (kontrol)\n"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · üç dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
