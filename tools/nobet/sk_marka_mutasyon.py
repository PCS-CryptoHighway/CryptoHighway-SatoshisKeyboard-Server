#!/usr/bin/env python3
"""SK MARKA NÖBETİ · MUTASYON SINAVI (2026-09-30, KARAR 22 + 24)

Soru: `sk_marka_guard` ısırıyor mu? Her mutasyon tek bir dosyada tek bir
satırı bozar, nöbeti koşar, dosyayı geri koyar. KIRMIZI beklenir; YEŞİL
kalan mutasyon nöbetin göremediği bir yolu gösterir.

  M1 EN `nasil`e çıplak cüzdan adı (Phantom)                 → K1
  M2 TR `dengeler`e mobil cüzdan adı (Jupiter Mobile'da)      → K1
  M3 kararRef'e eski başlık ("Presentation prototype")        → K1 (prototype)
  M4 ürün satırına ücret ödeyici adı (Kora)                   → K1 (urun da taranır)
  M5 korunan lisans ifadesi metinden kaybolur                 → K2 bayat istisna
  M6 istisna çıplak ada genişler ("Jupiter")                  → K3
  M7 motor büyük/küçük harf duyarsız olur (TR "kora döner")   → K5 sabit nokta
  M8 çıkarıcı sözlüğü atlar (EN üretimi)                      → sk_icerik_guard İ1

KONTROL (YEŞİL kalmalı): K0 TR'ye ikinci bir küçük harfli "kora" (kor = ateş) eklenir ·
  K1 motorda yalnız yorum değişir.

Koşum:  python3 tools/nobet/sk_marka_mutasyon.py
Karne:  tools/nobet/sk-marka-mutasyon-karnesi.txt
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = Path(__file__).resolve().parent / "sk-marka-mutasyon-karnesi.txt"
MARKA = ["python3", "tools/nobet/sk_marka_guard.py"]
ICERIK = ["python3", "tools/nobet/sk_icerik_guard.py"]

# (ad, nöbet, dosya, eski, yeni, beklenen)
MUTASYONLAR = [
    ("M1 · EN nasil: çıplak cüzdan adı", MARKA,
     "src/content/sk/info/bar.icerik.json",
     "appear within seconds, in your browser extension wallet too.",
     "appear within seconds, in Phantom too.", "KIRMIZI"),
    ("M2 · TR dengeler: mobil cüzdan adı", MARKA,
     "src/content/sk/info-tr/gift.icerik.tr.json",
     "yalnız mobil cüzdanda çalışır.",
     "yalnız Jupiter Mobile'da çalışır.", "KIRMIZI"),
    ("M3 · kararRef: eski başlık geri gelir", MARKA,
     "src/content/sk/info/landing.icerik.json",
     "\"kararRef\": \"Design doc · First presentation\"",
     "\"kararRef\": \"Design doc · Presentation prototype\"", "KIRMIZI"),
    ("M4 · urun: ücret ödeyici adı", MARKA,
     "src/content/sk/info/forge.icerik.json",
     "\"urun\": \"Metaplex Core NFT on Solana; the network-fee payer pays the network fee.\"",
     "\"urun\": \"Metaplex Core NFT on Solana; Kora pays the network fee.\"", "KIRMIZI"),
    ("M5 · korunan lisans ifadesi kaybolur", MARKA,
     "src/content/sk/info/arcade.icerik.json",
     "\"Jupiter’s license bans promoting gambling;",
     "\"The license bans promoting gambling;", "KIRMIZI"),
    ("M6 · istisna çıplak ada genişler", MARKA,
     "src/content/sk/marka/sozluk.json",
     "\"Jupiter’s license\"",
     "\"Jupiter\"", "KIRMIZI"),
    ("M7 · motor harf duyarsız (i bayrağı)", MARKA,
     "tools/sk-icerik/marka.mjs",
     "new RegExp(p, 'gu')",
     "new RegExp(p, 'giu')", "KIRMIZI"),
    ("M8 · çıkarıcı sözlüğü atlar", ICERIK,
     "tools/sk-icerik/cikar.mjs",
     "const markalanan = katalogMarkala(katalog, 'en');",
     "const markalanan = 0;", "KIRMIZI"),
    ("K0 · KONTROL: TR küçük harfli 'kora' (kor = ateş) ad sayılmaz", MARKA,
     "src/content/sk/info-tr/trial.icerik.tr.json",
     "her deneme klavyesi kora döner.",
     "her deneme klavyesi kora döner; kora dönen klavye kuşanılmaz.", "YEŞİL"),
    ("K1 · KONTROL: motorda yalnız yorum", MARKA,
     "tools/sk-icerik/marka.mjs",
     " * SK MARKA SÖZLÜĞÜ",
     " * SK MARKA SÖZLÜĞÜ (kontrol)", "YEŞİL"),
]


def kos(komut: list[str]) -> tuple[str, str]:
    r = subprocess.run(komut, cwd=KOK, capture_output=True, text=True)
    son = (r.stdout.strip().splitlines() or ["(çıktı yok)"])
    ilk_ihlal = next((l.strip() for l in son if l.strip().startswith("✕")), son[-1].strip())
    if r.returncode == 2:
        return "ÖLÇÜLEMEDİ", ilk_ihlal
    return ("KIRMIZI" if r.returncode == 1 else "YEŞİL"), ilk_ihlal


def main() -> int:
    satirlar = []
    temel, _ = kos(MARKA)
    temel2, _ = kos(ICERIK)
    if temel != "YEŞİL" or temel2 != "YEŞİL":
        print(f"🔴 temel kırmızı (marka {temel} · içerik {temel2}) — sınav anlamsız")
        return 2
    kotu = 0
    for ad, komut, dosya, eski, yeni, beklenen in MUTASYONLAR:
        yol = KOK / dosya
        asil = yol.read_text(encoding="utf-8")
        if asil.count(eski) != 1:
            satirlar.append(f"✕ {ad}: çapa {asil.count(eski)} kez bulundu (1 bekleniyordu) — ÖLÇÜLEMEDİ")
            kotu += 1
            continue
        try:
            yol.write_text(asil.replace(eski, yeni), encoding="utf-8")
            sonuc, neden = kos(komut)
        finally:
            yol.write_text(asil, encoding="utf-8")
        ok = sonuc == beklenen
        kotu += 0 if ok else 1
        satirlar.append(f"{'✓' if ok else '✕'} {ad}: {sonuc} (beklenen {beklenen}) · {neden[:110]}")
    son, _ = kos(MARKA)
    satirlar.append(f"geri koyma sonrası nöbet: {son}")
    if son != "YEŞİL":
        kotu += 1
    ozet = f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} beklendiği gibi"
    metin = "SK MARKA MUTASYON KARNESİ\n" + "\n".join(satirlar) + f"\n{ozet}\n"
    KARNE.write_text(metin, encoding="utf-8")
    print(metin)
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
