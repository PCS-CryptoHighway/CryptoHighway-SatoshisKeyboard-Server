"""SK AÇIK KARARLAR · MUTASYON SINAVI (DERSLER KARAR 45 + 46, 2026-10-02, dal `sk-acik-karar`)

KARAR 45 (Classic SK_1 pozisyonu da ¾ uyarısı alır; push yalnız opt-in) ve
KARAR 46 (SK kozmetiği başka oyuncuya geçmez; ilan noktaları erken 409) geri
alınırsa `tests/sk/sk-esya-kilidi.test.ts` ve `tests/sk/sk-ajan.test.ts` bunu
SÖYLEMELİ. Her mutasyon bir kararı bozar ve KENDİ testini kırmalıdır (kırılan
testin adı denetlenir; "bir şey kırıldı" yetmez).

  Z1  kozmetik kilit kümesinden çıkar              → 3 aktarım yolunda 409      → K1
  Z2  TR metni boşalır                             → hata gövdesi EN + TR       → K1
  Z3  user store ilan kapısı silinir               → createStoreItem 409        → K2
  Z4  v3-exchange ilan kapısı silinir              → listObject 409             → K2
  Z5  marketplace ilan kapısı silinir              → kaynakta tek çağrı         → K2
  Z6  kozmetik DTO `transferable` düşer            → envanter DTO               → E1
      (alanı silmek tsc'de düşer — tip zorunlu tutar; mutasyon derlenen biçimde
      alanı çalışma anında düşürür)
  Z7  izleyiciye Classic süzgeci eklenir           → Classic satırı uyarı alır  → KARAR 45
  Z8  push opt-in kapısı sökülür                   → opt-in'siz push yok        → KARAR 45
KONTROL: yalnız yorum değişir — yeşil KALMALI.

Bilinçli dışarıda: marketplace ilanı SK eşyasına gerçek çağrıyla ulaşamaz (yol
`level: 0` süzer; SK eşyasında `level` = seri no ≥ 1) — Z5 kaynak denetimiyle
yakalanır (yazılı sınır).

Koşum:  MUT_DB_ADI=<göçü uygulanmış _test DB> MUT_REDIS_URL=redis://127.0.0.1:<port>/0 \\
        MUT_ENV_DOSYASI=../Server/.env.test python3 tools/nobet/sk_acik_karar_mutasyon.py
        (`.env.test` OKUNMAZ: dotenv-cli süreçte yükler, yalnız DB adı ve Redis URL ezilir.)
Karne:  tools/nobet/sk-acik-karar-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KURAL = KOK / "src/features/sk-klavye/aktarim.rules.ts"
ESYA = KOK / "src/features/user/item/user.item.service.ts"
MAGAZA = KOK / "src/features/store/item/store.item.service.ts"
BORSA = KOK / "src/features/v3-exchange/exchange.service.ts"
PAZAR = KOK / "src/features/marketplace/deployment/market.deployment.service.ts"
IZLEYICI = KOK / "src/features/sk-ajan/ajan.izleyici.ts"
BILDIRIM = KOK / "src/features/sk-ajan/ajan.bildirim.ts"
SUIT_ESYA = "tests/sk/sk-esya-kilidi.test.ts"
SUIT_AJAN = "tests/sk/sk-ajan.test.ts"
KARNE = Path(__file__).resolve().parent / "sk-acik-karar-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 900


def komut(suit: str) -> list[str]:
    db = os.environ.get("MUT_DB_ADI")
    if not db or not db.endswith("_test"):
        raise SystemExit("MUT_DB_ADI verilmeli ve `_test` ile bitmeli (test DB kilidi)")
    redis = os.environ.get("MUT_REDIS_URL", "")
    env = os.environ.get("MUT_ENV_DOSYASI", ".env.test")
    ic = (
        'export DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_URL);'
        f'u.pathname=\\"/{db}\\";console.log(u.toString())")"; '
        + (f'export REDIS_URL="{redis}"; ' if redis else "")
        + f'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --verbose=false {suit}'
    )
    return ["./node_modules/.bin/dotenv", "-e", env, "--", "bash", "-c", ic]


def kos(suit: str) -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        komut(suit), cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        # Yalnız kendi başlattığımız süreç grubu (pid = pgid; CLAUDE.md 5a).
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


# (ad, dosya, eski, yeni, süit, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("Z1 · kozmetik kilit kümesinden çıkar", KURAL,
     "new Set(['SK_KEYBOARD', 'SK_MASTER', 'SK_COSMETIC'])", "new Set(['SK_KEYBOARD', 'SK_MASTER'])", SUIT_ESYA, "K1"),
    ("Z2 · TR metni boşalır", KURAL,
     "  'Klavyeler, Quantum Reforge Master ve kozmetikler envanterinde kalır: hediye edilemez, takas edilemez, satılamaz.'",
     "  ''", SUIT_ESYA, "K1"),
    ("Z3 · user store ilan kapısı silinir", MAGAZA,
     "    skAktarimKapisi(userItem.item?.itemCode);\n", "", SUIT_ESYA, "K2"),
    ("Z4 · v3-exchange ilan kapısı silinir", BORSA,
     "  skAktarimKapisi(userItem.item.itemCode);\n", "", SUIT_ESYA, "K2"),
    ("Z5 · marketplace ilan kapısı silinir", PAZAR,
     "        skAktarimKapisi(userItem.item.itemCode);\n", "", SUIT_ESYA, "K2"),
    ("Z6 · kozmetik DTO transferable silinir", ESYA,
     "        transferable: false, // DERSLER KARAR 46 — `sk-klavye/aktarim.rules`\n",
     # Tip alanı zorunlu tutar (silmek tsc'de düşer); derlenen mutasyon alanı çalışma anında düşürür.
     "        ...(Object.fromEntries([]) as { transferable: false }),\n", SUIT_ESYA, "E1"),
    ("Z7 · izleyiciye Classic süzgeci", IZLEYICI,
     "prisma.activeMission.findMany({ where: { rulesVersion: 'SK_1', status: 'OPEN' } })",
     "prisma.activeMission.findMany({ where: { rulesVersion: 'SK_1', status: 'OPEN', skMode: { not: null } } })",
     SUIT_AJAN, "KARAR 45"),
    ("Z8 · push opt-in kapısı sökülür", BILDIRIM,
     "  if (notice && (await bildirimAcikMi(g.userId))) {", "  if (notice) {", SUIT_AJAN, "KARAR 45"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KURAL,
     "export const SK_AKTARIM_HATA_KODU = 'SK_ITEM_NOT_TRANSFERABLE'",
     "// [kontrol]\nexport const SK_AKTARIM_HATA_KODU = 'SK_ITEM_NOT_TRANSFERABLE'",
     SUIT_ESYA, None),
]


def main() -> int:
    dosyalar = {KURAL, ESYA, MAGAZA, BORSA, PAZAR, IZLEYICI, BILDIRIM}
    yedekler = {}
    for d in dosyalar:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        for suit in (SUIT_ESYA, SUIT_AJAN):
            durum, ozet, _ = kos(suit)
            satirlar.append(f"M0 · dokunulmamış ağaç · {suit} → {durum}  ({ozet})")
            print(satirlar[-1], flush=True)
            if durum != "YEŞİL":
                satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
                print(satirlar[-1])
                return 1

        for ad, dosya, eski, yeni, suit, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos(suit)
            if beklenen is None:
                iyi, ek = durum == "YEŞİL", ""
            else:
                kendi = any(f"{beklenen} ·" in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenen}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:4])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad} · {suit}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1], flush=True)
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "SK AÇIK KARARLAR · MUTASYON KARNESİ (DERSLER KARAR 45 + 46, 2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
