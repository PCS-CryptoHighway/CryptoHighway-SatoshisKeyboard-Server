"""SK EVENTS PARIMUTUEL · MUTASYON SINAVI (M3-S4-B, 2026-09-28)

Olay piyasasının kararları geri alınırsa `tests/sk/sk-etkinlik.test.ts`
bunu SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  M1  çözüm fiyatı okuma anının                → resolvesAt anının fiyatı    → E6
  M2  çözümde fiyatsızken yer tutucu fiyat      → VOID + iade                → E8
  M3  D1 sökülür (kazanan taraf boşken yanar)   → herkes iade                → E7
  M4  kalan P1X dağıtılmaz                      → Σ ödeme = havuz            → E6
  M5  alım stake'i düşülmez                     → $ −stake                   → E4
  M6  fiyatsız alım alınır                      → PRICE_OFFLINE              → E4
  M7  kilit durumu yazılmaz                     → LOCKED, havuz donar        → E5
  M8  modül bayrağı sökülür                     → kapalı doğar (404)         → E1
  M9  cron kapısı şemsiyeyi okumaz              → kapalı modül satır yazmaz  → E1
  M10 tiksiz sembole yer tutucu fiyatla piyasa  → canlı fiyat yoksa kurulmaz → E2
  M11 `demoMarkets` servise girer               → kurgusal piyasa YOK        → E8
  M12 çizgi = fiyatın kendisi (adım kuralı yok) → prototip çizgi kuralı      → E2
  M13 havuza tohum kalabalığı                   → yalnız gerçek stake        → E3
  M14 YES ↔ NO eşlemesi ters                    → YES = up (settle birebir)  → E6
  M15 1 P1X = 1 $                               → h.34: 100 P1X = 1 $        → E4

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: "ödeme bir kez" durum geçişiyle (LOCKED → RESOLVED,
`FOR UPDATE`) yapısal olarak korunur; idempotent anahtarı bozan tek satırlık
mutasyon bu korumayı açamaz (arcade ile aynı yazılı sınır). "Taraf başına
tek satır" asıl kapısı tekil indekstir (P2002 → yeniden dene → ekle).

Koşum:  python3 tools/nobet/sk_etkinlik_mutasyon.py
        (koşucu: `SK_MUTASYON_KOSUCU` ortam değişkeni — boşlukla ayrılmış
        komut, sonuna süit yolu eklenir; verilmezse `npm run test:izole --`)
Karne:  tools/nobet/sk-etkinlik-mutasyon-karnesi.txt
"""
import os
import re
import shlex
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/sk-etkinlik/etkinlik.service.ts"
KURAL = KOK / "src/features/sk-etkinlik/etkinlik.rules.ts"
PARA = KOK / "src/features/sk-cekirdek/para.rules.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
SUIT = "tests/sk/sk-etkinlik.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-etkinlik-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
KOSUCU = shlex.split(os.environ.get("SK_MUTASYON_KOSUCU", "npm run test:izole --"))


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


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("M1 · çözüm fiyatı okuma anının", SERVIS,
     "  const f = await kaynak(on.symbol).olc(on.resolvesAt.getTime());",
     "  const f = await kaynak(on.symbol).olc(now.getTime());", "E6"),
    ("M2 · çözümde fiyatsızken yer tutucu", SERVIS,
     "  const f = await kaynak(on.symbol).olc(on.resolvesAt.getTime());",
     "  const f = (await kaynak(on.symbol).olc(on.resolvesAt.getTime())) ?? { price: 50_000, at: on.resolvesAt.getTime() };", "E8"),
    ("M3 · D1 sökülür", KURAL,
     "  if (sonuc !== 'flat' && final[sonuc] <= 0) return { outcome: 'refund', payout: stake, profit: 0 }\n",
     "", "E7"),
    ("M4 · kalan P1X dağıtılmaz", KURAL,
     "    for (let i = 0; kalan > 0 && sira.length > 0; i = (i + 1) % sira.length, kalan--) sira[i]!.payout += 1\n",
     "    void kalan\n", "E6"),
    ("M5 · alım stake'i düşülmez", SERVIS,
     "          deltaP1x: -stake,", "          deltaP1x: 0,", "E4"),
    ("M6 · fiyatsız alım alınır", SERVIS,
     "  if (!f) throw new HttpError(409, `Live ${on.symbol} price is not available`, undefined, 'PRICE_OFFLINE');\n",
     "  void f;\n", "E4"),
    ("M7 · kilit durumu yazılmaz", SERVIS,
     "      data: { status: SkEventDurumu.LOCKED, poolYes: h.yes, poolNo: h.no, lockedAt: now },",
     "      data: { status: SkEventDurumu.OPEN, poolYes: h.yes, poolNo: h.no, lockedAt: now },", "E5"),
    ("M8 · modül bayrağı sökülür", ROTA,
     "router.use('/events', skModulKapisi(SK_EVENTS_BAYRAGI), etkinlikRouter); // M3-S4-B",
     "router.use('/events', etkinlikRouter); void SK_EVENTS_BAYRAGI; // M3-S4-B", "E1"),
    ("M9 · cron kapısı şemsiyeyi okumaz", SERVIS,
     "    if (!kapi?.enabled || !modul) return false;",
     "    if (!modul) return false; void kapi;", "E1"),
    ("M10 · tiksiz sembole yer tutucu fiyat", SERVIS,
     "    const f = await kaynak(s.symbol).olc(now.getTime());\n    if (!f) {",
     "    const f = (await kaynak(s.symbol).olc(now.getTime())) ?? { price: 100, at: now.getTime() };\n    if (!f) {", "E2"),
    ("M11 · demoMarkets servise girer", SERVIS,
     "import { SK_KAPI_BAYRAGI } from '../sk/sk.service';",
     "import { SK_KAPI_BAYRAGI } from '../sk/sk.service';\nimport { demoMarkets } from '../sk-ilerleme/events.rules';\nvoid demoMarkets;", "E8"),
    ("M12 · çizgi = fiyatın kendisi", KURAL,
     "  return cryptoMarket(s.pair, price, now).line!.price",
     "  return price + 0 * cryptoMarket(s.pair, price, now).line!.price", "E2"),
    ("M13 · havuza tohum kalabalığı", KURAL,
     "p.side === 'yes' ? { yes: h.yes + p.stake, no: h.no } : { yes: h.yes, no: h.no + p.stake }), { yes: 0, no: 0 })",
     "p.side === 'yes' ? { yes: h.yes + p.stake, no: h.no } : { yes: h.yes, no: h.no + p.stake }), { yes: 5_000, no: 5_000 })", "E3"),
    ("M14 · YES ↔ NO ters", KURAL,
     "const arcadeTarafi = (s: EtkinlikTarafi): ArcadeSide => (s === 'yes' ? 'up' : 'down')",
     "const arcadeTarafi = (s: EtkinlikTarafi): ArcadeSide => (s === 'yes' ? 'down' : 'up')", "E6"),
    ("M15 · 1 P1X = 1 $", PARA,
     "export const P1X_PER_DOLAR = 100", "export const P1X_PER_DOLAR = 1", "E4"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "/** Havuz = gerçek stake'lerin toplamı; kimse yoksa 0/0. */",
     "/** Havuz = gerçek stake'lerin toplamı [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in (SERVIS, KURAL, PARA, ROTA):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos(SUIT)
        satirlar.append(f"M0 · dokunulmamış ağaç · {SUIT} → {durum}  ({ozet})")
        print(satirlar[-1])
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1]); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(SUIT)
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
        "SK EVENTS PARIMUTUEL · MUTASYON KARNESİ (M3-S4-B, 2026-09-28)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
