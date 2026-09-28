"""SK PERPS AKIŞI + ŞEFFAFLIK · MUTASYON SINAVI (M3-S4-D, 2026-09-28)

Akışın ve şeffaflık defterinin kararları geri alınırsa `tests/sk/sk-akis.test.ts`
ve `tests/sk/sk-seffaflik.test.ts` bunu SÖYLEMELİ. Her mutasyon bir kararı bozar
ve KENDİ testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı"
yetmez).

  AKIŞ (sk-akis)
  A1  eşik kapasitenin onda biri değil yüzde biri      → 1.000 $ (EPMAMFDP)      → F1
  A2  bant `≥` yerine `>`                              → 1.000 $ akışa girer     → F1
  A3  sorgu `gte` yerine `gt`                          → 1.000 $ akışa girer     → F1
  A4  modül bayrağı sökülür                            → kapalı doğar (404)      → F1
  A5  terminalin eski ucu kendi 1.000.000 $'ını tutar  → tek değişken            → F1
  A6  satır kimliği pozisyon kimliği                   → anonim                  → F2
  A7  satıra tam boyut eklenir                         → yalnız bant             → F2
  A8  Classic/SK ayrımı sökülür                        → yalnız SK_1 Fun/Ranked  → F3
  A9  kapanmış pozisyon akışta kalır                   → yalnız açık             → F3
  A10 liq10m yalnız büyükleri sayar                    → her likidasyon          → F4
  A11 her likidasyon dünya sohbetine düşer             → yalnız büyük            → F4
  A12 terminal kancası sökülür                         → sk:flow karesi          → F4

  ŞEFFAFLIK (sk-seffaflik)
  S1  kapsam öneki sökülür (SK dışı sayılır)           → yalnız `sk-`            → T2
  S2  saat dilimi düzeltmesi sökülür                   → UTC gün sınırı          → T2
  S3  yatırılan stake'in işareti ters                  → sütun pozitif           → T2
  S4  yanan (maliyet) hiç okunmaz                      → pozisyon maliyetleri    → T2
  S5  KEYS sütunu yokken 0 uydurulur                   → null (ölçülmedi)        → T2
  S6  havuz yüzdesine iade girmez                      → (ödeme + iade) ÷ stake  → T2
  S7  bugün de tabloya yazılır                         → yalnız kapanmış gün     → T3
  S8  ilk SK gününden önceki günler yazılır            → oyun yokken satır yok   → T3
  S9  yazılmış gün yeniden hesaplanır                  → ikinci koşu 0           → T3
  S10 imza kanonu tür izini atlar                      → iz de imzalı            → T4
  S11 modül bayrağı sökülür                            → kapalı doğar (404)      → T1
  S12 1 P1X = 1 $                                      → h.34: 100 P1X = 1 $     → T4

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Bilinçli dışarıda: "gün başına tek satır"ın asıl kapısı tekil indekstir
(`SkTreasuryDaily_day_key`); upsert'in `update: {}` dalı yarışta hiçbir şeyi
değiştirmez — tek satırlık mutasyonla ölçülemez (yazılı sınır). Yayının
Redis'e gerçekten çıkması casusla ölçülür (canlı kanala sızmasın diye).

Koşum:  python3 tools/nobet/sk_akis_mutasyon.py
        (koşucu: `SK_MUTASYON_KOSUCU` ortam değişkeni — boşlukla ayrılmış
        komut, sonuna süit yolu eklenir; verilmezse `npm run test:izole --`)
Karne:  tools/nobet/sk-akis-mutasyon-karnesi.txt
"""
import os
import re
import shlex
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
AKIS_KURAL = KOK / "src/features/sk-akis/akis.rules.ts"
AKIS_SERVIS = KOK / "src/features/sk-akis/akis.service.ts"
TERMINAL = KOK / "src/features/sk-terminal/terminal.service.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
SEFF_KURAL = KOK / "src/features/sk-seffaflik/seffaflik.rules.ts"
SEFF_SERVIS = KOK / "src/features/sk-seffaflik/seffaflik.service.ts"
PARA = KOK / "src/features/sk-cekirdek/para.rules.ts"
AKIS_SUIT = "tests/sk/sk-akis.test.ts"
SEFF_SUIT = "tests/sk/sk-seffaflik.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-akis-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
KOSUCU = shlex.split(os.environ.get("SK_MUTASYON_KOSUCU", "npm run test:izole --"))
DOSYALAR = (AKIS_KURAL, AKIS_SERVIS, TERMINAL, ROTA, SEFF_KURAL, SEFF_SERVIS, PARA)


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        [*KOSUCU, suit],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    # DERLENMEYEN MUTASYON KANIT DEĞİLDİR ("Tests: 0 total" bir körlüktür).
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines()
                  if l.strip().startswith("✕") or (l.strip().startswith("● ") and "›" in l)]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, süit, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("A1 · eşik kapasitenin yüzde biri", AKIS_KURAL,
     "export const AKIS_KAPASITE_PAYI = 1 / 10", "export const AKIS_KAPASITE_PAYI = 1 / 100", AKIS_SUIT, "F1"),
    ("A2 · bant ≥ yerine >", AKIS_KURAL,
     "  return Number.isFinite(sizeUsd) && sizeUsd >= AKIS_ESIK_USD",
     "  return Number.isFinite(sizeUsd) && sizeUsd > AKIS_ESIK_USD", AKIS_SUIT, "F1"),
    ("A3 · sorgu gte yerine gt", AKIS_SERVIS,
     "    where: { ...SK_SATIRI, status: 'OPEN', openedAt: { lte: now }, energyP1x: { gte: esikP1x() } },",
     "    where: { ...SK_SATIRI, status: 'OPEN', openedAt: { lte: now }, energyP1x: { gt: esikP1x() } },", AKIS_SUIT, "F1"),
    ("A4 · modül bayrağı sökülür", ROTA,
     "router.use('/flow', skModulKapisi(SK_FLOW_BAYRAGI), akisRouter); // M3-S4-D",
     "router.use('/flow', akisRouter); void SK_FLOW_BAYRAGI; // M3-S4-D", AKIS_SUIT, "F1"),
    ("A5 · terminal eski eşiği tutar", TERMINAL,
     "import { AKIS_ESIK_USD, AKIS_PENCERE_MS } from '../sk-akis/akis.rules'; // M3-S4-D",
     "import { AKIS_PENCERE_MS } from '../sk-akis/akis.rules'; const AKIS_ESIK_USD = 1_000_000; // M3-S4-D", AKIS_SUIT, "F1"),
    ("A6 · satır kimliği pozisyon kimliği", AKIS_SERVIS,
     "    id: anonimKimlik(r.id),\n    kind,\n    marketId: r.symbol,\n    side: dbdenYon(r.side),\n    mode:",
     "    id: r.id,\n    kind,\n    marketId: r.symbol,\n    side: dbdenYon(r.side),\n    mode:", AKIS_SUIT, "F2"),
    ("A7 · satıra tam boyut", AKIS_SERVIS,
     "    band,\n    at: an.toISOString(),",
     "    band,\n    ...({ sizeUsd: boyutUsd(r) } as object),\n    at: an.toISOString(),", AKIS_SUIT, "F2"),
    ("A8 · Classic/SK ayrımı sökülür", AKIS_SERVIS,
     "const SK_SATIRI = { rulesVersion: 'SK_1', skMode: { not: null } } as const;",
     "const SK_SATIRI = {} as const;", AKIS_SUIT, "F3"),
    ("A9 · kapanmış pozisyon akışta kalır", AKIS_SERVIS,
     "    where: { ...SK_SATIRI, status: 'OPEN', openedAt: { lte: now }, energyP1x: { gte: esikP1x() } },",
     "    where: { ...SK_SATIRI, openedAt: { lte: now }, energyP1x: { gte: esikP1x() } },", AKIS_SUIT, "F3"),
    ("A10 · liq10m yalnız büyük", AKIS_SERVIS,
     "    where: { ...SK_SATIRI, status: 'CLOSED', closeReason: 'LIQUIDATION', closedAt: { gte: bas, lte: now } },\n    select: { side: true, energyP1x: true },",
     "    where: { ...SK_SATIRI, status: 'CLOSED', closeReason: 'LIQUIDATION', closedAt: { gte: bas, lte: now }, energyP1x: { gte: esikP1x() } },\n    select: { side: true, energyP1x: true },", AKIS_SUIT, "F4"),
    ("A11 · her likidasyon sohbete", AKIS_SERVIS,
     "    chat: likidasyon && buyuk ? 'world' : null,",
     "    chat: likidasyon ? 'world' : null,", AKIS_SUIT, "F4"),
    ("A12 · terminal kancası sökülür", TERMINAL,
     "  akisOlayi(type, r);\n", "  void akisOlayi;\n", AKIS_SUIT, "F4"),
    ("S1 · kapsam öneki sökülür", SEFF_SERVIS,
     "const ONEK = `${SEFFAFLIK_ONEKI}%`;", "const ONEK = `%${SEFFAFLIK_ONEKI.slice(0, 0)}`;", SEFF_SUIT, "T2"),
    ("S2 · saat dilimi düzeltmesi sökülür", SEFF_SERVIS,
     "    WHERE \"idempotencyKey\" LIKE ${ONEK} AND (\"createdAt\" AT TIME ZONE 'UTC') >= ${bas} AND (\"createdAt\" AT TIME ZONE 'UTC') < ${son}\n    GROUP BY \"kind\"",
     "    WHERE \"idempotencyKey\" LIKE ${ONEK} AND \"createdAt\" >= ${bas} AND \"createdAt\" < ${son}\n    GROUP BY \"kind\"", SEFF_SUIT, "T2"),
    ("S3 · stake işareti ters", SEFF_KURAL,
     "  arcadeStakedP1x: { kinds: ['SK_ARCADE_STAKE'], isaret: -1n },",
     "  arcadeStakedP1x: { kinds: ['SK_ARCADE_STAKE'], isaret: 1n },", SEFF_SUIT, "T2"),
    ("S4 · yanan okunmaz", SEFF_SERVIS,
     "  return mikro(new Prisma.Decimal(r[0]?.burned ?? 0).toFixed(6));",
     "  return 0n * mikro(new Prisma.Decimal(r[0]?.burned ?? 0).toFixed(6));", SEFF_SUIT, "T2"),
    ("S5 · KEYS 0 uydurulur", SEFF_SERVIS,
     "  if (!keysSutunuVar) return null;", "  if (!keysSutunuVar) return 0n;", SEFF_SUIT, "T2"),
    ("S6 · havuz yüzdesine iade girmez", SEFF_KURAL,
     "  const onbinde = ((paid + refunded) * 10_000n * 2n + staked) / (staked * 2n) // yarım yukarı",
     "  const onbinde = ((paid + 0n * refunded) * 10_000n * 2n + staked) / (staked * 2n) // yarım yukarı", SEFF_SUIT, "T2"),
    ("S7 · bugün de yazılır", SEFF_SERVIS,
     "  for (let t = bas.getTime(); t < bugun.getTime(); t += GUN_MS) {",
     "  for (let t = bas.getTime(); t <= bugun.getTime(); t += GUN_MS) {", SEFF_SUIT, "T3"),
    ("S8 · ilk günden önce yazılır", SEFF_SERVIS,
     "  const bas = new Date(Math.max(ilk.getTime(), bugun.getTime() - SEFFAFLIK_GUN_SAYISI * GUN_MS));",
     "  const bas = new Date(Math.min(ilk.getTime(), bugun.getTime() - SEFFAFLIK_GUN_SAYISI * GUN_MS));", SEFF_SUIT, "T3"),
    ("S9 · yazılmış gün yeniden hesaplanır", SEFF_SERVIS,
     "    if (yazili.has(gunAdi(gun))) continue;\n", "    void yazili;\n", SEFF_SUIT, "T3"),
    ("S10 · kanon tür izini atlar", SEFF_KURAL,
     "      g.goldPaid,\n      turler,\n", "      g.goldPaid,\n      turler.length * 0,\n", SEFF_SUIT, "T4"),
    ("S11 · modül bayrağı sökülür", ROTA,
     "router.use('/transparency', skModulKapisi(SK_TRANSPARENCY_BAYRAGI), seffaflikRouter); // M3-S4-D",
     "router.use('/transparency', seffaflikRouter); void SK_TRANSPARENCY_BAYRAGI; // M3-S4-D", SEFF_SUIT, "T1"),
    ("S12 · 1 P1X = 1 $", SEFF_KURAL,
     "  return Number(cent) / 100\n", "  return Number(cent)\n", SEFF_SUIT, "T4"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", AKIS_KURAL,
     "/** Kaynak izi kodu — ⓘ ve DTO bu kodu taşır. */",
     "/** Kaynak izi kodu [kontrol mutasyonu]. */", AKIS_SUIT, None),
]


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in (AKIS_SUIT, SEFF_SUIT):
            durum, ozet, _ = kos(suit)
            satirlar.append(f"M0 · dokunulmamış ağaç · {suit} → {durum}  ({ozet})")
            print(satirlar[-1])
            if durum != "YEŞİL":
                satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
                print(satirlar[-1])
                return 1

        for ad, dosya, eski, yeni, suit, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1]); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(suit)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(beklenen in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1])
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK PERPS AKIŞI + ŞEFFAFLIK · MUTASYON KARNESİ (M3-S4-D, 2026-09-28)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
