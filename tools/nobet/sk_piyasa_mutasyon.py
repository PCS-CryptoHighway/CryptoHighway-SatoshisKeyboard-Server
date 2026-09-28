"""SK PİYASA (launchpad + manipulation) · MUTASYON SINAVI (M3-C · S4-C, 2026-09-28)

Gerçek oyuncu piyasasının kararları geri alınırsa `tests/sk/sk-piyasa.test.ts`
bunu SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  P1  eşleşme taker fiyatından (maker değil)          → maker fiyatı         → M3
  P2  kendi emriyle eşleşme serbest                   → self-trade yok       → M4
  P3  boş deftere kademe uydurulur                    → boş defter boş       → M1
  P4  rug eşiği sökülür (RUG_DROP 0)                  → rug gerçek olay      → L6
  P5  EXPIRED'da alım serbest                         → LAUNCH_EXPIRED       → L8
  P6  kurucu ücret payı iki kat (creatorShare 1)      → ücretin yarısı       → L4
  P7  short serbest (ödünç veren yokken)              → SHORT_NOT_AVAILABLE  → M5
  P8  BUY rezervi düşülmez                            → rezerv $ düşer       → M2
  P9  eğri işleminden sonra likidasyon denetlenmez    → aynı işlemde likit   → M6
  P10 /manip bayrak kapısı sökülür                    → kapalı doğar         → L1
  P11 yeniden oynatma satışları atlar                 → replay = satır       → L5
  P12 ACTIVE_MS 60 gün                                → 6 saat               → L8

KONTROL: yalnız yorum değişir — yeşil KALMALI.
Bilinçli dışarıda: "seq tekilliği" veritabanı indeksiyledir (P2002), tek
satırlık mutasyonla açılamaz; "para eğriden geçer, basılmaz" iki modülün
toplam akışıdır, tek satırla bozulup ölçülemez — yazılı sınır.

Koşum:  python3 tools/nobet/sk_piyasa_mutasyon.py            # hepsi
        python3 tools/nobet/sk_piyasa_mutasyon.py P6         # yalnız adı eşleşenler (karne yazılmaz)
Karne:  tools/nobet/sk-piyasa-mutasyon-karnesi.txt
Ortam: kökte `.env.test` yoksa `../Server/.env.test` okunur; DATABASE_URL
yalnız `SK_PIYASA_TEST_DB` (vars. cryptohighway_sk_m3_piyasa_test) adına,
REDIS_URL db `SK_PIYASA_TEST_REDIS_DB`e (vars. 10; birleşimde 7 S4-A ile çakıştı) çevrilir.
Hiçbir değer basılmaz, dosya kopyalanmaz.
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

KOK = Path(__file__).resolve().parents[2]
DEFTER = KOK / "src/features/sk-piyasa/manip-defter.rules.ts"
LAUNCH = KOK / "src/features/sk-piyasa/launchpad.rules.ts"
PIYASA = KOK / "src/features/sk-piyasa/piyasa.service.ts"
MANIP = KOK / "src/features/sk-piyasa/manip.service.ts"
ROTA = KOK / "src/features/sk-piyasa/piyasa.route.ts"
SUIT = "tests/sk/sk-piyasa.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-piyasa-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
TEST_DB = os.environ.get("SK_PIYASA_TEST_DB", "cryptohighway_sk_m3_piyasa_test")


def env_dosyasi() -> Path:
    for p in (KOK / ".env.test", KOK.parent / "Server" / ".env.test"):
        if p.exists():
            return p
    raise SystemExit("🔴 ÖLÇÜLEMEDİ: .env.test yok (kökte ya da ../Server'da)")


def ortam() -> dict:
    """DATABASE_URL/REDIS_URL'yi süreç ortamına verir (dotenv set edilmişi ezmez); değer basılmaz."""
    env = dict(os.environ)
    metin = env_dosyasi().read_text(encoding="utf-8")
    m = re.search(r'^DATABASE_URL="?([^"\n]+)"?$', metin, re.M)
    if not m:
        raise SystemExit("🔴 ÖLÇÜLEMEDİ: .env.test içinde DATABASE_URL yok")
    if not TEST_DB.endswith("_test"):
        raise SystemExit("🔴 test DB adı _test ile bitmeli")
    u = urlsplit(m.group(1))
    yol = "/" + TEST_DB
    env["DATABASE_URL"] = urlunsplit((u.scheme, u.netloc, yol, u.query, u.fragment))
    r = re.search(r'^REDIS_URL="?([^"\n]+)"?$', metin, re.M)
    ru = urlsplit(r.group(1) if r else "redis://127.0.0.1:6380")
    rdb = os.environ.get("SK_PIYASA_TEST_REDIS_DB", "10")
    if not rdb.isdigit():
        raise SystemExit("SK_PIYASA_TEST_REDIS_DB sayı olmalı")
    env["REDIS_URL"] = urlunsplit((ru.scheme, ru.netloc, "/" + rdb, "", ""))
    return env


def kos(suit: str) -> tuple[str, str, list[str]]:
    cmd = ["npx", "dotenv", "-e", str(env_dosyasi()), "--", "node", "--max-old-space-size=4096",
           "./node_modules/jest/bin/jest.js", "--runInBand", suit]
    p = subprocess.Popen(cmd, cwd=KOK, env=ortam(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines()
                  if l.strip().startswith("✕") or (l.strip().startswith("● ") and "›" in l)]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


MUTASYONLAR = [
    ("P1 eşleşme taker fiyatından", DEFTER,
     "fills.push({ makerId: e.id, makerUserId: e.userId, price: e.price, qty })",
     "fills.push({ makerId: e.id, makerUserId: e.userId, price: taker.price, qty })", "M3"),
    ("P2 self-trade serbest", DEFTER,
     ".filter((e) => e.side === karsi && e.userId !== taker.userId && kalanAdet(e) > 0)",
     ".filter((e) => e.side === karsi && kalanAdet(e) > 0)", "M4"),
    ("P3 boş deftere kademe uydurulur", DEFTER,
     "  return { bids: topla('BUY', (a, b) => b - a), asks: topla('SELL', (a, b) => a - b) }",
     "  const d = { bids: topla('BUY', (a, b) => b - a), asks: topla('SELL', (a, b) => a - b) }\n"
     "  if (d.bids.length === 0 && d.asks.length === 0) return { bids: [{ price: 1, size: 1, orders: 1 }], asks: [{ price: 2, size: 1, orders: 1 }] }\n"
     "  return d", "M1"),
    ("P4 rug eşiği sökülür", LAUNCH, "export const RUG_DROP = 0.8", "export const RUG_DROP = 0", "L6"),
    ("P5 EXPIRED'da alım serbest", PIYASA,
     "    if (expiredMi(state, now) || r.status === SkTokenLaunchDurumu.EXPIRED) throw suresiDolmus();",
     "    // mutasyon: süre dolumu yok", "L8"),
    ("P6 kurucu payı iki kat", PIYASA,
     "  const kurucuPayiP1x = Math.floor((uygulanan.fee * CURVE.creatorShare) * P1X_PER_DOLAR);",
     "  const kurucuPayiP1x = Math.floor(uygulanan.fee * P1X_PER_DOLAR);", "L4"),
    ("P7 short serbest", MANIP, "  if (g.side === 'short') throw shortYok();", "  // mutasyon: short serbest", "M5"),
    ("P8 BUY rezervi düşülmez", MANIP,
     "          deltaP1x: -rezerv,\n          idempotencyKey: EMIR_ANAHTARI(id),",
     "          deltaP1x: 0,\n          idempotencyKey: EMIR_ANAHTARI(id),", "M2"),
    ("P9 likidasyon denetlenmez", PIYASA,
     "    await likidasyonlariDenetle(tx, launchId, s.priceAfter, now);\n    return s;",
     "    return s;", "M6"),
    ("P10 /manip kapısı sökülür", ROTA, "router.use('/manip', skModulKapisi(SK_MANIP_BAYRAGI));", "// mutasyon: kapı yok", "L1"),
    ("P11 replay satışları atlar", PIYASA,
     "    if (t.kind === 'book' || t.kind === 'dev' && t.seq === 0) continue;",
     "    if (t.kind === 'book' || t.kind === 'dev' && t.seq === 0 || t.side === SkTokenIslemYonu.SELL) continue;", "L5"),
    ("P12 ACTIVE_MS 60 gün", LAUNCH, "export const ACTIVE_MS = 6 * 3_600_000", "export const ACTIVE_MS = 60 * 24 * 3_600_000", "L8"),
]
KONTROL = ("KONTROL yorum", DEFTER, "/** Bekleyen (OPEN) bir gerçek emir; `filled` şimdiye dek dolan adet. */", "/** (kontrol) Bekleyen (OPEN) bir gerçek emir; `filled` şimdiye dek dolan adet. */", None)


def uygula(dosya: Path, eski: str, yeni: str) -> str:
    metin = dosya.read_text(encoding="utf-8")
    if metin.count(eski) != 1:
        raise RuntimeError(f"{dosya.name}: hedef metin {metin.count(eski)} kez bulundu (1 bekleniyor)")
    dosya.write_text(metin.replace(eski, yeni), encoding="utf-8")
    return metin


def main() -> int:
    if not (KOK / SUIT).exists():
        print("🔴 ÖLÇÜLEMEDİ: süit yok"); return 2
    import sys
    suzgec = sys.argv[1] if len(sys.argv) > 1 else None
    secim = [m for m in [*MUTASYONLAR, KONTROL] if not suzgec or suzgec in m[0]]
    satirlar = []
    kirmizi = 0
    dogru = 0
    for ad, dosya, eski, yeni, beklenen in secim:
        yedek = shutil.copy(dosya, str(dosya) + ".mutbak")
        try:
            try:
                uygula(dosya, eski, yeni)
            except RuntimeError as e:
                satirlar.append(f"{ad:38s} UYGULANAMADI  {e}")
                continue
            sonuc, ozet, kirilanlar = kos(SUIT)
            if beklenen is None:
                ok = sonuc == "YEŞİL"
                satirlar.append(f"{ad:38s} {sonuc:8s} {'✓ yeşil kaldı' if ok else '✗ KONTROL KIRILDI'}  {ozet}")
                if ok: dogru += 1
            else:
                isabet = any(re.search(rf"\b{re.escape(beklenen)}\b", k) for k in kirilanlar)
                if sonuc == "KIRMIZI": kirmizi += 1
                if sonuc == "KIRMIZI" and isabet: dogru += 1
                nota = "✓ doğru test" if (sonuc == "KIRMIZI" and isabet) else ("✗ BAŞKA TEST" if sonuc == "KIRMIZI" else "✗ YEŞİL KALDI")
                satirlar.append(f"{ad:38s} {sonuc:8s} {nota}  {ozet}")
        finally:
            shutil.move(yedek, dosya)
    toplam = len(MUTASYONLAR)
    baslik = f"SK PİYASA MUTASYON KARNESİ — {kirmizi}/{toplam} kırmızı · {dogru}/{toplam + 1} doğru testi kırdı (+kontrol)"
    if suzgec:
        baslik = f"SK PİYASA MUTASYON (süzgeç {suzgec!r}) — {dogru}/{len(secim)} doğru"
    else:
        KARNE.write_text(baslik + "\n" + "\n".join(satirlar) + "\n", encoding="utf-8")
    print(baslik)
    for s in satirlar: print("  " + s)
    return 0 if dogru == (len(secim) if suzgec else toplam + 1) else 1


if __name__ == "__main__":
    raise SystemExit(main())
