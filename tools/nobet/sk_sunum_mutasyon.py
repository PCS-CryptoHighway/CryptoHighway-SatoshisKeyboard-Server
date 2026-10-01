"""SK SUNUM (PRESENTER) · MUTASYON SINAVI (M5 · S6-c, 2026-10-01)

Presenter'ın kapıları geri alınırsa `tests/sk/sk-sunum.test.ts` bunu SÖYLEMELİ.
Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan testin adı
denetlenir; "bir şey kırıldı" yetmez).

  U1  rol kontrolü sökülür                 → rolsüz 404                    → P2
  U2  bayrak kontrolü sökülür              → bayraksız 404                 → P3
  U3  ortam kontrolü sökülür (üretimde 403) → saat/zorla üretimde yok       → P4
  U4  fail-closed sökülür (bilinmeyen = yerel) → boş/yazım hatası üretimdir → P4
  U5  güç listesi üretimde sızar           → üretimde saat/zorla listelenmez → P4
  U6  kum havuzu kontrolü sökülür          → SANDBOX_ONLY                  → P5
  U7  M3 kesim dışlama satırı sökülür      → kesim/board'da kum havuzu yok → P8
  U8  M4 board dışlama satırı sökülür      → M4 board'da kum havuzu yok    → P8
  U9  /sk/time ofseti üretimde de okunur   → yalnız üretim dışı            → P6
  U10 /sk/time ofsete bağlanmaz            → kurulan ofset uygulanır       → P6
  U11 zorla kaydı yazılmaz                 → her zorlama bir satır         → P7
  U12 saat: etki kayıttan önce             → kayıt düşerse ofset değişmez  → P7
  U13 ofset tavanı 1000× gevşer            → ±31 gün, 400                  → P6
  U14 bayrak tohumdan düşer                → kapalı doğar                  → P1

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Bilinçli dışarıda: 404 gövdesinin presenter'ı anmaması tek bir dizeye bağlı
(`{ message: 'Not Found' }`, şemsiye kalıbı); P2 onu ölçer, ayrı mutant yok.

Koşum:  SK_TEST_DB=cryptohighway_sk_m5sunum_test SK_TEST_REDIS_DB=8 \\
        SK_ENV_DOSYASI=../Server/.env.test python3 tools/nobet/sk_sunum_mutasyon.py
        (SK_TEST_DB verilmezse `npm run test:izole`; değerler basılmaz)
Karne:  tools/nobet/sk-sunum-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SUNUM = KOK / "src/features/sk-sunum"
ROTA = SUNUM / "sunum.route.ts"
SERVIS = SUNUM / "sunum.service.ts"
ORTAM = SUNUM / "sunum.ortam.ts"
SAAT = SUNUM / "sunum.saat.ts"
KESIM = KOK / "src/features/sk-kesim/kesim.kaynak.ts"
BOARD = KOK / "src/features/sk-arena/board.reader.ts"
SK = KOK / "src/features/sk/sk.service.ts"
BAYRAK = KOK / "src/features/configuration/feature-flag.service.ts"
SUIT = "tests/sk/sk-sunum.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-sunum-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420


def komut(suit: str) -> list[str]:
    db = os.environ.get("SK_TEST_DB")
    if not db:
        return ["npm", "run", "test:izole", "--", suit]
    if not re.fullmatch(r"[A-Za-z0-9_]+_test", db):
        raise SystemExit("SK_TEST_DB '_test' ile bitmeli (test DB kilidi)")
    rdb = os.environ.get("SK_TEST_REDIS_DB", "0")
    if not rdb.isdigit():
        raise SystemExit("SK_TEST_REDIS_DB sayı olmalı")
    env_dosyasi = os.environ.get("SK_ENV_DOSYASI", ".env.test")
    ic = (
        'export DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_URL);u.pathname=\\"/' + db
        + '\\";console.log(u.toString())")"; '
        'export REDIS_URL="$(node -e "const u=new URL(process.env.REDIS_URL);u.pathname=\\"/' + rdb
        + '\\";console.log(u.toString())")"; '
        'export FIREBASE_AUTH_MOCK=true; '
        'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --runInBand "$0"'
    )
    return ["./node_modules/.bin/dotenv", "-e", env_dosyasi, "--", "bash", "-c", ic, suit]


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        komut(suit), cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)  # yalnız bu betiğin kendi başlattığı süreç grubu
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


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("U1 · rol kontrolü sökülür", ROTA,
     "if (!uid || !hasRole(SUNUM_ROLU) || !(await skModulAcikMi(uid, SK_PRESENTER_BAYRAGI))) {",
     "if (!uid || !(hasRole(SUNUM_ROLU) || uid.length > 0) || !(await skModulAcikMi(uid, SK_PRESENTER_BAYRAGI))) {", "P2"),
    ("U2 · bayrak kontrolü sökülür", ROTA,
     "if (!uid || !hasRole(SUNUM_ROLU) || !(await skModulAcikMi(uid, SK_PRESENTER_BAYRAGI))) {",
     "if (!uid || !hasRole(SUNUM_ROLU) || !((await skModulAcikMi(uid, SK_PRESENTER_BAYRAGI)) || uid.length > 0)) {", "P3"),
    ("U3 · ortam kontrolü sökülür (üretim = yerel)", SERVIS,
     "    throw new HttpError(403, 'Presenter clock and force are off on a production server', undefined, 'PRESENTER_PRODUCTION');",
     "    return 'local';", "P4"),
    ("U4 · fail-closed sökülür (bilinmeyen ortam = yerel)", ORTAM,
     "  return 'production';\n}", "  return ortam === 'production' ? 'production' : 'local';\n}", "P4"),
    ("U5 · güç listesi üretimde sızar", SERVIS,
     "  const genis = uretimDisiMi() && kumHavuzu;", "  const genis = kumHavuzu;", "P4"),
    ("U6 · kum havuzu kontrolü sökülür", SERVIS,
     "  if (!(await kumHavuzuMu(uid))) {", "  if (!(await kumHavuzuMu(uid)) && uid.length < 0) {", "P5"),
    ("U7 · M3 kesim dışlama satırı sökülür", KESIM,
     "  kayitli.set(k.lane, { ...k, skorlar: async (w, c) => disla(await k.skorlar(w, c)) })",
     "  kayitli.set(k.lane, k)", "M3 kesim"),
    ("U8 · M4 board dışlama satırı sökülür", BOARD,
     "  const sirali = (await disla(ham)).sort(", "  const sirali = ham.sort(", "M4 board"),
    ("U9 · /sk/time ofseti üretimde de okunur", SAAT,
     "  if (!uretimDisiMi()) return 0;\n  return ofsetMs;", "  return ofsetMs;", "P6"),
    ("U10 · /sk/time ofsete bağlanmaz", SK,
     "  const now = new Date(Date.now() + sunumSaatOfsetiMs());", "  const now = new Date(Date.now() + 0 * sunumSaatOfsetiMs());", "P6"),
    ("U11 · zorla kaydı yazılmaz", SERVIS,
     "  const kayit = await prisma.skSunumKaydi.create({\n    data: { userId: uid, eylem: 'ZORLA'",
     "  const kayit = { id: randomUUID() };\n  void ({\n    data: { userId: uid, eylem: 'ZORLA'", "P7"),
    ("U12 · saat: etki kayıttan önce", SERVIS,
     "  const kayit = await prisma.skSunumKaydi.create({\n    data: { userId: uid, eylem: 'SAAT'",
     "  sunumSaatiniKur(ofsetMs);\n  const kayit = await prisma.skSunumKaydi.create({\n    data: { userId: uid, eylem: 'SAAT'", "kayıt yazılamazsa"),
    ("U13 · ofset tavanı 1000× gevşer", SAAT,
     "export const SAAT_OFSET_TAVANI_MS = 31 * 86_400_000;", "export const SAAT_OFSET_TAVANI_MS = 31 * 86_400_000_000;", "P6"),
    ("U14 · bayrak tohumdan düşer", BAYRAK,
     "    key: 'SK_PRESENTER_ENABLED',", "    key: 'SK_PRESENTER_ENABLED_YOK',", "P1"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", SERVIS,
     "/** Her ortamda var olan güçler (istemcide koşar). */",
     "/** Her ortamda var olan güçler (istemcide koşar). [kontrol mutasyonu] */", None),
]

DOSYALAR = (ROTA, SERVIS, ORTAM, SAAT, KESIM, BOARD, SK, BAYRAK)


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos(SUIT)
        satirlar.append(f"M0 · dokunulmamış ağaç · {SUIT} → {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(SUIT)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(beklenen in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)

        # Son kontrol: geri yüklenmiş ağaç yine yeşil (yedek dönüşü doğru).
        for d, y in yedekler.items():
            shutil.copy2(y, d)
        durum, ozet, _ = kos(SUIT)
        iyi = durum == "YEŞİL"
        kotu += 0 if iyi else 1
        satirlar.append(f"SON · geri yüklenmiş ağaç → {'✓' if iyi else '🔴'} {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK SUNUM (PRESENTER) · MUTASYON KARNESİ (M5 · S6-c, 2026-10-01)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
