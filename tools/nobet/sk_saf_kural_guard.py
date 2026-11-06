#!/usr/bin/env python3
"""
SK SAF KURAL NÖBETİ — `*.rules.ts` saf kalır (M1-B, 2026-09-21)
══════════════════════════════════════════════════════════════════════════════

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
Prototipin saf kuralları (`src/sim/*`) sunucuya `src/features/sk-*/*.rules.ts`
olarak taşındı. Bu dosyaların TEK işi matematiktir: aynı girdi, aynı çıktı,
hiçbir yan etki. Onların saflığı bir NİYET olarak bırakılırsa ilk acil işte
biri `prisma`yı içeri alır ve kural katmanı sessizce servis katmanına dönüşür —
o noktadan sonra kuralları test etmek için veritabanı gerekir ve "saf çekirdek"
diye bir şey kalmaz.

═══ DÖRT YASA ════════════════════════════════════════════════════════════════
  K1 İTHAL ÇEMBERİ — bir kural dosyası YALNIZ `sk-*` altından ithal eder.
     Paket ithali (node_modules) de YASAK. Bu, "prisma/express import etmez"
     kuralını kapsar ve ondan güçlüdür: yarın adı değişen bir ORM de giremez.
  K2 YASAKLI AD — `prisma` · `express` · `PrismaClient` · `Request`/`Response`
     gövdede geçemez (ithal edilmeden de sızabilirler).
  K3 SAAT DIŞARIDAN — `Date.now()` ve argümansız `new Date()` yasak. Zaman
     enjekte edilen `now` ile gelir; aksi hâlde aynı girdi aynı çıktıyı
     vermez ve determinizm ölür. ⚠ `new Date(ms)` SERBEST: o saati OKUMAZ,
     verilen anı biçimlendirir.
  K4 SAHTE OYUNCU YOK — `makeHandle` · `botPlays` · `demoMintAddress` ·
     `demoAddress` ve bot üreticilerinin adları kural katmanında geçemez.
     Plan: 2.0'da oyuncular gerçektir; kurgusal PİYASA ayrı bir tartışmadır
     ve taşınmadı (bkz. DURUM · Reader kararı bekleyen iki kalem).
  K4b KURGUSAL PİYASA SERVİSE GİRMEZ (M3-S4-B, 2026-09-28) — prototipin
     olay fiyatlaması ve tohum olayları (`demoMarkets` · `demoYesCents` ·
     `lineYesCents` · `normCdf`) saf kural dosyasında VEKTÖR olarak kalır
     (m5; eksiltme yasak) ama `sk-*` servis/uç/worker/iş dosyalarında ne
     ithal ne çağrı olarak geçemez (`M3-MIMARI-NOTU.md` §5.3 · §9 D3).

⚠ VAKUM: en az 20 kural dosyası görülmeli. Klasör boşalır ya da desen çürürse
  nöbet "temiz" demez, **ÖLÇÜLEMEDİ** der (çıkış 2).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
FEATURES = KOK / "src/features"
EN_AZ_DOSYA = 20

YASAKLI_AD = ("prisma", "PrismaClient", "express", "@prisma/client")
# ⚠ LİSTE BİR KARARIN GÖVDESİDİR (Reader 2026-09-21): kurgusal piyasa yapıcı
#   yok; manipülasyon ve launchpad gerçek oyuncular arasında; perps akışı
#   gerçek büyük pozisyonlardan kurulur. Bu adlar geri gelirse karar sessizce
#   geri alınmış olur — kapı onu görünür yapar.
SAHTE_OYUNCU = ("makeHandle", "botPlays", "demoMintAddress", "demoAddress",
                "royaleBots", "duelOpponent", "palOwners", "worldKeepers", "contenders",
                "botLaunch", "recentLaunches", "advanceToken", "pushHandle",
                "drawPosition", "seedBook", "startFlow", "whaleLiquidation",
                # M3 · S3-B (2026-09-28): tohumdan öneri, uydurma oy ağırlığı,
                # uydurma şampiyon/koltuk tarihi — D8 (`M3-MIMARI-NOTU.md` §9).
                "proposals", "pastResults", "hallOfChampions", "seatChanges",
                "rivalHandle",
                # M3-C (2026-09-28, `M3-MIMARI-NOTU.md` §9 D4–D5; kaynak izi
                # EKT800A0 · EP9TJWWG): manipülasyonun sentetik defteri ve
                # tohumdan üretilen kalabalığı, launchpad'in kaderi önceden
                # yazan lansmanı. Defter gerçek limit emirleridir, enstrüman
                # gerçek lansmanlardır; geri gelirse karar sessizce geri alınmış olur.
                "botImpacts", "bookAt", "walkBook", "crowdReaction", "tapeAt",
                "recentAlarms", "pushesBetween", "basePrice", "playerLaunch")
# K4b — kural dosyasında vektör olarak yaşar, servise girmez (M3-S4-B).
SERVISE_GIRMEZ = ("demoMarkets", "demoYesCents", "lineYesCents", "normCdf")
# K4b — sahte KALABALIK SABİTİ: fonksiyon değil sabit olarak yaşayan kalabalık
#   kuralları (rug'da "sahiplerin %35'i satar", kalabalığın 6 dakikada bir
#   lansmanı, 15 saniyelik sniper penceresi). Çıplak ad aranır; bunlar
#   kural dosyasında başka anlamda geçmez.
SAHTE_KALABALIK_SABITI = ("PANIC_SHARE", "LAUNCH_EVERY_MS", "SNIPE_MS")
# K4b — DAR, GEREKÇELİ İSTİSNA (S-P14-2a', orkestra KARARI 2026-11-06; DURUM açık istisnalar). P14 «değerleme
#   göstergesi» (pilot P14 `riskOf` :377-383) gerçek 1d kapanışlardan z → Φ dönüşümü yapar: girdi yalnız sunucunun
#   okuduğu gerçek mum kapanışları (`kapanmisMumlar` · günün son 1m mumu; istemci gün gönderemez — test
#   `sk-train-p14-normcdf-istisna`). Prototipin kurgusal olay fiyatlaması (`lineYesCents`) DEĞİL. Yalnız bu dosya,
#   yalnız bu ad ve TAM bu kadar kod geçişi (tanım + `degerlemePuani` içindeki tek çağrı): üçüncü geçiş, başka dosya
#   ya da başka yasaklı ad yine kırmızı. Kapanış: kapı adı yerine kaynağı (kurgusal olay) denetlerse kalkar; liste yalnız daralır.
K4B_ISTISNA = {("src/features/sk-train/kalip/zamana-yayma-p14.ts", "normCdf"): 2}


def yorumsuz(metin: str) -> str:
    metin = re.sub(r"/\*[\s\S]*?\*/", "", metin)
    return re.sub(r"^\s*//.*$", "", metin, flags=re.M)


def main() -> int:
    dosyalar = sorted(FEATURES.glob("sk-*/*.rules.ts"))
    if len(dosyalar) < EN_AZ_DOSYA:
        print(f"🔴 ÖLÇÜLEMEDİ: yalnız {len(dosyalar)} kural dosyası bulundu "
              f"(en az {EN_AZ_DOSYA}). Desen çürümüş ya da klasör boş.")
        return 2

    ihlaller: list[str] = []
    ithal_sayisi = 0

    for p in dosyalar:
        goreli = p.relative_to(KOK)
        ham = p.read_text(encoding="utf-8")
        kod = yorumsuz(ham)

        # K1 — ithal çemberi
        for m in re.finditer(r"from\s+'([^']+)'", kod):
            spec = m.group(1)
            ithal_sayisi += 1
            if not spec.startswith("."):
                ihlaller.append(f"K1 {goreli}: paket ithali `{spec}` — kural dosyası paket kullanmaz")
                continue
            hedef = (p.parent / spec).resolve()
            try:
                ic = hedef.relative_to(FEATURES)
            except ValueError:
                ihlaller.append(f"K1 {goreli}: `{spec}` features/ DIŞINA çıkıyor")
                continue
            if not str(ic).startswith("sk-"):
                ihlaller.append(f"K1 {goreli}: `{spec}` sk-* çemberinin dışında")

        # K2 — yasaklı ad
        for ad in YASAKLI_AD:
            if re.search(rf"\b{re.escape(ad)}\b", kod):
                ihlaller.append(f"K2 {goreli}: `{ad}` geçiyor")

        # K3 — saat dışarıdan
        if "Date.now()" in kod:
            ihlaller.append(f"K3 {goreli}: `Date.now()` — saat enjekte edilir")
        if re.search(r"new Date\(\s*\)", kod):
            ihlaller.append(f"K3 {goreli}: argümansız `new Date()` — saat enjekte edilir")

        # K4 — sahte oyuncu
        # ⚠ ÇAĞRI ya da TANIM aranır, ÇIPLAK AD DEĞİL. İlk yazımda çıplak ad
        #   arandı ve nöbet kendi kendini yanılttı: `arena.rules.ts`te
        #   `contenders` bir PARAMETRE adı (verilen listeyi süzen saf
        #   fonksiyon), efsanenin sahte oyuncu üreticisi değil. Bir kapı,
        #   yakaladığı ilk yanlış şeyle ölçülür.
        for ad in SAHTE_OYUNCU:
            if re.search(rf"(?:function\s+{re.escape(ad)}\b|\b{re.escape(ad)}\s*\()", kod):
                ihlaller.append(f"K4 {goreli}: sahte oyuncu üreticisi `{ad}` geri gelmiş")
        for ad in SAHTE_KALABALIK_SABITI:
            if re.search(rf"\b{re.escape(ad)}\b", kod):
                ihlaller.append(f"K4 {goreli}: sahte kalabalık sabiti `{ad}` geri gelmiş")

    # K4b — kurgusal piyasa servise girmez: sk-* altındaki kural DIŞI her .ts
    #   dosyası + sk worker/iş dosyaları; ithal satırı da çağrı da sayılır.
    servisler = sorted(
        [q for q in FEATURES.glob("sk-*/**/*.ts") if not q.name.endswith(".rules.ts")]
        + list((KOK / "src/workers").glob("sk-*.ts"))
        + list((KOK / "src/jobs").glob("sk-*.ts"))
    )
    if not servisler:
        print("🔴 ÖLÇÜLEMEDİ: K4b için sk-* servis dosyası bulunamadı.")
        return 2
    for q in servisler:
        kod = yorumsuz(q.read_text(encoding="utf-8"))
        for ad in SERVISE_GIRMEZ:
            gecis = len(re.findall(rf"\b{re.escape(ad)}\b", kod))
            izin = K4B_ISTISNA.get((str(q.relative_to(KOK)), ad))
            if izin is not None:
                if gecis != izin:
                    ihlaller.append(f"K4b {q.relative_to(KOK)}: `{ad}` istisnası {izin} geçişe dar, {gecis} bulundu")
                continue
            if gecis:
                ihlaller.append(f"K4b {q.relative_to(KOK)}: kurgusal piyasa `{ad}` servise girmiş")

    gorulen = {str(q.relative_to(KOK)) for q in servisler}
    for (yol, ad) in K4B_ISTISNA:
        if yol not in gorulen:
            ihlaller.append(f"K4b istisnası bayat: {yol} (`{ad}`) servis dosyaları arasında yok — satırı sil")

    print(f"ⓘ SK SAF KURAL: {len(dosyalar)} dosya · {ithal_sayisi} ithal denetlendi · K4b {len(servisler)} servis dosyası")
    if ihlaller:
        print(f"🔴 SAF KURAL İHLALİ: {len(ihlaller)}")
        for i in ihlaller[:20]:
            print(f"   ✕ {i}")
        if len(ihlaller) > 20:
            print(f"   … {len(ihlaller) - 20} ihlal daha")
        return 1

    print("✅ SAF KURAL TEMİZ — sk-* çemberi kapalı · saat dışarıdan · sahte oyuncu yok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
