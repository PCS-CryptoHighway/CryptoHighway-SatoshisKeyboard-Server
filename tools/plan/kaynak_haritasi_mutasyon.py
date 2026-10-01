#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""KAYNAK HARİTASI KAPISI — MUTASYON KARNESİ (2026-10-02 · S-INDEKS-2.0).

Kapının her yasası bir KOPYADA kırılır ve DOĞRU SEBEPLE yandığı mesajıyla
doğrulanır — rc tek başına yetmez ([[feedback_kapi_kanit_imha]]): her senaryo
beklenen HÜKÜM satırını arar, yanlış hükmü (ör. kök kaybında "çözülemedi")
yasaklar ve `Traceback` görmez.

⚠ HİÇBİR GERÇEK DOSYAYA YAZILMAZ: kapı `tempfile` altına kopyalanır, kopyada
yalnız `IDX` ve `HARITA` sabitleri geçici dosyalara çevrilir (çapa sayısı
birebir 1, kopya önce DERLENİR — derlenmeyen mutasyon askıda kalır). Gerçek
indeks ve harita yalnız OKUNUR. Kapının sha256'sı ÖNCE ve SONRA basılır.

Senaryolar:
  K0  KONTROL       değişmemiş kopya → ✅ (aksi hâlde her kırmızı anlamsız)
  M1  HAYALET       2.0 indeksinde bir kaynak hayalet ada döner → 🔴 Y1
  M1b SONEK         `IOS/DURUM.md` → `IOS-yok/DURUM.md` (çıplak ad diskte VAR)
                    → 🔴 Y1 · eski çıplak ad eşlemesi bunu "çözerdi"
  M2  KÖK KAYBI     KOKLER'den 2.0 proje kökü sökülür → 🔴 "KÖK KAYBI",
                    "çözülemedi" DEĞİL
  M3  VAKUM         indeks boşalır → 🔴 VAKUM · M3b indeks yok → 🔴 VAKUM
  M4  HARİTA        haritadan bir ad silinir → 🔴 Y2 "HARİTA BAYAT"
  T   TARİH İKİZİ   gerçek kapı sahte tarihlerde (bugün · 2026-10-06 ·
                    2027-01-01) → ✅; ikizin ısırdığı kanarya ile kanıtlanır
  S   STATİK        kapının AST'inde tarih/saat ithali ve 1.3 muafiyet
                    adları YOK; ölçülen indeks `00-INDEKS-2.0.md`

Kullanım:  python3 tools/plan/kaynak_haritasi_mutasyon.py
           (`PLANS_DIR` verilirse kapı gibi o aynayı okur.)
"""
import ast
import datetime
import hashlib
import os
import py_compile
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KAPI = KOK / "tools/plan/kaynak_haritasi_kapisi.py"
PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
IDX = PLANS / "fazlar/00-INDEKS-2.0.md"
HARITA = PLANS / "fazlar/KAYNAK-HARITASI.md"
IDX_SATIRI = 'IDX = PLANS / "fazlar/00-INDEKS-2.0.md"\n'
HARITA_SATIRI = 'HARITA = PLANS / "fazlar/KAYNAK-HARITASI.md"\n'
SK_SATIRI = "    SK,  # 2.0 proje kökü"
BUGUN = datetime.date.today().isoformat()
SAHTE_TARIHLER = [BUGUN, "2026-10-06", "2027-01-01"]

# Tarih ikizi: `datetime.date/datetime` ve `time.time` sahte güne çivilenir,
# sonra hedef betik `__main__` olarak koşar. Kapı tarih okursa bu günü görür.
IKIZ = r'''
import sys, datetime as _d, time as _t, runpy
Y, M, D = map(int, sys.argv[1].split("-"))
class _Tarih(_d.date):
    @classmethod
    def today(cls): return cls(Y, M, D)
class _An(_d.datetime):
    @classmethod
    def now(cls, tz=None): return cls(Y, M, D, 12, 0, 0, tzinfo=tz)
    @classmethod
    def today(cls): return cls(Y, M, D, 12, 0, 0)
    @classmethod
    def utcnow(cls): return cls(Y, M, D, 12, 0, 0)
_d.date = _Tarih; _d.datetime = _An
_s = _An(Y, M, D, 12).timestamp(); _t.time = lambda: _s
sys.argv = sys.argv[2:]
runpy.run_path(sys.argv[0], run_name="__main__")
'''
KANARYA = r'''
import datetime, time
print("KANARYA", datetime.date.today().isoformat(),
      datetime.datetime.now().date().isoformat(),
      datetime.date.fromtimestamp(time.time()).isoformat())
'''


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16]


def kos(betik: Path, *arg, tarih=None):
    komut = ([sys.executable, "-c", IKIZ, tarih, str(betik), *arg] if tarih
             else [sys.executable, str(betik), *arg])
    r = subprocess.run(komut, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def kopya(tmp: Path, ad: str, indeks: str, harita: str, kok_sok=False) -> Path:
    """Kapının kopyası: IDX/HARITA geçici dosyalara; istenirse SK kökü sökülü."""
    d = tmp / ad
    d.mkdir()
    (d / "indeks.md").write_text(indeks, encoding="utf-8")
    (d / "harita.md").write_text(harita, encoding="utf-8")
    kaynak = KAPI.read_text(encoding="utf-8")
    for capa in (IDX_SATIRI, HARITA_SATIRI):
        if kaynak.count(capa) != 1:
            raise SystemExit("🔴 ÇAPA KAYBOLDU: %r kapıda %d kez (1 olmalı) — "
                             "mutasyon kurulamadı" % (capa.strip(), kaynak.count(capa)))
    kaynak = kaynak.replace(IDX_SATIRI, "IDX = Path(%r)\n" % str(d / "indeks.md"))
    kaynak = kaynak.replace(HARITA_SATIRI, "HARITA = Path(%r)\n" % str(d / "harita.md"))
    if kok_sok:
        satir = [s for s in kaynak.splitlines(True) if s.startswith(SK_SATIRI)]
        if len(satir) != 1:
            raise SystemExit("🔴 ÇAPA KAYBOLDU: %r kapıda %d kez (1 olmalı)"
                             % (SK_SATIRI, len(satir)))
        kaynak = kaynak.replace(satir[0], "")
    p = d / "kapi.py"
    p.write_text(kaynak, encoding="utf-8")
    py_compile.compile(str(p), doraise=True)
    return p


def degistir(metin: str, eski: str, yeni: str) -> str:
    """Yalnız `KAYNAK (faz):` satırlarında değiştirir. 🔴 İlk yazımda düz
    `replace` başlıktaki ÖRNEK metne (`IOS/DURUM.md` = …) düştü ve M1b sahte
    yeşil verdi: mutasyon ölçülen satıra değil düzyazıya uygulanmıştı."""
    satirlar = metin.splitlines(True)
    isabet = 0
    for i, s in enumerate(satirlar):
        if s.startswith("KAYNAK (faz):") and eski in s:
            isabet += s.count(eski)
            satirlar[i] = s.replace(eski, yeni)
    if not isabet:
        raise SystemExit("🔴 ÇAPA KAYBOLDU: %r hiçbir KAYNAK satırında yok" % eski)
    return "".join(satirlar)


def statik():
    """S: tarih/saat ithali ve 1.3 muafiyet adları kapının KODUNDA yok."""
    agac = ast.parse(KAPI.read_text(encoding="utf-8"))
    ithal, adlar, idx_ok = set(), set(), False
    for n in ast.walk(agac):
        if isinstance(n, ast.Import):
            ithal |= {a.name.split(".")[0] for a in n.names}
        elif isinstance(n, ast.ImportFrom):
            ithal.add((n.module or "").split(".")[0])
        elif isinstance(n, ast.Name):
            adlar.add(n.id)
        elif isinstance(n, ast.Assign) and any(
                isinstance(t, ast.Name) and t.id == "IDX" for t in n.targets):
            idx_ok = any(isinstance(c, ast.Constant) and c.value == "fazlar/00-INDEKS-2.0.md"
                         for c in ast.walk(n.value))
    yasak_ithal = ithal & {"datetime", "time", "calendar"}
    yasak_ad = adlar & {"ARSIV_1_3", "ARSIV_SON_KULLANMA", "INDEKS_2_0"}
    sorun = []
    if yasak_ithal:
        sorun.append("tarih/saat ithali: %s" % sorted(yasak_ithal))
    if yasak_ad:
        sorun.append("1.3 muafiyet adı kodda: %s" % sorted(yasak_ad))
    if not idx_ok:
        sorun.append("IDX `fazlar/00-INDEKS-2.0.md` değil")
    return sorun


def main() -> int:
    if not IDX.exists() or not HARITA.exists():
        print("🔴 ÖLÇÜLEMEDİ: %s ya da %s yok — mutasyonun kıracağı bir "
              "gerçek yok (yeşil SAYILMAZ)." % (IDX, HARITA.name))
        return 2
    indeks = IDX.read_text(encoding="utf-8")
    harita = HARITA.read_text(encoding="utf-8")
    once = sha(KAPI)
    print("KAPI sha256 ÖNCE  %s · indeks %s · harita %s · PLANS %s"
          % (once, sha(IDX), sha(HARITA), PLANS))

    with tempfile.TemporaryDirectory(prefix="kaynak-mut-") as t:
        tmp = Path(t)
        bos_harita_satiri = [s for s in harita.splitlines(True)
                             if s.startswith("| `DERSLER.md` |")]
        if len(bos_harita_satiri) != 1:
            raise SystemExit("🔴 ÇAPA KAYBOLDU: haritada `DERSLER.md` satırı yok")
        senaryolar = [
            ("K0 KONTROL", kopya(tmp, "k0", indeks, harita), 0,
             ["✅ FAZ KAYNAKLARI ÇÖZÜLÜYOR"], ["🔴"]),
            ("M1 HAYALET", kopya(tmp, "m1", degistir(
                indeks, "`M3-MIMARI-NOTU.md`", "`M3-MIMARI-NOTU-HAYALET.md`"), harita), 1,
             ["🔴 İNDEKS HAYALET KAYNAĞA", "✕ M3-MIMARI-NOTU-HAYALET.md"], ["✅"]),
            ("M1b SONEK", kopya(tmp, "m1b", degistir(
                indeks, "`IOS/DURUM.md`", "`IOS-yok/DURUM.md`"), harita), 1,
             ["🔴 İNDEKS HAYALET KAYNAĞA", "✕ IOS-yok/DURUM.md"], ["✅"]),
            ("M2 KÖK KAYBI", kopya(tmp, "m2", indeks, harita, kok_sok=True), 2,
             ["🔴 KÖK KAYBI", "KOKLER'de yok", "CryptoHighway-SatoshisKeyboard"],
             ["çözülemedi", "✅"]),
            ("M3 VAKUM", kopya(tmp, "m3", "", harita), 2,
             ["🔴 VAKUM"], ["✅"]),
            ("M4 HARİTA", kopya(tmp, "m4", indeks,
                                harita.replace(bos_harita_satiri[0], "")), 1,
             ["🔴 HARİTA BAYAT", "haritada YOK : DERSLER.md"], ["✅"]),
        ]
        m3b = kopya(tmp, "m3b", indeks, harita)
        (tmp / "m3b" / "indeks.md").unlink()
        senaryolar.append(("M3b İNDEKS YOK", m3b, 2, ["🔴 VAKUM", "yok"], ["✅"]))

        sonuc = []
        for ad, betik, rc_bek, olmali, olmamali in senaryolar:
            rc, out = kos(betik)
            ok = (rc == rc_bek and "Traceback" not in out
                  and all(s in out for s in olmali)
                  and not any(s in out for s in olmamali))
            sonuc.append(ok)
            print("%s %-15s rc=%d (beklenen %d) · %s"
                  % ("✅" if ok else "🔴", ad, rc, rc_bek, out.strip().splitlines()[0]))
            if not ok:
                print("   ÇIKTI:\n   " + out.replace("\n", "\n   "))

    # T · tarih ikizi — önce kanarya ısırıyor mu, sonra gerçek kapı
    with tempfile.TemporaryDirectory(prefix="kaynak-ikiz-") as t:
        kanarya = Path(t) / "kanarya.py"
        kanarya.write_text(KANARYA, encoding="utf-8")
        for gun in SAHTE_TARIHLER:
            _, k_out = kos(kanarya, tarih=gun)
            k_ok = k_out.split() == ["KANARYA", gun, gun, gun]
            rc, out = kos(KAPI, tarih=gun)
            ok = k_ok and rc == 0 and "Traceback" not in out and "✅ FAZ KAYNAKLARI ÇÖZÜLÜYOR" in out
            sonuc.append(ok)
            print("%s T @ %s       kanarya %s · rc=%d · %s"
                  % ("✅" if ok else "🔴", gun, "ısırıyor" if k_ok else "ISIRMIYOR (%s)" % k_out.strip(),
                     rc, out.strip().splitlines()[-1] if out.strip() else "(boş çıktı)"))

    sorun = statik()
    sonuc.append(not sorun)
    print("%s S STATİK        %s" % ("✅" if not sorun else "🔴",
                                    "tarih/saat ithali 0 · 1.3 muafiyet adı 0 · IDX = 00-INDEKS-2.0.md"
                                    if not sorun else " · ".join(sorun)))

    sonra = sha(KAPI)
    print("KAPI sha256 SONRA %s%s" % (sonra, "" if sonra == once else "  🔴 DEĞİŞTİ"))
    if sonra != once:
        return 1
    gecen = sum(sonuc)
    print("%s %d/%d senaryo" % ("✅" if gecen == len(sonuc) else "🔴", gecen, len(sonuc)))
    return 0 if gecen == len(sonuc) else 1


sys.exit(main())
