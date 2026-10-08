"""SK I18N EVİ · MUTASYON SINAVI (S-A2, 2026-09-28)

`sk_i18n_parite_guard.py` her yasası bozulunca KIRMIZI olmalı, kendi yasasının
adıyla. Katalog geçici bir köke kopyalanır, orada bozulur; depo ağacına
dokunulmaz.

  M1  TR'den bir anahtar silinir                  → I2 PARİTE
  M2  EN'e fazladan anahtar eklenir               → I2 PARİTE (+ I6)
  M3  TR değeri boşaltılır                        → I3 BOŞ
  M4  TR değeri yalnız boşluk                     → I3 BOŞ
  M5  bir TR grup dosyası silinir                 → I1 DOSYA
  M6  değer iç içe nesne olur                     → I1 DOSYA
  M7  anahtar `sk.` ön ekini geri alır            → I4 BİÇİM
  M8  yer tutucu ham iOS `%@`e döner              → I4 BİÇİM
  M9  TR yer tutucusu düşer                       → I5 YER TUTUCU
  M10 manifest toplamı elle değişir               → I6 MANİFEST
  M11 manifest grup sayısı elle değişir           → I6 MANİFEST
  M12 manifest yerTutucu listesinden biri düşer   → I5 YER TUTUCU
  M13 EN klasörü yok                              → 2 (ÖLÇÜLEMEDİ, temiz değil)
  M14 TR'den silinen anahtar bekleyen'e yazılır   → YEŞİL değil KONTROL (izinli istisna)
  M15 bekleyen listede ama TR'de duruyor          → I2 PARİTE (bayat bekleyen)
  M16 bekleyen listesinde EN'de olmayan anahtar   → I2 PARİTE
  M17 biçim dizesinde iOS `%%` kaçışı geri döner  → I4 BİÇİM
  M18 `%%d`: kaçışın ardındaki harf belirteç sanılmasın, `%%` yine yakalansın → I4 BİÇİM
  M19 onaysiz girdisinin TR'si silinir (TR yok → bekleyen'dir)  → I7 ONAYSIZ   (Blok 104)
  M20 onaysiz girdisi bekleyen'e de yazılır (iki defter kesişir) → I7 ONAYSIZ
  M21 onaysiz'de EN'de olmayan anahtar (bayat defter)             → I7 ONAYSIZ
  M22 onaysiz girdisi yinelenir                                   → I7 ONAYSIZ
  M23 onaysiz'de EN+TR'si olan anahtar (izinli)                   → YEŞİL değil KONTROL

KONTROL: dokunulmamış kopya YEŞİL kalmalı.

Koşum:  python3 tools/nobet/sk_i18n_mutasyon.py
Karne:  tools/nobet/sk-i18n-mutasyon-karnesi.txt
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = KOK / "tools/nobet/sk_i18n_parite_guard.py"
KARNE = Path(__file__).resolve().parent / "sk-i18n-mutasyon-karnesi.txt"


def js(p, f=None):
    v = json.loads(p.read_text(encoding="utf-8"))
    if f:
        f(v)
        p.write_text(json.dumps(v, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return v


def ilk(d):
    return next(iter(d))


def m_sil(k):  # TR bar'dan ilk anahtar
    js(k / "i18n/tr/bar.json", lambda d: d.pop(ilk(d)))


def m_ekle(k):
    js(k / "i18n/en/bar.json", lambda d: d.__setitem__("yeni.anahtar", "New"))


def m_bos(k):
    js(k / "i18n/tr/cip.json", lambda d: d.__setitem__(ilk(d), ""))


def m_bosluk(k):
    js(k / "i18n/tr/cekmece.json", lambda d: d.__setitem__(ilk(d), "   "))


def m_dosya(k):
    (k / "i18n/tr/sekme.json").unlink()


def m_ic_ice(k):
    js(k / "i18n/en/cip.json", lambda d: d.__setitem__("lfa", {"equipment": "x"}))


def m_onek(k):
    def f(d):
        a = ilk(d)
        d[f"sk.pil.{a}"] = d.pop(a)
    js(k / "i18n/tr/pil.json", f)
    js(k / "i18n/en/pil.json", f)


def m_ham(k):
    js(k / "i18n/en/iz.json", lambda d: d.__setitem__("sonOlcum", "last measured %@ UTC"))


def m_yer_dus(k):
    js(k / "i18n/tr/iz.json", lambda d: d.__setitem__("sonOlcum", "son ölçüm UTC"))


def m_toplam(k):
    js(k / "index.json", lambda d: d["i18n"].__setitem__("anahtar", 245))


def m_grup(k):
    js(k / "index.json", lambda d: d["i18n"]["grup"].__setitem__("bar", 7))


def m_yt(k):
    js(k / "index.json", lambda d: d["i18n"]["yerTutucu"].pop("iz:sonOlcum"))


def m_en_yok(k):
    shutil.rmtree(k / "i18n/en")


def _bekleyen(k, liste):
    js(k / "index.json", lambda d: d["i18n"].__setitem__("bekleyen", {"tr": liste}))


def m_bekleyen_izinli(k):  # kontrol: izinli istisna yeşil kalmalı
    anahtar = ilk(js(k / "i18n/tr/bar.json"))
    js(k / "i18n/tr/bar.json", lambda d: d.pop(anahtar))
    _bekleyen(k, [f"bar:{anahtar}"])


def m_bekleyen_bayat(k):
    _bekleyen(k, [f"bar:{ilk(js(k / 'i18n/tr/bar.json'))}"])


def m_bekleyen_yetim(k):
    _bekleyen(k, ["bar:yok.boyle.anahtar"])


def _onaysiz(k, liste):
    js(k / "index.json", lambda d: d["i18n"].__setitem__("onaysiz", {"tr": liste}))


def m_onaysiz_tr_yok(k):
    anahtar = ilk(js(k / "i18n/tr/bar.json"))
    js(k / "i18n/tr/bar.json", lambda d: d.pop(anahtar))
    _onaysiz(k, [f"bar:{anahtar}"])


def m_onaysiz_bekleyen(k):
    anahtar = ilk(js(k / "i18n/tr/bar.json"))
    js(k / "i18n/tr/bar.json", lambda d: d.pop(anahtar))
    _bekleyen(k, [f"bar:{anahtar}"])
    _onaysiz(k, [f"bar:{anahtar}"])


def m_onaysiz_yetim(k):
    _onaysiz(k, ["bar:yok.boyle.anahtar"])


def m_onaysiz_yinele(k):
    anahtar = ilk(js(k / "i18n/tr/bar.json"))
    _onaysiz(k, [f"bar:{anahtar}", f"bar:{anahtar}"])


def m_onaysiz_izinli(k):  # kontrol: EN+TR'si olan anahtar defterde yeşil kalmalı
    _onaysiz(k, [f"bar:{ilk(js(k / 'i18n/tr/bar.json'))}"])


def m_yuzde(k):
    js(k / "i18n/tr/ajan.json", lambda d: d.__setitem__("trailingEtiketi", "Trailing stop %%{{p1}}"))


def m_yuzde_d(k):
    js(k / "i18n/tr/ajan.json", lambda d: d.__setitem__("trailingEtiketi", "Trailing stop %%done {{p1}}"))


MUTASYONLAR = [
    ("M1", "TR'den bir anahtar silinir", m_sil, 1, "I2 PARİTE"),
    ("M2", "EN'e fazladan anahtar", m_ekle, 1, "I2 PARİTE"),
    ("M3", "TR değeri boş", m_bos, 1, "I3 BOŞ"),
    ("M4", "TR değeri yalnız boşluk", m_bosluk, 1, "I3 BOŞ"),
    ("M5", "TR grup dosyası silinir", m_dosya, 1, "I1 DOSYA"),
    ("M6", "değer iç içe nesne", m_ic_ice, 1, "I1 DOSYA"),
    ("M7", "anahtar sk. ön ekini geri alır", m_onek, 1, "I4 BİÇİM"),
    ("M8", "yer tutucu ham %@", m_ham, 1, "I4 BİÇİM"),
    ("M9", "TR yer tutucusu düşer", m_yer_dus, 1, "I5 YER TUTUCU"),
    ("M10", "manifest toplamı elle", m_toplam, 1, "I6 MANİFEST"),
    ("M11", "manifest grup sayısı elle", m_grup, 1, "I6 MANİFEST"),
    ("M12", "manifest yerTutucu eksik", m_yt, 1, "I5 YER TUTUCU"),
    ("M13", "EN klasörü yok", m_en_yok, 2, "ÖLÇÜLEMEDİ"),
    ("M14", "TR eksik ama bekleyen listesinde (izinli, KONTROL)", m_bekleyen_izinli, 0, "TR bekleyen 1"),
    ("M15", "bekleyen listede ama TR'de duruyor", m_bekleyen_bayat, 1, "I2 PARİTE"),
    ("M16", "bekleyen EN'de olmayan anahtar", m_bekleyen_yetim, 1, "I2 PARİTE"),
    ("M17", "biçim dizesinde iOS %% kaçışı", m_yuzde, 1, "I4 BİÇİM"),
    ("M18", "%%d kaçışı (belirteç sanılmadan) yakalanır", m_yuzde_d, 1, "iOS yüzde kaçışı"),
    ("M19", "onaysiz girdisinin TR'si yok", m_onaysiz_tr_yok, 1, "I7 ONAYSIZ"),
    ("M20", "onaysiz girdisi bekleyen'de de", m_onaysiz_bekleyen, 1, "I7 ONAYSIZ"),
    ("M21", "onaysiz EN'de olmayan anahtar", m_onaysiz_yetim, 1, "I7 ONAYSIZ"),
    ("M22", "onaysiz girdisi yinelenir", m_onaysiz_yinele, 1, "I7 ONAYSIZ"),
    ("M23", "onaysiz EN+TR'si olan anahtar (izinli, KONTROL)", m_onaysiz_izinli, 0, "TR onaysız 1"),
]


def kos(kok):
    r = subprocess.run([sys.executable, str(NOBET), "--kok", str(kok)], capture_output=True, text=True)
    return r.returncode, r.stdout


def kopya(tmp):
    kok = Path(tmp) / "kok"
    shutil.copytree(KOK / "src/content/sk", kok / "src/content/sk")
    return kok


def main():
    satirlar = ["SK I18N EVİ · MUTASYON KARNESİ (S-A2 2026-09-28 · yeniden tohum 862 anahtar 2026-09-30)", ""]
    kotu = 0
    yakalanan = 0
    with tempfile.TemporaryDirectory() as tmp:
        kod, cikti = kos(kopya(tmp))
        ok = kod == 0
        kotu += not ok
        satirlar.append(f"M0 · dokunulmamış kopya → {'YEŞİL' if ok else 'KIRMIZI ✕'}  ({cikti.strip().splitlines()[0]})")
    for ad, tarif, fn, beklenen, yasa in MUTASYONLAR:
        with tempfile.TemporaryDirectory() as tmp:
            kok = kopya(tmp)
            fn(kok / "src/content/sk")
            kod, cikti = kos(kok)
            yakalandi = kod == beklenen and yasa in cikti
            kotu += not yakalandi
            yakalanan += yakalandi
            satirlar.append(f"{ad} · {tarif}")
            satirlar.append(f"    {'✓' if yakalandi else '✕ KAÇTI'} çıkış {kod} (beklenen {beklenen}) · '{yasa}' adıyla: {'EVET' if yasa in cikti else 'HAYIR'}")
            for s in [s for s in cikti.splitlines() if "✕" in s or "ÖLÇÜLEMEDİ" in s][:2]:
                satirlar.append(f"      {s.strip()}")
    satirlar += ["", f"SONUÇ: {yakalanan}/{len(MUTASYONLAR)} mutasyon yakalandı · kontrol + mutasyon kaçağı {kotu}"]
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
