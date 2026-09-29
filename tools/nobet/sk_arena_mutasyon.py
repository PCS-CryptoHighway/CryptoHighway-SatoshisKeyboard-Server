#!/usr/bin/env python3
"""SK ARENA · MUTASYON SINAVI (M4 · S5-c, 2026-09-29)

Arenanın para ve kural kararları geri alınırsa `tests/sk/sk-arena.test.ts`
bunu SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  M1  stake alınmaz (bankrol cüzdandan düşmez)            → D7 cüzdandan ayrılır     → R3
  M2  VOID iadesi atlanır                                 → D5 iki tarafa iade       → R8
  M3  royale eşiği 2 → 1 koltuk                           → D6 bot yok, < 2 iptal    → R9
  M4  maç kapanışı MAIN'e ödeme sızdırır                  → tek defter, çift ödeme   → R6
  M5  elenme yönü ters (en yüksek çıkar)                  → nextOut en düşük         → R10
  M6  kopuş eşiği 60 s → 600 s                            → D5 60 s                  → R8
  M7  pes etme sonucu belirlemez (PnL'e bakılır)          → m9-store.05 pes = kayıp  → R7
  M8  pes edene puan yazılır                              → m9-store.05              → R7
  M9  terminal listesi maç satırını gösterir              → not §3.1 listelemez      → R4
  M10 eşleşme penceresi genişlemez                        → arşiv E, sessiz çıkmaz   → R8
  M11 ELO korunumu bozulur (dB = 0)                       → toplam 0                 → R6
  M12 modül bayrağı sökülür                               → kapalı doğar (404)       → R1
  M13 maç teminatı nakdi aşabilir                         → bankrol sınırı           → R4
  M14 royale ödül gold'u 0                                → prototip 50/30/20/5/1    → R10
  KONTROL: yalnız yorum değişir — yeşil KALMALI.

Bilinçli dışarıda: idempotency tekilliği (DB kısıtı) ve `updateMany` koşullu
yazımın yarışı — tek satırlık mutasyonla ölçülemez; testte "ikinci tik ikinci
kez ödemez" iddiası aynı yolu koşar.

Koşum:  python3 tools/nobet/sk_arena_mutasyon.py
        (koşucu: `SK_MUTASYON_KOSUCU` — boşlukla ayrılmış komut, sonuna süit
        yolu eklenir; verilmezse `npm run test:izole --`)
Karne:  tools/nobet/sk-arena-mutasyon-karnesi.txt
"""
import os
import re
import shlex
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
DUEL = KOK / "src/features/sk-arena/duel.ts"
ROYALE = KOK / "src/features/sk-arena/royale.ts"
MAC_KURAL = KOK / "src/features/sk-arena/mac.rules.ts"
MAC_SERVIS = KOK / "src/features/sk-arena/mac.service.ts"
RATING = KOK / "src/features/sk-arena/rating.ts"
TERMINAL = KOK / "src/features/sk-terminal/terminal.service.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
SUIT = "tests/sk/sk-arena.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-arena-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
KOSUCU = shlex.split(os.environ.get("SK_MUTASYON_KOSUCU", "npm run test:izole --"))
DOSYALAR = (DUEL, ROYALE, MAC_KURAL, MAC_SERVIS, RATING, TERMINAL, ROTA)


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
    ("M1 · stake alınmaz", DUEL,
     "        await stakeAl(tx, p.userId, d.id, `duel ${market} ${durationS}s`);",
     "        void stakeAl; void p;", "R3"),
    ("M2 · VOID iadesi atlanır", DUEL,
     "    await iadeEt(tx, d.aUserId, id, `duel void: ${sebep}`);\n    await iadeEt(tx, d.bUserId, id, `duel void: ${sebep}`);",
     "    void iadeEt;", "R8"),
    ("M3 · royale eşiği 1 koltuk", ROYALE,
     "    if (koltuklar.length < 2) {", "    if (koltuklar.length < 1) {", "R9"),
    ("M4 · maç kapanışı MAIN'e sızar", TERMINAL,
     "    if (r.matchId) {\n      const kapanmisMac", "    if (r.matchId && r.matchId.length < 0) {\n      const kapanmisMac", "R6"),
    ("M5 · elenme yönü ters", ROYALE,
     "      return { id: k.userId, pnlPct: pnlYuzdesi(e, bankrol), out: false };",
     "      return { id: k.userId, pnlPct: -pnlYuzdesi(e, bankrol), out: false };", "R10"),
    ("M6 · kopuş eşiği 600 s", MAC_KURAL,
     "export const KOPUS_VOID_MS = 60_000", "export const KOPUS_VOID_MS = 600_000", "R8"),
    ("M7 · pes etme sonucu belirlemez", DUEL,
     "      const outcomeA: ArenaOutcome = forfeit === 'A' ? 0 : forfeit === 'B' ? 1 : duelOutcome(pctA, pctB);",
     "      const outcomeA: ArenaOutcome = duelOutcome(pctA, pctB);", "R7"),
    ("M8 · pes edene puan", DUEL,
     "      const pointsB = forfeit === 'B' ? 0 : duelPoints(outcomeB, dB0, dA0);", "      const pointsB = duelPoints(outcomeB, dB0, dA0);", "R7"),
    ("M9 · terminal listesi maç satırını gösterir", TERMINAL,
     "    where: { userId: uid, status: 'OPEN', matchId: null },", "    where: { userId: uid, status: 'OPEN' },", "R4"),
    ("M10 · pencere genişlemez", MAC_KURAL,
     "  return ESLESME_TABAN_ELO * (1 + adim)", "  return ESLESME_TABAN_ELO * (1 + 0 * adim)", "R8"),
    ("M11 · ELO korunumu bozulur", RATING,
     "  return { dA, dB: -dA };", "  return { dA, dB: 0 };", "R6"),
    ("M12 · modül bayrağı sökülür", ROTA,
     "router.use('/arena', skModulKapisi(SK_ARENA_BAYRAGI), arenaRouter); // M4 · S5-c",
     "router.use('/arena', arenaRouter); void SK_ARENA_BAYRAGI; // M4 · S5-c", "R1"),
    ("M13 · teminat nakdi aşabilir", TERMINAL,
     "        if (nakit < EN_AZ_TEMINAT_P1X || usdToP1x(margin) > nakit) {",
     "        if (nakit < EN_AZ_TEMINAT_P1X) {", "R4"),
    ("M14 · royale ödül gold'u 0", ROYALE,
     "      await odemeYap(tx, cikan, r.id, nakit, royaleGold(place), `royale ${r.market} place ${place}`);",
     "      await odemeYap(tx, cikan, r.id, nakit, 0, `royale ${r.market} place ${place}`);", "R10"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", MAC_KURAL,
     "/** 1.000 $ → 100.000 P1X (h.34: 100 P1X = 1 $). */",
     "/** 1.000 $ → 100.000 P1X [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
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
                ek = "" if kendi else f" — beklenen '{beklenen}' kırılmadı; kırılan: {kirilanlar[:3]}"
            isaret = "✅" if iyi else "🔴"
            satirlar.append(f"{ad}\n    {isaret} {durum}  ({ozet}){ek}")
            print(satirlar[-1])
            if not iyi:
                kotu += 1
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink(missing_ok=True)
    toplam = len(MUTASYONLAR)
    sonuc = f"\nSONUÇ: {toplam - kotu}/{toplam} mutasyon beklendiği gibi ({'✅ TEMİZ' if kotu == 0 else '🔴 ' + str(kotu) + ' sorun'})"
    satirlar.append(sonuc)
    print(sonuc)
    KARNE.write_text("SK ARENA · MUTASYON KARNESİ (tools/nobet/sk_arena_mutasyon.py)\n\n" + "\n".join(satirlar) + "\n", encoding="utf-8")
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
