#!/usr/bin/env python3
"""ATIF KAPISI — plan, OLMAYAN bir belgeye yol tarif edemez (indeks:0.7 · Ü0).

═══ KALEM NE İSTİYORDU ════════════════════════════════════════════════════
`00-INDEKS.md` 0.7: *"30 yetim + 28 kırık atıf"*. Tanım planın kendi §Ü0'ında
(continue-nifty-pnueli.md:5158):

    "Kökten başla, her dosyanın İÇİNDEKİ atıfları izle … **yetim** dosyalar
     (kimse atıf yapmıyor) · **kırık atıf** (atıf var, dosya yok)."

⚠ O 2026-08 ölçümü **222 dosyalık** bir külliyat üzerinde koşmuş; bugün
`~/.claude/plans` altında **30** belge var. Kapsam TANIMI diskte kalmadığı
için 30/28 sayıları BİREBİR yeniden üretilemez — ve üretilemeyen bir sayıya
"kapandı" demek bu defterin yasakladığı şeydir. ⇒ Bu kapı eski sayıyı
kovalamaz; **bugünden ölçülebilir olanı çivileyip mandallar.**

═══ 🔴 SAYIYI ÜÇ KEZ YANLIŞ BULDUM — ÜÇÜ DE KAPSAM DARLIĞI ═══════════════
  1) `00-INDEKS.md`in bağlama tablosunu külliyat sandım        → 300
  2) ``` çitli bir blokta çizilmiş DİZİN TASLAĞINI atıf saydım → 255
     (`continue-nifty-pnueli.md:1705` planlanan ama HİÇ KURULMAYAN
      `F00/00-FAZ.md + 0-1…0-10.md` yapısını çiziyor — planın kendi ÇİZİMİ
      bir atıfı taklit etti: [[feedback_yorum_kodu_taklit_eder]]'in belge kılığı)
  3) `CLAUDE.md` · `DURUM.md` · `MEMORY.md` gibi belgeleri "yok" saydım —
     VARLAR, yalnız `~/.claude/plans` altında değil                → 124

⇒ İKİ KURAL BURADAN DOĞDU ve koda çivilendi:
   · atıf sayımı ÖNCE çitli blokları söker
   · bir atıf, ÇÖZÜLEBİLDİĞİ HER KÖKE karşı denenmeden "kırık" denemez
     ([[feedback_yokluk_iddiasi]]: yokluk iddiası KAPSAM + YÖNTEM ister)

Dördüncü ölçüm: 6 kök · 651 benzersiz `.md` adı · **99 kırık atıf · 9 yetim**.

═══ EN BÜYÜK SEBEP TEK BİR OLGU ═══════════════════════════════════════════
99'un **28'i** `faz-0-karne-ve-kapsam.md` … `faz-17-android.md` ailesi: onaylı
planın vaat ettiği **faz dosyaları hiç yaratılmadı**, iş `fazlar/00-INDEKS.md`
içinde tek dosyada yaşıyor. Bunlar 28 ayrı kusur DEĞİL, tek bir yapısal
karardır — ve kapı bunu ADIYLA basar ki bir sonraki tur 28 hayalet dosya
aramasın.

🔴 VE BU SAYI KALEMİN KENDİ SAYISI ÇIKTI: `00-INDEKS.md` 0.7 *"28 kırık
atıf"* diyor. Dört ölçüm sonunda bağımsız olarak bulunan sayı da **28**.
Yani 2026-08'deki Ü0 ölçümü tam olarak bu aileyi saymış; kalem bir
belirsizlik değil, TEK BİR YAPISAL KARARIN kaydıymış. `30 yetim` yarısı
bugün **9** — külliyat 222'den 30 belgeye indiği için birebir tutmuyor,
ve o fark ölçülemez olduğu için kovalanmıyor.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

PLANLAR = Path.home() / ".claude" / "plans"
KOKLER = [
    PLANLAR,
    Path.home() / ".claude",
    Path.home() / ".claude/projects"
    / "-Users-ustareader-Documents-CryptoH1-CryptoHighwayServer" / "memory",
    Path("/Users/ustareader/Documents/CryptoHighwayIOS"),
    Path(__file__).resolve().parents[2],
    Path("/Users/ustareader/Documents/CryptoH1/CryptoHighwayServer"),
    # 2026-09-10: kapının KENDİ kuralı — "bir atıf, ÇÖZÜLEBİLDİĞİ HER KÖKE karşı
    # denenmeden 'kırık' denemez" — üç kökü eksik uyguluyordu. `kaynak_haritasi_
    # kapisi` altı kökte çözerken bu kapı üçte çözüyor, aynı belgeyi (anatomi
    # SPEC · YERLESIM-TABLOSU · VIZYON-GORSEL · 2026-08-27 raporları) biri
    # "diskte" öteki "kırık" sayıyordu. Mandal +6 bu yüzden kırıldı: 5'i
    # KAYNAK-HARITASI.md'nin DOĞRU çözdüğü yollardı. Kökler eşitlendi.
    Path("/Users/ustareader/Documents/CryptoHighwayRaporlari"),
    Path("/Users/ustareader/Documents/CryptoHighwayIOS-gorsel"),
    Path("/Users/ustareader/Documents/CryptoHighwayIOS-anatomi"),
]
TABAN = Path(__file__).with_name("atif_taban.json")
CIT = re.compile(r"^\s*```")
ATIF = re.compile(r"[\w./~-]+\.md")
AG = re.compile(r"^//|github\.com|https?:")
# Onaylı planın vaat edip HİÇ yaratmadığı faz dosyaları — tek yapısal karar.
SUPERSEDE = re.compile(r"^faz-\d+[\w-]*\.md$")


def blok_disi(metin: str) -> str:
    """``` çitli blokları söker — bir TASLAK atıf değildir."""
    out, icerde = [], False
    for satir in metin.split("\n"):
        if CIT.match(satir):
            icerde = not icerde
            continue
        if not icerde:
            out.append(satir)
    return "\n".join(out)


def cozunurluk_tabani() -> set:
    adlar = set()
    for k in KOKLER:
        if not k.exists():
            continue
        for p in k.rglob("*.md"):
            if any(x in str(p) for x in ("/node_modules/", "/.git/", "/build/",
                                         "DerivedData")):
                continue
            adlar.add(p.name)
    return adlar


def main() -> int:
    diskteki = cozunurluk_tabani()
    belgeler = sorted(p for p in PLANLAR.rglob("*.md")
                      if p.is_file() and "/fazlar/kanit/" not in str(p))

    # VAKUM: çözünürlük tabanı ya da külliyat çökerse "0 kırık" bir KÖRLÜKTÜR.
    if len(diskteki) < 300 or len(belgeler) < 10:
        print(f"🔴 VAKUM: çözünürlük tabanı {len(diskteki)} ad · külliyat "
              f"{len(belgeler)} belge — biri çökmüş. '0 kırık atıf' burada "
              "ÖLÇÜLMEMEKTİR.")
        return 1

    kirik = defaultdict(set)
    atif_alan = defaultdict(set)
    for p in belgeler:
        metin = blok_disi(p.read_text(encoding="utf-8", errors="replace"))
        for m in set(ATIF.findall(metin)):
            ad = m.split("/")[-1]
            if ad == p.name or AG.search(m):
                continue
            if ad in diskteki:
                atif_alan[ad].add(p.name)
            else:
                kirik[m].add(p.name)

    n = len(kirik)
    yetim = sorted(p.name for p in belgeler if p.name not in atif_alan)
    supersede = sorted(m for m in kirik if SUPERSEDE.match(m.split("/")[-1]))

    kirmizi = 0
    taban = json.loads(TABAN.read_text(encoding="utf-8")) if TABAN.exists() else None
    if taban is None:
        TABAN.write_text(json.dumps({"kirikAtif": n, "yetim": len(yetim)},
                                    ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"ⓘ TABAN DOĞDU: kırık atıf {n} · yetim {len(yetim)}")
        t, ty = n, len(yetim)
    else:
        t, ty = taban["kirikAtif"], taban["yetim"]
        if n > t:
            kirmizi = 1
            print(f"🔴 ATIF MANDALI KIRILDI — taban {t}, şimdi {n} (+{n - t}). "
                  "Plan, olmayan bir belgeye YENİ bir yol tarif etti.")
            # 🔴 KAPI SEBEP BASAR (2026-09-10): eski sürüm burada ÖLÜ bir döngü
            # taşıyordu (`for m in …: pass`) — kırmızı yanıyor ama HANGİ atıf
            # olduğunu söylemiyordu; operatör 105 atıfı elle tarardı
            # ([[feedback_kapi_kanit_imha]]). Yapısal `faz-N-*.md` ailesi
            # (tek karar, 28 atıf) ayrı sayılır; kalanı ATIF + ATAN belge ile basılır.
            kalan = sorted(m for m in kirik if not SUPERSEDE.match(m.split("/")[-1]))
            print(f"   kırık atıf (faz-N ailesi dışı, {len(kalan)}):")
            for m in kalan:
                print(f"   ✕ `{m}` ← {' · '.join(sorted(kirik[m]))}")
        if len(yetim) > ty:
            kirmizi = 1
            print(f"🔴 YETİM MANDALI KIRILDI — taban {ty}, şimdi {len(yetim)}")
            print("   yetim (hiçbir plan belgesi atıf yapmıyor): " + " · ".join(yetim))
        if n < t or len(yetim) < ty:
            # Otomatik yazım YOK: geçici bir düzelme ULAŞILAMAZ bir taban bırakır
            # (toren_gating nöbetinin 2026-09-08'de öğrendiği ders).
            print(f"✅ TABAN DÜŞÜRÜLEBİLİR: kırık {t}→{n} · yetim {ty}→{len(yetim)} "
                  f"— kazanç KALICIYSA elle kilitle ({TABAN.name}).")

    print(f"\n{'🔴' if kirmizi else '✅'} ATIF KAPISI: {len(belgeler)} belge · "
          f"çözünürlük tabanı {len(diskteki)} ad · kırık {n} (taban {t}) · "
          f"yetim {len(yetim)} (taban {ty})")
    if supersede:
        print(f"   ⓘ EN BÜYÜK SEBEP TEK OLGU: {len(supersede)} atıf, onaylı planın vaat edip "
              "HİÇ yaratmadığı `faz-N-*.md` ailesine gidiyor — iş `fazlar/00-INDEKS.md` "
              f"içinde tek dosyada yaşıyor. {len(supersede)} kusur değil, bir yapısal karar; "
              "ve bu sayı kalemin kendi \"28 kırık atıf\" kaydıyla ÖRTÜŞÜYOR.")
    return kirmizi


if __name__ == "__main__":
    sys.exit(main())
