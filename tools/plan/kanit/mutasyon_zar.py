# -*- coding: utf-8 -*-
"""Garanti yolu — zar katmanı mutasyon kanıtı. Yedek DİSKTE, açılışta kurtarır."""
import io
import os
import re
import shutil
import subprocess

KOK = str(Path.home() / "Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0")
SRC = KOK + "/src/features/refinement/refinement.service.ts"
TEST = "tests/refinement/garanti-yolu.test.ts"
YEDEK = str(Path.home() / ".claude/jobs/a2aea522/tmp/.zar-yedek.ts")

MUTASYONLAR = [
    ("MZ1 çağrı yeri baseChance'e kaydı (KATMAN BOŞLUĞU)", "YASA-5",
     "const success = zarTutar(effectiveChance);",
     "const success = zarTutar(baseChance);"),
    ("MZ2 zar hep tutuyor (return true)", "YASA-4",
     "  return rng() * 100 <= effectiveChance;",
     "  return true;"),
    ("MZ3 zar tavanı 100'ün altına düştü", "YASA-4",
     "  return rng() * 100 <= effectiveChance;",
     "  return rng() * 100 < effectiveChance - 0.5;"),
    ("KONTROL parametre yeniden adlandırıldı", None,
     "export function zarTutar(effectiveChance: number, rng: () => number = Math.random): boolean {\n"
     "  return rng() * 100 <= effectiveChance;",
     "export function zarTutar(sans: number, rng: () => number = Math.random): boolean {\n"
     "  return rng() * 100 <= sans;"),
]


def kurtar():
    if os.path.exists(YEDEK):
        mevcut = io.open(SRC, encoding="utf-8").read()
        ilk = io.open(YEDEK, encoding="utf-8").read()
        if mevcut != ilk:
            shutil.copy(YEDEK, SRC)
            print("   ♻ KURTARILDI: refinement.service.ts")
        os.remove(YEDEK)


def kosu():
    p = subprocess.run(
        ["npm", "run", "--silent", "test:izole", "--", TEST, "--runInBand"],
        cwd=KOK, capture_output=True, text=True, timeout=900)
    t = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    cokme = "Test suite failed to run" in t or "error TS" in t
    kirilan = set(re.findall(r"● (YASA-\d)", t))
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed", t)
    sayilar = (int(m.group(1) or 0), int(m.group(2))) if m else (None, None)
    return p.returncode, cokme, kirilan, sayilar, t


print("═══ AÇILIŞ KURTARMASI ═══")
kurtar()

print("═══ M0 ═══")
rc, cokme, kirilan, sayilar, ham = kosu()
print("  rc=%d%s · kırmızı=%s geçen=%s" % (rc, " ⚠ÇÖKTÜ" if cokme else "", sayilar[0], sayilar[1]))
if rc != 0 or cokme:
    print(ham[-1800:])
    raise SystemExit(1)

ORJ = io.open(SRC, encoding="utf-8").read()
karne = []
for ad, yasa, eski, yeni in MUTASYONLAR:
    if ORJ.count(eski) != 1:
        karne.append((ad, yasa, "UYGULANAMADI (eşleşme=%d)" % ORJ.count(eski)))
        print("  %-48s 🔴 UYGULANAMADI" % ad)
        continue
    io.open(YEDEK, "w", encoding="utf-8").write(ORJ)
    io.open(SRC, "w", encoding="utf-8").write(ORJ.replace(eski, yeni))
    try:
        rc, cokme, kirilan, sayilar, ham = kosu()
    finally:
        shutil.copy(YEDEK, SRC)
        os.remove(YEDEK)

    if cokme:
        s = "ÇÖKTÜ — kanıt DEĞİL"
    elif yasa is None:
        s = "YEŞİL ✅ (beklenen)" if rc == 0 else "KIRMIZI 🔴 (kontrol bozuldu: %s)" % sorted(kirilan)
    elif rc == 0:
        s = "YEŞİL KALDI 🔴 (yasa sınamıyor)"
    elif yasa in kirilan:
        s = "%s kırdı ✅ (kırılan: %s · %d kırmızı)" % (yasa, ",".join(sorted(kirilan)), sayilar[0])
    else:
        s = "BAŞKA yasa 🔴 (%s, beklenen %s)" % (",".join(sorted(kirilan)) or "hiç", yasa)
    karne.append((ad, yasa, s))
    print("  %-48s %s" % (ad, s))

print("\n═══ KARNE ═══")
for ad, yasa, s in karne:
    print("  %-48s %-7s %s" % (ad, yasa or "—", s))
rc, cokme, _, sayilar, _ = kosu()
print("\nağaç geri alındı mı: rc=%d · geçen=%s · yedek=%s"
      % (rc, sayilar[1], "yok" if not os.path.exists(YEDEK) else "KALDI"))
