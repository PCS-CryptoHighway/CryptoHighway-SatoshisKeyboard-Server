#!/usr/bin/env python3
"""
KERVAN RAFI SEED — mutasyon koşusu (2026-09-10)
  scripts/seed-caravan-rafi.ts · nöbet: tests/caravan/kervan-rafi-seed.test.ts

  MK1 · K3 GOLD_RAYI kuralı kapatılır (`if (false && …)`)          → Y2 kırmızı
  MK2 · kuru koşu kapısı sökülür (`if (YAZ && !vakum)` → `if (!vakum)`) → Y3 kırmızı
  MK3 · ACILIYET_KALIPLARI boşaltılır                               → Y2/Y6 kırmızı
  MK4 · VAKUM dönüşü TAMAM'a çevrilir (`return CIKIS.TAMAM`)         → Y1 kırmızı
  MK5 · bağlama öneki gevşetilir (`com.cryptohighway.`)             → Y7 kırmızı
  KONTROL · zararsız yorum değişikliği                              → yeşil
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması. Koşu İZOLE DB'de
(`scripts/test-izole.sh`) — paylaşılan test DB'sine dokunulmaz.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
BETIK = KOK / "scripts/seed-caravan-rafi.ts"
TEST = "tests/caravan/kervan-rafi-seed.test.ts"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-kervan-rafi"
YEDEK.mkdir(parents=True, exist_ok=True)
ORIJINAL = YEDEK / (BETIK.name + ".orijinal")


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def geri():
    shutil.copyfile(ORIJINAL, BETIK)


def kos():
    p = subprocess.run(["bash", "scripts/test-izole.sh", TEST, "--silent"], cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-800:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(eski, yeni):
    s = BETIK.read_text(encoding="utf-8")
    assert s.count(eski) >= 1, "çıpa yok: %r" % eski[:70]
    BETIK.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def main():
    shutil.copyfile(BETIK, ORIJINAL)
    ilk = sha(BETIK)
    rc, (f, p, t), hata = kos()
    print("M0 (temiz)                                         exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        geri(); uygula()
        rc, (f, p, t), hata = kos(); geri()
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-52s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    DERLENMEDİ/KOŞMADI — kanıt değil: " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    adim("MK1 · K3 GOLD_RAYI kapatılır", lambda: degis(
        "    if (topupUrunleri.has(u.id)) {", "    if (false && topupUrunleri.has(u.id)) {"))
    adim("MK2 · kuru koşu kapısı sökülür", lambda: degis(
        "  if (YAZ && !vakum) {", "  if (!vakum) {"))
    adim("MK3 · ACILIYET_KALIPLARI boşaltılır", lambda: degis(
        "export const ACILIYET_KALIPLARI: ReadonlyArray<RegExp> = [",
        "export const ACILIYET_KALIPLARI: ReadonlyArray<RegExp> = [];\nconst _eskiKaliplar: ReadonlyArray<RegExp> = ["))
    adim("MK4 · VAKUM dönüşü TAMAM olur", lambda: degis(
        "  return vakum ? CIKIS.VAKUM : CIKIS.TAMAM;", "  return CIKIS.TAMAM;"))
    adim("MK5 · bağlama öneki gevşetilir", lambda: degis(
        "export const ITEM_URUN_ONEKI = 'com.cryptohighway.item.';", "export const ITEM_URUN_ONEKI = 'com.cryptohighway.';"))
    adim("KONTROL · yorum değişir", lambda: degis(
        "/** Bağlama sözleşmesi — K5. Tek yerde. */", "/** Baglama sozlesmesi — K5. Tek yerde (kontrol). */"), bekle_kirmizi=False)

    geri()
    rc, _, _ = kos()
    ayni = sha(BETIK) == ilk
    print("\nGERİ → M0 exit=%s · dosya bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    sys.exit(main())
