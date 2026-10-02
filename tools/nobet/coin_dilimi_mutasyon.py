#!/usr/bin/env python3
"""COIN DİLİMİ — MUTASYON SINAVI (Server COIN dilimi, 2026-10-02)

Soru: üç yasanın testleri gerçekten ısırıyor mu?
  (a) envanter: coin satırı E8 ile, sıfır "0", GOLD 0 görünür, rezerv düşer
      → tests/marketplace/coin-envanter-ve-bant.test.ts (A1–A4)
  (b) h.31 bandı: BUY 0,5–1,2× · SELL 0,8–2×, sınır dahil, yalnız coin LIMIT
      → aynı süit (B1–B5)
  (c) coin başına ölçülmüş tazelik eşiği
      → tests/marketplace/coin-tazelik.test.ts (T1–T3)
Her mutasyon BİR yasayı bozar ve süiti KIRMALIDIR. Çapalar önce tsc ile
derlenir (derlenmeyen mutasyon "DERLENMEDİ" yazılır, ısırdı sayılmaz).

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  SK_JEST_ONEK="<jest'i koşan önek>" python3 tools/nobet/coin_dilimi_mutasyon.py
        (varsayılan önek `npm run test:izole --`)
Karne:  tools/nobet/coin-dilimi-mutasyon-karnesi.txt
"""
import os
import shlex
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SUITLER = [
    "tests/marketplace/coin-envanter-ve-bant.test.ts",
    "tests/marketplace/coin-tazelik.test.ts",
    "tests/marketplace/coin-sahiplik.test.ts",
]
ONEK = shlex.split(os.environ.get("SK_JEST_ONEK", "npm run test:izole --"))

EMIR = "src/features/marketplace/coin-emri.ts"
SERVIS = "src/features/marketplace/deployment/market.deployment.service.ts"
ENVANTER = "src/features/user/item/user.item.service.ts"
FIYAT = "src/features/marketplace/coin-fiyati.ts"
HARITA_SERVIS = "src/features/user/item/envanter-haritasi.service.ts"
HARITA_KURULUM = "src/features/user/item/envanter-haritasi.kurulum.ts"
NET_DEGER = "src/features/p1xelScore/p1xelScore.service.ts"
GORUNTU_IS = "src/jobs/memoryCore.job.ts"
GORUNTU_ISCI = "src/workers/portfolio.worker.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run([*ONEK, *SUITLER], cwd=KOK, capture_output=True, text=True)
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if "Test suite failed to run" in c:
        return "DERLENMEDİ", satir
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


MUTASYONLAR = [
    ("M1 · alış üst çarpanı 1,2 → 1,3", "(b) bant = Binance çarpanı", EMIR,
     "BUY: { alt: new Decimal('0.5'), ust: new Decimal('1.2') },",
     "BUY: { alt: new Decimal('0.5'), ust: new Decimal('1.3') },"),
    ("M2 · satış alt çarpanı 0,8 → 0,5", "(b) bant = Binance çarpanı", EMIR,
     "SELL: { alt: new Decimal('0.8'), ust: new Decimal('2') },",
     "SELL: { alt: new Decimal('0.5'), ust: new Decimal('2') },"),
    ("M3 · sınır HARİÇ sayılsın", "(b) sınırlar dahil (Binance <= / >=)", EMIR,
     "  if (fiyat.lt(alt) || fiyat.gt(ust)) {",
     "  if (fiyat.lte(alt) || fiyat.gte(ust)) {"),
    ("M4 · yön karışsın (satışa alış bandı)", "(b) yön başına bant", EMIR,
     "  const bant = COIN_FIYAT_BANDI[side];",
     "  const bant = COIN_FIYAT_BANDI.BUY;"),
    ("M5 · emir yolunda bant denetimi kalksın", "(b) bant kabulde uygulanır", SERVIS,
     "      if (coinReferansi && data.type === 'LIMIT') {",
     # `false &&` tip daraltmasını bozar (derlenmez, 1. koşu); Date.now() < 0 derlenir, hiç doğru olmaz.
     "      if (coinReferansi && data.type === 'LIMIT' && Date.now() < 0) {"),
    ("M6 · envanter süzgecinden coin dalı düşsün", "(a) coin satırı görünür", ENVANTER,
     "        { OR: [{ quantity: { gt: 0 } }, { quantityE8: { not: null } }, { item: { itemCode: 'GOLD' } }] },",
     "        { OR: [{ quantity: { gt: 0 } }, { item: { itemCode: 'GOLD' } }] },"),
    ("M7 · envanter süzgecinden GOLD dalı düşsün", "(a) GOLD 0 görünür", ENVANTER,
     "        { OR: [{ quantity: { gt: 0 } }, { quantityE8: { not: null } }, { item: { itemCode: 'GOLD' } }] },",
     "        { OR: [{ quantity: { gt: 0 } }, { quantityE8: { not: null } }] },"),
    ("M8 · sıradan eşyada 0 satır da dönsün", "(a) öteki eşya bayt bayt eski", ENVANTER,
     "        { OR: [{ quantity: { gt: 0 } }, { quantityE8: { not: null } }, { item: { itemCode: 'GOLD' } }] },",
     "        { OR: [{ quantity: { gte: 0 } }, { quantityE8: { not: null } }, { item: { itemCode: 'GOLD' } }] },"),
    ("M9 · kullanılabilir E8 rezervi saymasın", "(a) rezerv düşer", ENVANTER,
     "        const kalan = BigInt(row.quantityE8) - (marketHoldE8.get(row.id) ?? 0n);",
     "        const kalan = BigInt(row.quantityE8) - 0n;"),
    ("M10 · detay ikizi bayrağı yok saysın", "(a) liste = detay", ENVANTER,
     "      where: sifirBakiyeGorunur\n",
     "      where: false\n"),
    ("M11 · PAXG eşiği 33 sn → 5 sn", "(c) eşik ölçümden", FIYAT,
     "  PAXG: 33_000,",
     "  PAXG: 5_000,"),
    ("M12 · okuyucu coin başına eşiği yok saysın", "(c) eşik coin başına", FIYAT,
     "      const [son] = await r.zRange(`${onek}:${sembol}:1s`, t, t - coinTazeMs(sembol), {",
     "      const [son] = await r.zRange(`${onek}:${sembol}:1s`, t, t - TAZE_MS, {"),
    # ── 2. commit: aynı roldeki sahiplik okuyucuları (harita + net değer) ──
    ("M13 · harita sorgusu coin dalını düşürsün", "(d) harita coin satırını okur", HARITA_SERVIS,
     "      where: { userId, OR: [{ quantity: { gt: 0 } }, { quantityE8: { gt: 0n } }] },",
     "      where: { userId, OR: [{ quantity: { gt: 0 } }] },"),
    ("M14 · harita 'sahip' yüklemi E8'i saymasın", "(d) E8 > 0 coin sahiptir", HARITA_KURULUM,
     "      sahiplikSatiri !== undefined && (sahiplikSatiri.quantity > 0 || (sahiplikSatiri.quantityE8 ?? 0n) > 0n);",
     "      sahiplikSatiri !== undefined && (sahiplikSatiri.quantity > 0 || (sahiplikSatiri.quantityE8 ?? 0n) > 999_999_999_999n);"),
    ("M15 · harita aynı coinin iki satırını toplamasın", "(d) adetE8 = Σ satır", HARITA_KURULUM,
     "    if (satir.quantityE8 != null) mevcut.quantityE8 = (mevcut.quantityE8 ?? 0n) + satir.quantityE8;",
     "    if (satir.quantityE8 != null && satir.quantity < 0) mevcut.quantityE8 = (mevcut.quantityE8 ?? 0n) + satir.quantityE8;"),
    ("M16 · net değer sorgusu coin dalını düşürsün", "(e) coin net değere girer", NET_DEGER,
     "    where: { userId, OR: [{ quantity: { gt: 0 } }, { quantityE8: { gt: 0n } }] },",
     "    where: { userId, OR: [{ quantity: { gt: 0 } }] },"),
    ("M17 · fiyatsız coin sessizce 0 sayılsın", "(e) fiyat yoksa ölçülemedi", NET_DEGER,
     "        offlineCoins.push(sembol ?? userItem.item.itemCode);",
     "        void sembol;"),
    ("M18 · günlük görüntü işi offline'da da yazsın", "(e) eksik toplam görüntüye girmez", GORUNTU_IS,
     "        if (netWorth.offlineCoins.length > 0) {",
     "        if (netWorth.offlineCoins.length < 0) {"),
    ("M19 · portföy işçisi offline'da da yazsın", "(e) ikinci yazıcı aynı kural", GORUNTU_ISCI,
     "      if (netWorth.offlineCoins.length > 0) {",
     "      if (netWorth.offlineCoins.length < 0) {"),
]

KONTROL = ("KONTROL · yalnız yorum değişir", EMIR,
           "export const BANT_KAYNAK_IZI = 'BA57ZPK3';",
           "/* kontrol mutasyonu */ export const BANT_KAYNAK_IZI = 'BA57ZPK3';")


def uygula(dosya: str, eski: str, yeni: str):
    yol = KOK / dosya
    ham = yol.read_text(encoding="utf-8")
    if ham.count(eski) != 1:
        return None, ham.count(eski)
    yol.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
    return ham, 1


def main() -> None:
    sec = os.environ.get("SK_MUT_SEC")  # ör. "M5" — yalnız o mutasyon + kontrol (karne yazılmaz)
    global MUTASYONLAR
    if sec:
        MUTASYONLAR = [m for m in MUTASYONLAR if m[0].split(" ")[0] in sec.split(",")]
    dosyalar = {EMIR, SERVIS, ENVANTER, FIYAT, HARITA_SERVIS, HARITA_KURULUM, NET_DEGER, GORUNTU_IS, GORUNTU_ISCI}
    yedekler = {d: (KOK / d).read_text(encoding="utf-8") for d in dosyalar}
    karne: list[str] = []
    try:
        for ad, yasa, dosya, eski, yeni in MUTASYONLAR:
            ham, n = uygula(dosya, eski, yeni)
            if ham is None:
                karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({n} kez) · yasa {yasa}")
                print(karne[-1], flush=True)
                continue
            try:
                hukum, kanit = kos()
            finally:
                (KOK / dosya).write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "KIRMIZI" else "❌"
            karne.append(f"{isaret} {ad} [{yasa}] → {hukum} · {kanit}")
            print(karne[-1], flush=True)

        ad, dosya, eski, yeni = KONTROL
        ham, n = uygula(dosya, eski, yeni)
        if ham is None:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({n} kez)")
        else:
            try:
                hukum, kanit = kos()
            finally:
                (KOK / dosya).write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "YEŞİL" else "❌"
            karne.append(f"{isaret} {ad} → {hukum} · {kanit}")
        print(karne[-1], flush=True)
    finally:
        for d, ham in yedekler.items():
            (KOK / d).write_text(ham, encoding="utf-8")
            assert (KOK / d).read_text(encoding="utf-8") == ham, f"GERİ ALINAMADI: {d}"

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"KARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print("\n" + ozet)
    if sec:
        # Seçili koşu karneye EK BÖLÜM olarak yazılır (önceki bölümler silinmez).
        k = KOK / "tools/nobet/coin-dilimi-mutasyon-karnesi.txt"
        onceki = k.read_text(encoding="utf-8") if k.exists() else ""
        k.write_text(onceki.rstrip("\n") + f"\n\n── Seçili koşu ({sec}) ──\n" + "\n".join(karne) + "\n" + ozet + "\n", encoding="utf-8")
        return
    (KOK / "tools/nobet/coin-dilimi-mutasyon-karnesi.txt").write_text(
        "COIN DİLİMİ — MUTASYON KARNESİ (Server COIN dilimi, 2026-10-02)\n"
        "Süitler: " + " · ".join(SUITLER) + "\n\n" + "\n".join(karne) + "\n\n" + ozet + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
