"""SK I18N TOHUMU ↔ iOS · MUTASYON SINAVI (2026-09-30)

`tests/sk/i18n-tohum-ayna.test.ts` (A1–A5) her bozulmada KIRMIZI olmalı,
beklenen yasa(lar)ın adıyla. Süit yolları kendi konumundan okur; bu yüzden
mutasyon DEPO AĞACINDA yapılır ve her adımdan sonra `git checkout HEAD --`
ile geri alınır. Başlamadan önce ilgili yollar temiz olmalıdır (commit'siz iş
kaybolmasın) — değilse sınav 2 döner.

  T0 KONTROL — dokunulmamış ağaç                           → 8/8 yeşil (A6 Blok 104 · A7 çoğul Blok 166)
  T1 eski 244'lük katalog (origin/sk 6df614c7)              → A1 A2 A3 A4
  T2 bir TR değeri değişir                                  → A1 A4
  T3 manifest özgün belirteci `%@` → `%d`                   → A1 A4
  T4 `%%` sızıntısı geri döner (JSON'da iki yüzde)          → A1 A4
  T5 iOS'ta olmayan bayat grup dosyası                      → A1 A3
  T6 iOS TR'si VAR olan anahtar "bekleyen"e alınır (uydurma) → A1 A5
  T7 üreticinin `%%` onarımı geri alınır                    → A1
  T8 iOS okunamaz (CHW_IOS_KOK yok)                         → süit kırmızı (atlanmaz)
  T9 Server'da doğan grubun (manifest `serverDogumlu`, ör. `train`) TR anahtarı silinir → A1
     (TS-K 2026-10-02; TS-3 açığı: iOS'ta karşılığı olmayan grubun TR'si de denetlenir)
  T10 onaysız anahtarın TR JSON satırı silinir (defter "TR var" der)    → A1 A2 A4 A6  (Blok 104)
  T11 onaysız anahtar bekleyen'e de yazılır (iki defter kesişir)        → A1 A5 A6
  T12 onaysız defterine iOS'ta olmayan anahtar girer (bayat defter)     → A1 A6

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


def t1_eski(_):
    shutil.rmtree(EV)
    git("checkout", ESKI_TABAN, "--", "src/content/sk/i18n", "src/content/sk/index.json")


def t2_tr(_):
    js(EV / "tr/ajan.json", lambda d: d.__setitem__(next(iter(d)), d[next(iter(d))] + " x"))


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


def t9_server_dogan_tr(_):
    grup = json.loads(MANIFEST.read_text(encoding="utf-8"))["i18n"]["serverDogumlu"][0]
    yol = EV / "tr" / f"{grup}.json"
    anahtar = next(iter(json.loads(yol.read_text(encoding="utf-8"))))
    js(yol, lambda d: d.pop(anahtar))


def t8_ios_yok(env):
    env["CHW_IOS_KOK"] = "/yok/boyle/bir/ios"
    env.pop("CHW_IOS_REF", None)


def _onaysiz_ilk():
    liste = json.loads(MANIFEST.read_text(encoding="utf-8"))["i18n"]["onaysiz"]["tr"]
    assert liste, "T10–T12 çapası: onaysiz.tr boş"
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


MUTASYONLAR = [
    ("T1", "eski 244'lük katalog geri döner", t1_eski, {"A1", "A2", "A3", "A4"}),
    ("T2", "bir TR değeri değişir", t2_tr, {"A1", "A4"}),
    ("T3", "manifest özgün belirteci değişir", t3_ozgun, {"A1", "A4"}),
    ("T4", "%% sızıntısı JSON'a döner", t4_yuzde, {"A1", "A4"}),
    ("T5", "bayat grup dosyası", t5_bayat, {"A1", "A3"}),
    ("T6", "iOS TR'si olan anahtar bekleyen'e alınır", t6_uydurma, {"A1", "A5"}),
    ("T7", "üreticinin %% onarımı geri alınır", t7_uretici, {"A1"}),
    ("T8", "iOS okunamaz", t8_ios_yok, {"SÜİT"}),
    ("T9", "Server'da doğan grubun TR anahtarı silinir", t9_server_dogan_tr, {"A1"}),
    ("T10", "onaysız anahtarın TR JSON satırı silinir", t10_onaysiz_tr_silinir, {"A1", "A2", "A4", "A6"}),
    ("T11", "onaysız anahtar bekleyen'e de yazılır", t11_onaysiz_bekleyen, {"A1", "A5", "A6"}),
    ("T12", "onaysız defterine iOS'ta olmayan anahtar girer", t12_onaysiz_bayat, {"A1", "A6"}),
]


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
    satirlar = ["SK I18N TOHUMU ↔ iOS · MUTASYON KARNESİ (2026-09-30)", f"süit: {SUIT}", ""]
    kacak = 0
    yakalanan = 0
    try:
        gecen, kirmizi, _ = kos(dict(os.environ))
        ok = gecen == 8 and not kirmizi
        kacak += not ok
        satirlar.append(f"T0 · KONTROL dokunulmamış ağaç → {'YEŞİL 8/8' if ok else f'KIRMIZI ✕ {sorted(kirmizi)}'}")
        for ad, tarif, fn, beklenen in MUTASYONLAR:
            env = dict(os.environ)
            try:
                fn(env)
                gecen, kirmizi, ilk = kos(env)
            finally:
                geri_al()
            yakalandi = beklenen <= kirmizi
            kacak += not yakalandi
            yakalanan += yakalandi
            satirlar.append(f"{ad} · {tarif}")
            satirlar.append(f"    {'✓' if yakalandi else '✕ KAÇTI'} kırmızı {sorted(kirmizi)} (beklenen ⊇ {sorted(beklenen)})")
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
