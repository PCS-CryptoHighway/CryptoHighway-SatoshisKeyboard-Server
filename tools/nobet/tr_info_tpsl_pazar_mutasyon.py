#!/usr/bin/env python3
"""TR ⓘ TP/SL · ARENA YATIRILAN · PAZAR · PAKET TANITIMI — MUTASYON SINAVI (2026-10-08 · Blok 101)

Soru: `tests/sk/tr-info-tpsl-pazar.test.ts` gerçekten ısırıyor mu?
Her mutasyon bu dilimde düzeltilen bir cümleyi (ya da kataloğu) eski/bozuk
hâline döndürür ve KENDİ yasasını (T1…B2) kırmızı yakmalıdır; başka yasanın
kırmızısı sayılmaz.

KONTROL: yalnız bir JSON değerinin boşluksuz eşi (anlam aynı) — yeşil kalmalı.

Koşum:  python3 tools/nobet/tr_info_tpsl_pazar_mutasyon.py
        (test ortamı çağırandan: DATABASE_URL `_test` ile biten bir DB; saf test, DB'ye yazmaz)
Karne:  tools/nobet/tr-info-tpsl-pazar-mutasyon-karnesi.txt
"""
from __future__ import annotations

import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SUIT = "tests/sk/tr-info-tpsl-pazar.test.ts"
SK = "src/content/sk"
I = f"{SK}/info-tr"
K = f"{SK}/kaynak-izi/kayit.json"


def kos() -> tuple[str, set[str], str]:
    r = subprocess.run(
        ["node", "./node_modules/jest/bin/jest.js", "--verbose", SUIT],
        cwd=KOK, capture_output=True, text=True,
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", set(), c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    kirmizi = {l.split("✕", 1)[1].strip().split(":", 1)[0] for l in c.splitlines() if "✕" in l}
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), kirmizi, satir


# (ad, beklenen yasa, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1 · terminal ⓘ zarar durdur → Stop-loss", "T1", f"{I}/terminal.icerik.tr.json",
     "Zarar durdur, fiyat aleyhine seviyene gelince kapatır.", "Stop-loss, fiyat aleyhine seviyene gelince kapatır."),
    ("M2 · overlay ⓘ KÂR AL → KAR AL (şapkasız)", "T1", f"{I}/overlay.icerik.tr.json",
     "Kart kapanışı adlandırır: KÂR AL,", "Kart kapanışı adlandırır: KAR AL,"),
    ("M3 · kaynak izi balonu izleyen stop → Trailing stop", "T1", K,
     '"tr": "İzleyen stop en iyi fiyatı', '"tr": "Trailing stop en iyi fiyatı'),
    ("M4 · kaynak izi balonu 'izleyen stop yok' → 'trailing yok'", "T1", K,
     "TP/SL; izleyen stop yok", "TP/SL; trailing yok"),
    ("M5 · terminal ⓘ kâr al → TP (kısaltma cümlede)", "T3", f"{I}/terminal.icerik.tr.json",
     "Kâr al long'da fiyatın üstünde", "TP long'da fiyatın üstünde"),
    ("M6 · terminal ⓘ kâr al → hedef (EN take-profit karşılığı adsız)", "T2", f"{I}/terminal.icerik.tr.json",
     "Kâr al, fiyat hedefine ulaşınca kapatır.", "Hedef, fiyat hedefine ulaşınca kapatır."),
    ("M7 · arena düello 'aynı $1.000 bakiye' geri", "A1", f"{I}/arena.icerik.tr.json",
     "Aynı piyasa, aynı yatırılan $1.000:", "Aynı piyasa, aynı $1.000 bakiye:"),
    ("M8 · arena ⓘ 'aynı sanal bakiyeyle' geri", "A1", f"{I}/arena.icerik.tr.json",
     "aynı piyasayı aynı yatırılanla oynar: maç başında ortak bakiyenden yatırılan",
     "aynı piyasayı aynı sanal bakiyeyle oynar: maç başında ortak bakiyenden alınan"),
    ("M9 · düello sonu 'Yatırılan' silinir", "A2", f"{I}/arena.icerik.tr.json",
     "Yatırılan $1.000 düello başında", "$1.000 düello başında"),
    ("M10 · bar ⓘ '$1.000'ı buradan yatırır' → 'alır'", "A2", f"{I}/bar.icerik.tr.json",
     "$1.000'ı buradan yatırır", "$1.000'ını buradan alır"),
    ("M11 · ajan sözlüğü düello 'piyasa ve bakiyede' geri", "A2", f"{SK}/i18n/tr/ajan.json",
     "Düello aynı piyasada ve aynı yatırılanla", "Düello aynı piyasa ve bakiyede"),
    ("M12 · craft ⓘ pazar → pazar yeri", "P1", f"{I}/craft.icerik.tr.json",
     "reforge, pazar, KEYS ilanı", "reforge, pazar yeri, KEYS ilanı"),
    ("M13 · ch ⓘ 'pazara (TEKLİFLER)' → 'oyuncu pazarına'", "P1", f"{I}/ch.icerik.tr.json",
     "Mağaza pazara (TEKLİFLER)", "Mağaza oyuncu pazarına (TEKLİFLER)"),
    ("M14 · perps ⓘ piyasa → pazar (işlem piyasası)", "P2", f"{I}/perps.icerik.tr.json",
     "Her satır piyasa, yön", "Her satır pazar, yön"),
    ("M15 · kaynak izi dış NFT platformu → pazar", "P2", K,
     "bu platformların desteği", "bu pazarların desteği"),
    ("M16 · ch ⓘ eşya fiyatı 'pazardaki' → 'oyuncu piyasasındaki'", "P3", f"{I}/ch.icerik.tr.json",
     "eşya ve pazardaki fiyatı", "eşya ve oyuncu piyasasındaki fiyatı"),
    ("M17 · kaynak izi 'Pazar:' → 'Eşya piyasası:'", "P3", K,
     '"tr": "Pazar: emirler 10 dk', '"tr": "Eşya piyasası: emirler 10 dk'),
    ("M18 · EN i18n Scroll Pack tanıtımı katalogdan sapar", "B1", f"{SK}/i18n/en/paket.json",
     '"blurb.scroll": "Quantum Reforge materials:', '"blurb.scroll": "Forge materials:'),
    ("M19 · katalog (PACKS) tanıtımı i18n'den sapar", "B1", "src/features/sk-klavye/packs.rules.ts",
     "blurb: 'Keycaps, animations, badges, frames and profile pictures.',",
     "blurb: 'Keycaps, animations and badges.',"),
    ("M20 · TR Scroll Pack tanıtımı EN'in kopyası", "B2", f"{SK}/i18n/tr/paket.json",
     '"blurb.scroll": "Quantum Reforge malzemeleri: Copy Scroll ve Boost Scroll."',
     '"blurb.scroll": "Quantum Reforge materials: Copy Scrolls and Boost Scrolls."'),
    ("M21 · TR Cosmetic Pack tanıtımı onaylı ⓘ tür listesinden sapar (Blok 113: kuyruk eşitliği)", "B2", f"{SK}/i18n/tr/paket.json",
     '"blurb.cosmetic": "Tuş kapakları, animasyonlar,', '"blurb.cosmetic": "Tuş kapakları, animasyon,'),
    # Blok 491 · KARAR 78: EN ⓘ / i18n küçük "marketplace" (onay 144 öncesi baytlar geri)
    ("M22 · craft EN ⓘ Marketplace → marketplace (491 öncesi)", "P4", f"{SK}/info/craft.icerik.json",
     "reforge after Paragon, Marketplace, KEYS listing", "reforge after Paragon, marketplace, KEYS listing"),
    ("M23 · transparency EN ⓘ Marketplace → marketplace (491 öncesi)", "P4", f"{SK}/info/transparency.icerik.json",
     "plus Marketplace commissions", "plus marketplace commissions"),
    ("M24 · EN i18n cümle içi küçük marketplace (ⓘ dışı EN de taranır)", "P4", f"{SK}/i18n/en/ajan.json",
     '"herPiyasa": "every market"', '"herPiyasa": "every marketplace"'),
]

KONTROL = ("KONTROL · ⓘ cümlesi anlamı aynı yeniden yazılır (yatır… korunur)", f"{I}/arena.icerik.tr.json",
           "Yatırılan $1.000 düello başında ortak bakiyenden çıkar",
           "Yatırılan $1.000, düello başında ortak bakiyenden çıkar")


def uygula(dosya: str, eski: str, yeni: str) -> tuple[Path, str] | None:
    yol = KOK / dosya
    ham = yol.read_text(encoding="utf-8")
    if ham.count(eski) != 1:
        return None
    yol.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
    return yol, ham


def main() -> None:
    karne: list[str] = []
    for ad, yasa, dosya, eski, yeni in MUTASYONLAR:
        u = uygula(dosya, eski, yeni)
        if u is None:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI · yasa {yasa}")
            print(karne[-1], flush=True)
            continue
        try:
            hukum, kirmizi, kanit = kos()
        finally:
            u[0].write_text(u[1], encoding="utf-8")
        isirdi = hukum == "KIRMIZI" and yasa in kirmizi
        karne.append(f"{'✅' if isirdi else '❌'} {ad} [{yasa}] → {hukum} {sorted(kirmizi)} · {kanit}")
        print(karne[-1], flush=True)

    ad, dosya, eski, yeni = KONTROL
    u = uygula(dosya, eski, yeni)
    if u is None:
        karne.append(f"❌ {ad} → ÇAPA BULUNAMADI")
    else:
        try:
            hukum, kirmizi, kanit = kos()
        finally:
            u[0].write_text(u[1], encoding="utf-8")
        karne.append(f"{'✅' if hukum == 'YEŞİL' else '❌'} {ad} → {hukum} · {kanit}")
    print(karne[-1], flush=True)

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"KARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print("\n" + ozet)
    (KOK / "tools/nobet/tr-info-tpsl-pazar-mutasyon-karnesi.txt").write_text(
        "TR ⓘ TP/SL · ARENA YATIRILAN · PAZAR · PAKET TANITIMI — MUTASYON KARNESİ (2026-10-08 · Blok 101 · P4 Blok 491)\n"
        f"Süit: {SUIT}\n\n" + "\n".join(karne) + "\n\n" + ozet + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
