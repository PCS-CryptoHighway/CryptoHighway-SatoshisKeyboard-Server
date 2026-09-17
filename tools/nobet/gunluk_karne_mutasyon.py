#!/usr/bin/env python3
"""GÜNLÜK KARNE — MUTASYON SINAVI (2026-09-17 · hüküm 21.274)

Soru: `tests/ops/gunluk-karne.test.ts` gerçekten ISIRIYOR mu, yoksa yeşil bir
süs mü? Her mutasyon karnenin BİR yasasını bozar ve kendi testini KIRMALIDIR.
Kırmazsa yasa ya iki yerde yazılıdır ya da iddia yanlış bloğu eşleştiriyordur.

KONTROL: yasayı bozmayan (yalnız yorum) bir değişiklik YEŞİL kalmalı — yoksa
süit metne değil şekle bakıyor demektir.

Koşum:  python3 tools/nobet/gunluk_karne_mutasyon.py
Karne:  tools/nobet/gunluk-karne-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEF = KOK / "tools/prod-yaz/gunluk-karne.js"
SUIT = "tests/ops/gunluk-karne.test.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, bozulan yasa, eski, yeni)
MUTASYONLAR = [
    (
        "M1 · payda yoksa '%0' yaz (ölçülemeyeni sayı gibi göster)",
        "YASA-1",
        "if (!r.denominator) return `PAYDA YOK (n=0)${r.note ? ' — ' + r.note : ''}`;",
        "if (!r.denominator) return `%0`;",
    ),
    (
        "M2 · eşik altında da oranı bas (n=3'ten hüküm çıkar)",
        "YASA-1 · eşik",
        "  if (esik && r.denominator < esik) {",
        "  if (false && esik && r.denominator < esik) {",
    ),
    (
        "M3 · her sayaç sıfırken ARIZA deme (boş sonucu cevap say)",
        "YASA-2",
        "  return (\n    (h.base || 0) === 0 &&",
        "  return (\n    false &&\n    (h.base || 0) === 0 &&",
    ),
    (
        "M4 · hediye aboneleri ödeyenden düşme (hediyeyi gelir say)",
        "YASA-3",
        "'  (ödeyenden DÜŞÜLDÜ)'",
        "''",
    ),
    (
        "M5 · sayıyı kaynaksız bas (iddiayı ölçüm gibi göster)",
        "KAYNAK",
        "  return `  ${e} ${deger}\\n${' '.repeat(33)}kaynak: ${kaynak}`;",
        "  return `  ${e} ${deger}`;",
    ),
    (
        "M6 · payda kirliliği tavanı aşılınca sus",
        "KİRLİLİK",
        "⚠ TAVAN AŞILDI",
        "(tavan yok)",
    ),
    (
        "M7 · kolondan sonra doğan canlılıksız satırı tarih artığı say",
        "KIRIK YAZMA YOLU",
        "yazma yolu kırık",
        "tarih artığı",
    ),
    (
        "M8 · bilinmeyen sayıyı 0 gibi göster",
        "YASA-1 · YOK",
        "function sayi(n) {\n  if (n === null || n === undefined || Number.isNaN(n)) return 'YOK';",
        "function sayi(n) {\n  if (n === null || n === undefined || Number.isNaN(n)) return '0';",
    ),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir (hiçbir yasa bozulmaz)",
    "// HİÇBİR ŞEY YAZMAZ. `ALLOW_WRITE` diye bir dalı yoktur.",
    "// HİÇBİR ŞEY YAZMAZ. (kontrol mutasyonu — yalnız bu yorum değişti)",
)


def main() -> None:
    ham = HEDEF.read_text(encoding="utf-8")
    yedek = HEDEF.with_suffix(".js.MUT.YEDEK")
    shutil.copy2(HEDEF, yedek)
    karne: list[str] = []
    try:
        for ad, yasa, eski, yeni in MUTASYONLAR:
            if ham.count(eski) != 1:
                karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez) · yasa {yasa}")
                print(karne[-1], flush=True)
                continue
            HEDEF.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            HEDEF.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "KIRMIZI" else "❌"
            karne.append(f"{isaret} {ad} [{yasa}] → {hukum} · {kanit}")
            print(karne[-1], flush=True)

        ad, eski, yeni = KONTROL
        assert ham.count(eski) == 1, "kontrol çapası"
        HEDEF.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
        hukum, kanit = kos()
        HEDEF.write_text(ham, encoding="utf-8")
        isaret = "✅" if hukum == "YEŞİL" else "❌"
        karne.append(f"{isaret} {ad} → {hukum} · {kanit}")
        print(karne[-1], flush=True)
    finally:
        shutil.copy2(yedek, HEDEF)
        yedek.unlink()
        assert HEDEF.read_text(encoding="utf-8") == ham, "GERİ ALINAMADI"

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"\nKARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print(ozet)
    (KOK / "tools/nobet/gunluk-karne-mutasyon-karnesi.txt").write_text(
        "GÜNLÜK SKOR KARNESİ — MUTASYON KARNESİ (2026-09-17 · hüküm 21.274)\n"
        "Hedef: tools/prod-yaz/gunluk-karne.js · Süit: " + SUIT + "\n"
        "Her mutasyon karnenin BİR yasasını bozar ve kendi testini kırmalıdır.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/gunluk-karne-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
