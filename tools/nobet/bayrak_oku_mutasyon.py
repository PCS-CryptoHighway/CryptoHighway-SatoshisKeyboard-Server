#!/usr/bin/env python3
"""FAZ BAYRAKLARI OKUYUCUSU — MUTASYON SINAVI (2026-09-17 · hüküm 21.279)

Soru: `tests/ops/bayrak-oku.test.ts` ısırıyor mu?
Her mutasyon bir SINIFI eritir — ve sınıf eridiğinde okuyan kişi yanlış
eylem yapar. En önemlisi M1: "doğmamış" bayrağı "kapalı" sayar. O ayrım
bu deponun kayıtlı dersidir (FIGHTARENA tam bir dikey dilimdi ve satırı hiç
doğmadığı için evrensel olarak karanlıktı — bu bir karar değil bir unutmaydı).

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  python3 tools/nobet/bayrak_oku_mutasyon.py
Karne:  tools/nobet/bayrak-oku-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEF = KOK / "tools/prod-yaz/bayrak-oku.js"
SUIT = "tests/ops/bayrak-oku.test.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


MUTASYONLAR = [
    (
        "M1 · DOĞMAMIŞ bayrağı KAPALI say (unutmayı karar gibi göster)",
        "YASA-1 · doğmamış ≠ kapalı",
        "    if (!s) continue; // doğmamış — yukarıda sayıldı",
        "    if (!s) { kapali.push(k); continue; }",
    ),
    (
        "M2 · rollout'u yok say (kısmi açılışı 'açık' göster)",
        "YASA-2 · kısmi ≠ açık",
        "    else if (Number(s.rolloutPercent) < 100) kismi.push(k);",
        "    else if (false) kismi.push(k);",
    ),
    (
        "M3 · sözlükte olmayan bayrağı yut",
        "YASA-3 · sözlüksüz görünür",
        "  const sozluksuz = satirlar.filter(s => !seed.has(s.key)).map(s => s.key);",
        "  const sozluksuz = [];",
    ),
    (
        "M4 · vakum kapısını sök (boş seed 'ölçüldü' sayılsın)",
        "YASA-4 · vakum arızadır",
        "  return !Array.isArray(seedAnahtarlari) || seedAnahtarlari.length === 0;",
        "  return false;",
    ),
    (
        "M5 · DOĞMAMIŞ sınıfını 'kapalı' diye adlandır (ad yanlışsa eylem yanlış)",
        "ADLANDIRMA",
        "— karar değil UNUTMA",
        "— kapalı sayılır",
    ),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir",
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
        if ham.count(eski) != 1:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez)")
        else:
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
    (KOK / "tools/nobet/bayrak-oku-mutasyon-karnesi.txt").write_text(
        "FAZ BAYRAKLARI OKUYUCUSU — MUTASYON KARNESİ (2026-09-17 · hüküm 21.279)\n"
        "Hedef: tools/prod-yaz/bayrak-oku.js · Süit: " + SUIT + "\n"
        "M1 'doğmamış'ı 'kapalı' sayar — bu deponun en pahalı sınıf karışıklığı.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/bayrak-oku-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
