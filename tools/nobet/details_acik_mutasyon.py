"""HATA `details` "İSTEMCİYE AÇIK" SÖZLEŞMESİ — mutasyon koşumu (Blok 125 · 2026-10-09; DERSLER KARAR 85).

Nöbetler: `tests/sk/sk-details-acik.test.ts` (D1 merkez · D2 sızıntı · D3 beyan
envanteri · D4 oyuncu cümlesi) + gövdeyi uçtan uca okuyan süitler (`sk-arena`,
`sk-lfk-bag`, `sk-terminal`, `sk-train-tur`, `sk-keys-paket`, `sk-esya-kilidi`).

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
(yorum) YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne
kırmızıdır. Yedek önce diske (`*.MUTYEDEK`). Her mutasyon DERLENİR (işaret
`HttpError`in 5. kurucu seçeneğiyle) — kırmızı derleme hatasından değil iddiadan.

Koşum (kendi test DB'si + kendi Redis'i ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> python3 tools/nobet/details_acik_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/sk-details-acik.test.ts",
    "tests/sk/sk-arena.test.ts",
    "tests/sk/sk-lfk-bag.test.ts",
    "tests/sk/sk-terminal.test.ts",
    "tests/sk/sk-train-tur.test.ts",
    "tests/sk/sk-keys-paket.test.ts",
    "tests/sk/sk-esya-kilidi.test.ts",
]
HATA = "src/core/types/error.ts"
ORTA = "src/core/middlewares/error.ts"
MAC = "src/features/sk-arena/mac.service.ts"
DUEL = "src/features/sk-arena/duel.ts"
LFK = "src/features/sk-lfk/lfk.service.ts"
TERM = "src/features/sk-terminal/terminal.service.ts"
KLASIK = "src/features/sk-terminal/terminal.klasik.ts"
TRAIN = "src/features/sk-train/kalip.arayuz.ts"
TUR = "src/features/sk-train/tur.controller.ts"
IZIN = "src/core/services/permission.service.ts"
TOHUM = "src/features/sk-kesim/kesim.tohum.ts"
AKTARIM = "src/features/user/item/user.item.service.ts"

MUTASYONLAR = [
    ("T1", "KIRMIZI", "kör açma · merkez işarete bakmaz", ORTA,
     "...(httpError.istemciyeAcik && httpError.details ? { details: httpError.details } : {}),",
     "...(httpError.details ? { details: httpError.details } : {}),"),
    ("T2", "KIRMIZI", "merkez işaretliyi de yazmaz", ORTA,
     "...(httpError.istemciyeAcik && httpError.details ? { details: httpError.details } : {}),", ""),
    ("T3", "KIRMIZI", "HttpError açık doğar", HATA,
     "this.istemciyeAcik = secenek?.istemciyeAcik === true;", "this.istemciyeAcik = secenek?.istemciyeAcik !== false;"),
    ("T4", "KIRMIZI", "işaret düşer · Arena ARENA_BUSY", MAC,
     "return istemciHatasi(409, 'You are already in the arena',", "return new HttpError(409, 'You are already in the arena',"),
    ("T5", "KIRMIZI", "işaret düşer · LFK NO_GOLD", LFK,
     "throw istemciHatasi(402, `Not enough gold (${costGold ?? '?'})`", "throw new HttpError(402, `Not enough gold (${costGold ?? '?'})`"),
    ("T6", "KIRMIZI", "işaret düşer · Terminal TRIGGER_INVALID", TERM,
     "  istemciHatasi(422, `Trigger ${field} is not valid for this side and price`", "  new HttpError(422, `Trigger ${field} is not valid for this side and price`"),
    ("T7", "KIRMIZI", "işaret düşer · TrainHatasi", TRAIN,
     "super(TRAIN_HATA_HTTP[kod], mesaj, ayrinti, kod, { istemciyeAcik: true })", "super(TRAIN_HATA_HTTP[kod], mesaj, ayrinti, kod)"),
    ("T8", "KIRMIZI", "sızıntı · izin 403 rolleri açılır", IZIN,
     "throw new HttpError(403, 'Forbidden', details);", "throw new HttpError(403, 'Forbidden', details, undefined, { istemciyeAcik: true });"),
    ("T9", "KIRMIZI", "sızıntı · düello rakip userId açılır", DUEL,
     "return new HttpError(e.statusCode, e.message, { ...(e.details ?? {}), userId }, e.code);",
     "return new HttpError(e.statusCode, e.message, { ...(e.details ?? {}), userId }, e.code, { istemciyeAcik: e.istemciyeAcik });"),
    ("T10", "KIRMIZI", "sızıntı · kesim tohumu komutu açılır", TOHUM,
     "{ eksik: dusen, cozum: TOHUM_KOMUTU }, 'SK_ITEM_NOT_SEEDED')", "{ eksik: dusen, cozum: TOHUM_KOMUTU }, 'SK_ITEM_NOT_SEEDED', { istemciyeAcik: true })"),
    ("T11", "KIRMIZI", "erişim · Classic TRIGGER_INVALID açılır", KLASIK,
     "{ field: 'trailPct' }, 'TRIGGER_INVALID');", "{ field: 'trailPct' }, 'TRIGGER_INVALID', { istemciyeAcik: true });"),
    ("T12", "KIRMIZI", "erişim · terminal NO_FUNDS (listede yok) açılır", TERM,
     "{ availableUsd: Math.max(0, nakit) / 100 }, 'NO_FUNDS');", "{ availableUsd: Math.max(0, nakit) / 100 }, 'NO_FUNDS', { istemciyeAcik: true });"),
    ("T13", "KIRMIZI", "oyuncu cümlesi · tr = EN", HATA,
     "{ ...baglam, en: metin.en, tr: metin.tr }", "{ ...baglam, en: metin.en, tr: metin.en }"),
    ("T14", "KIRMIZI", "oyuncu cümlesi · message = TR", HATA,
     "return istemciHatasi(statusCode, metin.en,", "return istemciHatasi(statusCode, metin.tr,"),
    ("T15", "KIRMIZI", "biçim · aktarım iç içe text geri", AKTARIM,
     "throw oyuncuHatasi(409, SK_AKTARIM_HATA_KODU, { itemCode }, ",
     "throw oyuncuHatasi(409, SK_AKTARIM_HATA_KODU, { itemCode, text: { en: SK_AKTARIM_METNI, tr: SK_AKTARIM_METNI_TR } }, "),
    ("T16", "KIRMIZI", "tek yer · Train kendi gövdesini yazar", TUR,
     "    } catch (error) {\n      next(error);\n    }",
     "    } catch (error) {\n      if (error instanceof Error && !res.headersSent && error.name === 'TrainHatasi') {\n        res.status(409).json({ status: 'error', message: error.message, code: 'X', details: {} });\n        return;\n      }\n      next(error);\n    }"),
    ("C1", "YESIL", "kontrol · HttpError yorumu", HATA,
     " * yer). Gövdeye yazan tek yer merkez katman `core/middlewares/error.ts`.",
     " * yer). Gövdeye yazan tek yer: merkez katman `core/middlewares/error.ts`."),
    ("C2", "YESIL", "kontrol · düello yorumu", DUEL,
     " * kuyruktan düşürür). Başka oyuncunun kimliği taşıdığı için İŞARETSİZ yeniden",
     " * kuyruktan atar). Başka oyuncunun kimliği taşıdığı için İŞARETSİZ yeniden"),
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
