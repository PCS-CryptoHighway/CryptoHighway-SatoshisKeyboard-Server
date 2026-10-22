"""FEDA + VURUŞ ROL NÖBETİ · SERVER · MUTASYON SINAVI (Blok 276, 2026-10-15 · DERSLER KARAR 96 + 98)
iOS 266'nın Server aynası. «kurban» ya da sayı birimi «tık» Server dizelerine geri dönerse, ayna
satırı eskiye dönerse, istisna ölürse ya da tarama daralırsa nöbet bunu SÖYLEMELİ.
Her mutasyon KENDİ testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).
  M1  proving.correction.rate TR «feda» → «kurban»               → V1 proving
  M2  lfa.rank.above.line TR «VURUŞ ÖNDE» → «TIK ÖNDE»           → V1 lfa
  M3  künye garanti yolu TR «feda» → «kurban»                     → V2
  M4  LFA kulvar ölçer TR «vuruş» → «tık»                         → V3
  M5  Copy Scroll betik açıklaması «Feda» → «Kurban»              → V2
  M6  büyük harf: künye garanti-yok TR «Kurbanla …»               → V2
  M7  başka TR satırına sayı birimi «TIK»                         → V3
  M8  iç not istisnası ölür (gerekçe «kurban» kaybeder)           → V4
  M9  tarama src/content'e daralır (vakum)                        → V4
  M10 künye garanti «aynı basamakta» → «eşit basamakta» (onay 20) → V1 künye
KONTROL: yeşil KALMALI — K1 yorumda «kurban» (yorum taranmaz) · K2 TR dizede «tıklar» (ayrı sözcük).
Koşum:  DATABASE_URL=<…_test> REDIS_URL=<kendi Redis'in> python3 tools/nobet/feda_vurus_276_mutasyon.py
Ortam:  `.env.test` OKUNMAZ; jest süreç ortamını kullanır (test DB kilidi `_test` adı ister).
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
TEST = "tests/sk/feda-vurus-276.test.ts"
DENEME = F("src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts")
KULVAR = F("src/content/paralel-kulvar/paralel-kulvar.icerik.ts")
KUNYE = F("src/features/items/kunye/kunye.katalog.ts")
BETIK = F("src/scripts/migrate-items.ts")
RAF = F("src/features/user/item/kanit-raflari.katalog.ts")
NOBET = F(TEST)

# (ad, dosya, eski, yeni, kırılması beklenen test adı deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 proving feda → kurban", DENEME,
     "Aynı parça aynı seviye bir feda ve %2$d boost scroll",
     "Aynı parça aynı seviye bir kurban ve %2$d boost scroll", r"V1 çapa: proving"),
    ("M2 lfa VURUŞ → TIK", KULVAR,
     "'ÜSTÜNDEKİ · %1$@ · %2$d VURUŞ ÖNDE'", "'ÜSTÜNDEKİ · %1$@ · %2$d TIK ÖNDE'", r"V1 çapa: lfa"),
    ("M3 künye garanti feda → kurban", KUNYE,
     "aynı basamakta bir feda + {boost}", "aynı basamakta bir kurban + {boost}", r"V2"),
    ("M4 kulvar ölçer vuruş → tık", KULVAR,
     "'Bu dönemde inen çiğ vuruş sayısı.", "'Bu dönemde inen çiğ tık sayısı.", r"V3"),
    ("M5 Copy Scroll betiği Feda → Kurban", BETIK,
     "'Feda yerine kullanılır.", "'Kurban yerine kullanılır.", r"V2"),
    ("M10 künye garanti «aynı» → «eşit» (onay 20 #17)", KUNYE,
     "aynı basamakta bir feda + {boost}", "eşit basamakta bir feda + {boost}", r"V1 çapa: künye"),
    ("M6 büyük harf Kurbanla", KUNYE,
     "garantiYokTR: 'Yasal azamiyle bu basamakta %100 yolu yok.'",
     "garantiYokTR: 'Kurbanla bile bu basamakta %100 yolu yok.'", r"V2"),
    ("M7 başka satıra TIK", KULVAR,
     "trMetin: 'ÖDÜL ARALIĞINA %d SIRA'", "trMetin: 'ÖDÜL ARALIĞINA %d TIK'", r"V3"),
    ("M8 iç not istisnası ölür", RAF,
     "on eşit-seviye kurban ve sunucuda", "on eşit-seviye feda ve sunucuda", r"V4"),
    ("M9 tarama src/content'e daralır", NOBET,
     "...dosyalar(SRC, '.ts').flatMap(tsDizeleri),",
     "...dosyalar(join(SRC, 'content'), '.ts').flatMap(tsDizeleri),", r"V4"),
    ("K1 KONTROL yorumda kurban", KUNYE,
     "/** Deterministik yol — ", "/** Deterministik yol (eski söz: kurban) — ", None),
    ("K2 KONTROL TR dizede tıklar", KUNYE,
     "garantiYokTR: 'Yasal azamiyle bu basamakta %100 yolu yok.'",
     "garantiYokTR: 'Yasal azamiyle bu basamakta %100 yolu yok; tuşlar tıklar.'", None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos() -> tuple[int, str]:
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", TEST, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(),
    )
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith("✕")]


def calis() -> int:
    rc, c = kos()
    if rc != 0:
        print(f"🔴 taban kırmızı — mutasyon anlamsız\n{c[-800:]}")
        return 1
    kotu = 0
    for ad, yol, eski, yeni, desen in MUTASYONLAR:
        ham = yol.read_text(encoding="utf-8")
        once = sha(yol)
        if ham.count(eski) != 1:
            print(f"⚪ {ad}: çapa {ham.count(eski)} kez — mutasyon kurulamadı")
            kotu += 1
            continue
        try:
            yol.write_text(ham.replace(eski, yeni), encoding="utf-8")
            rc, cikti = kos()
        finally:
            yol.write_text(ham, encoding="utf-8")
        assert sha(yol) == once, f"geri konmadı: {yol}"
        if desen is None:
            ok = rc == 0
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad} {'' if ok else kirilan(cikti)[:3]}")
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}")
        kotu += 0 if ok else 1
    rc, _ = kos()
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc == 0 else '🔴'}")
    return 1 if kotu or rc else 0


if __name__ == "__main__":
    sys.exit(calis())
