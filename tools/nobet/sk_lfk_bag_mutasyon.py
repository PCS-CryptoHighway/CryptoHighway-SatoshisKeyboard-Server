"""SK LFK/LSA BAĞLARI · MUTASYON SINAVI (M4 · S5-a′, 2026-10-02)

S5-a′ kararları geri alınırsa `tests/sk/sk-lfk-bag.test.ts` bunu SÖYLEMELİ.
Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin
adı denetlenir; "bir şey kırıldı" yetmez).

  S1  LASER bitişinde seri çağrısı silinir      → CH kapısından seri          → B1
  S2  odak başlangıcında seri çağrısı silinir   → CH kapısından seri          → B2
  Z1  `+` zarı yerine sabit (zar atılmaz)       → M2 zarı + SkRoll            → B3
  Z2  `+` eşiği ters                            → bps < plusChanceBps         → B3
  Z3  reforge zarı yerine sabit                 → reforgeAffix(r1, r2)        → B4
  N1  seri no yazılmaz                          → 1_000 + ortak sayaç         → B5
  N2  sezon sabit 1                             → başlamış en son SkSeason    → B5
  N3  reforge sayısı artmaz                     → reforges + 1                → B4
  K1  kaldıraç sabit 1                          → leverageOf(tier, plus)      → B6
  K2  batarya sabit 1 gold                      → funBataryasi(kaldıraç)      → B6
  K3  VOID iadesi sabit 1 gold                  → ALINAN batarya              → B6
  R1  kurul satırı kademesiz                    → kuşanılmış klavye tier/plus → B7

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Ortam: koşu çağıranın ortamını devralır (`DATABASE_URL` boş bir `*_test` DB'ye,
`REDIS_URL` boş bir Redis'e). `.env` KOPYALANMAZ, değeri basılmaz. Ortam yoksa
`npm run test:izole` (izole DB) kullanılır.

Koşum:  python3 tools/nobet/sk_lfk_bag_mutasyon.py
Karne:  tools/nobet/sk-lfk-bag-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/sk-lfk/lfk.service.ts"
KLAVYE = KOK / "src/features/sk-lfk/lfk.klavye.ts"
SUIT = "tests/sk/sk-lfk-bag.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-lfk-bag-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 600


def kos(suit: str) -> tuple[str, str, list[str]]:
    if os.environ.get("DATABASE_URL", "").endswith("_test") or "_test?" in os.environ.get("DATABASE_URL", ""):
        komut = ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", suit]
    else:
        komut = ["npm", "run", "test:izole", "--", suit]
    p = subprocess.Popen(komut, cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu sınavın kendi süreç grubu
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
    ("S1 · LASER bitişinde seri çağrısı silinir", SERVIS,
     "    dto.streak = await seriIsle(uid, 'laser.finish', sonuc.r.id);\n",
     "    void seriIsle;\n", "B1"),
    ("S2 · odak başlangıcında seri çağrısı silinir", SERVIS,
     "  const streak = await seriIsle(uid, 'focus.start', s.id);\n",
     "  const streak = null;\n", "B2"),
    ("Z1 · `+` zarı yerine sabit", SERVIS,
     "        success = (await at()) < (chanceBps as number);\n",
     "        success = 0 < (chanceBps as number);\n", "B3"),
    ("Z2 · `+` eşiği ters", SERVIS,
     "        success = (await at()) < (chanceBps as number);\n",
     "        success = (await at()) >= (chanceBps as number);\n", "B3"),
    ("Z3 · reforge zarı yerine sabit", SERVIS,
     "        const next = reforgeAffix(await at(), await at());\n",
     "        const next = reforgeAffix(5_000, 5_000);\n", "B4"),
    ("N1 · seri no yazılmaz", SERVIS,
     "        serial: await seriAl(tx, uid),\n",
     "        serial: null,\n", "B5"),
    ("N2 · sezon sabit 1", SERVIS,
     "  return s?.no ?? 1;\n",
     "  return 1 + 0 * (s?.no ?? 1);\n", "B5"),
    ("N3 · reforge sayısı artmaz", SERVIS,
     "data: { affixId: next.affix, affixRoll: next.affixRoll, reforges: e.reforges + 1 },",
     "data: { affixId: next.affix, affixRoll: next.affixRoll, reforges: e.reforges },", "B4"),
    ("K1 · kaldıraç sabit 1", KLAVYE,
     "  const leverage = leverageOf(tier, k.plus);\n",
     "  const leverage = 1 + 0 * leverageOf(tier, k.plus);\n", "B6"),
    ("K2 · batarya sabit 1 gold", KLAVYE,
     "    leverage,\n    battery: funBataryasi(leverage),\n",
     "    leverage,\n    battery: funBataryasi(1),\n", "B6"),
    ("K3 · VOID iadesi sabit 1 gold", SERVIS,
     "    const battery = s.batteryGold; // S5-a′: girişte ALINAN batarya (kaldıraçla)\n",
     "    const battery = 1 + 0 * s.batteryGold;\n", "B6"),
    ("R1 · kurul satırı kademesiz", SERVIS,
     "rows: kurul.rows.map(kademeli),",
     "rows: kurul.rows,", "B7"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KLAVYE,
     "/** S2-b′'nin bayrağı (`kusanma.service` `SK_TERMINAL_KLAVYE_BAYRAGI` ile aynı ad). */",
     "/** S2-b′'nin bayrağı [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in (SERVIS, KLAVYE):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos(SUIT)
        satirlar.append(f"M0 · dokunulmamış ağaç · {SUIT} → {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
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
                print(satirlar[-1], flush=True)
                kotu += 1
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
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK LFK/LSA BAĞLARI · MUTASYON KARNESİ (M4 · S5-a′, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
