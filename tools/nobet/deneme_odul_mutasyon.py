"""DENEME BİTTİ ANAHTARI + TAHTA SATIRI ÖDÜLÜ — MUTASYON SINAVI (2026-10-08 · Blok 87)

Soru: `tests/sk/manip-kapanis-anahtari.test.ts` ve `tests/sk/sk-kesim.test.ts`
ısırıyor mu? Her mutasyon eski hâli ya da yakın bir yanlışı geri getirir:
m3'te kapanış sebebi eksik / küçük harf / başka söz; tahta satırı ödülsüz,
başka kulvarın havuzundan, kaymış sırayla ya da sıfır.

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum (test ortamı süreçte: DATABASE_URL `_test`, REDIS_URL kendi Redis'in):
  python3 tools/nobet/deneme_odul_mutasyon.py
Karne:  tools/nobet/deneme-odul-mutasyon-karnesi.txt
"""
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = "src/features/sk-kesim/kesim.service.ts"
EN = "src/content/sk/i18n/en/m3.json"
TR = "src/content/sk/i18n/tr/m3.json"
MANIFEST = "src/content/sk/index.json"
SUITLER = ["tests/sk/manip-kapanis-anahtari.test.ts", "tests/sk/sk-kesim.test.ts"]
KARNE = KOK / "tools/nobet/deneme-odul-mutasyon-karnesi.txt"
SATIR = "you: s.userId === uid, reward: kulvarOnizleme(lane, s.rank) })"

MUTASYONLAR = [
    ("M1 satır ödülsüz (eski hâl)", SERVIS, SATIR, "you: s.userId === uid } as BoardSatiri)", True),
    ("M2 ödül başka kulvarın havuzundan", SERVIS, SATIR, "you: s.userId === uid, reward: kulvarOnizleme('play', s.rank) })", True),
    ("M3 ödül kaymış sırayla", SERVIS, SATIR, "you: s.userId === uid, reward: kulvarOnizleme(lane, s.rank + 1) })", True),
    ("M4 ödül sıfır", SERVIS, SATIR, "you: s.userId === uid, reward: { key: 0, h2o: 0, gold: 0 } })", True),
    ("M5 TR denemeBitti küçük harf", TR, '"piyasa.pozisyon.denemeBitti": "DENEME BİTTİ"', '"piyasa.pozisyon.denemeBitti": "deneme bitti"', True),
    ("M6 TR büyütme yerelsiz (DENEME BITTI)", TR, '"piyasa.pozisyon.denemeBitti": "DENEME BİTTİ"', '"piyasa.pozisyon.denemeBitti": "DENEME BITTI"', True),
    ("M7 EN klavyeKaybedildi başka söz", EN, '"piyasa.pozisyon.klavyeKaybedildi": "KEYBOARD LOST"', '"piyasa.pozisyon.klavyeKaybedildi": "LEGEND LOST"', True),
    ("M8 TR'de anahtar yok", TR, '\n "piyasa.pozisyon.klavyeKaybedildi": "KLAVYE KAYBEDİLDİ",', "", True),
    ("M9 manifest sayımı eski", MANIFEST, '"anahtar": 940,', '"anahtar": 938,', True),
    ("KONTROL yalnız yorum", SERVIS, "/** `reward`: o sıranın kulvar ödülü", "/** `reward` (yorum): o sıranın kulvar ödülü", False),
]


def kos(ts: bool) -> tuple[str, str]:
    # Önce derle: derlenmeyen mutasyon askıda kalır.
    if ts:
        d = subprocess.run(["node", "--max-old-space-size=4096", "./node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.json"],
                           cwd=KOK, capture_output=True, text=True)
        if d.returncode != 0:
            return "DERLENMEDİ", (d.stdout + d.stderr)[-300:].replace("\n", " ")
    r = subprocess.run(["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *SUITLER],
                       cwd=KOK, capture_output=True, text=True)
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "KOŞMADI", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


def main() -> int:
    satirlar, tutan, toplam = [], 0, 0
    for ad, dosya, eski, yeni, kirmizi_beklenir in MUTASYONLAR:
        yol = KOK / dosya
        asil = yol.read_text(encoding="utf8")
        if asil.count(eski) != 1:
            satirlar.append(f"{ad}: ÇAPA YOK ({dosya})")
            toplam += 1
            continue
        try:
            yol.write_text(asil.replace(eski, yeni), encoding="utf8")
            durum, ozet = kos(dosya.endswith(".ts"))
        finally:
            yol.write_text(asil, encoding="utf8")
        toplam += 1
        ok = (durum == "KIRMIZI") if kirmizi_beklenir else (durum == "YEŞİL")
        tutan += ok
        satirlar.append(f"{'TUTTU' if ok else 'KAÇTI'} · {ad}: {durum} · {ozet}")
    satirlar.append(f"SONUÇ {tutan}/{toplam}")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf8")
    print("\n".join(satirlar))
    return 0 if tutan == toplam else 1


if __name__ == "__main__":
    raise SystemExit(main())
