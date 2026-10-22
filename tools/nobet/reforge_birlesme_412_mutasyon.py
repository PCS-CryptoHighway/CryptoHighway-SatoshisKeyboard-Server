#!/usr/bin/env python3
"""REFORGE BİRLEŞMESİ — köken ve iz (Blok 412 · KARAR 126 a) — mutasyon koşumu.

Nöbet: `tests/refinement/reforge-birlesme-koken-412.test.ts` (K0 · R1 · R1 İLAN · R2 · K3).

Her mutasyon KENDİ yasasını kırmalı; KONTROL koşusu yeşil KALMALI.
M3 ve M4 TERS kuralı sınar: köken gevşemez, iz aşağı inmez.

⚠ YEDEK ÖNCE DİSKE · NO-OP KANIT DEĞİL · DERLENMEYEN MUTASYON KANIT DEĞİL.
⚠ İZOLE DB (`scripts/test-izole.sh`) — prod'a giden yol YAPISAL kapalı.
⚠ Koşu sürerken `refinement.service.ts` DÜZENLENMEZ: betik okuduğu hâli geri yazar.
Redis: çağıran `REDIS_URL`i kendi portuyla verir (ortam olduğu gibi geçer).
"""
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
REFINE = KOK / "src/features/refinement/refinement.service.ts"
NOBET = "tests/refinement/reforge-birlesme-koken-412.test.ts"
YEDEK_DIZIN = KOK / "tools/nobet/yedek"
KARNE = KOK / "tools/nobet/reforge-birlesme-412-mutasyon-karnesi.txt"

KOKEN_CAPA = (
    "            quantity: { increment: 1 },\n"
    "            ...(targetItem.origin === 'PURCHASE' ? { origin: 'PURCHASE' } : {}),\n"
)
IZ_CAPA = (
    "        await kazanimIziniYukselt(tx, destStack.id, targetItem.acquisition as ItemAcquisition, "
    "targetItem.sourceLabel);\n"
)

MUTASYONLAR = [
    ("M1", KOKEN_CAPA,
     "            quantity: { increment: 1 },\n",
     "KIRMIZI", "R1 / R1 İLAN — nakit kopya kazanılmış yığında saklanamaz"),
    ("M2", IZ_CAPA,
     "",
     "KIRMIZI", "R2 — kazanılmış kanıt satın alınmış yığında silinemez"),
    ("M3", KOKEN_CAPA,
     "            quantity: { increment: 1 },\n"
     "            origin: targetItem.origin,\n",
     "KIRMIZI", "K3 — köken yalnız kısıtlayıcıya gider, PURCHASE yığın GEVŞEMEZ"),
    ("M4", IZ_CAPA,
     "        await tx.userItem.update({ where: { id: destStack.id }, data: "
     "{ acquisition: targetItem.acquisition, sourceLabel: targetItem.sourceLabel } });\n",
     "KIRMIZI", "K3 — iz yalnız yukarı; düz yazım güçlü izi AŞAĞI indirir"),
]


def kos() -> tuple[str, str]:
    p = subprocess.run(
        ["bash", "scripts/test-izole.sh", NOBET],
        cwd=str(KOK), capture_output=True, text=True,
    )
    ham = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    return ("YESIL" if p.returncode == 0 else "KIRMIZI"), ham


def ozet(ham: str) -> str:
    m = re.search(r"Tests:.*", ham)
    return m.group(0).strip() if m else "—"


def kirilanlar(ham: str) -> str:
    ad = sorted(set(re.findall(r"●\s+[^\n›]+›\s+([^\n]+)", ham)))
    return " | ".join(a.strip() for a in ad) or "—"


def alinan(ham: str) -> str:
    return " | ".join(sorted(set(re.findall(r"Received: ([^\n]+)", ham)))) or "—"


def main() -> int:
    YEDEK_DIZIN.mkdir(parents=True, exist_ok=True)
    yedek = YEDEK_DIZIN / (REFINE.name + ".B412.YEDEK")
    shutil.copy2(REFINE, yedek)

    satirlar = [
        "REFORGE BİRLEŞMESİ 412 — mutasyon karnesi "
        + datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        f"nöbet: {NOBET}  ·  koşum: scripts/test-izole.sh (geçici DB, bitince silinir)",
        "",
    ]

    def geri_yaz():
        shutil.copy2(yedek, REFINE)

    sonuc, ham = kos()
    satirlar.append(f"M0       {ozet(ham):<30} bekle=YESIL    sonuc={sonuc:<8} "
                    f"{'TUTTU' if sonuc == 'YESIL' else '!!! KACIRDI !!!'}")
    satirlar.append("        kural: mutasyonsuz taban yeşil olmalı")
    satirlar.append("")
    if sonuc != "YESIL":
        satirlar.append("🔴 TABAN KIRMIZI — mutasyon sınavı ANLAMSIZ, durduruldu.")
        KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        print("\n".join(satirlar))
        return 1

    tutan = 0
    try:
        for ad, eski, yeni, beklenen, kural in MUTASYONLAR:
            metin = REFINE.read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}       ÇIPA YOK ({metin.count(eski)} eşleşme) — "
                                "!!! MUTASYON UYGULANMADI !!!")
                satirlar.append(f"        kural: {kural}")
                satirlar.append("")
                continue
            REFINE.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            degisti = REFINE.read_text(encoding="utf-8") != metin

            sonuc, ham = kos()
            hukum = "TUTTU" if sonuc == beklenen else "!!! KACIRDI !!!"
            if not degisti:
                hukum = "!!! NO-OP !!!"
            if "Test suite failed to run" in ham:
                hukum = "!!! DERLENMEDI !!!"
            if hukum == "TUTTU":
                tutan += 1
            satirlar.append(f"{ad}       {ozet(ham):<30} bekle={beklenen:<8} "
                            f"sonuc={sonuc:<8} {hukum}")
            satirlar.append(f"        kural: {kural}")
            satirlar.append(f"        kırılan: {kirilanlar(ham)}")
            satirlar.append(f"        alınan: {alinan(ham)}")
            satirlar.append("")
            geri_yaz()
    finally:
        geri_yaz()

    sonuc, ham = kos()
    satirlar.append(f"KONTROL  {ozet(ham):<30} bekle=YESIL    sonuc={sonuc:<8} "
                    f"{'TUTTU' if sonuc == 'YESIL' else '!!! KACIRDI !!!'}")
    satirlar.append("        kural: mutasyonlar geri alındı, ağaç temiz")
    satirlar.append("")
    satirlar.append(f"SONUÇ: {tutan}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı.")
    yedek.unlink(missing_ok=True)
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if tutan == len(MUTASYONLAR) and sonuc == "YESIL" else 1


if __name__ == "__main__":
    sys.exit(main())
