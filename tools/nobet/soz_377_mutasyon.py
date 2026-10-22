"""SÖZ 377 NÖBETİ · SERVER · MUTASYON SINAVI (Blok 377, 2026-10-22 · DERSLER KARAR 118 a, b + ek m · 96 · 104 a · 105 e)
Hukuki metin ya da ASC abonelik TR metni eski söze («ekipman» · «eşit seviye kurban» · «temel» · küçük «master»)
dönerse ya da EN eşi değişirse nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır (kırılan testin adı denetlenir).
  M1  feragat TR abonelik «teçhizat» → «ekipman»                  → H1
  M2  feragat TR reforge «aynı seviye feda» → «eşit seviye kurban» → H2
  M3  kullanım koşulları TR §5 «teçhizat» → «ekipman»             → H3
  M4  feragat TR başka maddeye «ekipman» (çapa dışı)              → H4
  M5  gizlilik TR'ye «kurban» (tarama kapsamı)                    → H4
  M6  feragat EN «equipment» → «gear» (EN değişmez)               → H1
  M7  koşullar EN «equipment» → «gear»                            → H3
  M8  ASC premium «taban» → «temel»                               → A1
  M9  ASC pro «Master» → «master»                                 → A1
  M10 ASC basic'e «ekipman» (çapa dışı satır)                     → A2
  M11 ASC basic 56 karakter (Apple sınırı)                        → A2
  M12 onaylı satır deftere döner (ters kural, onay 78)            → D1
  M13 defterde fazla satır                                        → D1
  M14 basic yine «döküm parşömeni» (onay 78 §D-1)                 → A1
  M15 TR açıklamada «parşömen»                                    → A2
KONTROL: yeşil KALMALI — K1 yorumda «ekipman» · K2 TR dizede «kurbağa» (ayrı sözcük).
Koşum:  DATABASE_URL=<…_test> REDIS_URL=<kendi Redis'in> python3 tools/nobet/soz_377_mutasyon.py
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
TEST = "tests/sk/soz-377.test.ts"
FERAGAT = F("src/features/app/disclaimer.config.ts")
HUKUK = F("src/features/app/legal.route.ts")
ASC = F("scripts/asc-abonelik-tr-metni.ts")

# (ad, dosya, eski, yeni, kırılması beklenen test adı deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 feragat TR teçhizat → ekipman", FERAGAT, "— Gold, teçhizat ve eşyalar;", "— Gold, ekipman ve eşyalar;", r"H1 çapa"),
    ("M2 feragat TR feda → eşit seviye kurban", FERAGAT,
     "(aynı seviye feda + 5 Boost Scroll)", "(eşit seviye kurban + 5 Boost Scroll)", r"H2 çapa"),
    ("M3 koşullar TR teçhizat → ekipman", HUKUK, "oyun-içi Gold, teçhizat ve eşya gibi", "oyun-içi Gold, ekipman ve eşya gibi", r"H3 çapa"),
    ("M4 feragat TR başka maddeye ekipman", FERAGAT,
     "Yalnızca oyunun içinde kullanılır (Quantum Reforge", "Yalnızca oyunun içinde ekipmanla kullanılır (Quantum Reforge", r"H4 tarama"),
    ("M5 gizlilik TR'ye kurban", HUKUK, "Bu Gizlilik Politikası, ${COMPANY_DISPLAY_NAME}", "Bu kurban Gizlilik Politikası, ${COMPANY_DISPLAY_NAME}", r"H4 tarama"),
    ("M6 feragat EN equipment → gear", FERAGAT,
     "content — Gold, equipment and items — some", "content — Gold, gear and items — some", r"H1 çapa"),
    ("M7 koşullar EN equipment → gear", HUKUK, "such as Gold, equipment, and items", "such as Gold, gear, and items", r"H3 çapa"),
    ("M8 ASC premium taban → temel", ASC, "'Aylık Gold ve tüm taban teçhizat seti.'", "'Aylık Gold ve tüm temel teçhizat seti.'", r"A1 çapa"),
    ("M9 ASC pro Master → master", ASC, "'Aylık Gold, Paragon teçhizat ve iki Master.'", "'Aylık Gold, Paragon teçhizat ve iki master.'", r"A1 çapa"),
    ("M10 ASC basic'e ekipman", ASC,
     "'Aylık Gold, Boost ve Copy Scroll, başlangıç eşyası.'", "'Aylık Gold, Boost ve Copy Scroll, başlangıç ekipmanı.'", r"A2 tarama"),
    ("M11 ASC basic 56 karakter", ASC,
     "'Aylık Gold, Boost ve Copy Scroll, başlangıç eşyası.'", "'Aylık Gold, Boost ve Copy Scroll, başlangıç eşyası. Heyy'", r"A2 tarama"),
    ("M12 onaylı satır deftere döner (ters kural)", F("tools/nobet/soz377-onaysiz-tr.txt"),
     "defter boş; soz-377 D1 ONAYLI ters kural (satır dönerse 🔴).\n",
     "defter boş; soz-377 D1 ONAYLI ters kural (satır dönerse 🔴).\nlegal.route.ts TERMS_TR 5. kosullar.5\n", r"D1 defter"),
    ("M13 defterde fazla satır", F("tools/nobet/soz377-onaysiz-tr.txt"),
     "defter boş; soz-377 D1 ONAYLI ters kural (satır dönerse 🔴).\n",
     "defter boş; soz-377 D1 ONAYLI ters kural (satır dönerse 🔴).\nmut.fazla\n", r"D1 defter"),
    ("M14 basic yine «döküm parşömeni» (§D-1)", ASC,
     "'Aylık Gold, Boost ve Copy Scroll, başlangıç eşyası.'", "'Aylık Gold, döküm parşömeni ve başlangıç eşyası.'", r"A1 çapa"),
    ("M15 ultimate'a «parşömen» (A2 tarama)", ASC,
     "'Final: aylık Gold, her eşya, her Master.'", "'Final: aylık Gold, her eşya, her parşömen.'", r"A2 tarama"),
    ("K1 KONTROL yorumda ekipman", FERAGAT,
     "export const DEFAULT_DISCLAIMERS_TR: DisclaimerPayload = {",
     "// eski söz: ekipman\nexport const DEFAULT_DISCLAIMERS_TR: DisclaimerPayload = {", None),
    ("K2 KONTROL TR dizede kurbağa", FERAGAT,
     "Yalnızca oyunun içinde kullanılır (Quantum Reforge", "Yalnızca oyunun içinde kullanılır, kurbağa gibi (Quantum Reforge", None),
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
