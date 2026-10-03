"""CLASSIC ÖDÜL KAPILARI · APPLE/GOOGLE BAĞLAMASI · MUTASYON SINAVI (KARAR 53, 2026-10-02)

`tests/sk/classic-bagla.test.ts` kararları geri alınırsa bunu SÖYLEMELİ.
Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin
adı denetlenir; "bir şey kırıldı" yetmez).

  M1  günlük meydan okuma `isRewardEligible`a döner      → C1
  M2  görev (CH) `isRewardEligible`a döner               → C3
  M3  günlük dönüş `isRewardEligible`a döner             → C4
  M4  sezon FREE claim kapısı sökülür (1.3'e döner)       → C5 claim
  M5  sezon claimAll FREE süzgeci sökülür (sessiz boş)    → C5 claimAll
  M6  defter basamağı `isRewardEligible`a döner          → C6
  M7  seri bonusu `isRewardEligible`a döner (e-postaya öder)       → K7 e-posta
  M8  seri bonusu FIRLATIR (oyunu engeller)                        → K7 e-posta
  M9  sezon okuma yüzeyi `isRewardEligible`dan                     → K8 altı yüzey
  M10 PREMIUM şerit de bağlama ister (ödenen teslim edilmez)       → K10 premium
  M11 bayrak kapısı sökülür (kapalı bayrakta herkes kilitli)       → K11 bayrak kapalı
  M12 bayrak açıkken metin 1.3'e döner                             → tek metin
  M13 saf yüklem bütünüyle 1.3 kuralına döner                      → saf yüklem

  KARAR 54 (pasif hasat · `tests/sk/tycoon-kapi.test.ts` + ölçüt nöbeti):
  M14 pasif hasat kapısı sökülür                                   → T0 toplama 403
  M15 pasif hasat kapısı `isRewardEligible`a döner (e-posta toplar) → T2 e-posta
  M16 Sefer toplaması bağlamaya bakar (oyun kapılanır)              → Ö2 sefer.service

KONTROL: yalnız yorum değişir — yeşil KALMALI.

ts-jest tip denetimi açık (`jest.config.js`): derlenmeyen mutasyon "Test suite
failed to run" ile DERLENMEDİ sayılır, yeşil sayılmaz; süre sınırı süreç
grubunu (yalnız kendi başlattığımız) öldürür.

Koşum (koşucu ortamdan; varsayılan `npm run test:izole --`, `.env.test` ister):
  SK_MUT_KOSU="<dilim koşucusu> node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js" \\
    python3 tools/nobet/classic_bagla_mutasyon.py
Karne:  tools/nobet/classic-bagla-mutasyon-karnesi.txt
"""
import os
import re
import shlex
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HESAP = KOK / "src/features/sk-ilerleme/hesap.ts"
MEYDAN = KOK / "src/features/daily-challenge/daily-challenge.service.ts"
GOREV = KOK / "src/features/quest/quest.service.ts"
DONUS = KOK / "src/features/daily-return/daily-return.service.ts"
SEZON = KOK / "src/features/season/season.service.ts"
DEFTER = KOK / "src/features/defter/defter.service.ts"
SERI = KOK / "src/features/mission/mission.progress.service.ts"
TYCOON = KOK / "src/features/v3-tycoon/tycoon.service.ts"
SEFER = KOK / "src/features/sefer/sefer.service.ts"
SUIT = "tests/sk/classic-bagla.test.ts"
SUIT_TYCOON = "tests/sk/tycoon-kapi.test.ts"
SUIT_OLCUT = "tests/sk/odul-oyun-olcutu.test.ts"
# Yalnız seçili mutasyonları koş: SK_MUT_SADECE="M14,M15,M16" (ad öneki).
SADECE = [x.strip() for x in os.environ.get("SK_MUT_SADECE", "").split(",") if x.strip()]
KARNE = Path(__file__).resolve().parent / "classic-bagla-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
KOSU = shlex.split(os.environ.get("SK_MUT_KOSU", "npm run test:izole --"))

ESKI_KAPI = "(await import('../user/account-link.guard')).assertLinkedAccount(userId)"


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        [*KOSU, suit, "--verbose"],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız kendi başlattığımız süreç grubu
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


# (ad, [(dosya, eski, yeni), ...], kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("M1 · günlük meydan okuma 1.3 yüklemine döner", [(MEYDAN,
     "  await classicOdulKapisi(userId);\n  const today = await getTodayChallenge();",
     f"  await {ESKI_KAPI};\n  const today = await getTodayChallenge();")], "C1 günlük meydan okuma"),
    ("M2 · görev (CH) 1.3 yüklemine döner", [(GOREV,
     "  await classicOdulKapisi(userId);",
     f"  await {ESKI_KAPI};")], "C3 görev"),
    ("M3 · günlük dönüş 1.3 yüklemine döner", [(DONUS,
     "  await classicOdulKapisi(userId);",
     f"  await {ESKI_KAPI};")], "C4 günlük dönüş"),
    ("M4 · sezon FREE claim kapısı sökülür", [(SEZON,
     "  if (track === TRACK_FREE) await classicOdulKapisi(userId);",
     "  void TRACK_FREE;")], "C5 sezon FREE claim:"),
    ("M5 · sezon claimAll FREE süzgeci sökülür", [(SEZON,
     "  const claimable = freeAcik ? kazanilan : kazanilan.filter(t => t.track !== TRACK_FREE);",
     "  void freeAcik;\n  const claimable = kazanilan;")], "C5 sezon FREE claimAll"),
    ("M6 · defter basamağı 1.3 yüklemine döner", [(DEFTER,
     "  await classicOdulKapisi(userId);",
     f"  await {ESKI_KAPI};")], "C6 defter"),
    ("M7 · seri bonusu 1.3 yüklemine döner (e-postaya öder)", [(SERI,
     "            rewardEligible = classicOdulUygun({ kuralAcik, hesap: claimant, cuzdan });",
     "            void cuzdan;\n            rewardEligible = isRewardEligible(claimant);")], "e-posta: seri 4 → 5"),
    ("M8 · seri bonusu fırlatır", [(SERI,
     "            rewardEligible = classicOdulUygun({ kuralAcik, hesap: claimant, cuzdan });",
     "            rewardEligible = classicOdulUygun({ kuralAcik, hesap: claimant, cuzdan });\n"
     "            if (!rewardEligible) await (await import('../sk-ilerleme/hesap')).classicOdulKapisi(userId);")],
     "e-posta: seri 4 → 5"),
    ("M9 · sezon okuma yüzeyi 1.3 yükleminden", [(SEZON,
     "    classicOdulUygunMu(userId),\n    isRewardEligibleUser(userId),",
     "    isRewardEligibleUser(userId),\n    isRewardEligibleUser(userId),")], "altı yüzeyde"),
    ("M10 · PREMIUM şerit de bağlama ister", [(SEZON,
     "  if (track === TRACK_FREE) await classicOdulKapisi(userId);",
     "  await classicOdulKapisi(userId);")], "e-posta + premium"),
    ("M11 · bayrak kapısı sökülür", [(HESAP,
     "  return (await skAcikMi()) && (await skModulAcikMi(uid, CLASSIC_KURAL_BAYRAGI));",
     "  void skAcikMi; void skModulAcikMi; void uid;\n  return true;")], "SK_WALLET_ENABLED kapalı"),
    ("M12 · bayrak açıkken metin 1.3'e döner", [(HESAP,
     "    kuralAcik ? HESAP_GEREKLI_METNI : CLASSIC_ESKI_METIN,",
     "    CLASSIC_ESKI_METIN,")], "tek metni"),
    ("M13 · saf yüklem bütünüyle 1.3 kuralına döner", [(HESAP,
     "  return girdi.kuralAcik ? bagliSatir(girdi.cuzdan) : isRewardEligible(girdi.hesap);",
     "  return isRewardEligible(girdi.hesap);")], "saf yüklem"),
    ("M14 · pasif hasat kapısı sökülür", [(TYCOON,
     "  if (!(await pasifHasatUygunMu(userId))) {\n    throw new HttpError",
     "  if (false as boolean) {\n    throw new HttpError")], "toplama 403", SUIT_TYCOON),
    ("M15 · pasif hasat kapısı 1.3 yüklemine döner", [(HESAP,
     "  return !(await classicKuraliAcikMi(uid)) || (await bagliMi(uid));",
     "  return (await import('../user/account-link.guard')).isRewardEligibleUser(uid);")], "e-posta hesabı: 403", SUIT_TYCOON),
    ("M16 · Sefer toplaması bağlamaya bakar (oyun kapılanır)", [(SEFER,
     "  const sefer = await prisma.sefer.findFirst({ where: { id: seferId, userId } });",
     "  await (await import('../sk-ilerleme/hesap')).bagliMi(userId);\n"
     "  const sefer = await prisma.sefer.findFirst({ where: { id: seferId, userId } });")], "sefer.service", SUIT_OLCUT),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", [(HESAP,
     "/** 1.3 metni — bayrak kapalıyken değişmez. */",
     "/** 1.3 metni — bayrak kapalıyken değişmez [kontrol mutasyonu]. */")], None),
]


def main() -> int:
    dosyalar = (HESAP, MEYDAN, GOREV, DONUS, SEZON, DEFTER, SERI, TYCOON, SEFER)
    secili = [m for m in MUTASYONLAR if not SADECE or m[0].startswith("KONTROL") or any(m[0].startswith(x + " ") for x in SADECE)]
    yedekler = {}
    for d in dosyalar:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in sorted({(m[3] if len(m) > 3 else SUIT) for m in secili}):
            durum, ozet, _ = kos(suit)
            satirlar.append(f"M0 · dokunulmamış ağaç · {suit} → {durum}  ({ozet})")
            print(satirlar[-1], flush=True)
            if durum != "YEŞİL":
                satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
                print(satirlar[-1])
                return 1

        for ad, degisiklikler, beklenen, *ek_suit in secili:
            suit = ek_suit[0] if ek_suit else SUIT
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            tuttu = True
            for dosya, eski, yeni in degisiklikler:
                metin = dosya.read_text(encoding="utf-8")
                if metin.count(eski) != 1:
                    satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                    print(satirlar[-1]); kotu += 1; tuttu = False
                    break
                dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            if not tuttu:
                continue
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
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    karne = KARNE if not SADECE else KARNE.with_name(KARNE.stem + "-" + "-".join(SADECE).lower() + KARNE.suffix)
    karne.write_text(
        "CLASSIC ÖDÜL KAPILARI · APPLE/GOOGLE BAĞLAMASI · MUTASYON KARNESİ (KARAR 53, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
