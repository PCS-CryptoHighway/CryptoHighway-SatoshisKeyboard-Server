#!/usr/bin/env python3
"""
RELİK DROP HAVUZUNDA DEĞİLDİR — mutasyon koşusu (2026-09-11, indeks:6.4 · R2 "çıkar")
  tests/lfa/relik-drop-havuzu.test.ts

  MR1 · `NOT: RELIK_DISLAMA` süzgeci havuz koşulundan SÖKÜLÜR        → havuz/uçtan-uca + harita imzası kırmızı
  MR2 · önek listesinden `TETSU_` düşer (relik-onekleri.ts)          → TETSU eşyası havuza sızar, kırmızı
  MR3 · `resolveTieredDrop` havuzu ATLAR, ham findMany kullanır      → uçtan-uca kırmızı (tek kaynak)
  MR4 · harita `lfaDropUyeligi` reliği KADEMELI sayar (kart yalan)   → envanter-kanal nöbeti kırmızı
  KONTROL · lfa.drop.ts'ye relik önekini anan YORUM eklenir          → yeşil (yorum kod değildir)
Yedek DİSKTE (`.orijinal`, tools/plan/kanit/.mutasyon-relik-drop/ — gitignore'da); SHA karşılaştırması.
Testler YALNIZ `npm run test:izole -- <yol>` ile koşar (yalnız localhost, geçici kutu).
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
DROP = KOK / "src/features/lfa/lfa.drop.ts"
ONEK = KOK / "src/features/lfa/relik-onekleri.ts"
HARITA = KOK / "src/features/user/item/kanal-haritasi.ts"
TESTS = ["tests/lfa/relik-drop-havuzu.test.ts", "tests/item/envanter-kanal-nobeti.test.ts"]
YEDEK = KOK / "tools/plan/kanit/.mutasyon-relik-drop"
YEDEK.mkdir(parents=True, exist_ok=True)
HEDEF = {p: YEDEK / (p.name + ".orijinal") for p in (DROP, ONEK, HARITA)}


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

    adim("MR1 · NOT: RELIK_DISLAMA süzgeci sökülür", lambda: degis(
        DROP, ", NOT: RELIK_DISLAMA }", " }"))
    adim("MR2 · önek listesinden TETSU_ düşer", lambda: degis(
        ONEK, "['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const", "['BUSHIDO_', 'TEMPEST_'] as const"))
    adim("MR3 · resolveTieredDrop havuzu atlar (ham findMany)", lambda: degis(
        DROP, "    const items = await kademeliDropHavuzu();\n",
        "    const items = await prisma.item.findMany({ where: { status: 'ACTIVE', consumable: false, itemCode: { notIn: BASIC_CONSUMABLE_CODES } } });\n"))
    adim("MR4 · harita reliği KADEMELI sayar (kart yalan)", lambda: degis(
        HARITA, "  if (uyelik === 'KADEMELI' && doktrinReligiMi(item.itemCode)) return 'RELIK';\n", ""))
    adim("KONTROL · relik önekini anan YORUM eklenir", lambda: ekle(
        DROP, "\n// BUSHIDO_ TEMPEST_ TETSU_ — bu satır bir yorumdur, havuz koşulu değil (kontrol)\n"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = all(sha(c) == ilk[c] for c in HEDEF)
    print("\nGERİ → M0 exit=%s · üç dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    sys.exit(main())
