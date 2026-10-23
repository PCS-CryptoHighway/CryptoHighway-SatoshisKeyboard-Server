#!/usr/bin/env python3
"""PAZAR YALNIZ +0 (Blok 425a · KARAR 130 a · c · d) — mutasyon koşumu.

Nöbetler: `tests/marketplace/pazar-seviye-425.test.ts` (G0 · P1–P4 · P3b · P2b · D1a–D1d · R1 · R2 · Z1–Z4)
`tests/marketplace/matching.reservation.refund.test.ts` (INV-9 maker + taker) ve
`tests/sk/sk-esya-kilidi.test.ts` (K2: SK satırında `level` seri no'dur, sebep SK kilidi).

Her mutasyon KENDİ yasasını kırmalı; KONTROL koşusu yeşil KALMALI.
M6 TERS kuralı sınar: teslimde iz aşağı inmez.

⚠ YEDEK ÖNCE DİSKE · NO-OP KANIT DEĞİL · DERLENMEYEN MUTASYON KANIT DEĞİL
  (ts-jest tip denetler: derlenmeyen mutasyon «Test suite failed to run» verir).
⚠ İZOLE DB (`scripts/test-izole.sh`) — prod'a giden yol YAPISAL kapalı.
⚠ Koşu sürerken hedef dosyalar DÜZENLENMEZ: betik okuduğu hâli geri yazar.
Redis: çağıran `REDIS_URL`i kendi portuyla verir.
"""
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEFLER = {
    "ILAN": KOK / "src/features/store/item/store.item.service.ts",
    "EMIR": KOK / "src/features/marketplace/deployment/market.deployment.service.ts",
    "MOTOR": KOK / "src/features/marketplace/engine/matching.engine.ts",
    "METIN": KOK / "src/features/store/item/seviye.rules.ts",
}
NOBETLER = [
    "tests/marketplace/pazar-seviye-425.test.ts",
    "tests/marketplace/matching.reservation.refund.test.ts",
    "tests/sk/sk-esya-kilidi.test.ts",
]
YEDEK_DIZIN = KOK / "tools/nobet/yedek"
KARNE = KOK / "tools/nobet/pazar-seviye-425-mutasyon-karnesi.txt"

MUTASYONLAR = [
    ("M1", "ILAN",
     "    if (userItem.level > 0 && !skAktarilamazMi(userItem.item?.itemCode)) {\n",
     "    if (userItem.level > 99999 && !skAktarilamazMi(userItem.item?.itemCode)) {\n",
     "KIRMIZI", "P3b — +N ilanı köken kapısından ÖNCE seviye sebebiyle reddedilir"),
    ("M7", "ILAN",
     "    if (userItem.level > 0 && !skAktarilamazMi(userItem.item?.itemCode)) {\n",
     "    if (userItem.level > 0) {\n",
     "KIRMIZI", "K2 — SK seri no seviye sayılmaz; sebebi SK kilidi söyler"),
    ("M2", "EMIR",
     "            // köken kapısı (`createStoreItem`) ile rezervasyon aynı satıra bakar.\n"
     "            ...(data.reservedItemId ? { id: data.reservedItemId } : {}),\n",
     "            // köken kapısı (`createStoreItem`) ile rezervasyon aynı satıra bakar.\n",
     "KIRMIZI", "P2b — rezervasyon seçilen satırı kilitler"),
    ("M8", "EMIR",
     "            if (seviyeli && !skAktarilamazMi(seviyeli.item?.itemCode)) {\n",
     "            if (seviyeli && (false as boolean) && !skAktarilamazMi(seviyeli.item?.itemCode)) {\n",
     "KIRMIZI", "D1a–D1c — doğrudan ilan yolu (deployments · market/sell) da seviye sözünü söyler"),
    ("M9", "METIN",
     "eşya listelenir. Kademesi",
     "eşya satılır. Kademesi",
     "KIRMIZI", "P1 — onay 101 baytı sha çapasıyla kilitli; tek söz değişirse alarm çalar"),
    ("M3", "MOTOR",
     "  return !satir || satir.quantity < gereken;\n",
     "  return satir === undefined;\n",
     "KIRMIZI", "R1/R2/INV-9 — stok tutmayan karşı emir sezilir"),
    ("M4", "MOTOR",
     "      if (await cancelMarketDeploymentTx(tx, { ...opposite, techNetwork: tradePair }, new Date())) {\n",
     "      if (false as boolean) {\n",
     "KIRMIZI", "R1/R2/INV-9 — bayat emir ATLANMAZ, sistemle İPTAL edilir"),
    ("M5", "MOTOR",
     "    await kazanimIziniYukselt(tx, teslimSatiri.id, 'PURCHASED_GOLD');\n",
     "    void teslimSatiri;\n",
     "KIRMIZI", "Z1/Z2 — teslimde iz yukarı yazılır"),
    ("M6", "MOTOR",
     "    await kazanimIziniYukselt(tx, teslimSatiri.id, 'PURCHASED_GOLD');\n",
     "    await tx.userItem.update({ where: { id: teslimSatiri.id }, data: { acquisition: 'PURCHASED_GOLD' } });\n",
     "KIRMIZI", "Z3 — iz yalnız yukarı; düz yazım kazanılmış izi AŞAĞI indirir"),
]


def kos() -> tuple[str, str]:
    p = subprocess.run(
        ["bash", "scripts/test-izole.sh", *NOBETLER],
        cwd=str(KOK), capture_output=True, text=True,
    )
    ham = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    return ("YESIL" if p.returncode == 0 else "KIRMIZI"), ham


def ozet(ham: str) -> str:
    m = re.findall(r"Tests:.*", ham)
    return m[-1].strip() if m else "—"


def kirilanlar(ham: str) -> str:
    ad = sorted(set(re.findall(r"●\s+[^\n›]+›\s+([^\n]+)", ham)))
    return " | ".join(a.strip()[:90] for a in ad) or "—"


def main() -> int:
    YEDEK_DIZIN.mkdir(parents=True, exist_ok=True)
    yedekler = {}
    for ad, yol in HEDEFLER.items():
        y = YEDEK_DIZIN / (yol.name + ".P425.YEDEK")
        shutil.copy2(yol, y)
        yedekler[ad] = y

    def geri_yaz():
        for ad, yol in HEDEFLER.items():
            shutil.copy2(yedekler[ad], yol)

    satirlar = [
        "PAZAR YALNIZ +0 425a — mutasyon karnesi "
        + datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        f"nöbet: {' + '.join(NOBETLER)}",
        "koşum: scripts/test-izole.sh (geçici DB, bitince silinir)",
        "",
    ]

    sonuc, ham = kos()
    satirlar.append(f"M0       {ozet(ham):<32} bekle=YESIL    sonuc={sonuc:<8} "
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
        for ad, hedef, eski, yeni, beklenen, kural in MUTASYONLAR:
            yol = HEDEFLER[hedef]
            metin = yol.read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}       ÇIPA YOK ({metin.count(eski)} eşleşme) — "
                                "!!! MUTASYON UYGULANMADI !!!")
                satirlar.append(f"        kural: {kural}")
                satirlar.append("")
                continue
            yol.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            degisti = yol.read_text(encoding="utf-8") != metin

            sonuc, ham = kos()
            hukum = "TUTTU" if sonuc == beklenen else "!!! KACIRDI !!!"
            if not degisti:
                hukum = "!!! NO-OP !!!"
            if "Test suite failed to run" in ham:
                hukum = "!!! DERLENMEDI !!!"
            if hukum == "TUTTU":
                tutan += 1
            satirlar.append(f"{ad}       {ozet(ham):<32} bekle={beklenen:<8} "
                            f"sonuc={sonuc:<8} {hukum}")
            satirlar.append(f"        kural: {kural}")
            satirlar.append(f"        dosya: {yol.name}")
            satirlar.append(f"        kırılan: {kirilanlar(ham)}")
            satirlar.append("")
            geri_yaz()
    finally:
        geri_yaz()

    sonuc, ham = kos()
    satirlar.append(f"KONTROL  {ozet(ham):<32} bekle=YESIL    sonuc={sonuc:<8} "
                    f"{'TUTTU' if sonuc == 'YESIL' else '!!! KACIRDI !!!'}")
    satirlar.append("        kural: mutasyonlar geri alındı, ağaç temiz")
    satirlar.append("")
    satirlar.append(f"SONUÇ: {tutan}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı.")
    for y in yedekler.values():
        y.unlink(missing_ok=True)
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if tutan == len(MUTASYONLAR) and sonuc == "YESIL" else 1


if __name__ == "__main__":
    sys.exit(main())
