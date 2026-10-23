#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SEFER SIRALAMA GİRDİSİ — MUTASYON KOŞUSU (Blok 419 · KARAR 127 · 2026-10-23)

`tests/sefer/sefer-siralama-419.test.ts` her kuralı tutuyor mu? Her mutasyon
`sefer.service.ts`te TEK bir kuralı kırar ve süit KIRMIZI olmalıdır; KONTROL
yeşil kalmalıdır. Test DB ister → her koşu `scripts/test-izole.sh` ile kendi
izole DB'sinde.

⚠ YEDEK ÖNCE DİSKE: kaynak mutasyondan önce `tools/sefer/yedek/` altına
  kopyalanır, her adımdan sonra AÇIKÇA geri yazılır.
⚠ Mutasyonlar TİP OLARAK GEÇERLİDİR (ts-jest diagnostics açık; derlenmeyen
  mutasyon kanıt değildir).
⚠ Haftalık dışlama (R8) ÜÇ katmanla tutulur (sorgu DAILY · defter DAILY ·
  `lfaSira(…, 'DAILY', …)`); tek katman mutasyonu yeşil kalır ve bu bir
  süslük değil, savunma derinliğidir — bu yüzden ayrı mutasyonu yok.
⚠ `lfaSira` null dalı (bot kalkanı okunamadı → dönem sayılmaz) bu süitte hiç
  koşmaz: kalkan hep okunur. Mutasyonu yeşil kalırdı → ÖLÇÜLEMEDİ, listede yok.

Kullanım:  python3 tools/sefer/sefer_siralama_mutasyon.py
"""
from __future__ import annotations

import datetime as dt
import pathlib
import re
import shutil
import subprocess
import sys

ANSI = re.compile(r"\x1b\[[0-9;]*m")
KOK = pathlib.Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/sefer/sefer.service.ts"
TEST = "tests/sefer/sefer-siralama-419.test.ts"
YEDEK = KOK / "tools/sefer/yedek/sefer.service.ts"
SONUC = KOK / "tools/sefer" / f"sefer-siralama-mutasyon-sonuc-{dt.date.today().isoformat()}.txt"

MUTASYONLAR = [
    ("M1 · dağıtımı COMPLETED olmayan dönem de sayılsın", "R5",
     "d.status.startsWith('COMPLETED')", "d.status.length >= 0", False),
    ("M2 · açık dönem de sayılsın", "R4",
     "periodType: 'DAILY', periodStart: { lt: gunBasiUtc(simdi) }",
     "periodType: 'DAILY', periodStart: { lte: gunBasiUtc(simdi) }", False),
    ("M3 · en iyi değil en kötü sıra", "R6",
     "sira.rank < enIyi", "sira.rank > enIyi", False),
    ("M4 · bayrak yok sayılsın", "R0",
     "siralamaAcik ? await enIyiGunlukSira", "(siralamaAcik || true) ? await enIyiGunlukSira", False),
    ("KONTROL · yorum değişikliği (yasa kırılmaz)", "—",
     "Günün UTC başlangıcı", "Günün UTC başlangıcı (kontrol)", True),
]


def kos() -> tuple[bool, str]:
    p = subprocess.run(["bash", "scripts/test-izole.sh", TEST], cwd=KOK, capture_output=True, text=True)
    cikti = ANSI.sub("", p.stdout + p.stderr)
    kirilan = [s.strip() for s in cikti.splitlines() if s.strip().startswith("●") and "›" in s]
    return p.returncode == 0, "\n".join(list(dict.fromkeys(kirilan))[:6])


def main() -> int:
    YEDEK.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(SERVIS, YEDEK)
    satirlar = [f"SEFER SIRALAMA MUTASYON KOŞUSU · {dt.datetime.now().isoformat(timespec='seconds')}", ""]
    try:
        yesil, _ = kos()
        satirlar.append(f"M0 (taban) : {'YEŞİL' if yesil else 'KIRMIZI'}")
        print(satirlar[-1])
        if not yesil:
            SONUC.write_text("\n".join(satirlar + ["TABAN KIRMIZI — durduruldu."]), encoding="utf-8")
            return 1
        hepsi = True
        for ad, yasa, eski, yeni, yesil_kalmali in MUTASYONLAR:
            metin = YEDEK.read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                raise SystemExit(f"MUTASYON UYGULANMADI: '{eski[:50]}' {metin.count(eski)} kez geçiyor.")
            try:
                SERVIS.write_text(metin.replace(eski, yeni), encoding="utf-8")
                gecti, kirilan = kos()
            finally:
                shutil.copy2(YEDEK, SERVIS)
            dogru = gecti == yesil_kalmali
            hepsi = hepsi and dogru
            satirlar.append(f"{ad}\n    yasa: {yasa} · sonuç: {'YEŞİL' if gecti else 'KIRMIZI'} · beklenen: "
                            f"{'YEŞİL' if yesil_kalmali else 'KIRMIZI'} · {'✓' if dogru else '✗ KANIT DEĞİL'}")
            if kirilan:
                satirlar.append("    kırılan: " + kirilan.replace("\n", "\n             "))
            print(satirlar[-1] if not kirilan else satirlar[-2])
        satirlar += ["", "SONUÇ: " + ("TÜM MUTASYONLAR KANITLI" if hepsi else "EKSİK KANIT VAR")]
        SONUC.write_text("\n".join(satirlar), encoding="utf-8")
        print(f"\nDefter: {SONUC}")
        return 0 if hepsi else 1
    finally:
        shutil.copy2(YEDEK, SERVIS)
        shutil.rmtree(YEDEK.parent, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
