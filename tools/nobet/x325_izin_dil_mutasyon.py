#!/usr/bin/env python3
"""X325 — izin kapalı push hakkı + tercih dili uydurulmaz · mutasyon koşumu (2026-11-19).

Nöbetler:
  tests/notification/x325-izin-kapali-push-hakki.test.ts  (i)
  tests/notification/x325-tercih-dili-uydurulmaz.test.ts  (ii)
  tests/notification/push-master-toggle.test.ts           (sıkılaştırılmış null iddiası)

Her mutant önce `tsc --noEmit` ile derlenir: derlenmeyen mutant GEÇERSİZ sayılır
(karne kırmızı). Eşleşmeyen çapa «UYGULANMADI» yazar, karne kırmızıdır.
Alt süreçler süre sınırlı (timeout + süreç grubu SIGKILL). Yedek önce diske
(`*.MUTYEDEK`); süreç ölürse bir sonraki koşu önce onu geri yükler.
Koşarken dosyalar düzenlenmez.

Koşum (test DB'si + kendi Redis'i ortamda; .env.test ile):
  npx dotenv -e .env.test -- python3 tools/nobet/x325_izin_dil_mutasyon.py
Karne: tools/nobet/x325-izin-dil-mutasyon-karnesi.txt
"""
from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = KOK / "tools/nobet/x325-izin-dil-mutasyon-karnesi.txt"
T_I = "tests/notification/x325-izin-kapali-push-hakki.test.ts"
T_II = "tests/notification/x325-tercih-dili-uydurulmaz.test.ts"
T_MT = "tests/notification/push-master-toggle.test.ts"
TESTLER = [T_I, T_II, T_MT]

USER = "src/features/user/user.service.ts"
PREF = "src/features/notification/preference/preference.service.ts"
CTRL = "src/features/notification/preference/preference.controller.ts"
DEVICE = "src/features/notification/device/device.service.ts"
BILDIRIM = "src/features/sk-train/bildirim.ts"
SEED = "src/seed/start.ts"

# (ad, [(dosya, eski, yeni), ...])
MUTASYONLAR: list[tuple[str, list[tuple[str, str, str]]]] = [
    ("M1 user.service yeniden tr-TR yazar", [(USER,
        "      pushEnabled: true,\n      // X325: `locale`/`timezone` yazılmaz",
        "      pushEnabled: true,\n      locale: 'tr-TR',\n      timezone: 'Europe/Istanbul',\n      // X325: `locale`/`timezone` yazılmaz")]),
    ("M2 getUserNotificationPreference varsayılanına locale ekler", [(PREF,
        "        pushEnabled: true,\n        // X325: `locale`/`timezone` yazılmaz — bilinmiyorsa NULL doğar.",
        "        pushEnabled: true,\n        locale: 'tr-TR',\n        timezone: 'Europe/Istanbul',")]),
    ("M3 checkUserNotificationPreference varsayılanına locale ekler", [(PREF,
        "        pushEnabled: true,\n        allowedTopics: DEFAULT_ALLOWED_TOPICS,\n      });\n      return DEFAULT_ALLOWED_TOPICS.includes(preference);",
        "        pushEnabled: true,\n        locale: 'en-US',\n        timezone: 'Etc/UTC',\n        allowedTopics: DEFAULT_ALLOWED_TOPICS,\n      });\n      return DEFAULT_ALLOWED_TOPICS.includes(preference);")]),
    ("M4 GET dolgusu kalkar (null döner)", [(CTRL,
        "    res.status(200).json({ data: { ...result, locale, timezone } });",
        "    void locale; void timezone;\n    res.status(200).json({ data: result });")]),
    ("M5 GET dolgusu req.locale yerine sabit en-US", [(CTRL,
        "result.locale ?? (req.locale === 'tr' ? 'tr-TR' : 'en-US')",
        "result.locale ?? 'en-US'")]),
    ("M6 GET dolgusu DB'ye yazar", [(CTRL,
        "    res.status(200).json({ data: { ...result, locale, timezone } });",
        "    await createOrUpdateUserNotificationPreference({ userId: result.userId, pushEnabled: result.pushEnabled, allowedTopics: result.allowedTopics, locale, timezone });\n    res.status(200).json({ data: { ...result, locale, timezone } });")]),
    ("M7 etkin cihaz süzgecinin iki koşulu birden düşer", [(DEVICE,
        "      where: { userId, enabled: true, revokedAt: null },\n      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],",
        "      where: { userId },\n      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],")]),
    ("M7b yalnız enabled:true düşer", [(DEVICE,
        "      where: { userId, enabled: true, revokedAt: null },\n      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],",
        "      where: { userId, revokedAt: null },\n      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],")]),
    ("M7c yalnız revokedAt:null düşer", [(DEVICE,
        "      where: { userId, enabled: true, revokedAt: null },\n      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],",
        "      where: { userId, enabled: true },\n      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],")]),
    ("M8 bildir cihaz kapısı kalkar", [(BILDIRIM,
        "      else if (!cihaz) neden = 'cihaz-yok';\n",
        "")]),
    ("M9 tohum yeniden tr-TR yazar (kaynak nöbeti)", [(SEED,
        "        pushEnabled: true,\n        // X325: tohum da tercih dilini/saat dilimini uydurmaz (NULL).",
        "        pushEnabled: true,\n        locale: 'tr-TR',\n        timezone: 'Europe/Istanbul',")]),
]


def kos(komut: list[str], sure: int) -> int:
    p = subprocess.Popen(komut, cwd=KOK, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True)
    try:
        return p.wait(timeout=sure)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.wait()
        return 124


def tsc() -> bool:
    return kos(["node", "--max-old-space-size=4096", "./node_modules/typescript/bin/tsc", "--noEmit"], 400) == 0


def jest() -> bool:
    return kos(["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js",
                "--verbose=false", *TESTLER], 900) == 0


def geri_yukle() -> None:
    for y in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in y.parts:
            continue
        shutil.move(y, y.with_suffix(""))


def main() -> int:
    geri_yukle()
    satirlar = [f"# X325 mutasyon karnesi — {time.strftime('%Y-%m-%d %H:%M:%S')}"]
    if not jest():
        satirlar.append("TABAN KIRMIZI — mutasyon ölçülemedi")
        KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        print("\n".join(satirlar))
        return 2
    olen = 0
    for ad, degisimler in MUTASYONLAR:
        yollar = {d for d, _, _ in degisimler}
        metinler = {d: (KOK / d).read_text(encoding="utf-8") for d in yollar}
        yeni = dict(metinler)
        uygulanmadi = False
        for d, eski, ye in degisimler:
            if yeni[d].count(eski) != 1:
                uygulanmadi = True
                break
            yeni[d] = yeni[d].replace(eski, ye)
        if uygulanmadi:
            satirlar.append(f"UYGULANMADI  {ad}")
            continue
        for d in yollar:
            shutil.copy2(KOK / d, KOK / (d + ".MUTYEDEK"))
        try:
            for d in yollar:
                (KOK / d).write_text(yeni[d], encoding="utf-8")
            if not tsc():
                satirlar.append(f"DERLENMEDİ   {ad}")
                continue
            olu = not jest()
        finally:
            for d in yollar:
                shutil.move(KOK / (d + ".MUTYEDEK"), KOK / d)
        olen += olu
        satirlar.append(f"{'ÖLDÜ      ' if olu else 'YAŞADI    '}  {ad}")
    satirlar.append(f"karne: {olen}/{len(MUTASYONLAR)} mutasyon öldü")
    geri = jest()
    satirlar.append(f"geri alınmış hâl: {'YEŞİL' if geri else 'KIRMIZI'}")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if olen == len(MUTASYONLAR) and geri else 1


if __name__ == "__main__":
    sys.exit(main())
