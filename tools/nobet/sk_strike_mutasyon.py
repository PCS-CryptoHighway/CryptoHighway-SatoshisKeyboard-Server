"""SK İLK STRIKE · MUTASYON SINAVI (M1-C, 2026-09-25)

Strike ucunun kararları geri alınırsa `tests/sk/sk-strike.test.ts` bunu
SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  M1  ücret affı geri gelir (waived)         → KARAR 10 · h.30        → S2
  M2  ücret Jupiter'e (6 bps) döner          → KARAR 3                → S2
  M3  fiyatsız açılış 50.000 yer tutucuyla    → "Her şey gerçek"       → S3
  M4  süre dolumu okuma anının fiyatıyla      → sonuç zamanlamaya bağlı → S8
  M5  gold her strike'a (anahtar strike'a)    → yalnız ilk sonuç öder  → S4…S7
  M6  alan oyuncunun kendisini sayar          → kalabalık şişer        → S10
  M7  modül bayrağı sökülür                   → kapalı doğmaz          → S1
  M8  tazelik sınırı sökülür                  → bayat fiyatla açılır   → S3
  M9  ölçülemeyen kapanış açılış fiyatıyla    → VOID yerine uydurma    → S9
  M10 fiyatsız manuel kapanış uydurur         → OFFLINE'da sonuç       → S4
  M11 "players live" sabit sayıya döner       → uydurma kalabalık      → S4

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: "tek açık strike" servisteki ön denetimden sökülse de
yeşil kalır — asıl kapı veritabanının kısmi tekil indeksidir (P2002 → 409).

Koşum:  python3 tools/nobet/sk_strike_mutasyon.py
Karne:  tools/nobet/sk-strike-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KURAL = KOK / "src/features/sk-onboarding/strike.rules.ts"
SERVIS = KOK / "src/features/sk-onboarding/strike.service.ts"
FIYAT = KOK / "src/features/sk-onboarding/strike.fiyat.ts"
ROTA = KOK / "src/features/sk/sk.kimlikli.route.ts"
SUIT = "tests/sk/sk-strike.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-strike-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 300


def kos() -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npm", "run", "test:izole", "--", SUIT],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        # ⚠ Bu depoda asılmanın EN SIK sebebi mutasyonun DERLENMEMESİ: tip
        # hatasında jest çıktı vermeden bekler. Zaman aşımı bir KIRMIZI değil,
        # bir KÖRLÜKTÜR — mutasyon derlenir hâle getirilmeli.
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR ("Tests: 0 total" bir körlüktür).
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
    ("M1 · ücret affı geri gelir", KURAL,
     "    keyboardId: 'trial-paragon',\n    waived: false,",
     "    keyboardId: 'trial-paragon',\n    waived: true,", "S2"),
    ("M2 · ücret 6 bps'e döner", KURAL,
     "export const SK_UCRET_BPS = 10", "export const SK_UCRET_BPS = 6", "S2"),
    ("M3 · fiyatsız açılış yer tutucuyla", SERVIS,
     "  const f = await kaynak.olc(now.getTime());\n  if (!f) throw fiyatYok();\n\n  const id = randomUUID();",
     "  const f = (await kaynak.olc(now.getTime())) ?? { price: 50_000, at: now.getTime() };\n\n  const id = randomUUID();", "S3"),
    ("M4 · süre dolumu okuma anının fiyatıyla", SERVIS,
     "  const f = await kaynak.olc(s.endsAt.getTime());",
     "  const f = await kaynak.olc(now.getTime());", "S8"),
    ("M5 · gold her strike'a", SERVIS,
     "      idempotencyKey: ALTIN_ANAHTARI(s.userId),",
     "      idempotencyKey: `${ALTIN_ANAHTARI(s.userId)}:${s.id}`,", "S4"),
    ("M6 · alan oyuncunun kendisini sayar", SERVIS,
     "      userId: { not: uid },", "      userId: { not: uid.slice(0, 0) },", "S10"),
    ("M7 · modül bayrağı sökülür", ROTA,
     "router.use('/onboarding', skModulKapisi(SK_ONBOARDING_BAYRAGI));\n", "", "S1"),
    ("M8 · tazelik sınırı sökülür", FIYAT,
     "await r.zRange(anahtar, t, t - TAZE_MS,", "await r.zRange(anahtar, t, '-inf',", "S3"),
    ("M9 · ölçülemeyen kapanış açılış fiyatıyla", SERVIS,
     "  return sonuclandir(s, 'strike-timer', f?.price ?? null, s.endsAt);",
     "  return sonuclandir(s, 'strike-timer', f?.price ?? s.markAtOpen, s.endsAt);", "S9"),
    ("M10 · fiyatsız manuel kapanış uydurur", SERVIS,
     "    if (!f) throw fiyatYok(); // strike açık kalır; süre dolunca sunucu kapatır",
     "    if (!f) return sonucGovdesi(await sonuclandir(s, 'manual', s.markAtOpen, now));", "S4"),
    ("M11 · players live uydurma sayı", SERVIS,
     "playersLive: await canliOyuncuSayisi() }", "playersLive: 1_000 + 0 * Number(Boolean(canliOyuncuSayisi)) }", "S4"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "/** DERSLER KARAR 3: her dolumda dolum tutarının %0,1'i. */",
     "/** DERSLER KARAR 3: her dolumda %0,1 [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in (KURAL, SERVIS, FIYAT, ROTA):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos()
        satirlar.append(f"M0 · dokunulmamış ağaç → {durum}  ({ozet})")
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
            durum, ozet, kirilanlar = kos()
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
        "SK İLK STRIKE · MUTASYON KARNESİ (M1-C, 2026-09-25)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
