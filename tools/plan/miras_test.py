#!/usr/bin/env python3
"""miras_test.py — DURUM MİRASI'nın kendi sınavı (2026-09-07).

═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
Bir demet ARKA ARKAYA İKİ KEZ AYNI geldi. Sebep ölçüldü: bağlı PK'lara hüküm
yazıyordum ama İNDEKS SATIRI kendi kimliğiyle AÇIK kalıyordu — ölçülmüş,
gerekçesi yazılmış bir iş sıraya geri dönüyordu. Motorun kendi ürettiği bir
erteleme baskısı.

`durum_mirasi` o boşluğu kapatır. Ama bir miras kuralı SINANMIYORSA en
tehlikeli hâline gelir: **hiç ölçülmemiş bir satırı 'YAPILDI' yapmak**, bir
borcu ölçmek yerine SİLMEKTİR. Bu dosya kuralın DAR kaldığını çivller.

  M1 · HEPSİ TERMİNAL İSE     bağlıların hepsi kapalıysa satır kapanır
  M2 · BİRİ AÇIKSA DOKUNMAZ   tek bir açık bağ satırı AÇIK tutar
  M3 · PARK KAPANIŞ DEĞİLDİR  içlerinde park varsa satır PARK devralır
  M4 · BAĞSIZ SATIRA DOKUNMAZ miras UYDURULMAZ
  M5 · AÇIK HÜKÜM MİRASI EZER elle 'açık bırakıldı' denen satır kapanmaz
  M6 · SIRA                   miras HÜKÜMDEN SONRA koşar (bugünkü hüküm yayılır)
                              — ve arama YORUM AYIKLAYARAK yapılır

Mutasyon reçetesi (elle):
  MI1 `_hukum` koruması sökülür        ⇒ M5 🔴
  MI2 `all(...)` → `any(...)`          ⇒ M2 🔴
  MI3 park önceliği kalkar (hep YAPILDI)⇒ M3 🔴
  MI4 bağsız satır da kapatılır         ⇒ M4 🔴

Kullanım: python3 tools/plan/miras_test.py   (çıkış 0 = altı sınav da geçti)
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import defter_kur as dk


def kayit(kid, durum="ACIK", indeks=None, **ek):
    k = {"id": kid, "kaynak": "sinav", "metin": kid, "agirlik": 1, "siddet": None,
         "sinif": None, "efor": None, "kapi": None, "tur": "is", "durum": durum,
         "indeks": indeks, "gerekce": None}
    k.update(ek)
    return k


def bekle(kosul, ad, detay=""):
    if kosul:
        print(f"  ✅ {ad}")
        return 0
    print(f"  🔴 {ad}" + (f"\n     {detay}" if detay else ""))
    return 1


def main():
    hata = 0

    # ── M1 · HEPSİ TERMİNAL ─────────────────────────────────────────────────
    print("M1 · bağlıların hepsi kapalıysa indeks satırı KAPANIR")
    k = [kayit("indeks:1.1", indeks="1.1"),
         kayit("pk:A", "YAPILDI", "1.1"),
         kayit("pk:B", "YAPILDI", "1.1")]
    n = dk.durum_mirasi(k)
    hata += bekle(k[0]["durum"] == "YAPILDI" and n == 1,
                  "iki kapalı bağ → satır YAPILDI", f"gelen: {k[0]['durum']}, n={n}")
    hata += bekle("DURUM MİRASI" in (k[0]["gerekce"] or ""),
                  "gerekçe SEBEBİ yazıyor (sessiz kapanış yok)")

    # ── M2 · BİRİ AÇIKSA DOKUNMAZ ───────────────────────────────────────────
    print("M2 · tek bir AÇIK bağ satırı AÇIK tutar")
    k = [kayit("indeks:2.1", indeks="2.1"),
         kayit("pk:C", "YAPILDI", "2.1"),
         kayit("pk:D", "ACIK", "2.1")]
    dk.durum_mirasi(k)
    hata += bekle(k[0]["durum"] == "ACIK", "bir açık bağ varken satır AÇIK kalır",
                  f"gelen: {k[0]['durum']}")

    # ── M3 · PARK KAPANIŞ DEĞİLDİR ──────────────────────────────────────────
    print("M3 · içlerinde PARK varsa satır PARK devralır (YAPILDI DEĞİL)")
    k = [kayit("indeks:3.1", indeks="3.1"),
         kayit("pk:E", "YAPILDI", "3.1"),
         kayit("pk:F", "PARK-READER", "3.1")]
    dk.durum_mirasi(k)
    hata += bekle(k[0]["durum"] == "PARK-READER",
                  "park devralındı — bekleyiş 'yapıldı' diye yazılmadı",
                  f"gelen: {k[0]['durum']}")
    # En bloklayıcı kazanır
    k = [kayit("indeks:3.2", indeks="3.2"),
         kayit("pk:G", "PARK-ARAC", "3.2"),
         kayit("pk:H", "PARK-READER", "3.2")]
    dk.durum_mirasi(k)
    hata += bekle(k[0]["durum"] == "PARK-READER", "en BLOKLAYICI park kazanır",
                  f"gelen: {k[0]['durum']}")

    # ── M4 · BAĞSIZ SATIRA DOKUNMAZ ─────────────────────────────────────────
    print("M4 · bağlı kalemi OLMAYAN satıra dokunulmaz (miras uydurulmaz)")
    k = [kayit("indeks:4.1", indeks="4.1")]
    n = dk.durum_mirasi(k)
    hata += bekle(k[0]["durum"] == "ACIK" and n == 0,
                  "bağsız satır AÇIK kaldı", f"gelen: {k[0]['durum']}, n={n}")

    # ── M5 · AÇIK HÜKÜM MİRASI EZER ─────────────────────────────────────────
    print("M5 · elle 'açık bırakıldı' denen satırı miras KAPATAMAZ")
    k = [kayit("indeks:5.1", indeks="5.1", _hukum="2026-09-07"),
         kayit("pk:I", "YAPILDI", "5.1")]
    dk.durum_mirasi(k)
    hata += bekle(k[0]["durum"] == "ACIK",
                  "hükümlü satır korundu — karar silinmedi",
                  f"gelen: {k[0]['durum']}")

    # ── M6 · SIRA ───────────────────────────────────────────────────────────
    # Miras HÜKÜMDEN SONRA koşmalı; yoksa bugünkü hükümler yayılmaz.
    # Kaynakta bu, `topla` → `hukumleri_uygula` → `durum_mirasi` sırasıdır.
    print("M6 · miras HÜKÜMDEN SONRA koşar (kaynakta sıra çivili)")
    ham = (Path(__file__).resolve().parent / "defter_kur.py").read_text(encoding="utf-8")
    # 🔴 YORUM AYIKLANIR — VE SEBEBİ BİR MUTASYON: MI4 çağrıyı YORUMA çevirdi
    # (`# n_durum = durum_mirasi(...)`) ve bu sınav onu KOD sandı, yeşil kaldı.
    # Yorum kodu taklit eder ([[feedback_yorum_kodu_taklit_eder]]); metin
    # nöbetleri ÖNCE yorumu atar, sonra arar.
    # SATIR-SONU yorumu da atılır: ilk denemem yalnız `#` ile BAŞLAYAN
    # satırları atıyordu ve `pass  # n_durum = durum_mirasi(...)` kaçtı.
    src = "\n".join(l.split("#", 1)[0] for l in ham.split("\n"))
    i_huk = src.find("n_hukum, yetim = hukumleri_uygula(kayitlar)")
    i_mir = src.find("n_durum = durum_mirasi(kayitlar)")
    hata += bekle(i_huk != -1 and i_mir != -1 and i_huk < i_mir,
                  "çağrı sırası: hüküm ÖNCE, miras SONRA",
                  f"hukum@{i_huk} miras@{i_mir}")

    print()
    if hata:
        print(f"🔴 MİRAS SINAVI: {hata} kırık")
        return 1
    print("✅ MİRAS SINAVI: 6 sınav da geçti (miras DAR ve karar EZİLMİYOR)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
