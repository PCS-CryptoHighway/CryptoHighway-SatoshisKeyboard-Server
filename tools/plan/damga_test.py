#!/usr/bin/env python3
"""damga_test.py — İNDEKS DAMGASI sınıflandırmasının kendi sınavı (2026-09-08).

═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
`00-INDEKS.md`in TALEP tablosu her satıra bir `damga` yazıyor ve **44 satır**
`DAİMÎ→<alt-faz>` diyor: "bu bir İŞ değil bir KURAL, ihlalini şu alt-fazın
kapısı ölçer". `indeks_kapisi` bunu ZATEN okuyor ve raporunda basıyor.
Ama `defter_kur` o sütunu HİÇ okumuyordu — 44 daimî kural `ACIK` doğuyor,
merdivenin tepesinde duruyor ve HER DEMETTE slot yiyordu.

Ben onları TURDA BİR TANE elle sınıflandırıyordum; yedisini öyle yaptım.
Üçüncü kez aynı deseni elle işlemek [[feedback_hatirlamak_mekanizma_degil]]'in
ta kendisiydi — çözüm artık DESENDEN türetiliyor.

⚠ VE BİR SINIFLANDIRMA KURALI SINANMIYORSA EN TEHLİKELİ HÂLİNE GELİR: bir işi
"kural" ilan etmek onu kuyruktan ÇIKARIR. Yanlış çıkarılan bir iş, ölçülmeden
gömülmüş bir borçtur. Bu dosya kuralın DAR kaldığını çivller.

  D1 · DAMGALI TALEP SINIFLANIR   `DAİMÎ→…` damgası olan ACIK talep → DAIMI
  D2 · DAMGASIZ TALEBE DOKUNMAZ   damga başka bir şeyse ACIK kalır
  D3 · "İÇİNDE GEÇİYOR" YETMEZ    damga DAİMÎ ile BAŞLAMALI, içermesi yetmez
  D4 · AÇIK HÜKÜM DAMGAYI EZER    `_hukum` taşıyan satır dokunulmaz
  D5 · KAPALI SATIR GERİ AÇILMAZ  yalnız ACIK satır sınıflanır
  D6 · YALNIZ TALEP               `pk:` / `indeks:` kalemine dokunmaz
  D7 · SIRA                       damga HÜKÜMDEN SONRA koşar (kaynakta çivili)

Mutasyon reçetesi (elle):
  MDG1 `_hukum` koruması sökülür         ⇒ D4 🔴
  MDG2 `startswith` → `in`               ⇒ D3 🔴
  MDG3 `durum != ACIK` kapısı kalkar     ⇒ D5 🔴
  MDG4 `talep:` öneki gevşer             ⇒ D6 🔴

Kullanım: python3 tools/plan/damga_test.py   (çıkış 0 = yedi sınav da geçti)
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import defter_kur  # noqa: E402


def kayit(kid, durum="ACIK", **ek):
    k = {"id": kid, "tur": "is", "durum": durum, "agirlik": 1, "sinif": None,
         "siddet": None, "kapi": "", "metin": kid, "kaynak": "sinav",
         "indeks": None, "gerekce": ""}
    k.update(ek)
    return k


def tablolar(talep_satirlari):
    """`(fazlar, altfaz, pk_t, talep_t)` — yalnız dördüncüsü okunuyor."""
    return ([], [], [], talep_satirlari)


def bekle(kosul, ad, detay=""):
    if kosul:
        print(f"  ✅ {ad}")
        return 0
    print(f"  🔴 {ad}" + (f"\n     {detay}" if detay else ""))
    return 1


def main():
    hata = 0

    # ── D1 · DAMGALI TALEP SINIFLANIR ─────────────────────────────────────
    ks = [kayit("talep:T-1")]
    n = defter_kur.damga_sinifi(ks, tablolar([{"id": "T-1", "altfaz": "1.1",
                                               "damga": "DAİMÎ→1.1 (kapı)"}]))
    hata += bekle(n == 1 and ks[0]["durum"] == "DAIMI",
                  "D1: `DAİMÎ→` damgalı ACIK talep DAIMI olur", str(ks[0]["durum"]))

    # ── D2 · DAMGASIZ TALEBE DOKUNMAZ ─────────────────────────────────────
    ks = [kayit("talep:T-2")]
    defter_kur.damga_sinifi(ks, tablolar([{"id": "T-2", "altfaz": "1.1",
                                           "damga": "KAPANDI(build 250) — 1.1"}]))
    hata += bekle(ks[0]["durum"] == "ACIK",
                  "D2: başka damgalı talep ACIK kalır", str(ks[0]["durum"]))

    # ── D3 · "İÇİNDE GEÇİYOR" YETMEZ ──────────────────────────────────────
    # 🔴 Bu sınav bir SÜS DEĞİL: damga sözlüğünde `KAPANDI(<kanıt>)` biçimi
    # var ve kanıt metni içinde "DAİMÎ" kelimesi geçebilir. `in` ile yazılmış
    # bir kural o satırı kuyruktan ÇIKARIRDI ([[feedback_varlik_sorgusu_kordur]]).
    ks = [kayit("talep:T-3")]
    defter_kur.damga_sinifi(ks, tablolar([{"id": "T-3", "altfaz": "1.1",
                                           "damga": "KAPANDI(eskiden DAİMÎ sayılıyordu) — 1.1"}]))
    hata += bekle(ks[0]["durum"] == "ACIK",
                  "D3: damga DAİMÎ ile BAŞLAMALI, içermesi yetmez", str(ks[0]["durum"]))

    # ── D4 · AÇIK HÜKÜM DAMGAYI EZER ──────────────────────────────────────
    ks = [kayit("talep:T-4", _hukum=True)]
    defter_kur.damga_sinifi(ks, tablolar([{"id": "T-4", "altfaz": "1.1",
                                           "damga": "DAİMÎ→1.1"}]))
    hata += bekle(ks[0]["durum"] == "ACIK",
                  "D4: üstüne HÜKÜM yazılmış satıra dokunmaz", str(ks[0]["durum"]))

    # ── D5 · KAPALI SATIR GERİ AÇILMAZ ────────────────────────────────────
    ks = [kayit("talep:T-5", durum="YAPILDI")]
    defter_kur.damga_sinifi(ks, tablolar([{"id": "T-5", "altfaz": "1.1",
                                           "damga": "DAİMÎ→1.1"}]))
    hata += bekle(ks[0]["durum"] == "YAPILDI",
                  "D5: yalnız ACIK satır sınıflanır (kapanmış geri açılmaz)",
                  str(ks[0]["durum"]))

    # ── D6 · YALNIZ TALEP ─────────────────────────────────────────────────
    ks = [kayit("pk:T-6"), kayit("indeks:T-6")]
    defter_kur.damga_sinifi(ks, tablolar([{"id": "T-6", "altfaz": "1.1",
                                           "damga": "DAİMÎ→1.1"}]))
    hata += bekle(all(k["durum"] == "ACIK" for k in ks),
                  "D6: `pk:` ve `indeks:` kalemine DOKUNMAZ",
                  str([k["durum"] for k in ks]))

    # ── D7 · SIRA: damga HÜKÜMDEN SONRA (KAYNAKTA çivili) ────────────────
    # Yorumlar AYIKLANIR — yorum kodu taklit eder, ve bu dosyanın kendi
    # başlığı da o çağrıları ANIYOR ([[feedback_yorum_kodu_taklit_eder]]).
    kaynak = (Path(__file__).resolve().parent / "defter_kur.py").read_text(encoding="utf-8")
    kod = "\n".join(l.split("#", 1)[0] for l in kaynak.splitlines())
    i_h = kod.find("n_hukum, yetim = hukumleri_uygula(")
    i_d = kod.find("n_damga = damga_sinifi(")
    hata += bekle(0 < i_h < i_d,
                  "D7: `damga_sinifi` çağrısı `hukumleri_uygula`dan SONRA",
                  f"hüküm@{i_h} damga@{i_d}")

    print()
    if hata:
        print(f"🔴 DAMGA SINAVI: {hata} kırık")
        return 1
    print("✅ DAMGA SINAVI: 7 sınav da geçti (sınıflandırma DAR ve karar EZİLMİYOR)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
