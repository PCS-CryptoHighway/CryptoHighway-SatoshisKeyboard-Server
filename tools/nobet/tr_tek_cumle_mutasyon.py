"""TR TEK CÜMLE + ÇOK YER TUTUCULU TR SIRASI — mutasyon koşumu (Blok 118 · 2026-10-09; DERSLER KARAR 44 · 81).

Nöbetler: `tests/sk/sk-tr-tek-cumle.test.ts` (S1–S3 ödülsüz kesim tek cümle ·
Y1–Y3 yer tutucu sırası), `tests/sk/sk-keys-hane.test.ts` (boş özet),
`tests/sk/sk-ajan.test.ts` (zil başlığı), `tests/sk/i18n-tohum-ayna.test.ts`
(Server ↔ iOS ayna; `CHW_IOS_KOK` aynalanmış kök), `tests/sk/i18n-boards-onaysiz.test.ts`.

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
(yorum) YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne
kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (kendi test DB'si + kendi Redis'i + aynalanmış iOS kökü ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> CHW_IOS_KOK=<iOS kökü> \\
    python3 tools/nobet/tr_tek_cumle_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/sk-tr-tek-cumle.test.ts",
    "tests/sk/sk-keys-hane.test.ts",
    "tests/sk/sk-ajan.test.ts",
    "tests/sk/i18n-tohum-ayna.test.ts",
    "tests/sk/i18n-boards-onaysiz.test.ts",
]
SK = "src/content/sk"
KESIM = "src/features/sk-kesim/kesim.rules.ts"
AJAN = "src/features/sk-ajan/ajan.rules.ts"
SABLON = "src/seed/notification-templates.data.ts"

MUTASYONLAR = [
    ("T1", "KIRMIZI", "tek cümle · kod aynası eski TR", KESIM,
     "  tr: 'Bu kez ödüllü bir ilk 100\\'de sıran yok.',", "  tr: 'Bu sefer ödenen bir ilk 100\\'de sıran yok.',"),
    ("T2", "KIRMIZI", "tek cümle · kod aynası EN sapar", KESIM,
     "  en: 'No rank in a paid top 100 this time.',", "  en: 'No rank in a paid top 100 today.',"),
    ("T3", "KIRMIZI", "K44 · i18n odulYok bu sefer", f"{SK}/i18n/tr/kesimKayit.json",
     "\"odulYok\": \"Bu kez ödüllü", "\"odulYok\": \"Bu sefer ödüllü"),
    ("T4", "KIRMIZI", "K44 · başlık sabiti bu sefer", AJAN,
     "tr: 'Kesim: bu kez ödül yok' }", "tr: 'Kesim: bu sefer ödül yok' }"),
    ("T5", "KIRMIZI", "tek söz · zil başlığı ayrı kopya", AJAN,
     "title: { en: KESIM_ODULSUZ.en, tr: KESIM_ODULSUZ.tr }", "title: { en: KESIM_ODULSUZ.en, tr: 'Kesim: ödül yok' }"),
    ("T6", "KIRMIZI", "tek söz · bildirim şablonu bu sefer", SABLON,
     "title: 'Kesim: bu kez ödül yok'", "title: 'Kesim: bu sefer ödül yok'"),
    ("T7", "KIRMIZI", "K44 · Train dışı yeni bu sefer", AJAN,
     "#${after}. İyi bir işlem geri çıkarır.`", "#${after}. Bu sefer iyi bir işlem geri çıkarır.`"),
    ("T8", "KIRMIZI", "sıra · events:soru TR eski sıra", f"{SK}/i18n/tr/events.json",
     "\"soru\": \"{{p1}}, {{p3}} UTC'de {{p2}} üstünde mi?\"", "\"soru\": \"{{p1}}, {{p2}} UTC'de {{p3}} üstünde mi?\""),
    ("T9", "KIRMIZI", "sıra · yerTutucu sırasız %@", f"{SK}/index.json",
     "     \"%1$@\",\n     \"%3$@\",\n     \"%2$@\"\n", "     \"%@\",\n     \"%@\",\n     \"%@\"\n"),
    # Blok 146: events:soru Blok 140'ta onaylandı, defterden çıktı → mutasyon tersine: deftere geri girer.
    ("T10", "KIRMIZI", "K81c · onaylı events:soru deftere döndü", f"{SK}/index.json",
     '"onaysiz": {\n   "tr": []', '"onaysiz": {\n   "tr": [\n    "events:soru"\n   ]'),  # onay 20: defter boş (251 satırı ONAY)
    ("T11", "KIRMIZI", "sıra · batarya TR yer değişti", f"{SK}/i18n/tr/ajan.json",
     "\"bataryaTek\": \"Bu gold {{p2}} kaldıraçla {{p1}} Fun", "\"bataryaTek\": \"Bu gold {{p1}} kaldıraçla {{p2}} Fun"),
    ("T12", "KIRMIZI", "ayna · TR Server'da değişti iOS'ta değil", f"{SK}/i18n/tr/events.json",
     "\"soru\": \"{{p1}}, {{p3}} UTC'de {{p2}} üstünde mi?\"", "\"soru\": \"{{p1}} {{p3}} UTC'de {{p2}} üstünde mi?\""),
    ("C1", "YESIL", "kontrol · BOS_KESIM_OZETI yorumu", KESIM,
     " * `kesimKayit:odulYok` (web zil ve Profil aynı anahtarı çizer); kural dosyası saf",
     " * `kesimKayit:odulYok` (web zili ve Profil aynı anahtarı çizer) — kural dosyası saf"),
    ("C2", "YESIL", "kontrol · yorumda bu sefer serbest", KESIM,
     "// Pure: final boards in, the lines and totals that land in the wallet out.",
     "// Pure (bu sefer de): final boards in, the lines and totals that land in the wallet out."),
]


def yedek_yolu(p: Path) -> Path:
    return p.with_name(p.name + ".MUTYEDEK")


def artik_geri_yukle() -> None:
    for p in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in p.parts:
            continue
        hedef = p.with_name(p.name[: -len(".MUTYEDEK")])
        shutil.move(str(p), str(hedef))
        print(f"  ↺ yarım kalan mutasyon geri yüklendi: {hedef.relative_to(KOK)}")


def kos() -> tuple[bool, str]:
    nobetler = [n for n in os.environ.get("MUT_NOBET", "").split(",") if n] or NOBETLER
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *nobetler],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    if not os.environ.get("CHW_IOS_KOK"):
        print("ÖLÇÜLEMEDİ: CHW_IOS_KOK yok (ayna nöbeti bu dalın aynasıyla koşmalı)")
        return 2
    artik_geri_yukle()
    karne: list[str] = []
    yesil, sayim = kos()
    karne.append(f"M0    taban                                   bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
    if not yesil:
        print("\n".join(karne))
        print("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni in secili:
        p = KOK / dosya
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            uygulanmadi += 1
            karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc=UYGULANMADI  !!! ESLESMEDI — KANIT DEGIL !!!")
            continue
        shutil.copy2(p, yedek_yolu(p))
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            yesil, sayim = kos()
        finally:
            shutil.move(str(yedek_yolu(p)), str(p))
        sonuc = "YESIL" if yesil else "KIRMIZI"
        hukum = "TUTTU" if sonuc == bekle else "!!! KACIRDI !!!"
        if sonuc == bekle:
            tuttu += 1
        else:
            kacirdi += 1
        karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc={sonuc:7}  {hukum}  {sayim}")
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
