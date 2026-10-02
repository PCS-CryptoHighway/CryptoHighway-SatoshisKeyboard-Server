"""SK KESİM · MUTASYON SINAVI (M3 · S3-A, 2026-09-28)

Kesimin kararları geri alınırsa `tests/sk/sk-kesim.test.ts` /
`tests/sk/sk-kesim-vektorler.test.ts` bunu SÖYLEMELİ. Her mutasyon bir kararı
bozar ve KENDİ testini kırmalıdır (kırılan testin adı denetlenir).

  M1  bitmemiş pencere işlenir                   → yalnız bitmiş UTC günü          → K5
  M2  kaynaksız kulvar listelenir (play'e düşer) → listelenmez, 404               → K2
  M3  IAP/reklam KEYS basar                      → KEYS_NOT_FOR_SALE               → K10c
  M4  kira her ödülde                            → yalnız ilk KEYS ödülünde        → cutoff record
  M5  keeper kalkanı sökülür                     → ≤ 1 KEYS kesimde                → keeper shield
  M6  SOL fiyatsızken yer tutucu 150             → RENT_PRICE_OFFLINE, pencere düşer → K10a
  M7  1. sıra havuzun tamamını alır              → harmonik eğri, kalan basılmaz   → K6
  M8  gold ödenmez                               → gold tam sayı ödenir            → K6
  M9  KEYS cüzdana eklenmez (ilk satır doğar)    → SkWallet.keyUnits birikir       → K10b
  M10 modül bayrağı sökülür                      → kapalı doğar                    → K1
  M11 kaçan pencereler atlanır (yalnız son)      → sırayla hepsi                   → bekleyenPencereler
  M12 eşitlikte userId sırası sökülür            → deterministik sıra              → siralamaYap
  M13 Fun ölçüsü Σ net / Σ teminat değil         → Fun tahtasıyla aynı ölçü        → K2
  M14 deltaKeyUnits denetim satırına yazılmaz    → iz kalıcı                       → K10a
  ── sk-craft-kulvar (2026-10-02) ──
  M15 Ranked kapısı yok sayılır (Craft hep açık) → kapalıyken listelenmez/ödemez   → K13
  M16 FUN kapanışları Craft'a sayılır            → yalnız skMode RANKED            → K14
  M17 maç satırı (matchId) Craft'a sayılır        → matchId null                    → K14
  M18 pencere sınırı `lt` → `lte` (cutoffAt içeri) → [windowStart, cutoffAt)        → K15 (donmuş sıra)
  M19 tradeAvg Σ/Σ olur (account ile aynı)        → işlem başı % ortalaması         → Craft ölçüsü (eşitsiz teminat vektörü)
  M20 account ortalama olur (tradeAvg ile aynı)   → Σ net / Σ teminat               → Craft ölçüsü (eşitsiz teminat vektörü)
  M21 terminal `kulvar()` kendi formülüne döner   → kesimle TEK kural               → K14 (board.me = kulvar)
  M22 craftTrades sabit 0                         → gerçek Ranked işlem sayısı      → K15
  M23 teminatı 0 satır sayılır (NaN/∞ sızar)      → margin ≤ 0 dışarıda             → Craft ölçüsü

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: "pencere bir kez öder / tekrar koşu 0" ÜÇ katmanla YAPISAL —
`sonIslenenBitis` (son COMPLETED'dan sonrası), defter `'tamam'` (COMPLETED
yeniden alınmaz) ve `SkCutoff` tekil indeksi + façade anahtarı; tek satırlık
mutasyon (ör. `'tamam' → 'alindi'`, ölçüldü: yeşil kaldı) hiçbirini tek başına
açamadı — yazılı sınır.

Koşum:  python3 tools/nobet/sk_kesim_mutasyon.py
Karne:  tools/nobet/sk-kesim-mutasyon-karnesi.txt
"""
import os
import re
import shlex
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/sk-kesim/kesim.service.ts"
KURAL = KOK / "src/features/sk-kesim/kesim.rules.ts"
CRAFT = KOK / "src/features/sk-kesim/kesim.craft.kaynak.ts"
TERMINAL = KOK / "src/features/sk-terminal/terminal.service.ts"
FASAD = KOK / "src/features/memoryCore/economy.service.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
SUIT_KESIM = "tests/sk/sk-kesim.test.ts"
SUIT_VEKTOR = "tests/sk/sk-kesim-vektorler.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-kesim-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420


def kos(suit: str) -> tuple[str, str, list[str]]:
    # Dilim worktree'sinde `.env.test` yoktur (sır kopyalanmaz): `SK_MUTASYON_KOSUCU`
    # ile kendi koşucun verilir (ör. orkestra Tuzaklar kalıbı), yoksa `test:izole`.
    kosucu = shlex.split(os.environ["SK_MUTASYON_KOSUCU"]) if os.environ.get("SK_MUTASYON_KOSUCU") else ["npm", "run", "test:izole", "--"]
    p = subprocess.Popen(
        [*kosucu, suit],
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
    ("M1 · bitmemiş pencere işlenir", KURAL,
     "  for (let w = utcMidnight(bas); nextCutoffAt(w) <= now; w = nextCutoffAt(w)) out.push(w)",
     "  for (let w = utcMidnight(bas); w <= now; w = nextCutoffAt(w)) out.push(w)", "K5", SUIT_KESIM),
    ("M2 · kaynaksız kulvar listelenir", SERVIS,
     "  const k = await acik(lane)\n  if (!k) throw new HttpError(404,",
     "  const k = (await acik(lane)) ?? (await acik('play'))\n  if (!k) throw new HttpError(404,", "K2", SUIT_KESIM),
    ("M3 · IAP/reklam KEYS basar", FASAD,
     "  if (deltaKeyUnits > 0n && KEYS_FORBIDDEN_SOURCES.has(cmd.source)) {",
     "  if (deltaKeyUnits > 0n && false && KEYS_FORBIDDEN_SOURCES.has(cmd.source)) {", "K10c", SUIT_KESIM),
    ("M4 · kira her ödülde", KURAL,
     "  const rentKey = !a.firstKeysPaid && grossKey > 0 ?",
     "  const rentKey = grossKey > 0 ?", "charges no rent", SUIT_VEKTOR),
    ("M5 · keeper kalkanı sökülür", KURAL,
     "  const shield = a.keeper ? protectionFor(afterRent) : { protected: false, feeKey: 0 }",
     "  const shield = { protected: false, feeKey: 0 }", "takes 1 KEYS", SUIT_VEKTOR),
    ("M6 · SOL fiyatsızken yer tutucu", SERVIS,
     "        if (!f) throw new HttpError(503, 'SOL price is offline; the KEYS rent cannot be priced', { windowStart }, 'RENT_PRICE_OFFLINE')\n        solUsd = f.price\n",
     "        solUsd = f?.price ?? 150\n", "K10a", SUIT_KESIM),
    ("M7 · 1. sıra havuzun tamamını alır", KURAL,
     "    h2o: playRank ? iki(laneReward(playRank, DEMO.rewards.playH2OPool)) : 0,",
     "    h2o: playRank ? DEMO.rewards.playH2OPool : 0,", "K6", SUIT_KESIM),
    ("M8 · gold ödenmez", SERVIS,
     "        deltaGold: gold,\n", "        deltaGold: 0,\n", "K6", SUIT_KESIM),
    ("M9 · KEYS cüzdana eklenmez", FASAD,
     "      update: { keyUnits: { increment: deltaKeyUnits } },",
     "      update: {},", "K10b", SUIT_KESIM),
    ("M10 · modül bayrağı sökülür", ROTA,
     "router.use(['/boards', '/cutoff'], skModulKapisi(SK_KESIM_BAYRAGI));\n",
     "void SK_KESIM_BAYRAGI;\n", "K1", SUIT_KESIM),
    ("M11 · kaçan pencereler atlanır", KURAL,
     "  for (let w = utcMidnight(bas); nextCutoffAt(w) <= now; w = nextCutoffAt(w)) out.push(w)",
     "  for (let w = utcMidnight(bas); nextCutoffAt(w) <= now; w = nextCutoffAt(w)) out.splice(0, out.length, w)", "bekleyenPencereler", SUIT_VEKTOR),
    ("M12 · eşitlikte userId sırası sökülür", KURAL,
     "    .sort((a, b) => (b.score - a.score) || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0))",
     "    .sort((a, b) => (b.score - a.score))", "siralamaYap", SUIT_VEKTOR),
    ("M13 · Fun ölçüsü Σ net / Σ teminat değil", KURAL,
     "  return toplamMargin > 0 ? (toplamPnl / toplamMargin) * 100 : 0",
     "  return toplamMargin > 0 ? toplamPnl : 0", "K2", SUIT_KESIM),
    ("M14 · deltaKeyUnits denetim satırına yazılmaz", FASAD,
     "        deltaKeyUnits,\n        itemsJson:", "        deltaKeyUnits: 0n,\n        itemsJson:", "K10a", SUIT_KESIM),
    # ── sk-craft-kulvar ──
    ("M15 · Ranked kapısı yok sayılır", CRAFT,
     "  girisAcik: rankedAcikMi,\n", "  girisAcik: async () => true,\n", "K13", SUIT_KESIM),
    ("M16 · FUN kapanışları Craft'a sayılır", CRAFT,
     "      skMode: 'RANKED',\n      status: 'CLOSED',\n      matchId: null,\n      closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },",
     "      status: 'CLOSED',\n      matchId: null,\n      closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },", "K14", SUIT_KESIM),
    ("M17 · maç satırı Craft'a sayılır", CRAFT,
     "      status: 'CLOSED',\n      matchId: null,\n      closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },",
     "      status: 'CLOSED',\n      closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },", "K14", SUIT_KESIM),
    ("M18 · pencere sınırı lte", CRAFT,
     "      closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },",
     "      closedAt: { gte: new Date(windowStart), lte: new Date(cutoffAt) },", "K15", SUIT_KESIM),  # sınır satırı DONMUŞ sırada görünür (canlı board `now` alır)
    ("M19 · tradeAvg Σ/Σ olur", KURAL,
     "    .map(([userId, o]) => ({ userId, tradeAvg: o.yuzdeler / o.n, account: netPnlYuzdesi(o.pnl, o.margin), trades: o.n }))",
     "    .map(([userId, o]) => ({ userId, tradeAvg: netPnlYuzdesi(o.pnl, o.margin), account: netPnlYuzdesi(o.pnl, o.margin), trades: o.n }))", "girdiden bağımsız", SUIT_VEKTOR),  # prototip oyuncusunun teminatları eşit (5 = 5); ayıran vektör eşitsiz teminatlı
    ("M20 · account ortalama olur", KURAL,
     "    .map(([userId, o]) => ({ userId, tradeAvg: o.yuzdeler / o.n, account: netPnlYuzdesi(o.pnl, o.margin), trades: o.n }))",
     "    .map(([userId, o]) => ({ userId, tradeAvg: o.yuzdeler / o.n, account: o.yuzdeler / o.n, trades: o.n }))", "girdiden bağımsız", SUIT_VEKTOR),
    ("M21 · terminal kulvar() kendi formülüne döner", TERMINAL,
     "    tradePnlAvg: o?.tradeAvg ?? null,\n    accountPct: o?.account ?? null,",
     "    tradePnlAvg: o?.account ?? null,\n    accountPct: o?.account ?? null,", "K14", SUIT_KESIM),
    ("M22 · craftTrades sabit 0", SERVIS,
     "    const craftTrades = craftSayilari.get(uid) ?? 0\n", "    const craftTrades = 0\n", "K15", SUIT_KESIM),
    ("M23 · teminatı 0 satır sayılır", KURAL,
     "    if (!(s.marginUsd > 0)) continue\n", "", "teminatı 0 satır", SUIT_VEKTOR),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "// Pure: final boards in, the lines and totals that land in the wallet out.",
     "// Pure: final boards in, the lines and totals that land in the wallet out. [kontrol mutasyonu]", None, SUIT_VEKTOR),
]


def main() -> int:
    yedekler = {}
    for d in (SERVIS, KURAL, FASAD, ROTA, CRAFT, TERMINAL):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in (SUIT_KESIM, SUIT_VEKTOR):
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
        "SK KESİM · MUTASYON KARNESİ (M3 · S3-A, 2026-09-28; + sk-craft-kulvar M15–M23, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
