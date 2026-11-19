#!/usr/bin/env python3
"""CİHAZ SAAT DİLİMİ / DİL NÖBETİ — mutasyon koşumu (2026-10-02).

Nöbet: `tests/notification/cihaz-saat-dilimi.test.ts` (şema + servis, test DB'si).

Her mutasyon normalleştirmeyi bozar (işaret, geriye uyum, sınır, dil, şema
bağlantısı) ve nöbet KIRMIZI olmalı. Eşleşmeyen bir değiştirme "UYGULANMADI"
yazar ve karne kırmızıdır — dosyaya değmeyen mutasyon kanıt değildir.

YEDEK ÖNCE DİSKE: süreç öldürülürse `finally` koşmaz; yedek `*.MUTYEDEK`
dosyasında durur ve bir sonraki koşu önce onu geri yükler.

Koşum (test DB'si + kendi Redis'i ortamda, ORKESTRA.md › Tuzaklar):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port>/0 \
    python3 tools/nobet/cihaz-saat-dilimi-mutasyon.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
TEST = "tests/notification/cihaz-saat-dilimi.test.ts"
TIME = "src/utils/time.ts"
DEVICE = "src/features/notification/device/device.schema.ts"
PREF = "src/features/notification/preference/preference.schema.ts"

MUTASYONLAR: list[tuple[str, str, str, str]] = [
    ("M1 POSIX işareti ters çevrilmez", TIME,
     "`Etc/GMT${o[1] === '+' ? '-' : '+'}${saat}`", "`Etc/GMT${o[1]}${saat}`"),
    ("M2 eski regex geriye uyumu düşer", TIME,
     "  if (ESKI_TZ.test(tz)) return tz;\n", ""),
    ("M3 sıfır ofset Etc/UTC olmaz", TIME,
     "if (saat === 0 && dk === 0) return 'Etc/UTC';", ""),
    ("M4 14 saat sınırı düşer", TIME, "if (saat > 14 || dk > 59) return null;", "if (dk > 59) return null;"),
    ("M5 Intl yedeği her şeyi kabul eder", TIME,
     "return tz.length > 0 && isValidTimeZone(tz) ? tz : null;", "return tz;"),
    ("M6 ofset biçimi tanınmaz", TIME,
     "const OFSET_TZ = /^(?:GMT|UTC)?\\s*([+-])(\\d{1,2})(?::?(\\d{2}))?$/i;",
     "const OFSET_TZ = /^$/;"),
    ("M7 dil alt çizgisi düzeltilmez", TIME, ".replace(/_/g, '-')", ""),
    ("M8 dil bölgesi düşer", TIME,
     "return loc.region && /^[A-Z]{2}$/.test(loc.region) ? `${loc.language}-${loc.region}` : loc.language;",
     "return loc.language;"),
    ("M9 şema ham değeri döner", TIME, "  return tz;\n});", "  return ham;\n});"),
    ("M10 cihaz şeması eski regex'e döner", DEVICE,
     "  body: z.object({\n    token: z.string().min(1, 'Token is required'),\n    platform: z.nativeEnum(PushPlatform),\n    locale: localeSchema,\n    timezone: timezoneSchema,",
     "  body: z.object({\n    token: z.string().min(1, 'Token is required'),\n    platform: z.nativeEnum(PushPlatform),\n    locale: localeSchema,\n    timezone: z.string().regex(/^[A-Za-z_]+\\/[A-Za-z_]+(?:\\/[A-Za-z_]+)?$/),"),
    ("M11 servis komut şeması normalleştirmez (DB'ye ham yazar)", DEVICE,
     "    userId: z.string().min(1, 'User ID is required'),\n    token: z.string().min(1, 'Token is required'),\n    platform: z.nativeEnum(PushPlatform),\n    locale: localeSchema,\n    timezone: timezoneSchema,",
     "    userId: z.string().min(1, 'User ID is required'),\n    token: z.string().min(1, 'Token is required'),\n    platform: z.nativeEnum(PushPlatform),\n    locale: z.string(),\n    timezone: z.string(),"),
    # #379: X325 (#211) Command şemasında alanlar `.optional()` (sunucu dil/saat dilimi uydurmaz);
    # mutant yine normalleştirmeyi kaldırır, `.optional()` korunur.
    ("M12 tercih şeması normalleştirmez", PREF,
     "    locale: localeSchema.optional(),\n    timezone: timezoneSchema.optional(),",
     "    locale: z.string().optional(),\n    timezone: z.string().optional(),"),
]


def jest() -> bool:
    r = subprocess.run(
        ["node", "./node_modules/jest/bin/jest.js", "--verbose=false", TEST],
        cwd=KOK, capture_output=True, text=True, timeout=600,
    )
    return r.returncode == 0


def geri_yukle() -> None:
    for y in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in y.parts:
            continue
        shutil.move(y, y.with_suffix(""))


def main() -> int:
    geri_yukle()
    if not jest():
        print("TABAN KIRMIZI — mutasyon ölçülemedi")
        return 2
    satirlar, kirmizi = [], 0
    for ad, dosya, eski, yeni in MUTASYONLAR:
        yol = KOK / dosya
        metin = yol.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"UYGULANMADI  {ad}")
            continue
        yedek = yol.with_name(yol.name + ".MUTYEDEK")
        shutil.copy2(yol, yedek)
        try:
            yol.write_text(metin.replace(eski, yeni), encoding="utf-8")
            olu = not jest()
        finally:
            shutil.move(yedek, yol)
        kirmizi += olu
        satirlar.append(f"{'ÖLDÜ      ' if olu else 'YAŞADI    '}  {ad}")
    print("\n".join(satirlar))
    print(f"karne: {kirmizi}/{len(MUTASYONLAR)} mutasyon öldü")
    return 0 if kirmizi == len(MUTASYONLAR) else 1


if __name__ == "__main__":
    sys.exit(main())
