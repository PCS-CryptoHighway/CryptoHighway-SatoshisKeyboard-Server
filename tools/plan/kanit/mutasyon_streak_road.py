#!/usr/bin/env python3
"""
THE ROAD + KIRILMA GERÇEĞİ — mutasyon koşusu (F04, 2026-09-10) · tests/mission/streak-road.test.ts

  MR1 · `skipDuplicates: true` silinir (mühür ömürde bir kez kapısı)      → Y2 kırmızı (unique çarpar)
  MR2 · anahtar `Math.max(newLongest, newStreak)` → `newStreak`             → Y5 kırmızı (retro kaskadı gider)
  MR3 · bayrak kapısı `streakMilestonesEnabled` hep true                    → Y4 kırmızı
  MR4 · misafir kapısı kalkar                                                → Y3 kırmızı
  MR5 · tek-atış `brokenNoticeSeenAt` yazımı kalkar                          → Y1 kırmızı (ikinci okuma susmaz)
  KONTROL · yorum değişir                                                    → yeşil
Yedek DİSKTE (`.orijinal`); SHA karşılaştırması. Servisi DEĞİŞTİRİR — kapilar.sh ile eşzamanlı koşulmaz.
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[3]
SRV = KOK / "src/features/mission/mission.progress.service.ts"
TEST = "tests/mission/streak-road.test.ts"
YEDEK = KOK / "tools/plan/kanit/.mutasyon-streak-road"
YEDEK.mkdir(parents=True, exist_ok=True)
Y = YEDEK / "mission.progress.service.ts.orijinal"


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos():
    p = subprocess.run(["npx", "jest", TEST, "--silent"], cwd=KOK, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed, (\d+) total", out)
    if not m:
        return p.returncode, ("?", "?", "0"), out[-600:]
    return p.returncode, (m.group(1) or "0", m.group(2), m.group(3)), ""


def main():
    shutil.copyfile(SRV, Y)
    ilk = sha(SRV)
    rc, (f, p, t), hata = kos()
    print(f"M0 (temiz)                                     exit={rc}  fail={f} pass={p} total={t}")
    if rc != 0 or t == "0":
        print("🔴 M0 yeşil değil ya da 0 test"); print(hata); return 1
    sonuc = []

    def adim(ad, uygula, bekle_kirmizi=True):
        shutil.copyfile(Y, SRV); uygula()
        rc, (f, p, t), hata = kos(); shutil.copyfile(Y, SRV)
        ok = ((rc != 0) == bekle_kirmizi) and t != "0"
        print(f"{'✅' if ok else '🔴'} {ad:<44} exit={rc} (beklenen {'≠0' if bekle_kirmizi else '0'}) fail={f} pass={p} total={t}")
        if t == "0":
            print("    " + hata[-300:].replace("\n", " | "))
        sonuc.append(ok)

    def mr1():
        s = SRV.read_text(encoding="utf-8")
        eski = "data: [{ userId, day: d.day, retro: false }],\n                skipDuplicates: true,"
        assert eski in s, "MR1 çıpa"; SRV.write_text(s.replace(eski, "data: [{ userId, day: d.day, retro: false }],", 1), encoding="utf-8")
    adim("MR1 · skipDuplicates silinir", mr1)

    def mr2():
        s = SRV.read_text(encoding="utf-8")
        eski = "const reach = Math.max(newLongest, newStreak);"
        assert eski in s, "MR2 çıpa"; SRV.write_text(s.replace(eski, "const reach = newStreak;", 1), encoding="utf-8")
    adim("MR2 · anahtar max(longest) → newStreak", mr2)

    def mr3():
        s = SRV.read_text(encoding="utf-8")
        eski = "return flags.STREAK_MILESTONES_ENABLED?.enabled === true;"
        assert eski in s, "MR3 çıpa"; SRV.write_text(s.replace(eski, "return true;", 1), encoding="utf-8")
    adim("MR3 · bayrak kapısı hep açık", mr3)

    def mr4():
        s = SRV.read_text(encoding="utf-8")
        eski = "if (!(claimant?.isGuest ?? false) && (await streakMilestonesEnabled(userId))) {"
        assert eski in s, "MR4 çıpa"; SRV.write_text(s.replace(eski, "if (await streakMilestonesEnabled(userId)) {", 1), encoding="utf-8")
    adim("MR4 · misafir kapısı kalkar", mr4)

    def mr5():
        s = SRV.read_text(encoding="utf-8")
        eski = "await prisma.userMissionProgress.update({ where: { userId }, data: { brokenNoticeSeenAt: new Date() } });"
        assert eski in s, "MR5 çıpa"; SRV.write_text(s.replace(eski, "/* tek-atış kalktı */", 1), encoding="utf-8")
    adim("MR5 · tek-atış yazımı kalkar", mr5)

    def kontrol():
        s = SRV.read_text(encoding="utf-8")
        eski = "// F04 §3.2 — KIRILMA GERÇEĞİ KALICI"
        assert eski in s, "KONTROL çıpa"; SRV.write_text(s.replace(eski, "// F04 §3.2 — KIRILMA GERCEGI KALICI (kontrol)", 1), encoding="utf-8")
    adim("KONTROL · yorum değişir", kontrol, bekle_kirmizi=False)

    shutil.copyfile(Y, SRV)
    rc, _, _ = kos()
    ayni = sha(SRV) == ilk
    print(f"\nGERİ → M0 exit={rc} · servis bire bir: {ayni}")
    return 0 if all(sonuc) and rc == 0 and ayni else 1


if __name__ == "__main__":
    _kod = main()
    sys.exit(_kod)
