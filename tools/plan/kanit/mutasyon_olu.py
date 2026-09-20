# -*- coding: utf-8 -*-
"""Ölü tablo temizleyicisi nöbeti — mutasyon karnesi (yedek DİSKTE, açılışta kurtarır).

MU1 consumer'a `tx.storeItemBid.findMany` geri konur          → Y1 kırmızı
MU2 eventBus'a `initStoreBidsCleanupConsumer()` geri konur    → Y2 kırmızı
MU3 src'ye dördüncü `storeItemBid.create(` sitesi eklenir      → Y3 kırmızı
KONTROL `withBackoff` içindeki yerel `wait` → `bekle`           → yeşil kalmalı
"""
import io
import os
import re
import shutil
import subprocess

KOK = str(Path.home() / "Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0/")
C = KOK + "src/features/store/item/store.item.consumer.ts"
B = KOK + "src/core/config/eventBus.ts"
S = KOK + "src/features/store/item/store.item.service.ts"
TEST = "tests/store/olu-tablo-temizleyici.test.ts"
YEDEK = str(Path.home() / ".claude/jobs/a2aea522/tmp/.olu-yedek/")
os.makedirs(YEDEK, exist_ok=True)
DOSYALAR = {C: YEDEK + "consumer.ts", B: YEDEK + "eventBus.ts", S: YEDEK + "service.ts"}


def kurtar():
    for canli, yedek in DOSYALAR.items():
        if os.path.exists(yedek):
            if io.open(canli, encoding="utf-8").read() != io.open(yedek, encoding="utf-8").read():
                shutil.copy(yedek, canli)
                print("   ♻ KURTARILDI:", os.path.basename(canli))
            os.remove(yedek)


def yedekle():
    for canli, yedek in DOSYALAR.items():
        shutil.copy(canli, yedek)


def kosu():
    p = subprocess.run(["npm", "run", "--silent", "test:file", "--", TEST, "--runInBand"],
                       cwd=KOK, capture_output=True, text=True, timeout=600)
    t = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    kirilan = set(re.findall(r"● [^\n]*?(Y\d)", t))
    m = re.search(r"Tests:\s+(?:(\d+) failed, )?(\d+) passed", t)
    return p.returncode, kirilan, (int(m.group(1) or 0), int(m.group(2))) if m else (None, None), t


kurtar()
print("═══ M0 ═══")
rc, kirilan, sayilar, ham = kosu()
print("  rc=%d · kırmızı=%s geçen=%s" % (rc, sayilar[0], sayilar[1]))
if rc != 0:
    print(ham[-1500:]); raise SystemExit(1)

MUTASYONLAR = [
    ("MU1 consumer ölü tabloyu yeniden okur", "Y1", C,
     "export async function withBackoff(",
     "async function zz(tx: any, storeItemId: string) { return tx.storeItemBid.findMany({ where: { storeItemId } }); }\nexport async function withBackoff("),
    ("MU2 eventBus temizleyiciyi yeniden kurar", "Y2", B,
     "  initStoreSalesConsumer();\n",
     "  initStoreSalesConsumer();\n  initStoreBidsCleanupConsumer();\n"),
    ("MU3 dördüncü ölü-tablo yazıcısı doğar", "Y3", S,
     "export const bidStoreItem = async (command: unknown) => {",
     "export const zzOlu = async (tx: any) => tx.storeItemBid.create({ data: {} });\nexport const bidStoreItem = async (command: unknown) => {"),
    ("KONTROL yerel değişken `wait` → `bekle`", None, C,
     "      const wait = base * 2 ** (i - 1) + Math.floor(Math.random() * base);\n      await sleep(wait);",
     "      const bekle = base * 2 ** (i - 1) + Math.floor(Math.random() * base);\n      await sleep(bekle);"),
]
karne = []
for ad, yasa, dosya, eski, yeni in MUTASYONLAR:
    yedekle()
    s = io.open(dosya, encoding="utf-8").read()
    if s.count(eski) != 1:
        print("  %-44s 🔴 UYGULANAMADI (eşleşme=%d)" % (ad, s.count(eski))); kurtar(); karne.append((ad, "UYGULANAMADI")); continue
    io.open(dosya, "w", encoding="utf-8").write(s.replace(eski, yeni, 1))
    try:
        rc, kirilan, sayilar, ham = kosu()
    finally:
        kurtar()
    if yasa is None:
        s_ = "YEŞİL ✅" if rc == 0 else "KIRMIZI 🔴 (kontrol bozuldu: %s)" % sorted(kirilan)
        ok = rc == 0
    elif rc == 0:
        s_ = "YEŞİL KALDI 🔴"; ok = False
    elif yasa in kirilan:
        s_ = "%s kırdı ✅ (%d kırmızı)" % (yasa, sayilar[0]); ok = True
    else:
        s_ = "BAŞKA yasa 🔴 (%s)" % sorted(kirilan); ok = False
    print("  %-44s %s" % (ad, s_)); karne.append((ad, s_ if ok else "🔴 " + s_))

rc, _, sayilar, _ = kosu()
print("\nGERİ: rc=%d · geçen=%s" % (rc, sayilar[1]))
tam = all("🔴" not in k[1] and "UYGULANAMADI" not in k[1] for k in karne) and rc == 0
print("KARNE:", "✅ TAM" if tam else "🔴 EKSİK")
raise SystemExit(0 if tam else 1)
