#!/usr/bin/env python3
"""
THE ROAD MERDİVEN PARİTESİ — mutasyon koşusu (indeks:4.5, 2026-09-10)
tests/mission/streak-merdiveni-parite.test.ts · SAHTE iOS KÖKÜ ile (gerçek iOS deposuna dokunulmaz)

  MP1 · sahte iOS `milestones` 30 → 31                         → P1 (ve P2) kırmızı
  MP2 · sahte iOS `forStreak` `case 30..<90` → `case 30..<100`  → P2 kırmızı
  MP3 · sahte katalogdan `StreakBadgeT6.imageset` silinir       → P3 kırmızı
  MP4 · sahte TR tablosundan `road.break.dayOne` silinir        → P5 kırmızı
  MP5 · sunucu seed'e `{ day: 3 … }` basamağı eklenir           → P1 + P4 kırmızı (sunucu dosyası, .orijinal yedek)
  KONTROL · sahte iOS'ta yorum değişir                          → yeşil
Gerçek iOS deposu `CHW_IOS_DIR`e KOPYALANIR (yalnız 3 dosya + 6 imageset klasörü).
"""
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

KOK = Path(__file__).resolve().parents[3]
SEED = KOK / "src/seed/streak-milestones.seed.ts"
TEST = "tests/mission/streak-merdiveni-parite.test.ts"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-streak-parite"
YEDEK.mkdir(parents=True, exist_ok=True)
SEED_Y = YEDEK / "streak-milestones.seed.ts.orijinal"

GERCEK_IOS = None
for aday in (ios_koku(),):
    if (aday / "CryptoHighway/NewComponents/Common/StreakBadge.swift").exists():
        GERCEK_IOS = aday
        break
if GERCEK_IOS is None:
    print("🔴 VAKUM: gerçek iOS deposu bulunamadı — sahte kök türetilemez"); sys.exit(2)

DOSYALAR = [
    "CryptoHighway/NewComponents/Common/StreakBadge.swift",
    "CryptoHighway/Localization/en.lproj/Localizable.strings",
    "CryptoHighway/Localization/tr.lproj/Localizable.strings",
]


def sahte_kok_kur(hedef: Path):
    for rel in DOSYALAR:
        (hedef / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(GERCEK_IOS / rel, hedef / rel)
    for n in range(1, 8):
        k = "CryptoHighway/Assets.xcassets/StreakBadgeT%d.imageset" % n
        if (GERCEK_IOS / k).is_dir():
            (hedef / k).mkdir(parents=True, exist_ok=True)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(ios_kok: Path):
    env = dict(os.environ, CHW_IOS_DIR=str(ios_kok))
    p = subprocess.run(["npx", "jest", TEST, "--silent"], cwd=KOK, capture_output=True, text=True, env=env)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-600:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def degis(p: Path, eski, yeni):
    s = p.read_text(encoding="utf-8")
    assert s.count(eski) == 1, "çıpa %s: %r" % (p.name, eski[:60])
    p.write_text(s.replace(eski, yeni, 1), encoding="utf-8")


def main():
    shutil.copyfile(SEED, SEED_Y)
    ilk = sha(SEED)
    tmp = Path(tempfile.mkdtemp(prefix="chw-ios-sahte-"))
    sahte_kok_kur(tmp)
    rc, (f, p, t), hata = kos(tmp)
    print("M0 (sahte kök = gerçeğin kopyası)                exit=%s  fail=%s pass=%s total=%s" % (rc, f, p, t))
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        shutil.rmtree(tmp); sahte_kok_kur(tmp); shutil.copyfile(SEED_Y, SEED)
        uygula()
        rc, (f, p, t), hata = kos(tmp)
        shutil.copyfile(SEED_Y, SEED)
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print("%s %-52s exit=%s (beklenen %s) fail=%s pass=%s total=%s" % ("✅" if ok else "🔴", ad, rc, "≠0" if bekle_kirmizi else "0", f, p, t))
        if t == "0":
            print("    " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    badge = tmp / DOSYALAR[0]
    tr = tmp / DOSYALAR[2]
    adim("MP1 · sahte iOS milestones 30 → 31", lambda: degis(badge, "[7, 30, 90, 365, 730, 1280]", "[7, 31, 90, 365, 730, 1280]"))
    adim("MP2 · sahte forStreak 30..<90 → 30..<100", lambda: degis(badge, "case 30..<90:", "case 30..<100:"))
    adim("MP3 · sahte katalogdan StreakBadgeT6 silinir", lambda: shutil.rmtree(tmp / "CryptoHighway/Assets.xcassets/StreakBadgeT6.imageset"))
    adim("MP4 · sahte TR road.break.dayOne silinir", lambda: degis(tr, '"road.break.dayOne" = "Bugün birinci gün. Yeniden.";\n', ""))
    adim("MP5 · sunucu seed'e day 3 basamağı", lambda: degis(
        SEED, "  { day: 7, code: 'ROAD_WEEK',",
        "  { day: 3, code: 'ROAD_THREE', markAsset: 'StreakBadgeT7', titleEn: 'THREE', titleTr: 'ÜÇ', rewardClass: 'MARK' },\n  { day: 7, code: 'ROAD_WEEK',"))
    adim("KONTROL · sahte iOS yorum değişir", lambda: degis(badge, "/// KANONİK STREAK MERDİVENİ — tek kaynak.", "/// KANONIK STREAK MERDIVENI — tek kaynak (kontrol)."), bekle_kirmizi=False)

    shutil.copyfile(SEED_Y, SEED)
    shutil.rmtree(tmp, ignore_errors=True)
    ayni = sha(SEED) == ilk
    rc, _, _ = kos(GERCEK_IOS)
    print("\nGERİ → M0 (GERÇEK iOS deposu) exit=%s · seed bire bir: %s" % (rc, ayni))
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    sys.exit(main())
