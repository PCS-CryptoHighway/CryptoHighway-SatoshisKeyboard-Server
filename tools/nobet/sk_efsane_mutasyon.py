"""SK EFSANE · KONSEY · OY · HALL · MUTASYON SINAVI (M3 · S3-B, 2026-09-28)

Efsane modülünün kararları geri alınırsa `tests/sk/sk-efsane.test.ts` bunu
SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan
testin adı denetlenir; "bir şey kırıldı" yetmez).

  E1  KEYS oyunda yokken devir açık            → NO_KEYS kapalı doğar      → G2
  E2  ödülsüz kesimde de kalkan                → yalnız Craft ödülünden    → G4
  E3  aynı kesim kalkanı iki kez keser         → kesim başına bir kez      → G4
  E4  kalkan tavanı kalkar (ödülün hepsi)      → ≤ 1 KEYS (protectionFor)  → G4
  E5  kalkanlı bekçiden taht alınır            → KEEPER_PROTECTED          → G4
  E6  eski bekçi efsaneyi kaybetmez            → önceki bekçi her şeyi kaybeder → G3
  E7  boş konsey "kurulu" görünür              → available false + koşul   → G5
  E8  bayat seri canlı sayılır                 → son eylem < dün → 0       → G6
  E9  ağırlıksız oy kabul edilir               → NO_WEIGHT                 → G7
  E10 kilitlenen KEYS düşülmez                 → SK_VOTE_LOCK              → G7
  E11 kilit iadesi işaretlenmez (tekrar iade)  → bir kez                   → G8
  E12 beraberlikte ilk seçenek kazanır         → kazanan yok (tie)         → G8
  E13 öneri kaynaksız (kararRef şartı sökülür) → Reader kararı şart        → G7
  E14 kaynaksız sezon nedensiz kapanır         → championsNote yazılır     → G9
  E15 sezon 30 gün                             → DEMO.seasons 60 gün       → G9
  E16 modül bayrağı sökülür                    → kapalı doğar (404)        → G1
  E17 cron kapısı sökülür                      → kapalı modül sezon açmaz  → G1

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Bilinçli dışarıda: "tek ACTIVE bekçi" servisteki danışma kilidiyle ve kısmi
tekil indeksle (`SkKeeper_one_active`) iki katlı korunur; tek satırlık bir
mutasyon ikisini birden sökemez — yazılı sınır. Oy "öneri başına tek oy"
aynı biçimde tekil indekstedir (P2002 → ALREADY_VOTED).

Koşum:  python3 tools/nobet/sk_efsane_mutasyon.py
        (varsayılan `npm run test:izole`; `SK_TEST_DB=<ad>_test SK_TEST_REDIS_DB=<n>`
         verilirse o test DB'si ve Redis db'si kullanılır — değer basılmaz)
Karne:  tools/nobet/sk-efsane-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/sk-efsane/efsane.service.ts"
KURAL = KOK / "src/features/sk-efsane/efsane.rules.ts"
ROTA = KOK / "src/features/sk-efsane/efsane.route.ts"
IS = KOK / "src/jobs/sk-efsane.job.ts"
SUIT = "tests/sk/sk-efsane.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-efsane-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420


def komut(suit: str) -> list[str]:
    db = os.environ.get("SK_TEST_DB")
    if not db:
        return ["npm", "run", "test:izole", "--", suit]
    if not re.fullmatch(r"[A-Za-z0-9_]+_test", db):
        raise SystemExit("SK_TEST_DB '_test' ile bitmeli (test DB kilidi)")
    rdb = os.environ.get("SK_TEST_REDIS_DB", "0")
    if not rdb.isdigit():
        raise SystemExit("SK_TEST_REDIS_DB sayı olmalı")
    ic = (
        'export DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_URL);u.pathname=\\"/' + db
        + '\\";console.log(u.toString())")"; '
        'export REDIS_URL="$(node -e "const u=new URL(process.env.REDIS_URL);u.pathname=\\"/' + rdb
        + '\\";console.log(u.toString())")"; '
        'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --runInBand "$0"'
    )
    return ["npx", "dotenv", "-e", ".env.test", "--", "bash", "-c", ic, suit]


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        komut(suit), cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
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
    ("E1 · KEYS yokken devir açık", KURAL,
     "  else if (i.keyUnits == null) block = 'NO_KEYS'\n", "", "G2"),
    ("E2 · ödülsüz kesimde kalkan", SERVIS,
     "  if (!p.protected) return 0n;\n", "", "G4"),
    ("E3 · aynı kesim iki kez keser", SERVIS,
     "  if (aktif.lastShieldWindow && aktif.lastShieldWindow.getTime() === a.cutoffAt.getTime()) return 0n;\n", "", "G4"),
    ("E4 · kalkan tavanı kalkar", SERVIS,
     "  const fee = BigInt(p.feeKey);", "  const fee = a.craftRewardKeyUnits;", "G4"),
    ("E5 · kalkanlı bekçiden alınır", SERVIS,
     "    keeperShielded: shielded,", "    keeperShielded: false,", "G4"),
    ("E6 · eski bekçi efsaneyi kaybetmez", SERVIS,
     "      if (d.aktif.userId) await klavyeK.efsaneyiDusur(tx, d.aktif.userId);\n", "", "G3"),
    ("E7 · boş konsey kurulu görünür", SERVIS,
     "    available: sahipler != null,\n    condition: sahipler == null ? KOSUL.noKeyboards : KOSUL.seat,\n    seats:",
     "    available: true,\n    condition: KOSUL.seat,\n    seats:", "G5"),
    ("E8 · bayat seri canlı", KURAL,
     "  return utcMidnight(lastActiveMs) >= utcMidnight(now) - DAY_MS ? currentStreak : 0",
     "  return currentStreak", "G6"),
    ("E9 · ağırlıksız oy kabul", SERVIS,
     "      if (agirlik <= 0n) throw ret(409, 'NO_WEIGHT',", "      if (agirlik < 0n) throw ret(409, 'NO_WEIGHT',", "G7"),
    ("E10 · kilit KEYS düşülmez", SERVIS,
     "      if (kilit > 0n) {\n        await k.keys!.dus(tx, {", "      if (kilit < 0n) {\n        await k.keys!.dus(tx, {", "G7"),
    ("E11 · iade işaretlenmez", SERVIS,
     "      await tx.skVote.update({ where: { id }, data: { returnedAt: now } });\n", "", "G8"),
    ("E12 · beraberlikte ilk kazanır", KURAL,
     "winner: tie ? null : ilk.key, tie }", "winner: ilk.key, tie }", "G8"),
    ("E13 · kararRef şartı sökülür", SERVIS,
     "  if (!o.kararRef.trim()) throw ret(400, 'KARAR_REF_REQUIRED',", "  if (o.kararRef.length < 0) throw ret(400, 'KARAR_REF_REQUIRED',", "G7"),
    ("E14 · kaynaksız sezon nedensiz", SERVIS,
     "championsNote: sonuclar == null ? KOSUL.noLaneSource : null", "championsNote: null", "G9"),
    ("E15 · sezon 30 gün", KURAL,
     "  return { from, to: from + SEASON_DAYS * DAY_MS }", "  return { from, to: from + 30 * DAY_MS }", "G9"),
    ("E16 · modül bayrağı sökülür", ROTA,
     "router.use(['/legend', '/council', '/vote', '/hall'], skModulKapisi(SK_EFSANE_BAYRAGI));\n",
     "void skModulKapisi; void SK_EFSANE_BAYRAGI;\n", "G1"),
    ("E17 · cron kapısı sökülür", IS,
     "    if (!(await efsaneAcikMi())) return null;\n", "", "G1"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "// ---------- Oy sayımı ----------", "// ---------- Oy sayımı [kontrol mutasyonu] ----------", None),
]


def main() -> int:
    yedekler = {}
    for d in (SERVIS, KURAL, ROTA, IS):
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
                print(satirlar[-1], flush=True); kotu += 1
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
        "SK EFSANE · KONSEY · OY · HALL · MUTASYON KARNESİ (M3 · S3-B, 2026-09-28)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
