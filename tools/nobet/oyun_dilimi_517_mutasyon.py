"""OYUN DİLİMİ 517 · MUTASYON SINAVI (Blok 517 A2–A4, 2026-10-27 · KARAR-NOTU-517 §4)
Her kural en az bir mutantla sınanır; mutant KENDİ testini kırmalıdır (kırılan
satırın adı desenle denetlenir). Derlenmeyen mutant ✕ satırı üretmez → KAÇTI
sayılır (sahte «yakalandı» yok). Eşikler testte LİTERAL yazılıdır.
Koşum:  DATABASE_URL=<…_test> python3 tools/nobet/oyun_dilimi_517_mutasyon.py [önek-süzgeci]
        (A2 testleri DB istemez; Redis AÇIKÇA 6380.) Karne: tools/nobet/oyun-dilimi-517-mutasyon-karnesi.txt
Ortam:  `.env.test` OKUNMAZ; jest süreç ortamını kullanır.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
KARNE = F("tools/nobet/oyun-dilimi-517-mutasyon-karnesi.txt")

A2T = "tests/sk/sk-train-zorunlu-akis.test.ts"
KAYIT = F("src/features/sk-train/zorunlu-akis.kayit.ts")
ISCI = F("src/workers/sk-zorunlu-akis.worker.ts")
BAYRAK = F("src/features/configuration/feature-flag.service.ts")

# (ad, [(dosya, eski, yeni), …], test, kırılması beklenen satır deseni)
MUTASYONLAR = [
    ("Z1a q = z‖q → q", [(KAYIT, "const q = +((o.z as string) || (o.q as string));", "const q = +(o.q as string);")], A2T, r"gerçek çerçeve"),
    ("Z1b sembol süzgeci kalkar", [(KAYIT, "  if (!(LIQ_SYMS as readonly string[]).includes(sym)) return { tur: 'atla' };\n", "")], A2T, r"kapsam dışı sembol"),
    ("Z2 ZADD NX koşulu kalkar", [(KAYIT, "if eklendi == 1 then", "if true then")], A2T, r"Z2"),
    ("Z3 ham saklama 3 sa → 4 sa", [(KAYIT, "LIQ_KEEP_MS = 3 * 3600000", "LIQ_KEEP_MS = 4 * 3600000")], A2T, r"Z3"),
    ("Z4 Math.round → Math.floor", [(KAYIT, "Math.round(q * p * MIKRO)", "Math.floor(q * p * MIKRO)")], A2T, r"0,57"),
    ("Z5 sessizlik 10 sn → 60 sn", [(KAYIT, "SESSIZ_MS = 10_000", "SESSIZ_MS = 60_000")], A2T, r"Z5"),
    ("Z6 kapanış bitişi son değil", [(KAYIT, "from .. ':' .. son .. ':' .. ARGV[1]", "from .. ':' .. from .. ':' .. ARGV[1]")], A2T, r"Z6"),
    ("Z7 yetim aralık kapatılmaz", [(ISCI, "    await this.sira(() => this.kapatBetik('yeniden-baslama'));\n", "")], A2T, r"Z7"),
    ("Z8 ≥ 60 sn şartı kalkar", [(ISCI, "this.canliBas !== null && simdi - this.canliBas >= CANLI_SIFIR_MS && this.fails > 0", "this.canliBas !== null && this.fails > 0")], A2T, r"< 60 sn"),
    ("Z8b soğuma sonrası fails sıfırlanmaz", [(ISCI, "        this.sogumada = false;\n        this.fails = 0;\n", "        this.sogumada = false;\n")], A2T, r"Z8b"),
    ("Z9a bayrak kapısı açık sayar", [(ISCI, "const acik = await this.a.bayrak().catch(() => false);", "const acik = true;")], A2T, r"Z13"),
    ("Z9b tohum «kapalı doğar» demez", [(BAYRAK, "kapsam aralıklarıyla) — KAPALI DOĞAR. ", "kapsam aralıklarıyla). ")], A2T, r"Z9 · bayrak tohumu"),
    ("Z10a hata dalı aralığı açık bırakır", [(ISCI, "      this.bekleyenKapanis = 'redis';\n      this.acikFrom = null;\n", "")], A2T, r"Z10"),
    ("Z10b kapanış/açılış sırası ters", [
        (ISCI, "    if (this.bekleyenKapanis) {\n      await this.kapatAralik(this.bekleyenKapanis);\n      if (this.bekleyenKapanis) return; // kapanış yazılamadı → olay da yazılmaz\n    }\n", ""),
        (ISCI, "    if (this.acikFrom === null) {\n      this.acikFrom = from;", "    if (this.bekleyenKapanis) await this.kapatAralik(this.bekleyenKapanis);\n    if (this.acikFrom === null) {\n      this.acikFrom = from;"),
    ], A2T, r"Z10"),
    ("Z11 açılış anı sonMesaj sayılmaz", [
        (ISCI, "    this.sonMesaj = this.saat();\n    this.canliBas = null;", "    this.sonMesaj = Number.POSITIVE_INFINITY;\n    this.canliBas = null;"),
        (ISCI, "      this.sonMesaj = this.saat();\n      this.log.info('sk.liq.soket.acildi'", "      this.log.info('sk.liq.soket.acildi'"),
    ], A2T, r"Z11"),
    ("Z12 idempotent koruma kalkar", [(ISCI, "    if (this.acikFrom === null && !this.bekleyenKapanis) return;\n", "")], A2T, r"Z12"),
    ("Z13 bayrak dalında kapatma yok", [(ISCI, "        await this.sira(() => this.kapatAralik('bayrak'));\n", "")], A2T, r"Z13"),
    ("O1a ham sınırı ≥ → >", [(KAYIT, "if (from >= simdi - LIQ_KEEP_MS + HAM_PAY_MS) return 'ham';", "if (from > simdi - LIQ_KEEP_MS + HAM_PAY_MS) return 'ham';")], A2T, r"O1"),
    ("O1b null dalı kalkar", [(KAYIT, "  if (from % DK_MS === 0 && (to + 1) % DK_MS === 0) return 'dk';\n  return null;", "  return 'dk';")], A2T, r"O1"),
    ("O2a a.from ≤ from → <", [(KAYIT, "a.from <= from && a.bitis >= to", "a.from < from && a.bitis >= to")], A2T, r"O2"),
    ("O2b bayatlık şartı kalkar", [(KAYIT, "simdi - acik.son <= SESSIZ_MS ? simdi : acik.son", "simdi")], A2T, r"O2"),
    ("O3 to+1 → to", [(KAYIT, "(to + 1) % DK_MS === 0", "to % DK_MS === 0")], A2T, r"O3"),
    ("O4 taze açık aralık bitişi son", [(KAYIT, "simdi - acik.son <= SESSIZ_MS ? simdi : acik.son", "simdi - acik.son <= SESSIZ_MS ? acik.son : acik.son")], A2T, r"O4"),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(test: str) -> tuple[int, str]:
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", test, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(), stdin=subprocess.DEVNULL,
    )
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
