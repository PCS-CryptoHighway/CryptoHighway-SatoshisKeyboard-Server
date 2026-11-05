"""SK I18N EVİ ↔ iOS AYNASI · MUTASYON SINAVI (2026-09-30 · yön 2026-11-05)

`tests/sk/i18n-tohum-ayna.test.ts` her bozulmada KIRMIZI olmalı, beklenen
yasa(lar)ın adıyla; «Server önce» satırlarında (Y*) ise YEŞİL kalmalı. Yön
(EL-KITABI «i18n yönü»): metin Server'da doğar, iOS çeker. Server'ın kendi
metnini değiştirmesi ihlal değildir (iOS geride kalır); ihlal = aynası güncel
dosyada iOS'un Server'dan sapması, iOS'ta doğan metin, Server iç tutarsızlığı,
üretecin katalog yazması. Server mutasyonları DEPO AĞACINDA yapılır ve her
adımdan sonra `git checkout HEAD --` ile geri alınır (başlamadan ilgili yollar
temiz olmalı — değilse sınav 2 döner). iOS mutasyonları iOS'un GEÇİCİ
KOPYASINDA yapılır (`CHW_IOS_KOK` → geçici klasör); iOS deposuna yazılmaz.

  T0 KONTROL — dokunulmamış ağaç                                      → 12/12 yeşil
  T1 eski 244'lük katalog + manifesti (origin/sk 6df614c7)            → A1 (manifest diskten üretilenle aynı değil)
  T2 iOS: aynası güncel dosyada bir TR satırı elle değişir            → A1 A4
  T3 manifest özgün belirteci `%@` → `%d`                             → A1 A4
  T4 `%%` sızıntısı: biçim dizesinde JSON'a çift yüzde                → A1
  T5 manifestte olmayan bayat grup dosyası                            → A1 A3
  T6 iOS TR'si VAR olan anahtar "bekleyen"e alınır (TR düşer)         → A1 A5
  T7 üretecin `%%` çözümü geri alınır (ters çözüm)                    → A1
  T8 iOS okunamaz (CHW_IOS_KOK yok)                                   → süit kırmızı (atlanmaz)
  T9 bir grubun TR anahtarı silinir, manifest yazılmaz                → A1 A2
  T10 onaysız anahtarın TR JSON satırı silinir (defter "TR var" der)  → A1 A2 A6
  T11 onaysız anahtar bekleyen'e de yazılır (iki defter kesişir)      → A1 A5 A6
  T12 onaysız defterine katalogda olmayan anahtar girer (bayat defter)→ A1 A6
  T13 iOS: aynası güncel grupta iOS'ta doğan anahtar                  → A1 A2 A4
  T14 üreteç yazımda bir katalog dosyasını ezer (eski tohum yolu)     → N1
  Y1 Server önce: bir değer değişir + manifest üretilir (iOS geride)  → YEŞİL (kırmızı 0)
  Y2 Server önce: yeni EN+TR anahtar + manifest üretilir              → YEŞİL (kırmızı 0)

Koşum (test ortamı, `_test` DB kilidi için): python3 tools/nobet/sk_i18n_ayna_mutasyon.py
Karne: tools/nobet/sk-i18n-ayna-mutasyon-karnesi.txt
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
EV = KOK / "src/content/sk/i18n"
MANIFEST = KOK / "src/content/sk/index.json"
TOHUM = KOK / "tools/sk-icerik/i18n-tohum.mjs"
SUIT = "tests/sk/i18n-tohum-ayna.test.ts"
YOLLAR = ["src/content/sk", "tools/sk-icerik/i18n-tohum.mjs"]
KARNE = Path(__file__).resolve().parent / "sk-i18n-ayna-mutasyon-karnesi.txt"
ESKI_TABAN = "6df614c7"


def git(*a, check=True):
    return subprocess.run(["git", "-C", str(KOK), *a], capture_output=True, text=True, check=check).stdout


def geri_al():
    git("checkout", "HEAD", "--", *YOLLAR)
    git("clean", "-fdq", "--", "src/content/sk")


def js(p, f):
    v = json.loads(p.read_text(encoding="utf-8"))
    f(v)
    p.write_text(json.dumps(v, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


IOS_DOSYALARI = [
    "CryptoHighway/Localization/en.lproj/Localizable.strings",
    "CryptoHighway/Localization/tr.lproj/Localizable.strings",
    "CryptoHighway/SK/Bilgi/icerik/AYNA.json",
]
IOS_KOK = Path(os.environ.get("CHW_IOS_KOK") or (KOK.parent / "IOS"))
IOS_REF = os.environ.get("CHW_IOS_REF") or None


def ios_kopya(tmp: Path) -> Path:
    """iOS'un ölçülen üç dosyasını geçici klasöre kopyalar (ref verilmişse o commit'ten)."""
    for g in IOS_DOSYALARI:
        hedef = tmp / g
        hedef.parent.mkdir(parents=True, exist_ok=True)
        if IOS_REF:
            hedef.write_bytes(subprocess.run(["git", "-C", str(IOS_KOK), "show", f"{IOS_REF}:{g}"], capture_output=True, check=True).stdout)
        else:
            shutil.copy(IOS_KOK / g, hedef)
    return tmp


def ios_satir_degistir(env, dil, eski_bas, yeni):
    yol = Path(env["CHW_IOS_KOK"]) / f"CryptoHighway/Localization/{dil}.lproj/Localizable.strings"
    satirlar = yol.read_text(encoding="utf-8").split("\n")
    i = next(i for i, x in enumerate(satirlar) if x.lstrip().startswith(eski_bas))
    satirlar[i] = yeni if yeni is not None else satirlar[i]
    yol.write_text("\n".join(satirlar), encoding="utf-8")
    return i


def t1_eski(_):
    shutil.rmtree(EV)
    git("checkout", ESKI_TABAN, "--", "src/content/sk/i18n", "src/content/sk/index.json")


def t2_ios_elle(env):
    # bar grubu aynası güncel (52/56 dosya, ölçüldü); ilk TR satırı ayna dışında değişir.
    anahtar = next(iter(json.loads((EV / "tr/bar.json").read_text(encoding="utf-8"))))
    ios_satir_degistir(env, "tr", f'"sk.bar.{anahtar}" = ', f'"sk.bar.{anahtar}" = "ELLE DEĞİŞTİ";')


def t3_ozgun(_):
    def f(m):
        k = next(iter(m["i18n"]["yerTutucu"]))
        m["i18n"]["yerTutucu"][k]["en"][0] = "%d" if m["i18n"]["yerTutucu"][k]["en"][0] != "%d" else "%@"
    js(MANIFEST, f)


def t4_yuzde(_):
    js(EV / "tr/ajan.json", lambda d: d.__setitem__("trailingEtiketi", d["trailingEtiketi"].replace("%", "%%")))


def t5_bayat(_):
    for dil in ("en", "tr"):
        shutil.copy(EV / dil / "bar.json", EV / dil / "eski.json")


def t6_uydurma(_):
    anahtar = next(iter(json.loads((EV / "tr/bar.json").read_text(encoding="utf-8"))))
    js(EV / "tr/bar.json", lambda d: d.pop(anahtar))
    js(MANIFEST, lambda m: m["i18n"].__setitem__("bekleyen", {"tr": [f"bar:{anahtar}"]}))


def t7_uretici(_):
    s = TOHUM.read_text(encoding="utf-8")
    eski = "ozgun.length ? '%' : '%%'"
    assert s.count(eski) == 1, "T7 çapası bulunamadı"
    TOHUM.write_text(s.replace(eski, "'%%'"), encoding="utf-8")


def t8_ios_yok(env):
    env["CHW_IOS_KOK"] = "/yok/boyle/bir/ios"
    env.pop("CHW_IOS_REF", None)


def t9_tr_silinir(_):
    yol = EV / "tr" / "train.json"
    anahtar = next(iter(json.loads(yol.read_text(encoding="utf-8"))))
    js(yol, lambda d: d.pop(anahtar))


def _onaysiz_ilk():
    """`onaysiz.tr`nin ilk girdisi; defter boşsa tutarlı bir girdi eklenir (bar'ın ilk anahtarı)."""
    liste = json.loads(MANIFEST.read_text(encoding="utf-8"))["i18n"]["onaysiz"]["tr"]
    if not liste:
        k = next(iter(json.loads((EV / "tr/bar.json").read_text(encoding="utf-8"))))
        js(MANIFEST, lambda m: m["i18n"]["onaysiz"]["tr"].append(f"bar:{k}"))
        liste = [f"bar:{k}"]
    g, k = liste[0].split(":", 1)
    return liste[0], g, k


def t10_onaysiz_tr_silinir(_):
    _, g, k = _onaysiz_ilk()
    js(EV / "tr" / f"{g}.json", lambda d: d.pop(k))


def t11_onaysiz_bekleyen(_):
    o, _, _ = _onaysiz_ilk()
    js(MANIFEST, lambda m: m["i18n"].__setitem__("bekleyen", {"tr": [o]}))


def t12_onaysiz_bayat(_):
    js(MANIFEST, lambda m: m["i18n"]["onaysiz"]["tr"].append("bar:yok.boyle.anahtar"))


def t13_ios_dogan(env):
    for dil in ("en", "tr"):
        yol = Path(env["CHW_IOS_KOK"]) / f"CryptoHighway/Localization/{dil}.lproj/Localizable.strings"
        yol.write_text(yol.read_text(encoding="utf-8") + '\n"sk.bar.iosta.dogan" = "IOS BORN";\n', encoding="utf-8")


def t14_katalog_yazar(_):
    s = TOHUM.read_text(encoding="utf-8")
    capa = "  manifest.i18n = i18n;\n"
    assert s.count(capa) == 1, "T14 çapası bulunamadı"
    TOHUM.write_text(s.replace(capa, capa + "  writeFileSync(join(EV, 'tr', 'm3.json'), '{}\\n');\n"), encoding="utf-8")


def _manifest_uret():
    subprocess.run(["node", str(TOHUM)], cwd=KOK, check=True, capture_output=True)


def y1_server_once_deger(_):
    js(EV / "tr/ajan.json", lambda d: d.__setitem__(next(iter(d)), d[next(iter(d))] + " YENİ"))
    _manifest_uret()


def y2_server_once_anahtar(_):
    for dil, v in (("en", "SERVER FIRST"), ("tr", "ÖNCE SERVER")):
        js(EV / dil / "bar.json", lambda d, v=v: d.__setitem__("yeni.server.once", v))
    _manifest_uret()


MUTASYONLAR = [
    ("T1", "eski 244'lük katalog + manifesti geri döner", t1_eski, {"A1"}),
    ("T2", "iOS: aynası güncel dosyada TR satırı elle değişir", t2_ios_elle, {"A1", "A4"}),
    ("T3", "manifest özgün belirteci değişir", t3_ozgun, {"A1", "A4"}),
    ("T4", "%% sızıntısı JSON'a döner", t4_yuzde, {"A1"}),
    ("T5", "bayat grup dosyası", t5_bayat, {"A1", "A3"}),
    ("T6", "iOS TR'si olan anahtar bekleyen'e alınır", t6_uydurma, {"A1", "A5"}),
    ("T7", "üretecin %% çözümü geri alınır", t7_uretici, {"A1"}),
    ("T8", "iOS okunamaz", t8_ios_yok, {"SÜİT"}),
    ("T9", "TR anahtarı silinir, manifest yazılmaz", t9_tr_silinir, {"A1", "A2"}),
    ("T10", "onaysız anahtarın TR JSON satırı silinir", t10_onaysiz_tr_silinir, {"A1", "A2", "A6"}),
    ("T11", "onaysız anahtar bekleyen'e de yazılır", t11_onaysiz_bekleyen, {"A1", "A5", "A6"}),
    ("T12", "onaysız defterine katalogda olmayan anahtar girer", t12_onaysiz_bayat, {"A1", "A6"}),
    ("T13", "iOS: aynası güncel grupta iOS'ta doğan anahtar", t13_ios_dogan, {"A1", "A2", "A4"}),
    ("T14", "üreteç yazımda katalog dosyası ezer", t14_katalog_yazar, {"N1"}),
    ("Y1", "Server önce: değer değişir + manifest (iOS geride)", y1_server_once_deger, set()),
    ("Y2", "Server önce: yeni anahtar + manifest (iOS geride)", y2_server_once_anahtar, set()),
]
KONTROL = 12


def kos(env):
    with tempfile.TemporaryDirectory() as tmp:
        cikti = Path(tmp) / "j.json"
        subprocess.run(
            ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js",
             SUIT, "--json", f"--outputFile={cikti}", "--verbose=false"],
            cwd=KOK, env=env, capture_output=True, text=True,
        )
        if not cikti.exists():
            return None, set(), "jest çıktı yazmadı"
        r = json.loads(cikti.read_text())
    tr = r["testResults"][0] if r["testResults"] else {}
    kirmizi = {a["title"].split(" ·")[0] for a in tr.get("assertionResults", []) if a["status"] != "passed"}
    gecen = sum(a["status"] == "passed" for a in tr.get("assertionResults", []))
    if tr.get("status") == "failed" and not tr.get("assertionResults"):
        kirmizi.add("SÜİT")
    mesaj = (tr.get("message") or "").strip().splitlines()
    ilk = next((s.strip() for s in mesaj if "ölçülemedi" in s or "Error" in s), "")
    return gecen, kirmizi, ilk


def main():
    if git("status", "--porcelain", "--", *YOLLAR).strip():
        print("⚠️  ÖLÇÜLEMEDİ — mutasyon yollarında commit'siz değişiklik var; önce commit.")
        return 2
    satirlar = ["SK I18N EVİ ↔ iOS AYNASI · MUTASYON KARNESİ (2026-09-30 · yön 2026-11-05)", f"süit: {SUIT}", f"iOS: {IOS_REF or 'çalışma ağacı'} ({IOS_KOK.name})", ""]
    kacak = 0
    yakalanan = 0
    try:
        gecen, kirmizi, _ = kos(dict(os.environ))
        ok = gecen == KONTROL and not kirmizi
        kacak += not ok
        satirlar.append(f"T0 · KONTROL dokunulmamış ağaç → {f'YEŞİL {KONTROL}/{KONTROL}' if ok else f'KIRMIZI ✕ {gecen} geçti {sorted(kirmizi)}'}")
        for ad, tarif, fn, beklenen in MUTASYONLAR:
            env = dict(os.environ)
            with tempfile.TemporaryDirectory() as ios_tmp:
                if ad in ("T2", "T13"):
                    env["CHW_IOS_KOK"] = str(ios_kopya(Path(ios_tmp)))
                    env.pop("CHW_IOS_REF", None)
                try:
                    fn(env)
                    gecen, kirmizi, ilk = kos(env)
                finally:
                    geri_al()
            # T*: beklenen yasalar kırmızı · Y*: hiçbir test kırmızı değil (Server önce ≠ ihlal)
            yakalandi = (beklenen <= kirmizi) if beklenen else (not kirmizi and gecen == KONTROL)
            kacak += not yakalandi
            yakalanan += yakalandi
            satirlar.append(f"{ad} · {tarif}")
            satirlar.append(f"    {'✓' if yakalandi else '✕ KAÇTI'} kırmızı {sorted(kirmizi)} (beklenen {'⊇ ' + str(sorted(beklenen)) if beklenen else 'YEŞİL ' + str(KONTROL) + '/' + str(KONTROL)})")
            if ilk:
                satirlar.append(f"      {ilk[:140]}")
    finally:
        geri_al()
    temiz = not git("status", "--porcelain", "--", *YOLLAR).strip()
    satirlar += ["", f"SONUÇ: {yakalanan}/{len(MUTASYONLAR)} mutasyon yakalandı · kontrol + mutasyon kaçağı {kacak} · ağaç geri alındı: {'EVET' if temiz else 'HAYIR ✕'}"]
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if kacak == 0 and temiz else 1


if __name__ == "__main__":
    sys.exit(main())
