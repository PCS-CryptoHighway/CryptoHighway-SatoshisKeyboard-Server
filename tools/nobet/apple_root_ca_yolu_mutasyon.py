#!/usr/bin/env python3
"""#322 · Apple Root CA yolu — mutasyon koşumu (2026-11-19).

Nöbetler: tests/store-provider/apple-root-ca-yolu.test.ts (R1-R5) ve
tests/store-provider/apple-jws-butunlugu.test.ts (SECRETS_DIR'siz).

M1 (c) repo dalı silinir → R3 kırmızı
M2 (b)/(c) sırası ters → R4 kırmızı
M3 repo G3 .cer bir bayt bozulur → R1 kırmızı
M4 verifier yeniden `sirYolu('apple-root-ca')` → R6 kırmızı (apple-jws-butunlugu kökü kendi çözer, M4'ü göremez)

Her mutant önce tsc ile derlenir (derlenmeyen = GEÇERSİZ, karne kırmızı).
Alt süreçler timeout + süreç grubu SIGKILL. Yedek önce diske (*.MUTYEDEK);
süreç ölürse sonraki koşu önce geri yükler. Koşarken dosya düzenlenmez.
Karne: tools/nobet/apple-root-ca-yolu-mutasyon-karnesi.txt

Koşum: `SECRETS_DIR` VERİLMEDEN, worktree kökünde (jest DATABASE_URL'si ortamdan):
  python3 tools/nobet/apple_root_ca_yolu_mutasyon.py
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
KARNE = KOK / "tools/nobet/apple-root-ca-yolu-mutasyon-karnesi.txt"
T_YOL = "tests/store-provider/apple-root-ca-yolu.test.ts"
T_JWS = "tests/store-provider/apple-jws-butunlugu.test.ts"
YOL = "src/core/config/apple-root-ca-yolu.ts"
VERIFIER = "src/features/store-provider/apple.jws-verifier.ts"
G3 = "assets/apple-root-ca/AppleRootCA-G3.cer"

METIN = [
    ("M1 (c) repo dalı silinir", YOL, T_YOL,
     "  if (cerVarMi(sir)) return sir;\n  return APPLE_ROOT_CA_REPO;",
     "  return sir;"),
    ("M2 (b)/(c) sırası ters", YOL, T_YOL,
     "  if (cerVarMi(sir)) return sir;\n  return APPLE_ROOT_CA_REPO;",
     "  if (cerVarMi(APPLE_ROOT_CA_REPO)) return APPLE_ROOT_CA_REPO;\n  return sir;"),
    ("M4 verifier sirYolu'na döner", VERIFIER, T_YOL,
     "const ROOT_CA_DIR = appleRootCaKlasoru();",
     "const ROOT_CA_DIR = require('../../core/config/sir-klasoru').sirYolu('apple-root-ca') as string;"),
]


def ortam() -> dict:
    env = dict(os.environ)
    env.pop("SECRETS_DIR", None)
    env.pop("APPLE_ROOT_CA_DIR", None)
    return env


def kos(komut: list[str], sure: int) -> int:
    p = subprocess.Popen(komut, cwd=KOK, env=ortam(), stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        return p.wait(timeout=sure)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.wait()
        return 124


def tsc() -> bool:
    return kos(["node", "--max-old-space-size=4096", "./node_modules/typescript/bin/tsc", "--noEmit"], 400) == 0


def jest(test: str) -> bool:
    return kos(["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", test], 400) == 0


def geri_yukle() -> None:
    for y in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in y.parts:
            continue
        shutil.move(y, y.with_suffix(""))


def main() -> int:
    geri_yukle()
    satirlar = [f"# #322 Apple Root CA yolu mutasyon karnesi — {time.strftime('%Y-%m-%d %H:%M:%S')}"]
    if not (jest(T_YOL) and jest(T_JWS)):
        satirlar.append("TABAN KIRMIZI — mutasyon ölçülemedi")
        KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        print("\n".join(satirlar))
        return 2
    olen = 0
    toplam = len(METIN) + 1
    for ad, dosya, test, eski, yeni in METIN:
        yol = KOK / dosya
        metin = yol.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"UYGULANMADI  {ad}")
            continue
        yedek = yol.with_name(yol.name + ".MUTYEDEK")
        shutil.copy2(yol, yedek)
        try:
            yol.write_text(metin.replace(eski, yeni), encoding="utf-8")
            if not tsc():
                satirlar.append(f"DERLENMEDİ   {ad}")
                continue
            olu = not jest(test)
        finally:
            shutil.move(yedek, yol)
        olen += olu
        satirlar.append(f"{'ÖLDÜ      ' if olu else 'YAŞADI    '}  {ad}  ({test})")
    # M3 — ikili dosya: bir bayt bozulur.
    g3 = KOK / G3
    yedek = g3.with_name(g3.name + ".MUTYEDEK")
    shutil.copy2(g3, yedek)
    try:
        b = bytearray(g3.read_bytes())
        b[len(b) // 2] ^= 0xFF
        g3.write_bytes(bytes(b))
        olu = not jest(T_YOL)
    finally:
        shutil.move(yedek, g3)
    olen += olu
    satirlar.append(f"{'ÖLDÜ      ' if olu else 'YAŞADI    '}  M3 repo G3 .cer bir bayt bozulur  ({T_YOL})")
    geri = jest(T_YOL) and jest(T_JWS)
    satirlar.append(f"karne: {olen}/{toplam} mutasyon öldü · geri alınmış hâl: {'YEŞİL' if geri else 'KIRMIZI'}")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if olen == toplam and geri else 1


if __name__ == "__main__":
    sys.exit(main())
