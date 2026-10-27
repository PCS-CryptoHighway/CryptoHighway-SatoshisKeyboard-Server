"""TRAIN 532 · MUTASYON SINAVI (Blok 532, 2026-10-27) — P03 `turYeri` görünür durumu ·
ders kartı `sunucuAcar` · P04 `bolge` görünür durumu + çizim reddi kodu.
Her yeni koşul en az bir mutantla sınanır; mutant KENDİ testini kırmalıdır (kırılan
satırın adı desenle denetlenir). Derlenmeyen mutant ✕ satırı üretmez → KAÇTI sayılır
(sahte «yakalandı» yok). Bütün testler `scripts/test-izole.sh` ile (süreç başına DB).
Koşum:  REDIS_URL=redis://127.0.0.1:6380 python3 tools/nobet/train_532_mutasyon.py [önek-süzgeci]
Karne:  tools/nobet/train-532-mutasyon-karnesi.txt
Ortam:  `.env.test` OKUNMAZ (dotenv süreç ortamını ezmez).
"""
import hashlib
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
KARNE = F("tools/nobet/train-532-mutasyon-karnesi.txt")

KT = "tests/sk/sk-train-k.test.ts"
ATAMAT = "tests/sk/sk-train-tur-atama.test.ts"
ILT = "tests/sk/sk-train-ilerleme.test.ts"
GORT = "tests/sk/sk-train-tpsl-gorunur.test.ts"
P03T = "tests/sk/sk-train-kalip-p03.test.ts"
KAYIT = F("src/features/sk-train/kalip.kayit.ts")
CAGRI = F("src/features/sk-train/kalip/cagri.ts")
BOLGE = F("src/features/sk-train/kalip/bolge.ts")
TPSL = F("src/features/sk-train/kalip/tp-sl-tur.ts")
ATAMA = F("src/features/sk-train/tur.atama.ts")
SERVIS = F("src/features/sk-train/tur.service.ts")
ILERLEME = F("src/features/sk-train/ilerleme.service.ts")

TY = r"P03 turYeri"
UC = r"turYeri uçtan uca"
BG = r"P04 görünür durum"
SA = r"sunucuAcar"

# (ad, [(dosya, eski, yeni), …], test, kırılması beklenen satır deseni)
MUTASYONLAR = [
    # ── 1 · P03 turYeri ──
    ("C1 turYeri hep null", [(KAYIT, "    turYeri: gecerliTurYeri(d.turYeri),\n", "    turYeri: null,\n")], KT, f"{TY}|{UC}"),
    ("C2 turYeri doğrulanmaz", [(KAYIT, "    turYeri: gecerliTurYeri(d.turYeri),\n", "    turYeri: (d.turYeri ?? null) as never,\n")], KT, TY),
    ("C3 cagri kancası bağsız", [(CAGRI, "  turYeri: { boyu: (s) => cagriSabitleri(s).tur, sayildiMi: cagriSayildiMi },\n", "")], KT, UC),
    ("C4 seçimsiz (YOK) de sayılır", [(CAGRI, "return dv.secim !== null && dv.secim !== 'YOK'", "return dv.secim !== null")], P03T, r"."),
    # ── 2 · sunucuAcar ──
    ("S1 P01 de sunucu açar", [(KAYIT, "  sunucuAcar: p05IsaretDersiMi,\n", "  sunucuAcar: () => true,\n")], KT, SA),
    ("S2 P02 bağı kalkar", [(KAYIT, "  sunucuAcar: () => true,\n  async istemciTurAc() {\n    throw gecersiz('P02", "  async istemciTurAc() {\n    throw gecersiz('P02")], KT, SA),
    ("S3 P03 bağı kalkar", [(KAYIT, "  sunucuAcar: () => true,\n  async istemciTurAc(b) {\n    return cagriTurAcIsle", "  async istemciTurAc(b) {\n    return cagriTurAcIsle")], KT, SA),
    ("S4 işaret yüklemi && → ||", [(TPSL, "return 'SERIES' in s && 'SYMS' in s", "return 'SERIES' in s || 'SYMS' in s")], KT, SA),
    ("S5 tanımsız ek true sayılır", [(KAYIT, "return kalip?.sunucuAcar?.(sabitler) === true;", "return kalip?.sunucuAcar?.(sabitler) !== false;")], KT, SA),
    ("S6 ders kartı (tur.service) sabit false", [(SERVIS, "      sunucuAcar: sunucuAcarMi(o.kalip, ders.sabitler),\n", "      sunucuAcar: false,\n")], KT, SA),
    ("S7 Home kartı (ilerleme) sabit true", [(ILERLEME, "    sunucuAcar: sunucuAcarMi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),\n", "    sunucuAcar: true,\n")], ILT, r"bugünün dersi"),
    # ── 4 · P04 görünür durum ──
    ("B1 bitisMs her durumda", [(KAYIT, "bitisMs: z.st === 'wait' ? z.lockT + expire : null,", "bitisMs: z.lockT + expire,")], KT, BG),
    ("B2 bitisMs EXPIRE'sız", [(KAYIT, "bitisMs: z.st === 'wait' ? z.lockT + expire : null,", "bitisMs: z.st === 'wait' ? z.lockT : null,")], KT, f"{BG}|P04: sunucu turu seçer"),
    ("B3 n sırası kalkar", [(KAYIT, "const bolgeler = [...d.bolgeler].sort((a, b) => a.n - b.n);", "const bolgeler = [...d.bolgeler];")], KT, BG),
    ("B4 turYeri ilk bölgeden", [(KAYIT, "const son = bolgeler[bolgeler.length - 1];", "const son = bolgeler[0];")], KT, f"{BG}|P04: sunucu turu seçer"),
    ("B5 touchT düşer", [(KAYIT, "touchT: z.touchT ?? null,", "touchT: null,")], KT, BG),
    ("B6 resT düşer", [(KAYIT, "resT: z.resT ?? null,", "resT: null,")], KT, BG),
    ("B7 closes düşer", [(KAYIT, "closes: z.closes ?? null", "closes: null")], KT, BG),
    ("B8 bolge eki gorunurDurum kalkar", [(KAYIT, "  gorunurDurum: (s, tur) => bolgeGorunurDurum(s, tur.durumVerisi as BolgeTurDurumu),\n", "")], GORT, r"gorunurDurum yalnız"),
    ("B9 yer formülü kayar", [(ATAMA, "yer: ((n - 1) % boyu) + 1", "yer: (n % boyu) + 1")], ATAMAT, r"siraninTurYeri"),
    # ── 5 · çizim reddi kodu ──
    ("R1 ret nedeni ayrıntıdan düşer", [(BOLGE, "throw kararHatasi('Zone rejected', { neden: j.neden, gap: j.gap,", "throw kararHatasi('Zone rejected', { gap: j.gap,")], KT, r"P04: sunucu turu seçer"),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(test: str) -> tuple[int, str]:
    r = subprocess.run(["bash", "scripts/test-izole.sh", test, "--verbose"], cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith("✕")]


def calis() -> int:
    suzgec = sys.argv[1] if len(sys.argv) > 1 else ""
    secili = [m for m in MUTASYONLAR if m[0].startswith(suzgec)]
    testler = sorted({m[2] for m in secili})
    for t in testler:
        rc, c = kos(t)
        if rc != 0:
            print(f"🔴 taban kırmızı ({t}) — mutasyon anlamsız\n{c[-1500:]}")
            return 1
    satirlar_karne = []
    kotu = 0
    for ad, degisimler, test, desen in secili:
        dosyalar = {d for d, _, _ in degisimler}
        hamlar = {d: d.read_text(encoding="utf-8") for d in dosyalar}
        onceler = {d: sha(d) for d in dosyalar}
        yeni = dict(hamlar)
        kurulamadi = False
        for d, eski, yen in degisimler:
            if yeni[d].count(eski) != 1:
                kurulamadi = True
                print(f"⚪ {ad}: çapa {yeni[d].count(eski)} kez — mutasyon kurulamadı")
                break
            yeni[d] = yeni[d].replace(eski, yen)
        if kurulamadi:
            kotu += 1
            satirlar_karne.append(f"⚪ KURULAMADI · {ad}")
            continue
        try:
            for d in dosyalar:
                d.write_text(yeni[d], encoding="utf-8")
            rc, cikti = kos(test)
        finally:
            for d in dosyalar:
                d.write_text(hamlar[d], encoding="utf-8")
        for d in dosyalar:
            assert sha(d) == onceler[d], f"geri konmadı: {d}"
        kir = kirilan(cikti)
        ok = rc != 0 and any(re.search(desen, s) for s in kir)
        satir = f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else kir[:3]}"
        print(satir, flush=True)
        satirlar_karne.append(satir)
        kotu += 0 if ok else 1
    geri = [kos(t)[0] for t in testler]
    ozet = f"{len(secili) - kotu}/{len(secili)} · geri alma sonrası {'✅' if not any(geri) else '🔴'}"
    print(ozet)
    if not suzgec:
        KARNE.write_text("\n".join(satirlar_karne + [ozet]) + "\n", encoding="utf-8")
    return 1 if kotu or any(geri) else 0


if __name__ == "__main__":
    sys.exit(calis())
