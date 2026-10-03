#!/usr/bin/env python3
"""KESİM TOHUMU — MUTASYON SINAVI (2026-10-02, `src/features/sk-kesim/kesim.tohum.ts`)

Soru: `tests/sk/sk-kesim-tohum.test.ts` + `tests/health/health-kesim-tohum.test.ts`
ısırıyor mu? Her mutasyon bir korumayı eritir; eridiğinde olay geri gelir:
dev DB'de `Item 'H2O'` yokken pencere kodsuz 404 ile düştü, log dakikada iki
`error` yazdı, hiçbir yer "tohum eksik" demedi.

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum (test DB + kendi Redis'i ortamda; `.env.test` içeriği okunmaz):
  npx dotenv -e ../Server/.env.test -- sh -c '
    export DATABASE_URL=$(printf %s "$DATABASE_URL" | sed -E "s#/[^/?]+(\\?|$)#/<dilim_test_db>\\1#")
    export REDIS_URL=redis://127.0.0.1:<port>/0
    python3 tools/nobet/kesim_tohum_mutasyon.py'
Karne:  tools/nobet/kesim-tohum-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SUITLER = ["tests/sk/sk-kesim-tohum.test.ts", "tests/health/health-kesim-tohum.test.ts"]
SERVIS = "src/features/sk-kesim/kesim.service.ts"
TOHUM = "src/features/sk-kesim/kesim.tohum.ts"
SAGLIK = "src/features/health/health.controller.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *SUITLER],
        cwd=KOK, capture_output=True, text=True,
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c or "Test suite failed to run" in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, yasa, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1 · ödeme öncesi tohum denetimini sök (kodsuz 404 geri gelir)", "YASA-1 · adıyla düş",
     SERVIS, "  await kesimEsyalariniGerektir([...gereken], now)\n", "  void gereken\n"),
    ("M2 · eşya kümesi H2O'yu unutur (ödeme yolunda kodsuz 404)", "YASA-1 · adıyla düş",
     SERVIS, "    if (odul.h2oPool > 0) gereken.add('H2O')\n", "    if (false) gereken.add('H2O')\n"),
    ("M3 · hata kodunu düşür (defter meta.code null)", "YASA-2 · kod defterde",
     TOHUM, "{ eksik: dusen, cozum: TOHUM_KOMUTU }, 'SK_ITEM_NOT_SEEDED')", "{ eksik: dusen, cozum: TOHUM_KOMUTU })"),
    ("M4 · ses kısmayı sök (her dakika error)", "YASA-3 · ilk kez sesli",
     SERVIS, "  if (son != null && t - son < KESIM_SESLI_ARALIK_MS) return false\n", "  if (false) return false\n"),
    ("M5 · saatte bir hatırlatmayı sök (ilk satırdan sonra sonsuza dek sessiz)", "YASA-4 · saatte bir",
     SERVIS, "  if (son != null && t - son < KESIM_SESLI_ARALIK_MS) return false\n", "  if (son != null) return false\n"),
    ("M6 · 'loglandı' işaretini sök (zamanlayıcı ikinci kez error basar)", "YASA-5 · tek kaynak",
     SERVIS, "      if (typeof error === 'object' && error !== null) loglananHatalar.add(error)\n", ""),
    ("M7 · zamanlayıcı servisi dinlemez (her düşüş iki error)", "YASA-5 · tek kaynak",
     SERVIS, "  if (kesimHatasiLoglandiMi(err)) return\n", ""),
    ("M8 · tick durumu tazelemez (/health bayat kalır)", "YASA-6 · durum taze",
     TOHUM, "  const eksik = await eksikKesimEsyalari()\n  durumuYaz(eksik, now)\n  const dusen",
     "  const eksik = await eksikKesimEsyalari()\n  const dusen"),
    ("M9 · açılış denetimi susar (tek satır yok)", "YASA-7 · açılış söyler",
     TOHUM, "  if (eksik.length > 0) logger.error('sk.cutoff.seed_missing'", "  if (false) logger.error('sk.cutoff.seed_missing'"),
    ("M10 · /health eksik tohumda degraded olmaz", "YASA-8 · ölçülmüş eksik görünür",
     SAGLIK, " || !metricsOk || !kesimTohumOk ? 'degraded'", " || !metricsOk ? 'degraded'"),
    ("M11 · /health 'unknown'u da degraded sayar (kalıcı yalancı alarm)", "YASA-9 · bilinmeyen boyamaz",
     SAGLIK, "const kesimTohumOk = kesimTohum.status !== 'seed_missing';", "const kesimTohumOk = kesimTohum.status === 'ok';"),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir", TOHUM,
    "/** Açılışta bir kez: eksik varsa TEK `error` satırı. Durdurmaz, yazmaz. */",
    "/** Açılışta bir kez (kontrol mutasyonu — yalnız bu yorum değişti). */",
)


def main() -> None:
    dosyalar = sorted({m[2] for m in MUTASYONLAR} | {KONTROL[1]})
    ham = {d: (KOK / d).read_text(encoding="utf-8") for d in dosyalar}
    for d in dosyalar:
        shutil.copy2(KOK / d, KOK / (d + ".MUT.YEDEK"))
    karne: list[str] = []
    try:
        for ad, yasa, dosya, eski, yeni in MUTASYONLAR:
            metin = ham[dosya]
            if metin.count(eski) != 1:
                karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({metin.count(eski)} kez) · yasa {yasa}")
                print(karne[-1], flush=True)
                continue
            (KOK / dosya).write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            (KOK / dosya).write_text(metin, encoding="utf-8")
            isaret = "✅" if hukum == "KIRMIZI" else "❌"
            karne.append(f"{isaret} {ad} [{yasa}] → {hukum} · {kanit}")
            print(karne[-1], flush=True)

        ad, dosya, eski, yeni = KONTROL
        metin = ham[dosya]
        if metin.count(eski) != 1:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({metin.count(eski)} kez)")
        else:
            (KOK / dosya).write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            (KOK / dosya).write_text(metin, encoding="utf-8")
            isaret = "✅" if hukum == "YEŞİL" else "❌"
            karne.append(f"{isaret} {ad} → {hukum} · {kanit}")
        print(karne[-1], flush=True)
    finally:
        for d in dosyalar:
            yedek = KOK / (d + ".MUT.YEDEK")
            shutil.copy2(yedek, KOK / d)
            yedek.unlink()
            assert (KOK / d).read_text(encoding="utf-8") == ham[d], f"GERİ ALINAMADI: {d}"

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"\nKARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print(ozet)
    (KOK / "tools/nobet/kesim-tohum-mutasyon-karnesi.txt").write_text(
        "KESİM TOHUMU — MUTASYON KARNESİ (2026-10-02)\n"
        "Hedefler: " + ", ".join(dosyalar) + "\nSüitler: " + ", ".join(SUITLER) + "\n"
        "Olay: dev DB'de Item 'H2O' yokken kesim kodsuz 404 ile düştü, dakikada iki error yazdı.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/kesim-tohum-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
