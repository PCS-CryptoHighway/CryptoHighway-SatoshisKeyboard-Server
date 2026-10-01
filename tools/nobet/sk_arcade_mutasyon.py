"""SK ARCADE + h.34 PAKETİ · MUTASYON SINAVI (M1-C · C5d, 2026-09-26 → M3 · S4-A, 2026-09-28)

Arcade ucunun ve başlangıç paketinin kararları geri alınırsa
`tests/sk/sk-arcade.test.ts` / `tests/sk/sk-cuzdan.test.ts` bunu SÖYLEMELİ.
Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin
adı denetlenir; "bir şey kırıldı" yetmez).

  M1  kilit fiyatı okuma anının                 → lockAt anının fiyatı      → A7
  M2  kapanış fiyatı okuma anının               → closeAt anının fiyatı     → A8
  M3  havuza tohum kalabalığı eklenir           → yalnız gerçek girişler    → A2
  M4  `crowdPools` servise ithal edilir         → kalabalık YOK (metin)     → A10
  M5  kilitte fiyatsızken yer tutucu fiyat      → VOID + iade               → A9
  M6  kapanışta fiyatsızken yer tutucu fiyat    → VOID + iade               → A9
  M7  VOID iadesinde gold iade edilmez          → stake + gold iade         → A9
  M8  stake düşülmez (0 P1X)                    → $ −stake                  → A3
  M9  giriş gold'u düşülmez                     → gold −1                   → A3
  M10 modül bayrağı sökülür                     → kapalı doğmaz             → A1
  M11 fiyatsız giriş alınır                     → PRICE_OFFLINE             → A5
  M12 çağrı eşiği (callLeadMs) sökülür          → kilide 12 sn kalmışa çağrı → A2b
  M13 1 P1X = 1 $                               → h.34: 100 P1X = 1 $       → A3
  M14 seri uydurulur (sabit 7)                  → CH kapısından             → A7
  M15 D1 sökülür: tek taraflı turda iade yok    → refund + winningSide      → A11
  M16 beraberlik/D1'de gold da iade edilir      → gold KALIR (VOID değil)   → A12
  M17 kapsam dışı havuz çözülür (yalnız SIM'e bakar) → 12 havuz, kapsam   → A13a
  M18 hisse seans kuralı sökülür                → seans dışı kapalı (kural) → A14
  M19 süreç içi setTimeout geri gelir           → tek yol worker            → A10
  W1  "Not now" paket verir                     → bağlama şartı durur       → C3
  W2  paket her bağlamada (anahtar değişir)     → ömür boyu bir kez         → C7
  W3  paket 1.000 $                             → 10.000 $                  → C6

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: "turda tek giriş" servisteki ön denetimden sökülse de
yeşil kalır — asıl kapı tekil indekstir (P2002 → 409). "Ödeme bir kez"
durum geçişiyle (LOCKED → SETTLED, `FOR UPDATE`) yapısal olarak korunur;
tek satırlık bir mutasyonla açılamadı — yazılı sınır.

Koşum:  python3 tools/nobet/sk_arcade_mutasyon.py
Karne:  tools/nobet/sk-arcade-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/sk-arcade/arcade.service.ts"
KURAL = KOK / "src/features/sk-arcade/arcade-tur.rules.ts"
DENETLEYICI = KOK / "src/features/sk-arcade/arcade.controller.ts"
PARA = KOK / "src/features/sk-cekirdek/para.rules.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
CUZDAN = KOK / "src/features/sk-cuzdan/cuzdan.service.ts"
SUIT_ARCADE = "tests/sk/sk-arcade.test.ts"
SUIT_CUZDAN = "tests/sk/sk-cuzdan.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-arcade-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npm", "run", "test:izole", "--", suit],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        # Bu depoda asılmanın EN SIK sebebi mutasyonun DERLENMEMESİ: tip
        # hatasında jest çıktı vermeden bekler. Zaman aşımı bir KIRMIZI değil,
        # bir KÖRLÜKTÜR — mutasyon derlenir hâle getirilmeli.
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


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça, süit)
MUTASYONLAR = [
    ("M1 · kilit fiyatı okuma anının", SERVIS,
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, on.lockAt.getTime());",
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, now.getTime());", "A7", SUIT_ARCADE),
    ("M2 · kapanış fiyatı okuma anının", SERVIS,
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, on.closeAt.getTime());",
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, now.getTime());", "A8", SUIT_ARCADE),
    ("M3 · havuza tohum kalabalığı", KURAL,
     "  return girisler.reduce<Pools>((p, g) => withStake(p, g.side, g.stake), { up: 0, down: 0 })",
     "  return girisler.reduce<Pools>((p, g) => withStake(p, g.side, g.stake), { up: 6_000, down: 6_000 })", "A2", SUIT_ARCADE),
    ("M4 · crowdPools servise girer", SERVIS,
     "import { streakOf } from '../sk-arena/arcade.rules';",
     "import { crowdPools, streakOf } from '../sk-arena/arcade.rules';\nvoid crowdPools;", "A10", SUIT_ARCADE),
    ("M5 · kilitte fiyatsızken yer tutucu", SERVIS,
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, on.lockAt.getTime());",
     "  const f = (await kaynak.olc(on.market as ArcadeMarketId, on.lockAt.getTime())) ?? { price: 50_000, at: 0 };", "A9", SUIT_ARCADE),
    ("M6 · kapanışta fiyatsızken yer tutucu", SERVIS,
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, on.closeAt.getTime());",
     "  const f = (await kaynak.olc(on.market as ArcadeMarketId, on.closeAt.getTime())) ?? { price: 50_000, at: 0 };", "A9", SUIT_ARCADE),
    ("M7 · VOID iadesinde gold yok", SERVIS,
     "        deltaGold: g.entryGold,", "        deltaGold: 0,", "A9", SUIT_ARCADE),
    ("M8 · stake düşülmez", SERVIS,
     "          deltaP1x: -dolardanP1x(stake),", "          deltaP1x: 0,", "A3", SUIT_ARCADE),
    ("M9 · giriş gold'u düşülmez", SERVIS,
     "        await consumeUserItemByCode(tx, uid, 'GOLD', ARCADE_GIRIS_GOLD);",
     "        void consumeUserItemByCode;", "A3", SUIT_ARCADE),
    ("M10 · modül bayrağı sökülür", ROTA,
     "router.use('/onboarding/arcade', skModulKapisi(SK_ARCADE_BAYRAGI));\n// M3 · S4-A: Arcade modülü kendi kökünde; eski `/onboarding/arcade/*` uçları aşağıda takma ad.\nrouter.use('/arcade', skModulKapisi(SK_ARCADE_BAYRAGI), arcadeRouter);\n",
     "void SK_ARCADE_BAYRAGI;\nrouter.use('/arcade', arcadeRouter);\n", "A1", SUIT_ARCADE),
    ("M11 · fiyatsız giriş alınır", SERVIS,
     "  if (!(await canliMi(kaynak, pool, tur, now.getTime()))) throw fiyatYok(pool.market);\n",
     "  void (await canliMi(kaynak, pool, tur, now.getTime()));\n", "A5", SUIT_ARCADE),
    ("M12 · çağrı eşiği sökülür", KURAL,
     "  if (r.lockAt - now >= ARCADE_CAGRI_MS) return havuzTuru(pool, r.lockAt)\n", "  return havuzTuru(pool, r.lockAt)\n", "A2b", SUIT_ARCADE),
    ("M13 · 1 P1X = 1 $", PARA,
     "export const P1X_PER_DOLAR = 100", "export const P1X_PER_DOLAR = 1", "A3", SUIT_ARCADE),
    ("M14 · seri uydurulur", SERVIS,
     "data: { streakDays: s.progress.currentStreak }", "data: { streakDays: 7 + 0 * s.progress.currentStreak }", "A7", SUIT_ARCADE),
    ("M15 · D1 sökülür (tek taraflı turda iade yok)", KURAL,
     "    if (winPool === 0) return { outcome: 'refund', winningSide: s.winningSide, payout: stake, profit: 0, jackpot: false }",
     "    void winPool", "A11", SUIT_ARCADE),
    ("M16 · beraberlik/D1'de gold da iade", SERVIS,
     "        data: { outcome: s.outcome, winningSide: s.winningSide, payout: s.payout, profit: s.profit, jackpot: s.jackpot, refundedGold: false, settledAt: now },\n      });\n      if (s.payout > 0) {",
     "        data: { outcome: s.outcome, winningSide: s.winningSide, payout: s.payout, profit: s.profit, jackpot: s.jackpot, refundedGold: s.outcome === 'refund', settledAt: now },\n      });\n      if (s.outcome === 'refund') await applyMutationTx(tx, { userId: g.userId, kind: 'SK_ARCADE_REFUND', source: 'GAMEPLAY', deltaGold: g.entryGold, idempotencyKey: IADE_ANAHTARI(g.id), refId: g.id, pool: 'MAIN', description: 'mutasyon' });\n      if (s.payout > 0) {", "A12", SUIT_ARCADE),
    # KAPSAM 2026-10-01: çapalar güncel koda taşındı (eskileri 09-28'den beri tutmuyordu);
    # ikisi de `tools/nobet/arcade_kapsam_mutasyon.py`de (M3 · M14) bu dalda koşuldu.
    ("M17 · kapsam dışı havuz çözülür (yalnız SIM'e bakar)", KURAL,
     "  return p && pazarKapsamdaMi(p.market) ? p : null", "  return p && !pazarSimMi(p.market) ? p : null", "A13a", SUIT_ARCADE),
    ("M18 · hisse seans kuralı sökülür", KURAL,
     "  if (!arcadeDesignMarket(pool.market).stock) return true\n", "  return true\n", "A14", SUIT_ARCADE),
    ("M19 · süreç içi setTimeout geri gelir", DENETLEYICI,
     "    const g = await girisYap(uidOf(req), { roundId: req.body.roundId, poolId: req.body.poolId }, req.body.side, req.body.stake, kaynak);\n",
     "    const g = await girisYap(uidOf(req), { roundId: req.body.roundId, poolId: req.body.poolId }, req.body.side, req.body.stake, kaynak);\n    setTimeout(() => void 0, 0).unref();\n", "A10", SUIT_ARCADE),
    ("W1 · Not now paket verir", CUZDAN,
     "  return durum(satir, hesap, null); // \"Not now\" paket vermez (h.34: bağlama şartı durur)",
     "  await paketVer(uid);\n  return durum(satir, hesap, await paketAni(uid));", "C3", SUIT_CUZDAN),
    ("W2 · paket her bağlamada", CUZDAN,
     "export const PAKET_ANAHTARI = (uid: string) => `sk-starter-pack:${uid}`;",
     "export const PAKET_ANAHTARI = (uid: string) => `sk-starter-pack:${uid}:${Date.now()}`;", "C7", SUIT_CUZDAN),
    ("W3 · paket 1.000 $", PARA,
     "export const BASLANGIC_PAKETI_DOLAR = 10_000", "export const BASLANGIC_PAKETI_DOLAR = 1_000", "C6", SUIT_CUZDAN),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "/** Kilide en az bu kadar kalmış tur çağrılır (dosya başlığı). */",
     "/** Kilide en az bu kadar kalmış tur çağrılır [kontrol mutasyonu]. */", None, SUIT_ARCADE),
]


def main() -> int:
    yedekler = {}
    for d in (SERVIS, KURAL, DENETLEYICI, PARA, ROTA, CUZDAN):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in (SUIT_ARCADE, SUIT_CUZDAN):
            durum, ozet, _ = kos(suit)
            satirlar.append(f"M0 · dokunulmamış ağaç · {suit} → {durum}  ({ozet})")
            print(satirlar[-1])
            if durum != "YEŞİL":
                satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
                print(satirlar[-1])
                return 1

        for ad, dosya, eski, yeni, beklenen, suit in MUTASYONLAR:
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
        "SK ARCADE + h.34 PAKETİ · MUTASYON KARNESİ (M1-C · C5d → M3 · S4-A, 2026-09-28)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
