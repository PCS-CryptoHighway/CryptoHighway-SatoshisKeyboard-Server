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
P03T = "tests/sk/sk-train-kalip-p03.test.ts"
ATAMAT = "tests/sk/sk-train-tur-atama.test.ts"
TURT = "tests/sk/sk-train-tur.test.ts"  # DB'li → scripts/test-izole.sh ile koşar
ATAMA = F("src/features/sk-train/tur.atama.ts")
CAGRI = F("src/features/sk-train/kalip/cagri.ts")
BOLGE = F("src/features/sk-train/kalip/bolge.ts")
ARAYUZ = F("src/features/sk-train/kalip.arayuz.ts")
SERVIS = F("src/features/sk-train/tur.service.ts")
P18 = F("src/features/sk-train/p18.kayit.ts")
P18T = "tests/sk/sk-train-p18-kayit.test.ts"

# (ad, [(dosya, eski, yeni), …], test, kırılması beklenen satır deseni)
MUTASYONLAR = [
    ("Z1a q = z‖q → q", [(KAYIT, "const q = +((o.z as string) || (o.q as string));", "const q = +(o.q as string);")], A2T, r"gerçek çerçeve"),
    ("Z1b sembol süzgeci kalkar", [(KAYIT, "  if (!(LIQ_SYMS as readonly string[]).includes(sym)) return { tur: 'atla' };\n", "")], A2T, r"kapsam dışı sembol"),
    ("Z2 ZADD NX koşulu kalkar", [(KAYIT, "if eklendi == 1 then", "if true then")], A2T, r"Z2"),
    ("Z3 ham saklama 3 sa → 4 sa", [(KAYIT, "LIQ_KEEP_MS = 3 * 3600000", "LIQ_KEEP_MS = 4 * 3600000")], A2T, r"Z3"),
    ("Z4 Math.round → Math.floor", [(KAYIT, "Math.round(q * p * MIKRO)", "Math.floor(q * p * MIKRO)")], A2T, r"0,57"),
    ("Z5 sessizlik 10 sn → 60 sn", [(KAYIT, "SESSIZ_MS = 10_000", "SESSIZ_MS = 60_000")], A2T, r"Z5"),
    ("Z6 kapanış bitişi son değil", [(KAYIT, "from .. ':' .. son .. ':' .. ARGV[1]", "from .. ':' .. from .. ':' .. ARGV[1]")], A2T, r"Z6"),
    ("Z7 yetim aralık kapatılmaz", [(ISCI, "    await this.sira(async () => {\n      if (!(await this.kapatBetik('yeniden-baslama'))) this.bekleyenKapanis = 'yeniden-baslama';\n    });\n", "")], A2T, r"Z7"),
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
    # ── Blok 522 · 517 Fable denetimi NOT 2.8 / 2.9 ──
    ("Z14 açılışta başarısız kapanış bekletilmez", [(ISCI, "      if (!(await this.kapatBetik('yeniden-baslama'))) this.bekleyenKapanis = 'yeniden-baslama';\n", "      await this.kapatBetik('yeniden-baslama');\n")], A2T, r"Z14"),
    ("Z15 bayrak kapanışında fails sıfırlanmaz", [(ISCI, "      this.fails = 0;\n      const s = this.soket;\n", "      const s = this.soket;\n")], A2T, r"Z15"),
    ("O1a ham sınırı ≥ → >", [(KAYIT, "if (from >= simdi - LIQ_KEEP_MS + HAM_PAY_MS) return 'ham';", "if (from > simdi - LIQ_KEEP_MS + HAM_PAY_MS) return 'ham';")], A2T, r"O1"),
    ("O1b null dalı kalkar", [(KAYIT, "  if (from % DK_MS === 0 && (to + 1) % DK_MS === 0) return 'dk';\n  return null;", "  return 'dk';")], A2T, r"O1"),
    ("O2a a.from ≤ from → <", [(KAYIT, "a.from <= from && a.bitis >= to", "a.from < from && a.bitis >= to")], A2T, r"O2"),
    ("O2b bayatlık şartı kalkar", [(KAYIT, "simdi - acik.son <= SESSIZ_MS ? simdi : acik.son", "simdi")], A2T, r"O2"),
    ("O3 to+1 → to", [(KAYIT, "(to + 1) % DK_MS === 0", "to % DK_MS === 0")], A2T, r"O3"),
    ("O4 taze açık aralık bitişi son", [(KAYIT, "simdi - acik.son <= SESSIZ_MS ? simdi : acik.son", "simdi - acik.son <= SESSIZ_MS ? acik.son : acik.son")], A2T, r"O4"),
    # ── A3 · tur ataması ──
    ("T1 en büyük yerden değil", [(ATAMA, "sira(y, boyu) > sira(enBuyuk, boyu)", "sira(y, boyu) < sira(enBuyuk, boyu)")], ATAMAT, r"dolu tur|VOID olan kayıt"),
    ("T2 yaz-bir-kez koruması kalkar", [(ATAMA, "if (onceki && (onceki.turNo !== yer.turNo || onceki.yer !== yer.yer)) {", "if (onceki && yer.yer < 0 && (onceki.turNo !== yer.turNo || onceki.yer !== yer.yer)) {")], ATAMAT, r"aynı yer ikinci kez"),
    ("T3 VOID yer terminal sayılmaz", [(CAGRI, "terminal: TERMINAL_TUR_DURUMLARI.has(t.durum) })", "terminal: t.durum === 'KAPANDI' })")], P03T, r"T6|T5"),
    ("T4 ceil → floor+1", [(ATAMA, "Math.ceil(n / boyu)", "Math.floor(n / boyu) + 1")], ATAMAT, r"T4|siraninTuru"),
    ("T4b P04 kendi bölmesine döner (nöbet)", [(BOLGE, "round: siraninTuru(n, BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger),", "round: Math.ceil(n / BOLGE_KURAL_LITERALLERI.TUR_BOYU.deger),")], ATAMAT, r"kalip/\*\.ts"),
    ("T5 kapı VOID'i yeniden düşürür", [(CAGRI, "const karar = turlar.filter((t) => gecerliTurYeri(t.durumVerisi.turYeri) !== null || cagriSayildiMi(t.durumVerisi)).length",
        "const karar = turlar.filter((t) => t.durum !== 'VOID' && (gecerliTurYeri(t.durumVerisi.turYeri) !== null || cagriSayildiMi(t.durumVerisi))).length")], P03T, r"kapı|T5|T7"),
    ("T6a bellek motoru VOID'de kancayı sormaz", [(ARAYUZ, "if (adim.durum === 'VOID' && !tamamMi) return tur", "if (adim.durum === 'VOID') return tur")], P03T, r"T6"),
    ("T6b DB motoru VOID'de kancayı sormaz", [(SERVIS, "if (b.terminal && (b.durum !== 'VOID' || tamamMi)) {", "if (b.terminal && b.durum !== 'VOID') {")], TURT, r"T6"),
    ("T7a bellek motoru yer yazmaz", [(ARAYUZ, "    if (kalip.turYeri) {\n      // Blok 517 A3: DB motoru ile aynı nokta", "    if (kalip.turYeri && simdi < 0) {\n      // Blok 517 A3: DB motoru ile aynı nokta")], P03T, r"T7"),
    ("T7b DB motoru yer yazmaz", [(SERVIS, "      if (kalip.turYeri) {\n        // Blok 517 A3: yer kilit ALTINDA", "      if (kalip.turYeri && simdi < 0) {\n        // Blok 517 A3: yer kilit ALTINDA")], TURT, r"T7"),
    # ── A4 · P18 kayıt ──
    ("H1a 7 gün → 8 gün", [(P18, "P18_HIST_GUN_MS = 7 * 86400000", "P18_HIST_GUN_MS = 8 * 86400000")], P18T, r"7 gün sınırı"),
    ("H1b tavan 2016 → 2017", [(P18, "P18_HIST_TAVAN = 2016", "P18_HIST_TAVAN = 2017")], P18T, r"tavan 2016"),
    ("H1c sonraki kazanmaz (ilk kalır)", [(P18, "    tek.delete(anahtar);\n    tek.set(", "    if (tek.has(anahtar)) continue;\n    tek.set(")], P18T, r"sonraki kazanır"),
    ("H2a sembol koşulu kalkar", [(P18, "if (!nesne(x) || !symMi(x.sym) || !kapanmisPencere(x.W, simdi)) return false", "if (!nesne(x) || !kapanmisPencere(x.W, simdi)) return false")], P18T, r"ZZ sembol"),
    ("H2b hiza koşulu kalkar", [(P18, " && (W as number) % P18_WIN_MS === 0 && ", " && ")], P18T, r"W hizasız"),
    ("H2c kapanmış koşulu kalkar", [(P18, " && (W as number) + P18_WIN_MS <= simdi", "")], P18T, r"açık pencere|gelecek pencere"),
    ("H2d okuma koşulu kalkar", [(P18, "return okumaMi(x.read) && sonlu(x.pX) && sonlu(x.dX)", "return sonlu(x.pX) && sonlu(x.dX)")], P18T, r"okuma yok"),
    ("H2e pX sonlu koşulu kalkar", [(P18, "return okumaMi(x.read) && sonlu(x.pX) && sonlu(x.dX)", "return okumaMi(x.read) && sonlu(x.dX)")], P18T, r"pX NaN"),
    ("H2f lost === true gevşer", [(P18, "if (x.lost === true) return true", "if (x.lost) return true")], P18T, r"lost=1"),
    ("H3 id eşitliği kalkar", [(P18, "  if (e.id !== `${e.W}-${e.sym}`) return false;\n", "")], P18T, r"id W/sym"),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(test: str) -> tuple[int, str]:
    if test == TURT:
        r = subprocess.run(["bash", "scripts/test-izole.sh", test, "--verbose"], cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL)
        return r.returncode, r.stdout + r.stderr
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
