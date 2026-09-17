#!/usr/bin/env python3
"""ABONELİK TR METNİ — MUTASYON SINAVI (2026-09-17 · hüküm 21.277)

Soru: `tests/store/abonelik-tr-metni.test.ts` ısırıyor mu?
Her mutasyon metin kurallarının BİRİNİ bozar ve kendi testini KIRMALIDIR.

En önemlisi M3: metne SAYI sokar. O yasak bir üslup tercihi değil bir
BAYATLAMA KALKANIDIR — ASC metni uygulama içi merdivenden bağımsız
güncellenir ve sayı yazan her satır, merdiven değişince yalanlaşır
(bugün 21.275'te tam bu yoldan 44× bir vaat bulundu).

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  python3 tools/nobet/abonelik_tr_mutasyon.py
Karne:  tools/nobet/abonelik-tr-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEF = KOK / "scripts/asc-abonelik-tr-metni.ts"
SUIT = "tests/store/abonelik-tr-metni.test.ts"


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
        "M1 · açıklama sınırı 55 → 500 (Apple'ın ÖLÇÜLMÜŞ sınırı gevşesin)",
        "YASA-1 · 55 karakter",
        "export const SINIR = { ad: 30, aciklama: 55 } as const;",
        "export const SINIR = { ad: 30, aciklama: 500 } as const;",
    ),
    (
        "M2 · sayı yasağı kalksın (açıklama sayı taşıyabilsin)",
        "YASA-3 · sayı yazılmaz",
        "  if (/\\d/.test(aciklama)) x.push('AÇIKLAMA SAYI TAŞIYOR');",
        "  if (false) x.push('AÇIKLAMA SAYI TAŞIYOR');",
    ),
    (
        "M3 · Ultimate metnine SAYI sok (merdiven değişince yalanlaşsın)",
        "YASA-3 · metnin kendisi",
        "    aciklama: 'Final: aylık Gold, her eşya, her master.',",
        "    aciklama: 'Final: aylık 225.000 Gold, her eşya, her master.',",
    ),
    (
        "M4 · Basic'i tablodan çıkar (bir abonelik kapsamsız kalsın)",
        "YASA-4 · dördü de kapsanır",
        "  'com.cryptohighway.sub.basic': {\n    ad: 'Basic',\n    aciklama: 'Aylık Gold, döküm parşömeni ve başlangıç eşyası.',\n  },\n",
        "",
    ),
    (
        "M5 · boş metin kontrolü kalksın (vakum 'geçti' sayılsın)",
        "VAKUM",
        "  if (!aciklama.trim()) x.push('AÇIKLAMA BOŞ');",
        "  if (false) x.push('AÇIKLAMA BOŞ');",
    ),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir",
    " * HİÇBİR ŞEY YAZMAZ — `ALLOW_WRITE=1` olmadan tek bir PATCH/POST çıkmaz.",
    " * HİÇBİR ŞEY YAZMAZ. (kontrol mutasyonu — yalnız bu yorum değişti)",
)


def main() -> None:
    ham = HEDEF.read_text(encoding="utf-8")
    yedek = HEDEF.with_suffix(".ts.MUT.YEDEK")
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
    (KOK / "tools/nobet/abonelik-tr-mutasyon-karnesi.txt").write_text(
        "ABONELİK TR METNİ — MUTASYON KARNESİ (2026-09-17 · hüküm 21.277)\n"
        "Hedef: scripts/asc-abonelik-tr-metni.ts · Süit: " + SUIT + "\n"
        "M3 metne SAYI sokar — o yasak üslup değil, bayatlama kalkanıdır.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/abonelik-tr-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
