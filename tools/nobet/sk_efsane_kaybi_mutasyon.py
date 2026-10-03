"""EFSANE #8 · TAHT KAYBINDA AÇIK POZİSYON · MUTASYON SINAVI (2026-10-02)

Server DURUM açık istisnalar #8'in kapanışı: kaybedilen Satoshi's Keyboard'daki
açık SK_1 pozisyonu kayıp anının tikiyle `legend-lost` kapanır (DERSLER
KARAR 28 · KARAR 3 + 10). Her mutasyon bir kararı bozar ve KENDİ testini
kırmalıdır (kırılan testin adı denetlenir).

  M1  devir kancası silindi (tahtiAl kapatmaz)      → devirden hemen sonra  → E1
  M2  kapanış fiyatı kayıp anı yerine şimdi          → kayıp anının tiki     → E5
  M3  sebep `trial-ended` (bir ad, bir anlam)        → KARAR 28 b           → E1
  M4  klavye ayrımı sökülür (süzgeç + seri eşleşmesi) → açıldığı klavyede    → E1
  M5  gözcü nabzı efsaneyi süpürmez                  → oyuncu dönmese de    → E2
  M6  canlı tik yedeği silindi                        → ilk canlı tik        → E2
  M7  kayıp anı yanlış bekçilikten (ACTIVE)          → SkKeeper.until       → E1

KONTROL: yalnız yorum değişir — yeşil KALMALI.

M4 notu: klavye ayrımını İKİ kapı korur — sorgunun `legend && EMBER` süzgeci ve
kayıp anının `palSerial` eşleşmesi (kaybedilmiş efsanenin bekçi kaydı). Biri
tek başına sökülünce öteki aynı sonucu verir (ölçüldü 2026-10-02: süzgeç
tek başına sökülünce E1 yeşil kaldı); mutasyon ikisini birlikte söker.

Koşum:  python3 tools/nobet/sk_efsane_kaybi_mutasyon.py
Karne:  tools/nobet/sk-efsane-kaybi-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test` okunur
        (değer okunmaz, yalnız `dotenv -e` ile sürece verilir). Kendi test
        DB'si/Redis'i için DATABASE_URL · REDIS_URL ÖNCEDEN export edilir;
        dotenv var olanı ezmez.
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
EFSANE = KOK / "src/features/sk-efsane/efsane.service.ts"
KAPANIS = KOK / "src/features/sk-terminal/terminal.efsane.ts"
GOZCU = KOK / "src/features/sk-terminal/terminal.gozcu.ts"
DOSYALAR = (EFSANE, KAPANIS, GOZCU)
SUITLER = ["tests/sk/sk-efsane-kaybi.test.ts"]
KARNE = Path(__file__).resolve().parent / "sk-efsane-kaybi-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 300
ENV = KOK / ".env.test" if (KOK / ".env.test").exists() else KOK.parent / "Server/.env.test"


def kos() -> tuple[str, str, list[str]]:
    p = subprocess.Popen(
        ["npx", "dotenv", "-e", str(ENV), "--", "node", "./node_modules/jest/bin/jest.js",
         *SUITLER, "--forceExit", "--runInBand"],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        # Asılmanın en sık sebebi mutasyonun DERLENMEMESİ: zaman aşımı bir
        # KIRMIZI değil, bir KÖRLÜKTÜR.
        return "ZAMAN AŞIMI (muhtemelen DERLENMİYOR)", f"{SURE_SINIRI_SN} sn", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-300:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    kirilanlar = [l.strip() for l in c.splitlines() if l.strip().startswith("● ") and "›" in l]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    ("M1 · devir kancası silindi", EFSANE,
     "      await efsaneKaybindaKapat(now, { uid: kaybeden });",
     "      void efsaneKaybindaKapat;", "E1 ·"),
    ("M2 · kapanış fiyatı kayıp anı yerine şimdi", KAPANIS,
     "  const o = await kaynak.olc(sym, an);", "  const o = await kaynak.olc(sym, now.getTime());", "E5 ·"),
    ("M3 · sebep trial-ended", KAPANIS,
     "  if (o) return pozisyonuKapat(r.id, o.price, new Date(an), 'legend-lost');",
     "  if (o) return pozisyonuKapat(r.id, o.price, new Date(an), 'trial-ended');", "E1 ·"),
    ("M4 · klavye ayrımı sökülür (süzgeç + seri eşleşmesi)", KAPANIS,
     ("      skKeyboard: { is: { legend: true, status: 'EMBER' } },",
      "    where: { userId, palSerial: serial, status: SkKeeperDurumu.HANDED, until: { not: null } },"),
     ("      skKeyboard: { isNot: null },",
      "    where: { userId, palSerial: { gte: serial * 0 }, status: SkKeeperDurumu.HANDED, until: { not: null } },"), "E1 ·"),
    ("M5 · gözcü nabzı efsaneyi süpürmez", GOZCU,
     "      (await denemesiBitenleriKapat(now, secim)) + (await efsaneKaybindaKapat(now, secim)),",
     "      (await denemesiBitenleriKapat(now, secim)) + (efsaneKaybindaKapat.length * 0),", "E2 ·"),
    ("M6 · canlı tik yedeği silindi", KAPANIS,
     "  if (canli) return pozisyonuKapat(r.id, canli.price, now, 'legend-lost');",
     "  if (canli && now.getTime() < 0) return pozisyonuKapat(r.id, canli.price, now, 'legend-lost');", "E2 ·"),
    ("M7 · kayıp anı yanlış bekçilikten", KAPANIS,
     "    where: { userId, palSerial: serial, status: SkKeeperDurumu.HANDED, until: { not: null } },",
     "    where: { userId, palSerial: serial, status: SkKeeperDurumu.ACTIVE, until: { not: null } },", "E1 ·"),
    ("KONTROL · yalnız yorum (yeşil KALMALI)", KAPANIS,
     "/** Kaybedilmiş Satoshi's Keyboard'daki (`legend && EMBER`) açık SK_1 pozisyonları (maç dışı). */",
     "/** Kaybedilmiş efsanedeki açık pozisyonlar [kontrol mutasyonu]. */", None),
]


def main() -> int:
    yedekler = {}
    for d in DOSYALAR:
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar, kotu = [], 0
    try:
        durum, ozet, _ = kos()
        satirlar.append(f"M0 · dokunulmamış ağaç → {durum}  ({ozet})")
        print(satirlar[-1], flush=True)
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            eskiler = eski if isinstance(eski, tuple) else (eski,)
            yeniler = yeni if isinstance(yeni, tuple) else (yeni,)
            tutmayan = [e for e in eskiler if metin.count(e) != 1]
            if tutmayan:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({len(tutmayan)} çapa) — UYGULANMADI")
                print(satirlar[-1], flush=True); kotu += 1
                continue
            for e, y in zip(eskiler, yeniler):
                metin = metin.replace(e, y, 1)
            dosya.write_text(metin, encoding="utf-8")
            durum, ozet, kirilanlar = kos()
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
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "EFSANE #8 · TAHT KAYBINDA AÇIK POZİSYON · MUTASYON KARNESİ (2026-10-02)\n\n" + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
